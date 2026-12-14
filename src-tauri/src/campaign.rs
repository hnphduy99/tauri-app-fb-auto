//! Posting campaigns: CRUD, background runner (pause / resume / stop) and scheduler.
//! The posting flow mirrors `runApiFacebookPosts` in `electron/api-facebook.ts`.

use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;
use tokio::time::sleep;

use crate::{
    db::Db,
    error::{AppError, AppResult},
    fb_api, logs, session,
};

pub const CAMPAIGN_UPDATED: &str = "campaign:updated";
const DELAY_MIN_MS: u64 = 3000;
const DELAY_MAX_MS: u64 = 5000;

#[derive(Default)]
pub struct Control {
    paused: AtomicBool,
    stopped: AtomicBool,
}

#[derive(Default)]
pub struct Runners(pub Mutex<HashMap<i64, Arc<Control>>>);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Campaign {
    pub id: i64,
    pub name: String,
    pub account_id: i64,
    pub account_name: Option<String>,
    pub account_contact: String,
    pub page_id: Option<i64>,
    pub page_name: Option<String>,
    pub content_id: i64,
    pub content_title: String,
    pub group_urls: Vec<String>,
    pub group_count: usize,
    pub status: String,
    pub scheduled_at: Option<String>,
    pub total_runs: i64,
    pub success_count: i64,
    pub attempt_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignResult {
    pub id: i64,
    pub run_no: i64,
    pub group_url: String,
    pub success: bool,
    pub post_url: Option<String>,
    pub error: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampaignInput {
    pub name: String,
    pub account_id: i64,
    pub page_id: Option<i64>,
    pub content_id: i64,
    pub group_urls: Vec<String>,
}

const SELECT: &str = "SELECT c.id, c.name, c.account_id, a.name, a.contact, c.page_id, p.name, c.content_id, t.title, \
    c.group_urls, c.status, c.scheduled_at, c.total_runs, \
    (SELECT COUNT(*) FROM campaign_results r WHERE r.campaign_id = c.id AND r.success = 1), \
    (SELECT COUNT(*) FROM campaign_results r WHERE r.campaign_id = c.id), \
    c.created_at, c.updated_at \
    FROM campaigns c JOIN accounts a ON a.id = c.account_id \
    LEFT JOIN account_pages p ON p.id = c.page_id \
    JOIN contents t ON t.id = c.content_id";

fn from_row(r: &rusqlite::Row) -> rusqlite::Result<Campaign> {
    let raw: String = r.get(9)?;
    let group_urls: Vec<String> = serde_json::from_str(&raw).unwrap_or_default();
    Ok(Campaign {
        id: r.get(0)?,
        name: r.get(1)?,
        account_id: r.get(2)?,
        account_name: r.get(3)?,
        account_contact: r.get(4)?,
        page_id: r.get(5)?,
        page_name: r.get(6)?,
        content_id: r.get(7)?,
        content_title: r.get(8)?,
        group_count: group_urls.len(),
        group_urls,
        status: r.get(10)?,
        scheduled_at: r.get(11)?,
        total_runs: r.get(12)?,
        success_count: r.get(13)?,
        attempt_count: r.get(14)?,
        created_at: r.get(15)?,
        updated_at: r.get(16)?,
    })
}

fn get(conn: &rusqlite::Connection, id: i64) -> AppResult<Campaign> {
    let sql = format!("{SELECT} WHERE c.id = ?1");
    conn.query_row(&sql, [id], from_row)
        .map_err(|_| AppError::msg("Không tìm thấy chiến dịch"))
}

/// Trims, drops blanks/duplicates and validates the urls.
fn normalize_groups(urls: &[String]) -> AppResult<Vec<String>> {
    let mut out: Vec<String> = Vec::new();
    for u in urls.iter().map(|u| u.trim()).filter(|u| !u.is_empty()) {
        if !u.starts_with("http") {
            return Err(AppError::msg(format!("Link nhóm không hợp lệ: {u}")));
        }
        if !out.iter().any(|x| x == u) {
            out.push(u.to_string());
        }
    }
    if out.is_empty() {
        return Err(AppError::msg("Cần ít nhất một link nhóm"));
    }
    Ok(out)
}

fn validate(conn: &rusqlite::Connection, input: &CampaignInput) -> AppResult<(String, String)> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::msg("Tên chiến dịch là bắt buộc"));
    }
    let groups = normalize_groups(&input.group_urls)?;
    let exists = |table: &str, id: i64| -> AppResult<bool> {
        Ok(conn.query_row(
            &format!("SELECT EXISTS(SELECT 1 FROM {table} WHERE id = ?1)"),
            [id],
            |r| r.get(0),
        )?)
    };
    if !exists("accounts", input.account_id)? {
        return Err(AppError::msg("Tài khoản không tồn tại"));
    }
    if !exists("contents", input.content_id)? {
        return Err(AppError::msg("Nội dung không tồn tại"));
    }
    if let Some(pid) = input.page_id {
        let valid: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM account_pages WHERE id = ?1 AND account_id = ?2)",
            (pid, input.account_id),
            |r| r.get(0),
        )?;
        if !valid {
            return Err(AppError::msg("Fanpage không thuộc tài khoản đã chọn"));
        }
    }
    Ok((name.to_string(), serde_json::to_string(&groups).unwrap()))
}

pub(crate) fn notify_changed(app: &AppHandle) {
    let _ = app.emit(CAMPAIGN_UPDATED, ());
}

#[tauri::command]
pub fn list_campaigns(db: State<Db>) -> AppResult<Vec<Campaign>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(&format!("{SELECT} ORDER BY c.id DESC"))?;
    let rows = stmt.query_map([], from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn create_campaign(app: AppHandle, db: State<Db>, input: CampaignInput) -> AppResult<Campaign> {
    let campaign = {
        let conn = db.0.lock().unwrap();
        let (name, groups) = validate(&conn, &input)?;
        conn.execute(
            "INSERT INTO campaigns (name, account_id, page_id, content_id, group_urls) VALUES (?1, ?2, ?3, ?4, ?5)",
            (&name, input.account_id, input.page_id, input.content_id, &groups),
        )?;
        get(&conn, conn.last_insert_rowid())?
    };
    logs::add(&app, Some((campaign.account_id, &campaign.account_contact)), "info", "campaign",
        &format!("Đã tạo chiến dịch \"{}\"", campaign.name));
    Ok(campaign)
}

#[tauri::command]
pub fn update_campaign(
    app: AppHandle,
    db: State<Db>,
    id: i64,
    input: CampaignInput,
) -> AppResult<Campaign> {
    let campaign = {
        let conn = db.0.lock().unwrap();
        let current = get(&conn, id)?;
        if matches!(current.status.as_str(), "running" | "paused") {
            return Err(AppError::msg("Chiến dịch đang chạy, hãy dừng trước khi sửa"));
        }
        let (name, groups) = validate(&conn, &input)?;
        conn.execute(
            "UPDATE campaigns SET name = ?1, account_id = ?2, content_id = ?3, group_urls = ?4, \
            updated_at = datetime('now') WHERE id = ?5",
            (&name, input.account_id, input.content_id, &groups, id),
        )?;
        get(&conn, id)?
    };
    logs::add(&app, Some((campaign.account_id, &campaign.account_contact)), "info", "campaign",
        &format!("Đã cập nhật chiến dịch \"{}\"", campaign.name));
    Ok(campaign)
}

#[tauri::command]
pub fn delete_campaign(app: AppHandle, db: State<Db>, id: i64) -> AppResult<()> {
    let c = {
        let conn = db.0.lock().unwrap();
        let c = get(&conn, id)?;
        if matches!(c.status.as_str(), "running" | "paused") {
            return Err(AppError::msg("Chiến dịch đang chạy, hãy dừng trước khi xoá"));
        }
        conn.execute("DELETE FROM campaigns WHERE id = ?1", [id])?;
        c
    };
    logs::add(&app, Some((c.account_id, &c.account_contact)), "info", "campaign",
        &format!("Đã xoá chiến dịch \"{}\"", c.name));
    Ok(())
}

#[tauri::command]
pub fn list_campaign_results(db: State<Db>, campaign_id: i64) -> AppResult<Vec<CampaignResult>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT id, run_no, group_url, success, post_url, error, created_at \
        FROM campaign_results WHERE campaign_id = ?1 ORDER BY id DESC LIMIT 2000",
    )?;
    let rows = stmt.query_map([campaign_id], |r| {
        Ok(CampaignResult {
            id: r.get(0)?,
            run_no: r.get(1)?,
            group_url: r.get(2)?,
            success: r.get::<_, i64>(3)? == 1,
            post_url: r.get(4)?,
            error: r.get(5)?,
            created_at: r.get(6)?,
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn delete_campaign_run(
    app: AppHandle,
    db: State<Db>,
    campaign_id: i64,
    run_no: i64,
) -> AppResult<()> {
    let conn = db.0.lock().unwrap();
    let c = get(&conn, campaign_id)?;
    if matches!(c.status.as_str(), "running" | "paused") && run_no == c.total_runs {
        return Err(AppError::msg("Đợt này đang chạy, hãy dừng trước khi xoá"));
    }
    conn.execute(
        "DELETE FROM campaign_results WHERE campaign_id = ?1 AND run_no = ?2",
        (campaign_id, run_no),
    )?;
    drop(conn);
    notify_changed(&app);
    Ok(())
}

/// `scheduled_at` is a UTC "YYYY-MM-DD HH:MM:SS" string, or `None` to cancel.
#[tauri::command]
pub fn schedule_campaign(
    app: AppHandle,
    db: State<Db>,
    id: i64,
    scheduled_at: Option<String>,
) -> AppResult<()> {
    {
        let conn = db.0.lock().unwrap();
        let c = get(&conn, id)?;
        if matches!(c.status.as_str(), "running" | "paused") {
            return Err(AppError::msg("Chiến dịch đang chạy"));
        }
        if let Some(t) = &scheduled_at {
            let valid: bool = conn.query_row("SELECT datetime(?1) IS NOT NULL", [t], |r| r.get(0))?;
            if !valid {
                return Err(AppError::msg("Thời gian hẹn không hợp lệ"));
            }
        }
        conn.execute(
            "UPDATE campaigns SET scheduled_at = ?1, updated_at = datetime('now') WHERE id = ?2",
            (&scheduled_at, id),
        )?;
    }
    notify_changed(&app);
    Ok(())
}

fn control_of(app: &AppHandle, id: i64) -> AppResult<Arc<Control>> {
    app.state::<Runners>()
        .0
        .lock()
        .unwrap()
        .get(&id)
        .cloned()
        .ok_or_else(|| AppError::msg("Chiến dịch không chạy"))
}

fn set_status(app: &AppHandle, id: i64, status: &str) {
    let db = app.state::<Db>();
    let _ = db.0.lock().unwrap().execute(
        "UPDATE campaigns SET status = ?1, updated_at = datetime('now') WHERE id = ?2",
        (status, id),
    );
    notify_changed(app);
}

#[tauri::command]
pub fn pause_campaign(app: AppHandle, id: i64) -> AppResult<()> {
    control_of(&app, id)?.paused.store(true, Ordering::SeqCst);
    set_status(&app, id, "paused");
    Ok(())
}

#[tauri::command]
pub fn resume_campaign(app: AppHandle, id: i64) -> AppResult<()> {
    control_of(&app, id)?.paused.store(false, Ordering::SeqCst);
    set_status(&app, id, "running");
    Ok(())
}

#[tauri::command]
pub fn stop_campaign(app: AppHandle, id: i64) -> AppResult<()> {
    let c = control_of(&app, id)?;
    c.stopped.store(true, Ordering::SeqCst);
    c.paused.store(false, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub fn run_campaign(app: AppHandle, id: i64) -> AppResult<()> {
    start(&app, id)
}

struct Job {
    id: i64,
    run_no: i64,
    name: String,
    account_id: i64,
    contact: String,
    page_row_id: Option<i64>,
    fb_page_id: Option<String>,
    page_name: Option<String>,
    message: String,
    images: Vec<String>,
    groups: Vec<String>,
}

/// Validates, marks the campaign as running and spawns the background task.
pub fn start(app: &AppHandle, id: i64) -> AppResult<()> {
    let db = app.state::<Db>();
    let runners = app.state::<Runners>();
    let job = {
        let conn = db.0.lock().unwrap();
        let c = get(&conn, id)?;
        if matches!(c.status.as_str(), "running" | "paused")
            || runners.0.lock().unwrap().contains_key(&id)
        {
            return Err(AppError::msg("Chiến dịch đang chạy"));
        }
        let account_status: String = conn.query_row(
            "SELECT status FROM accounts WHERE id = ?1",
            [c.account_id],
            |r| r.get(0),
        )?;
        if account_status == "checking" {
            return Err(AppError::msg("Tài khoản đang được kiểm tra, thử lại sau"));
        }
        let (message, images): (String, String) = conn.query_row(
            "SELECT body, image_paths FROM contents WHERE id = ?1",
            [c.content_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        let fb_page_id: Option<String> = match c.page_id {
            Some(pid) => conn
                .query_row("SELECT page_id FROM account_pages WHERE id = ?1", [pid], |r| r.get(0))
                .ok(),
            None => None,
        };
        conn.execute(
            "UPDATE campaigns SET status = 'running', scheduled_at = NULL, \
             total_runs = total_runs + 1, updated_at = datetime('now') WHERE id = ?1",
            [id],
        )?;
        Job {
            id,
            run_no: c.total_runs + 1,
            name: c.name,
            account_id: c.account_id,
            contact: c.account_contact,
            page_row_id: c.page_id,
            fb_page_id,
            page_name: c.page_name,
            message,
            images: serde_json::from_str(&images).unwrap_or_default(),
            groups: c.group_urls,
        }
    };

    let control = Arc::new(Control::default());
    runners.0.lock().unwrap().insert(id, control.clone());
    notify_changed(app);

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let (status, summary) = execute(&app, &job, &control).await;
        app.state::<Runners>().0.lock().unwrap().remove(&job.id);
        set_status(&app, job.id, status);
        let _ = app
            .notification()
            .builder()
            .title(format!("Chiến dịch: {}", job.name))
            .body(&summary)
            .show();
    });
    Ok(())
}

fn jitter_ms() -> u64 {
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().subsec_nanos() as u64;
    DELAY_MIN_MS + nanos % (DELAY_MAX_MS - DELAY_MIN_MS + 1)
}

/// Sleeps in short steps so stop requests are honoured quickly.
async fn interruptible_sleep(control: &Control, ms: u64) {
    let mut left = ms;
    while left > 0 && !control.stopped.load(Ordering::SeqCst) {
        let step = left.min(500);
        sleep(Duration::from_millis(step)).await;
        left -= step;
    }
}

fn save_result(
    app: &AppHandle,
    job: &Job,
    group: &str,
    outcome: &Result<Option<String>, String>,
) {
    let (success, post_url, error) = match outcome {
        Ok(url) => (1, url.clone(), None),
        Err(e) => (0, None, Some(e.clone())),
    };
    let db = app.state::<Db>();
    let _ = db.0.lock().unwrap().execute(
        "INSERT INTO campaign_results (campaign_id, run_no, group_url, success, post_url, error) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        (job.id, job.run_no, group, success, post_url, error),
    );
    notify_changed(app);
}

/// Returns the final campaign status and a human-readable summary.
async fn execute(app: &AppHandle, job: &Job, control: &Control) -> (&'static str, String) {
    let who = Some((job.account_id, job.contact.as_str()));
    let log = |level: &str, msg: &str| logs::add(app, who, level, "campaign", msg);
    log("info", &format!("Bắt đầu chiến dịch \"{}\" (đợt {}): {} nhóm", job.name, job.run_no, job.groups.len()));

    let mut fb = match session::refresh(app, job.account_id, true, "campaign").await {
        Ok(s) => s,
        Err(e) => {
            let msg = format!("Không khởi tạo được phiên đăng nhập: {e}");
            log("error", &msg);
            return ("failed", msg.to_owned());
        }
    };
    let client = match fb_api::build_client() {
        Ok(c) => c,
        Err(e) => {
            log("error", &e.to_string());
            return ("failed", e.to_string());
        }
    };
    if let Some(fb_page_id) = &job.fb_page_id {
        let label = job.page_name.as_deref().unwrap_or(fb_page_id);
        log("info", &format!("Đang chuyển sang Fanpage \"{label}\" ({fb_page_id})..."));
        match fb_api::switch_profile(&client, &fb, fb_page_id).await {
            Ok((raw, cookies)) => {
                log("info", &format!("Response chuyển Fanpage: {raw}"));
                if let Some(row_id) = job.page_row_id {
                    let json = serde_json::to_string(&cookies).unwrap_or_default();
                    let _ = app.state::<Db>().0.lock().unwrap().execute(
                        "UPDATE account_pages SET cookies = ?1, updated_at = datetime('now') WHERE id = ?2",
                        (&json, row_id),
                    );
                }
                fb.cookies = cookies;
                fb.actor_id = Some(fb_page_id.clone());
                if let Some(new_dtsg) = fb_api::fetch_dtsg(&client, &fb).await {
                    fb.dtsg = new_dtsg;
                }
                log("success", &format!("Đã chuyển sang Fanpage \"{label}\""));
            }
            Err(e) => {
                let msg = e.to_string();
                log("error", &msg);
                return ("failed", msg);
            }
        }
    }

    let (mut ok, mut fail) = (0, 0);
    let total = job.groups.len();
    for (i, url) in job.groups.iter().enumerate() {
        while control.paused.load(Ordering::SeqCst) && !control.stopped.load(Ordering::SeqCst) {
            sleep(Duration::from_secs(1)).await;
        }
        if control.stopped.load(Ordering::SeqCst) {
            log("warning", "Chiến dịch đã bị dừng");
            break;
        }
        log("info", &format!("[{}/{}] {url}", i + 1, total));

        let outcome = match post_one(&client, &fb, job, url).await {
            Ok((post_url, raw)) => {
                ok += 1;
                log("info", &format!("Response Facebook ({url}): {raw}"));
                log("success", &format!("Thành công: {url} → {}", post_url.as_deref().unwrap_or("không có url")));
                Ok(post_url)
            }
            Err(e) => {
                fail += 1;
                let msg = e.to_string();
                log("error", &format!("Thất bại: {url} — {msg}"));
                Err(msg)
            }
        };
        save_result(app, job, url, &outcome);

        if i + 1 < total {
            interruptible_sleep(control, jitter_ms()).await;
        }
    }

    let stopped = control.stopped.load(Ordering::SeqCst);
    let summary = format!("{ok} thành công, {fail} thất bại{}", if stopped { " (đã dừng)" } else { "" });
    log(if fail == 0 { "success" } else { "warning" }, &format!("Kết thúc đợt {}: {summary}", job.run_no));
    let status = if stopped {
        "stopped"
    } else if ok == 0 && fail > 0 {
        "failed"
    } else {
        "completed"
    };
    (status, summary)
}

async fn post_one(
    client: &reqwest::Client,
    fb: &crate::automation::FbSession,
    job: &Job,
    url: &str,
) -> AppResult<(Option<String>, String)> {
    let target = fb_api::resolve_group_id(client, fb, url)
        .await?
        .ok_or_else(|| AppError::msg("Không lấy được Group ID"))?;
    let uploads = futures::future::join_all(
        job.images.iter().map(|p| fb_api::upload_photo(client, fb, p)),
    )
    .await;
    // A failed upload aborts this group instead of silently posting without the image.
    let photo_ids = uploads.into_iter().collect::<AppResult<Vec<String>>>()?;
    fb_api::post_to_group(client, fb, &target, &job.message, &photo_ids).await
}
