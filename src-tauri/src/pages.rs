//! Fanpage management per Facebook account: sync list, switch profile & save cookies, open in browser.

use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use crate::{
    automation,
    db::Db,
    error::{AppError, AppResult},
    events, fb_api, logs, session,
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountPage {
    pub id: i64,
    pub account_id: i64,
    pub page_id: String,
    pub delegate_page_id: Option<String>,
    pub name: String,
    pub avatar_url: Option<String>,
    pub page_url: Option<String>,
    pub has_cookies: bool,
    pub updated_at: String,
}

const COLUMNS: &str = "id, account_id, page_id, delegate_page_id, name, avatar_url, page_url, \
    (cookies IS NOT NULL AND cookies != ''), updated_at";

fn from_row(r: &rusqlite::Row) -> rusqlite::Result<AccountPage> {
    Ok(AccountPage {
        id: r.get(0)?,
        account_id: r.get(1)?,
        page_id: r.get(2)?,
        delegate_page_id: r.get(3)?,
        name: r.get(4)?,
        avatar_url: r.get(5)?,
        page_url: r.get(6)?,
        has_cookies: r.get::<_, i64>(7)? == 1,
        updated_at: r.get(8)?,
    })
}

fn query_by_account(conn: &rusqlite::Connection, account_id: i64) -> AppResult<Vec<AccountPage>> {
    let sql = format!("SELECT {COLUMNS} FROM account_pages WHERE account_id = ?1 ORDER BY name ASC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([account_id], from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn list_account_pages(db: State<Db>, account_id: i64) -> AppResult<Vec<AccountPage>> {
    let conn = db.0.lock().unwrap();
    query_by_account(&conn, account_id)
}

#[tauri::command]
pub async fn sync_account_pages(
    app: AppHandle,
    db: State<'_, Db>,
    account_id: i64,
) -> AppResult<Vec<AccountPage>> {
    let contact: String = db
        .0
        .lock()
        .unwrap()
        .query_row("SELECT contact FROM accounts WHERE id = ?1", [account_id], |r| r.get(0))
        .map_err(|_| AppError::msg("Không tìm thấy tài khoản"))?;
    let who = Some((account_id, contact.as_str()));

    let fb = session::refresh(&app, account_id, true, "pages").await?;
    let client = fb_api::build_client()?;
    let (fetched, raw) = fb_api::fetch_account_pages(&client, &fb).await.map_err(|e| {
        logs::add(&app, who, "error", "pages", &format!("Lỗi lấy danh sách Fanpage: {e}"));
        e
    })?;

    logs::add(&app, who, "info", "pages", &format!("Response danh sách Fanpage: {raw}"));

    let pages = {
        let conn = db.0.lock().unwrap();
        for p in &fetched {
            conn.execute(
                "INSERT INTO account_pages (account_id, page_id, delegate_page_id, name, avatar_url, page_url) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6) \
                 ON CONFLICT (account_id, page_id) DO UPDATE SET \
                   delegate_page_id = excluded.delegate_page_id, \
                   name = excluded.name, \
                   avatar_url = excluded.avatar_url, \
                   page_url = excluded.page_url, \
                   updated_at = datetime('now')",
                (account_id, &p.page_id, &p.delegate_page_id, &p.name, &p.avatar_url, &p.page_url),
            )?;
        }
        query_by_account(&conn, account_id)?
    };

    logs::add(
        &app,
        who,
        "success",
        "pages",
        &format!("Đã đồng bộ {} Fanpage", fetched.len()),
    );
    let _ = events::emit_account_updated(&app, account_id);
    Ok(pages)
}

#[tauri::command]
pub async fn switch_to_page(
    app: AppHandle,
    db: State<'_, Db>,
    id: i64,
) -> AppResult<AccountPage> {
    let (account_id, fb_page_id, page_name, contact): (i64, String, String, String) = db
        .0
        .lock()
        .unwrap()
        .query_row(
            "SELECT p.account_id, p.page_id, p.name, a.contact \
             FROM account_pages p JOIN accounts a ON a.id = p.account_id WHERE p.id = ?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .map_err(|_| AppError::msg("Không tìm thấy Fanpage"))?;
    let who = Some((account_id, contact.as_str()));

    let fb = session::refresh(&app, account_id, true, "pages").await?;
    let client = fb_api::build_client()?;
    let (raw, cookies) = fb_api::switch_profile(&client, &fb, &fb_page_id)
        .await
        .map_err(|e| {
            logs::add(&app, who, "error", "pages", &format!("Lỗi chuyển sang Fanpage \"{page_name}\": {e}"));
            e
        })?;

    logs::add(&app, who, "info", "pages", &format!("Response chuyển Fanpage \"{page_name}\": {raw}"));
    let cookies_json = serde_json::to_string(&cookies).unwrap_or_default();

    let updated = {
        let conn = db.0.lock().unwrap();
        conn.execute(
            "UPDATE account_pages SET cookies = ?1, updated_at = datetime('now') WHERE id = ?2",
            (&cookies_json, id),
        )?;
        let sql = format!("SELECT {COLUMNS} FROM account_pages WHERE id = ?1");
        conn.query_row(&sql, [id], from_row)?
    };
    logs::add(&app, who, "success", "pages", &format!("Đã chuyển & lưu cookie Fanpage \"{page_name}\""));
    Ok(updated)
}

#[tauri::command]
pub async fn open_page_browser(
    app: AppHandle,
    db: State<'_, Db>,
    id: i64,
) -> AppResult<()> {
    let (account_id, page_url, page_cookies, account_cookies, status): (
        i64,
        Option<String>,
        Option<String>,
        Option<String>,
        String,
    ) = db
        .0
        .lock()
        .unwrap()
        .query_row(
            "SELECT p.account_id, p.page_url, p.cookies, a.cookies, a.status \
             FROM account_pages p JOIN accounts a ON a.id = p.account_id WHERE p.id = ?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
        )
        .map_err(|_| AppError::msg("Không tìm thấy Fanpage"))?;

    if status == "checking" {
        return Err(AppError::msg("Tài khoản đang được kiểm tra, thử lại sau"));
    }
    let cookies = page_cookies.or(account_cookies);
    let url = page_url.unwrap_or_else(|| automation::FACEBOOK_URL.to_string());
    let profile_dir = automation::profile_dir(&app.path().app_data_dir()?, account_id);
    automation::open_url(profile_dir, cookies.as_deref(), &url).await
}
