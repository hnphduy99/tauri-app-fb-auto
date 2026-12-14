//! "Bài đã đăng": successful posts of posting campaigns, with pending-approval checks.
//! The check mirrors `checkPendingStatus` in `electron/post.ts`.

use std::{
    collections::{BTreeMap, HashSet},
    sync::Mutex,
};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;

use crate::{
    automation,
    db::Db,
    error::{AppError, AppResult},
    fb_api, logs, session,
};

pub const POSTS_UPDATED: &str = "posts:updated";
pub const POSTS_CHECKING: &str = "posts:checking";

#[derive(Default)]
pub struct PostChecks {
    checking: Mutex<HashSet<i64>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PostItem {
    pub id: i64,
    pub post_url: String,
    /// "pending" | "approved"
    pub status: String,
    pub campaign_id: i64,
    pub campaign_name: String,
    pub account_id: i64,
    pub account_contact: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PostsPage {
    pub items: Vec<PostItem>,
    pub total: i64,
    /// Pending posts matching the campaign filter (what "Kiểm tra tất cả" will check).
    pub pending_total: i64,
}

const FROM: &str = "FROM campaign_results r \
    JOIN campaigns c ON c.id = r.campaign_id \
    JOIN accounts a ON a.id = c.account_id \
    WHERE r.success = 1 AND r.post_url IS NOT NULL AND r.post_url != ''";
const CAMPAIGN_FILTER: &str = " AND (?1 IS NULL OR c.id = ?1)";
const SEARCH_FILTER: &str =
    " AND (?2 IS NULL OR CAST(r.id AS TEXT) LIKE ?2 OR r.post_url LIKE ?2 OR c.name LIKE ?2 OR a.contact LIKE ?2)";
const PENDING: &str = " AND r.post_url LIKE '%pending%'";

fn notify_updated(app: &AppHandle) {
    let _ = app.emit(POSTS_UPDATED, ());
}

fn emit_checking(app: &AppHandle) {
    let ids: Vec<i64> = app
        .state::<PostChecks>()
        .checking
        .lock()
        .unwrap()
        .iter()
        .copied()
        .collect();
    let _ = app.emit(POSTS_CHECKING, ids);
}

#[tauri::command]
pub fn list_posts(
    db: State<Db>,
    search: Option<String>,
    campaign_id: Option<i64>,
    offset: i64,
    limit: i64,
) -> AppResult<PostsPage> {
    let conn = db.0.lock().unwrap();
    let pattern = search
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{s}%"));

    let sql = format!(
        "SELECT r.id, r.post_url, \
         CASE WHEN r.post_url LIKE '%pending%' THEN 'pending' ELSE 'approved' END, \
         c.id, c.name, a.id, a.contact, r.created_at \
         {FROM}{CAMPAIGN_FILTER}{SEARCH_FILTER} ORDER BY r.id DESC LIMIT ?3 OFFSET ?4"
    );
    let mut stmt = conn.prepare(&sql)?;
    let items = stmt
        .query_map(
            (campaign_id, &pattern, limit.clamp(1, 200), offset.max(0)),
            |r| {
                Ok(PostItem {
                    id: r.get(0)?,
                    post_url: r.get(1)?,
                    status: r.get(2)?,
                    campaign_id: r.get(3)?,
                    campaign_name: r.get(4)?,
                    account_id: r.get(5)?,
                    account_contact: r.get(6)?,
                    created_at: r.get(7)?,
                })
            },
        )?
        .collect::<Result<Vec<_>, _>>()?;

    let total: i64 = conn.query_row(
        &format!("SELECT COUNT(*) {FROM}{CAMPAIGN_FILTER}{SEARCH_FILTER}"),
        (campaign_id, &pattern),
        |r| r.get(0),
    )?;
    let pending_total: i64 = conn.query_row(
        &format!("SELECT COUNT(*) {FROM}{CAMPAIGN_FILTER}{PENDING}"),
        [campaign_id],
        |r| r.get(0),
    )?;
    Ok(PostsPage { items, total, pending_total })
}

#[tauri::command]
pub async fn delete_post(app: AppHandle, db: State<'_, Db>, id: i64) -> AppResult<()> {
    let (url, account_id, contact): (String, i64, String) = db
        .0
        .lock()
        .unwrap()
        .query_row(
            "SELECT r.post_url, c.account_id, a.contact              FROM campaign_results r              JOIN campaigns c ON c.id = r.campaign_id              JOIN accounts a ON a.id = c.account_id              WHERE r.id = ?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|_| AppError::msg("Không tìm thấy bài đăng"))?;

    let who = Some((account_id, contact.as_str()));
    let fb = session::refresh(&app, account_id, true, "posts").await?;
    let client = fb_api::build_client()?;
    let raw = fb_api::delete_story(&client, &fb, &url).await.map_err(|e| {
        logs::add(&app, who, "error", "posts", &format!("Lỗi xoá bài trên Facebook ({url}): {e}"));
        e
    })?;

    logs::add(&app, who, "info", "posts", &format!("Response xoá bài ({url}): {raw}"));
    db.0.lock().unwrap().execute("DELETE FROM campaign_results WHERE id = ?1", [id])?;
    logs::add(&app, who, "success", "posts", &format!("Đã xoá bài đăng {url}"));
    notify_updated(&app);
    Ok(())
}

struct Target {
    id: i64,
    url: String,
}

/// Returns how many posts were queued (already-approved or already-checking ones are skipped).
fn start_checks(app: &AppHandle, ids: Vec<i64>) -> AppResult<usize> {
    let db = app.state::<Db>();
    let checks = app.state::<PostChecks>();

    // account_id -> posts to check
    let mut by_account: BTreeMap<i64, Vec<Target>> = BTreeMap::new();
    {
        let conn = db.0.lock().unwrap();
        let mut checking = checks.checking.lock().unwrap();
        for id in ids {
            if checking.contains(&id) {
                continue;
            }
            let row: Option<(String, i64)> = conn
                .query_row(
                    "SELECT r.post_url, c.account_id FROM campaign_results r \
                     JOIN campaigns c ON c.id = r.campaign_id \
                     WHERE r.id = ?1 AND r.success = 1 AND r.post_url LIKE '%pending%'",
                    [id],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .ok();
            if let Some((url, account_id)) = row {
                checking.insert(id);
                by_account.entry(account_id).or_default().push(Target { id, url });
            }
        }
    }

    let queued: usize = by_account.values().map(Vec::len).sum();
    if queued == 0 {
        return Ok(0);
    }
    emit_checking(app);

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let (mut approved, mut still_pending, mut errors) = (0, 0, 0);
        for (account_id, targets) in by_account {
            let (r_a, r_p, r_e) = check_account_posts(&app, account_id, targets).await;
            approved += r_a;
            still_pending += r_p;
            errors += r_e;
        }
        let summary = format!(
            "{approved} bài đã duyệt, {still_pending} vẫn chờ duyệt, {errors} lỗi"
        );
        logs::add(
            &app,
            None,
            if errors > 0 { "warning" } else { "success" },
            "posts",
            &format!("Kiểm tra duyệt hoàn tất: {summary}"),
        );
        if queued > 1 {
            let _ = app
                .notification()
                .builder()
                .title("Kiểm tra bài chờ duyệt")
                .body(&summary)
                .show();
        }
    });
    Ok(queued)
}

fn release(app: &AppHandle, id: i64) {
    app.state::<PostChecks>().checking.lock().unwrap().remove(&id);
    emit_checking(app);
    notify_updated(app);
}

/// Checks one account's posts with a single browser. Returns (approved, pending, errors).
async fn check_account_posts(
    app: &AppHandle,
    account_id: i64,
    targets: Vec<Target>,
) -> (usize, usize, usize) {
    let db = app.state::<Db>();
    let account: Option<(String, String, Option<String>)> = db
        .0
        .lock()
        .unwrap()
        .query_row(
            "SELECT contact, status, cookies FROM accounts WHERE id = ?1",
            [account_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .ok();

    let fail_all = |targets: &[Target], msg: &str, contact: Option<&str>| {
        logs::add(app, contact.map(|c| (account_id, c)), "error", "posts", msg);
        for t in targets {
            release(app, t.id);
        }
        targets.len()
    };

    let Some((contact, status, cookies)) = account else {
        return (0, 0, fail_all(&targets, "Không tìm thấy tài khoản của bài đăng", None));
    };
    if status == "checking" {
        let n = fail_all(&targets, "Tài khoản đang được kiểm tra, thử lại sau", Some(&contact));
        return (0, 0, n);
    }
    let Ok(app_data) = app.path().app_data_dir() else {
        return (0, 0, fail_all(&targets, "Không đọc được thư mục dữ liệu", Some(&contact)));
    };

    let urls: Vec<String> = targets.iter().map(|t| t.url.clone()).collect();
    let (mut approved, mut pending, mut errors) = (0, 0, 0);
    let who = Some((account_id, contact.as_str()));
    let mut done = vec![false; targets.len()];

    let outcome = automation::resolve_urls(
        automation::profile_dir(&app_data, account_id),
        cookies.as_deref(),
        &urls,
        |i, result| {
            done[i] = true;
            let t = &targets[i];
            match result {
                Err(e) => {
                    errors += 1;
                    logs::add(app, who, "error", "posts", &format!("Lỗi kiểm tra {}: {e}", t.url));
                }
                Ok(final_url) => {
                    let login = final_url.contains("/login") || final_url.contains("/checkpoint");
                    if login {
                        errors += 1;
                        logs::add(app, who, "error", "posts", "Phiên đăng nhập đã hết hạn, hãy kiểm tra lại tài khoản");
                    } else if !final_url.contains("pending") && final_url != t.url {
                        approved += 1;
                        let _ = app.state::<Db>().0.lock().unwrap().execute(
                            "UPDATE campaign_results SET post_url = ?1 WHERE id = ?2",
                            (&final_url, t.id),
                        );
                        logs::add(app, who, "success", "posts", &format!("Bài đăng đã được duyệt: {final_url}"));
                    } else {
                        pending += 1;
                        logs::add(app, who, "info", "posts", &format!("Bài viết vẫn đang chờ duyệt: {}", t.url));
                    }
                }
            }
            release(app, t.id);
        },
    )
    .await;

    // Browser failed to start (or set-up failed): release whatever was not processed.
    if let Err(e) = outcome {
        logs::add(app, who, "error", "posts", &format!("Không kiểm tra được: {e}"));
        for (i, t) in targets.iter().enumerate() {
            if !done[i] {
                errors += 1;
                release(app, t.id);
            }
        }
    }
    (approved, pending, errors)
}

#[tauri::command]
pub fn check_post(app: AppHandle, id: i64) -> AppResult<usize> {
    start_checks(&app, vec![id])
}

#[tauri::command]
pub fn check_all_pending(
    app: AppHandle,
    db: State<Db>,
    campaign_id: Option<i64>,
) -> AppResult<usize> {
    let ids: Vec<i64> = {
        let conn = db.0.lock().unwrap();
        let sql = format!("SELECT r.id {FROM}{CAMPAIGN_FILTER}{PENDING} ORDER BY r.id DESC");
        let mut stmt = conn.prepare(&sql)?;
        stmt.query_map([campaign_id], |r| r.get(0))?
            .collect::<Result<_, _>>()?
    };
    start_checks(&app, ids)
}

#[tauri::command]
pub fn list_checking_posts(checks: State<PostChecks>) -> Vec<i64> {
    checks.checking.lock().unwrap().iter().copied().collect()
}
