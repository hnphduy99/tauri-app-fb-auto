use tauri::{AppHandle, Manager, State};
use tauri_plugin_notification::NotificationExt;

use crate::{
    db::Db,
    error::{AppError, AppResult},
    logs, session,
    models::{Account, AccountInput},
};

fn get(conn: &rusqlite::Connection, id: i64) -> AppResult<Account> {
    let sql = format!("SELECT {} FROM accounts WHERE id = ?1", Account::COLUMNS);
    Ok(conn.query_row(&sql, [id], Account::from_row)?)
}

#[tauri::command]
pub fn list_accounts(db: State<Db>) -> AppResult<Vec<Account>> {
    let conn = db.0.lock().unwrap();
    let sql = format!("SELECT {} FROM accounts ORDER BY id ASC", Account::COLUMNS);
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], Account::from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn create_account(db: State<Db>, input: AccountInput) -> AppResult<Account> {
    let conn = db.0.lock().unwrap();
    let contact = input.contact.trim();
    if contact.is_empty() || input.password.is_empty() {
        return Err(AppError::msg("SĐT/Email và mật khẩu là bắt buộc"));
    }
    let exists: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM accounts WHERE contact = ?1)",
        [contact],
        |r| r.get(0),
    )?;
    if exists {
        return Err(AppError::msg("Tài khoản này đã tồn tại"));
    }
    conn.execute(
        "INSERT INTO accounts (contact, password) VALUES (?1, ?2)",
        (contact, &input.password),
    )?;
    get(&conn, conn.last_insert_rowid())
}

#[tauri::command]
pub fn update_account(
    app: AppHandle,
    db: State<Db>,
    id: i64,
    input: AccountInput,
) -> AppResult<Account> {
    let conn = db.0.lock().unwrap();
    let current = get(&conn, id)?;
    if current.status == "checking" {
        return Err(AppError::msg("Tài khoản đang được kiểm tra, không thể sửa"));
    }
    let contact = input.contact.trim();
    if contact.is_empty() || input.password.is_empty() {
        return Err(AppError::msg("SĐT/Email và mật khẩu là bắt buộc"));
    }
    let taken: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM accounts WHERE contact = ?1 AND id != ?2)",
        (contact, id),
        |r| r.get(0),
    )?;
    if taken {
        return Err(AppError::msg("SĐT/Email này đã được dùng bởi tài khoản khác"));
    }
    // Changed credentials invalidate the saved session: drop cookies and require a re-check.
    let changed = contact != current.contact || input.password != current.password;
    if changed {
        let reset_identity = contact != current.contact;
        conn.execute(
            "UPDATE accounts SET contact = ?1, password = ?2, cookies = NULL, status = 'pending', \
             name = CASE WHEN ?4 THEN NULL ELSE name END, \
             fb_id = CASE WHEN ?4 THEN NULL ELSE fb_id END, \
             updated_at = datetime('now') WHERE id = ?3",
            (contact, &input.password, id, reset_identity),
        )?;
    }
    let updated = get(&conn, id)?;
    drop(conn);
    if changed {
        logs::add(&app, Some((id, contact)), "info", "update", "Đã cập nhật thông tin đăng nhập, cần kiểm tra lại");
    }
    Ok(updated)
}

#[tauri::command]
pub fn delete_account(db: State<Db>, id: i64) -> AppResult<()> {
    let conn = db.0.lock().unwrap();
    let used: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM campaigns WHERE account_id = ?1)",
        [id],
        |r| r.get(0),
    )?;
    let used_comment: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM comment_campaigns WHERE account_id = ?1)",
        [id],
        |r| r.get(0),
    )?;
    if used || used_comment {
        return Err(AppError::msg("Tài khoản đang được dùng trong chiến dịch, hãy xoá chiến dịch trước"));
    }
    conn.execute("DELETE FROM accounts WHERE id = ?1", [id])?;
    Ok(())
}

/// Opens Chrome, logs in with the stored credentials, then saves cookies and
/// fills `name` / `fb_id` from the session.
#[tauri::command]
pub async fn check_account(app: AppHandle, db: State<'_, Db>, id: i64) -> AppResult<()> {
    let contact = get(&db.0.lock().unwrap(), id)?.contact;
    let message = match session::refresh(&app, id, false, "check").await {
        Ok(s) => format!("Đăng nhập thành công — uid {}", s.uid),
        Err(e) => e.to_string(),
    };
    app.notification()
        .builder()
        .title(format!("Kiểm tra: {contact}"))
        .body(&message)
        .show()?;
    Ok(())
}

/// Opens a Facebook link in a visible Chrome already logged in as this account.
#[tauri::command]
pub async fn open_url_as_account(
    app: AppHandle,
    db: State<'_, Db>,
    account_id: i64,
    url: String,
) -> AppResult<()> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err(AppError::msg("Link không hợp lệ"));
    }
    let (status, cookies): (String, Option<String>) = db
        .0
        .lock()
        .unwrap()
        .query_row(
            "SELECT status, cookies FROM accounts WHERE id = ?1",
            [account_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|_| AppError::msg("Không tìm thấy tài khoản"))?;
    if status == "checking" {
        return Err(AppError::msg("Tài khoản đang được kiểm tra, thử lại sau"));
    }
    let profile_dir = crate::automation::profile_dir(&app.path().app_data_dir()?, account_id);
    crate::automation::open_url(profile_dir, cookies.as_deref(), &url).await
}
