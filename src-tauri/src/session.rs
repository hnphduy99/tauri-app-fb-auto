use tauri::{AppHandle, Manager};

use crate::{
    automation::{self, FbSession},
    db::Db,
    error::{AppError, AppResult},
    events, logs,
};

/// Logs in (or reuses the saved cookies), persists the session onto the account
/// row, and returns it. Used by both "Kiểm tra" and campaign runs, so the
/// per-account Chrome profile is never opened twice at once.
pub async fn refresh(
    app: &AppHandle,
    id: i64,
    headless: bool,
    action: &str,
) -> AppResult<FbSession> {
    let db = app.state::<Db>();
    let (contact, password, status, saved_cookies): (String, String, String, Option<String>) = {
        let conn = db.0.lock().unwrap();
        let row = conn.query_row(
            "SELECT contact, password, status, cookies FROM accounts WHERE id = ?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )?;
        if row.2 == "checking" {
            return Err(AppError::msg("Tài khoản đang được kiểm tra"));
        }
        conn.execute("UPDATE accounts SET status = 'checking' WHERE id = ?1", [id])?;
        row
    };
    let who = (id, contact.as_str());
    logs::add(app, Some(who), "info", action, "Bắt đầu kiểm tra tài khoản");
    events::emit_progress(app, id, "started", "Bắt đầu kiểm tra...")?;
    events::emit_account_updated(app, id)?;

    let profile_dir = automation::profile_dir(&app.path().app_data_dir()?, id);
    let progress_app = app.clone();
    let action_owned = action.to_string();
    let result = automation::check_account(
        automation::CheckRequest {
            contact: &contact,
            password: &password,
            saved_cookies: saved_cookies.as_deref(),
            profile_dir,
            headless: headless && status == "ok",
        },
        move |msg| {
            logs::add(&progress_app, Some(who), "info", &action_owned, msg);
            let _ = events::emit_progress(&progress_app, id, "progress", msg);
        },
    )
    .await;

    let message = {
        let conn = db.0.lock().unwrap();
        match &result {
            Ok(s) => {
                let cookies = serde_json::to_string(&s.cookies).unwrap_or_default();
                conn.execute(
                    "UPDATE accounts SET status = 'ok', fb_id = ?1, name = COALESCE(?2, name), \
                    cookies = ?3, updated_at = datetime('now') WHERE id = ?4",
                    (&s.uid, &s.name, cookies, id),
                )?;
                format!("Đăng nhập thành công — uid {}", s.uid)
            }
            Err(e) => {
                conn.execute(
                    "UPDATE accounts SET status = 'failed', updated_at = datetime('now') WHERE id = ?1",
                    [id],
                )?;
                e.to_string()
            }
        }
    };
    logs::add(
        app,
        Some(who),
        if result.is_ok() { "success" } else { "error" },
        action,
        &message,
    );
    events::emit_progress(app, id, if result.is_ok() { "success" } else { "failed" }, &message)?;
    events::emit_account_updated(app, id)?;
    result
}
