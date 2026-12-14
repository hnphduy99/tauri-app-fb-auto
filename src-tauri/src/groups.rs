//! Joined Facebook groups per account: sync, list/search, delete, open in browser.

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
pub struct AccountGroup {
    pub id: i64,
    pub account_id: i64,
    pub group_id: String,
    pub name: String,
    pub url: String,
    pub avatar_url: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncGroupsResult {
    pub groups: Vec<AccountGroup>,
    pub fetched_count: usize,
    pub total_joined: Option<i64>,
}

const COLUMNS: &str = "id, account_id, group_id, name, url, avatar_url, updated_at";

fn from_row(r: &rusqlite::Row) -> rusqlite::Result<AccountGroup> {
    Ok(AccountGroup {
        id: r.get(0)?,
        account_id: r.get(1)?,
        group_id: r.get(2)?,
        name: r.get(3)?,
        url: r.get(4)?,
        avatar_url: r.get(5)?,
        updated_at: r.get(6)?,
    })
}

fn query_by_account(
    conn: &rusqlite::Connection,
    account_id: i64,
    search: Option<&str>,
) -> AppResult<Vec<AccountGroup>> {
    let pattern = search
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{s}%"));
    let sql = format!(
        "SELECT {COLUMNS} FROM account_groups \
        WHERE account_id = ?1 \
        AND (?2 IS NULL OR name LIKE ?2 OR group_id LIKE ?2 OR url LIKE ?2) \
        ORDER BY name ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map((account_id, &pattern), from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn list_account_groups(
    db: State<Db>,
    account_id: i64,
    search: Option<String>,
) -> AppResult<Vec<AccountGroup>> {
    let conn = db.0.lock().unwrap();
    query_by_account(&conn, account_id, search.as_deref())
}

#[tauri::command]
pub async fn sync_account_groups(
    app: AppHandle,
    db: State<'_, Db>,
    account_id: i64,
) -> AppResult<SyncGroupsResult> {
    let contact: String = db
        .0
        .lock()
        .unwrap()
        .query_row("SELECT contact FROM accounts WHERE id = ?1", [account_id], |r| r.get(0))
        .map_err(|_| AppError::msg("Không tìm thấy tài khoản"))?;
    let who = Some((account_id, contact.as_str()));

    let fb = session::refresh(&app, account_id, true, "groups").await?;
    let client = fb_api::build_client()?;
    let log_app = app.clone();
    let contact_owned = contact.clone();
    let (fetched, total_joined, raw) = fb_api::fetch_all_account_groups(&client, &fb, move |msg| {
        logs::add(&log_app, Some((account_id, contact_owned.as_str())), "info", "groups", msg);
    })
    .await
    .map_err(|e| {
        logs::add(&app, who, "error", "groups", &format!("Lỗi lấy danh sách nhóm: {e}"));
        e
    })?;

    logs::add(&app, who, "info", "groups", &format!("Response danh sách nhóm: {raw}"));
    let fetched_count = fetched.len();

    let groups = {
        let conn = db.0.lock().unwrap();
        for g in &fetched {
            conn.execute(
                "INSERT INTO account_groups (account_id, group_id, name, url, avatar_url) \
                VALUES (?1, ?2, ?3, ?4, ?5) \
                ON CONFLICT (account_id, group_id) DO UPDATE SET \
                name = excluded.name, \
                url = excluded.url, \
                avatar_url = excluded.avatar_url, \
                updated_at = datetime('now')",
                (account_id, &g.group_id, &g.name, &g.url, &g.avatar_url),
            )?;
        }
        query_by_account(&conn, account_id, None)?
    };

    let summary = match total_joined {
        Some(total) => format!("Đã đồng bộ {fetched_count}/{total} nhóm"),
        None => format!("Đã đồng bộ {fetched_count} nhóm"),
    };
    logs::add(&app, who, "success", "groups", &summary);
    let _ = events::emit_account_updated(&app, account_id);

    Ok(SyncGroupsResult {
        groups,
        fetched_count,
        total_joined,
    })
}

#[tauri::command]
pub fn delete_account_group(app: AppHandle, db: State<Db>, id: i64) -> AppResult<()> {
    let account_id: i64 = {
        let conn = db.0.lock().unwrap();
        let account_id: i64 = conn
            .query_row("SELECT account_id FROM account_groups WHERE id = ?1", [id], |r| r.get(0))
            .map_err(|_| AppError::msg("Không tìm thấy nhóm"))?;
        conn.execute("DELETE FROM account_groups WHERE id = ?1", [id])?;
        account_id
    };
    let _ = events::emit_account_updated(&app, account_id);
    Ok(())
}

#[tauri::command]
pub async fn open_group_browser(
    app: AppHandle,
    db: State<'_, Db>,
    id: i64,
) -> AppResult<()> {
    let (account_id, url, cookies, status): (i64, String, Option<String>, String) = db
        .0
        .lock()
        .unwrap()
        .query_row(
            "SELECT g.account_id, g.url, a.cookies, a.status \
            FROM account_groups g JOIN accounts a ON a.id = g.account_id WHERE g.id = ?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .map_err(|_| AppError::msg("Không tìm thấy nhóm"))?;

    if status == "checking" {
        return Err(AppError::msg("Tài khoản đang được kiểm tra, thử lại sau"));
    }
    let profile_dir = automation::profile_dir(&app.path().app_data_dir()?, account_id);
    automation::open_url(profile_dir, cookies.as_deref(), &url).await
}
