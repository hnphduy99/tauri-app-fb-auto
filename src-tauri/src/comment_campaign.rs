//! Comment campaigns: CRUD, background runner (pause / resume / stop) and results.

use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;
use tokio::time::sleep;

use crate::{
    content,
    db::Db,
    error::{AppError, AppResult},
    fb_api, logs, session,
};

pub const COMMENT_CAMPAIGN_UPDATED: &str = "comment_campaign:updated";

#[derive(Default)]
pub struct CommentControl {
    paused: AtomicBool,
    stopped: AtomicBool,
}

#[derive(Default)]
pub struct CommentRunners(pub Mutex<HashMap<i64, Arc<CommentControl>>>);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommentItem {
    pub text: String,
    pub image_path: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommentCampaign {
    pub id: i64,
    pub name: String,
    pub account_id: i64,
    pub account_name: Option<String>,
    pub account_contact: String,
    pub page_id: Option<i64>,
    pub page_name: Option<String>,
    pub comments: Vec<CommentItem>,
    pub post_urls: Vec<String>,
    pub delay_comment_sec: i64,
    pub delay_post_sec: i64,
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
pub struct CommentResult {
    pub id: i64,
    pub run_no: i64,
    pub post_url: String,
    pub comment_text: String,
    pub success: bool,
    pub comment_url: Option<String>,
    pub error: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PostedPost {
    pub id: i64,
    pub post_url: String,
    pub campaign_name: String,
    pub content_title: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommentCampaignInput {
    pub name: String,
    pub account_id: i64,
    pub page_id: Option<i64>,
    pub comments: Vec<CommentItem>,
    pub post_urls: Vec<String>,
    pub delay_comment_sec: i64,
    pub delay_post_sec: i64,
}

const SELECT: &str = "SELECT c.id, c.name, c.account_id, a.name, a.contact, c.page_id, p.name, \
    c.comments_json, c.post_urls, c.delay_comment_sec, c.delay_post_sec, c.status, c.scheduled_at, c.total_runs, \
    (SELECT COUNT(*) FROM comment_results r WHERE r.campaign_id = c.id AND r.success = 1), \
    (SELECT COUNT(*) FROM comment_results r WHERE r.campaign_id = c.id), \
    c.created_at, c.updated_at \
    FROM comment_campaigns c JOIN accounts a ON a.id = c.account_id \
    LEFT JOIN account_pages p ON p.id = c.page_id";

fn from_row(r: &rusqlite::Row) -> rusqlite::Result<CommentCampaign> {
    let raw_comments: String = r.get(7)?;
    let raw_posts: String = r.get(8)?;
    Ok(CommentCampaign {
        id: r.get(0)?,
        name: r.get(1)?,
        account_id: r.get(2)?,
        account_name: r.get(3)?,
        account_contact: r.get(4)?,
        page_id: r.get(5)?,
        page_name: r.get(6)?,
        comments: serde_json::from_str(&raw_comments).unwrap_or_default(),
        post_urls: serde_json::from_str(&raw_posts).unwrap_or_default(),
        delay_comment_sec: r.get(9)?,
        delay_post_sec: r.get(10)?,
        status: r.get(11)?,
        scheduled_at: r.get(12)?,
        total_runs: r.get(13)?,
        success_count: r.get(14)?,
        attempt_count: r.get(15)?,
        created_at: r.get(16)?,
        updated_at: r.get(17)?,
    })
}

fn get(conn: &rusqlite::Connection, id: i64) -> AppResult<CommentCampaign> {
    let sql = format!("{SELECT} WHERE c.id = ?1");
    conn.query_row(&sql, [id], from_row)
        .map_err(|_| AppError::msg("Không tìm thấy chiến dịch comment"))
}

fn normalize_posts(urls: &[String]) -> AppResult<Vec<String>> {
    let mut out = Vec::new();
    for u in urls.iter().map(|u| u.trim()).filter(|u| !u.is_empty()) {
        if !u.starts_with("http") {
            return Err(AppError::msg(format!("Link bài viết không hợp lệ: {u}")));
        }
        if !out.iter().any(|x| x == u) {
            out.push(u.to_string());
        }
    }
    if out.is_empty() {
        return Err(AppError::msg("Cần ít nhất một bài đăng"));
    }
    Ok(out)
}

fn prepare_comments(app: &AppHandle, items: &[CommentItem]) -> AppResult<Vec<CommentItem>> {
    if items.is_empty() {
        return Err(AppError::msg("Cần ít nhất một nội dung comment"));
    }
    let media = content::media_dir(app)?;
    let mut out = Vec::with_capacity(items.len());
    for item in items {
        let text = item.text.trim();
        if text.is_empty() && item.image_path.is_none() {
            return Err(AppError::msg("Nội dung comment không được để trống"));
        }
        let image_path = match &item.image_path {
            Some(p) if !p.trim().is_empty() => {
                let imported = content::import_images(&media, &[p.clone()])?;
                imported.into_iter().next()
            }
            _ => None,
        };
        out.push(CommentItem {
            text: text.to_string(),
            image_path,
        });
    }
    Ok(out)
}

fn validate_basic(conn: &rusqlite::Connection, input: &CommentCampaignInput) -> AppResult<(String, Vec<String>)> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(AppError::msg("Tên chiến dịch là bắt buộc"));
    }
    let account_exists: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM accounts WHERE id = ?1)",
        [input.account_id],
        |r| r.get(0),
    )?;
    if !account_exists {
        return Err(AppError::msg("Tài khoản không tồn tại"));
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
    let posts = normalize_posts(&input.post_urls)?;
    Ok((name.to_string(), posts))
}

pub(crate) fn notify_changed(app: &AppHandle) {
    let _ = app.emit(COMMENT_CAMPAIGN_UPDATED, ());
}

#[tauri::command]
pub fn list_comment_campaigns(db: State<Db>) -> AppResult<Vec<CommentCampaign>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(&format!("{SELECT} ORDER BY c.id DESC"))?;
    let rows = stmt.query_map([], from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn list_posted_urls(db: State<Db>) -> AppResult<Vec<PostedPost>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT r.id, r.post_url, c.name, t.title, r.created_at \
         FROM campaign_results r \
         JOIN campaigns c ON c.id = r.campaign_id \
         JOIN contents t ON t.id = c.content_id \
         WHERE r.success = 1 AND r.post_url IS NOT NULL AND r.post_url != '' \
         ORDER BY r.id DESC LIMIT 3000",
    )?;
    let rows = stmt.query_map([], |r| {
        Ok(PostedPost {
            id: r.get(0)?,
            post_url: r.get(1)?,
            campaign_name: r.get(2)?,
            content_title: r.get(3)?,
            created_at: r.get(4)?,
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn create_comment_campaign(
    app: AppHandle,
    db: State<Db>,
    input: CommentCampaignInput,
) -> AppResult<CommentCampaign> {
    let comments = prepare_comments(&app, &input.comments)?;
    let campaign = {
        let conn = db.0.lock().unwrap();
        let (name, posts) = validate_basic(&conn, &input)?;
        let comments_json = serde_json::to_string(&comments).unwrap();
        let posts_json = serde_json::to_string(&posts).unwrap();
        conn.execute(
            "INSERT INTO comment_campaigns \
             (name, account_id, page_id, comments_json, post_urls, delay_comment_sec, delay_post_sec) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            (
                &name,
                input.account_id,
                input.page_id,
                &comments_json,
                &posts_json,
                input.delay_comment_sec.max(0),
                input.delay_post_sec.max(0),
            ),
        )?;
        get(&conn, conn.last_insert_rowid())?
    };
    logs::add(
        &app,
        Some((campaign.account_id, &campaign.account_contact)),
        "info",
        "comment",
        &format!("Đã tạo chiến dịch comment \"{}\"", campaign.name),
    );
    Ok(campaign)
}

#[tauri::command]
pub fn update_comment_campaign(
    app: AppHandle,
    db: State<Db>,
    id: i64,
    input: CommentCampaignInput,
) -> AppResult<CommentCampaign> {
    let old = get(&db.0.lock().unwrap(), id)?;
    if matches!(old.status.as_str(), "running" | "paused") {
        return Err(AppError::msg("Chiến dịch đang chạy, hãy dừng trước khi sửa"));
    }
    let comments = prepare_comments(&app, &input.comments)?;
    let new_images: Vec<String> = comments.iter().filter_map(|c| c.image_path.clone()).collect();
    let campaign = {
        let conn = db.0.lock().unwrap();
        let (name, posts) = validate_basic(&conn, &input)?;
        let comments_json = serde_json::to_string(&comments).unwrap();
        let posts_json = serde_json::to_string(&posts).unwrap();
        conn.execute(
            "UPDATE comment_campaigns SET name = ?1, account_id = ?2, page_id = ?3, comments_json = ?4, \
             post_urls = ?5, delay_comment_sec = ?6, delay_post_sec = ?7, \
             updated_at = datetime('now') WHERE id = ?8",
            (
                &name,
                input.account_id,
                input.page_id,
                &comments_json,
                &posts_json,
                input.delay_comment_sec.max(0),
                input.delay_post_sec.max(0),
                id,
            ),
        )?;
        get(&conn, id)?
    };
    if let Ok(media) = content::media_dir(&app) {
        let unused = old
            .comments
            .into_iter()
            .filter_map(|c| c.image_path)
            .filter(|p| !new_images.contains(p));
        content::remove_files(&media, unused);
    }
    logs::add(
        &app,
        Some((campaign.account_id, &campaign.account_contact)),
        "info",
        "comment",
        &format!("Đã cập nhật chiến dịch comment \"{}\"", campaign.name),
    );
    Ok(campaign)
}

#[tauri::command]
pub fn delete_comment_campaign(app: AppHandle, db: State<Db>, id: i64) -> AppResult<()> {
    let c = {
        let conn = db.0.lock().unwrap();
        let c = get(&conn, id)?;
        if matches!(c.status.as_str(), "running" | "paused") {
            return Err(AppError::msg("Chiến dịch đang chạy, hãy dừng trước khi xoá"));
        }
        conn.execute("DELETE FROM comment_campaigns WHERE id = ?1", [id])?;
        c
    };
    if let Ok(media) = content::media_dir(&app) {
        content::remove_files(&media, c.comments.into_iter().filter_map(|item| item.image_path));
    }
    logs::add(
        &app,
        Some((c.account_id, &c.account_contact)),
        "info",
        "comment",
        &format!("Đã xoá chiến dịch comment \"{}\"", c.name),
    );
    Ok(())
}

#[tauri::command]
pub fn list_comment_results(db: State<Db>, campaign_id: i64) -> AppResult<Vec<CommentResult>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT id, run_no, post_url, comment_text, success, comment_url, error, created_at \
         FROM comment_results WHERE campaign_id = ?1 ORDER BY id DESC LIMIT 2000",
    )?;
    let rows = stmt.query_map([campaign_id], |r| {
        Ok(CommentResult {
            id: r.get(0)?,
            run_no: r.get(1)?,
            post_url: r.get(2)?,
            comment_text: r.get(3)?,
            success: r.get::<_, i64>(4)? == 1,
            comment_url: r.get(5)?,
            error: r.get(6)?,
            created_at: r.get(7)?,
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn delete_comment_campaign_run(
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
        "DELETE FROM comment_results WHERE campaign_id = ?1 AND run_no = ?2",
        (campaign_id, run_no),
    )?;
    drop(conn);
    notify_changed(&app);
    Ok(())
}

fn control_of(app: &AppHandle, id: i64) -> AppResult<Arc<CommentControl>> {
    app.state::<CommentRunners>()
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
        "UPDATE comment_campaigns SET status = ?1, updated_at = datetime('now') WHERE id = ?2",
        (status, id),
    );
    notify_changed(app);
}

#[tauri::command]
pub fn pause_comment_campaign(app: AppHandle, id: i64) -> AppResult<()> {
    control_of(&app, id)?.paused.store(true, Ordering::SeqCst);
    set_status(&app, id, "paused");
    Ok(())
}

#[tauri::command]
pub fn resume_comment_campaign(app: AppHandle, id: i64) -> AppResult<()> {
    control_of(&app, id)?.paused.store(false, Ordering::SeqCst);
    set_status(&app, id, "running");
    Ok(())
}

#[tauri::command]
pub fn stop_comment_campaign(app: AppHandle, id: i64) -> AppResult<()> {
    let c = control_of(&app, id)?;
    c.stopped.store(true, Ordering::SeqCst);
    c.paused.store(false, Ordering::SeqCst);
    Ok(())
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
    comments: Vec<CommentItem>,
    posts: Vec<String>,
    delay_comment_ms: u64,
    delay_post_ms: u64,
}

/// `scheduled_at` is a UTC "YYYY-MM-DD HH:MM:SS" string, or `None` to cancel.
#[tauri::command]
pub fn schedule_comment_campaign(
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
            "UPDATE comment_campaigns SET scheduled_at = ?1, updated_at = datetime('now') WHERE id = ?2",
            (&scheduled_at, id),
        )?;
    }
    notify_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn run_comment_campaign(app: AppHandle, id: i64) -> AppResult<()> {
    start(&app, id)
}

pub fn start(app: &AppHandle, id: i64) -> AppResult<()> {
    let db = app.state::<Db>();
    let runners = app.state::<CommentRunners>();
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
        let fb_page_id: Option<String> = match c.page_id {
            Some(pid) => conn
                .query_row("SELECT page_id FROM account_pages WHERE id = ?1", [pid], |r| r.get(0))
                .ok(),
            None => None,
        };
        conn.execute(
            "UPDATE comment_campaigns SET status = 'running', scheduled_at = NULL, \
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
            comments: c.comments,
            posts: c.post_urls,
            delay_comment_ms: (c.delay_comment_sec.max(0) as u64) * 1000,
            delay_post_ms: (c.delay_post_sec.max(0) as u64) * 1000,
        }
    };

    let control = Arc::new(CommentControl::default());
    runners.0.lock().unwrap().insert(id, control.clone());
    notify_changed(app);

    let app_cloned = app.clone();
    tauri::async_runtime::spawn(async move {
        let (status, summary) = execute(&app_cloned, &job, &control).await;
        app_cloned.state::<CommentRunners>().0.lock().unwrap().remove(&job.id);
        set_status(&app_cloned, job.id, status);
        let _ = app_cloned
            .notification()
            .builder()
            .title(format!("Chiến dịch comment: {}", job.name))
            .body(&summary)
            .show();
    });
    Ok(())
}

async fn interruptible_sleep(control: &CommentControl, ms: u64) {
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
    post_url: &str,
    comment_text: &str,
    outcome: &Result<Option<String>, String>,
) {
    let (success, comment_url, error) = match outcome {
        Ok(url) => (1, url.clone(), None),
        Err(e) => (0, None, Some(e.clone())),
    };
    let db = app.state::<Db>();
    let _ = db.0.lock().unwrap().execute(
        "INSERT INTO comment_results \
        (campaign_id, run_no, post_url, comment_text, success, comment_url, error) \
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        (job.id, job.run_no, post_url, comment_text, success, comment_url, error),
    );
    notify_changed(app);
}

async fn execute(app: &AppHandle, job: &Job, control: &CommentControl) -> (&'static str, String) {
    let who = Some((job.account_id, job.contact.as_str()));
    let log = |level: &str, msg: &str| logs::add(app, who, level, "comment", msg);
    log(
        "info",
        &format!(
            "Bắt đầu chiến dịch comment \"{}\" (đợt {}): {} bài, {} mẫu comment",
            job.name,
            job.run_no,
            job.posts.len(),
            job.comments.len()
        ),
    );

    let mut fb = match session::refresh(app, job.account_id, true, "comment").await {
        Ok(s) => s,
        Err(e) => {
            let msg = format!("Không khởi tạo được phiên đăng nhập: {e}");
            log("error", &msg);
            return ("failed", msg);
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
    let total_posts = job.posts.len();

    'outer: for (pi, post_url) in job.posts.iter().enumerate() {
        while control.paused.load(Ordering::SeqCst) && !control.stopped.load(Ordering::SeqCst) {
            sleep(Duration::from_secs(1)).await;
        }
        if control.stopped.load(Ordering::SeqCst) {
            log("warning", "Chiến dịch comment đã bị dừng");
            break;
        }
        log("info", &format!("[Bài {}/{}] {post_url}", pi + 1, total_posts));

        let parsed_post = match fb_api::resolve_post_target(&client, &fb, post_url).await {
            Ok(p) => {
                log("info", &format!("Post ID: {}{}", p.post_id, p.group_id.as_ref().map(|g| format!(" | Group ID: {g}")).unwrap_or_default()));
                p
            }
            Err(e) => {
                fail += 1;
                let msg = e.to_string();
                log("error", &format!("Thất bại {post_url}: {msg}"));
                save_result(app, job, post_url, "", &Err(msg));
                if pi + 1 < total_posts && job.delay_post_ms > 0 {
                    interruptible_sleep(control, job.delay_post_ms).await;
                }
                continue;
            }
        };

        for (ci, item) in job.comments.iter().enumerate() {
            while control.paused.load(Ordering::SeqCst) && !control.stopped.load(Ordering::SeqCst) {
                sleep(Duration::from_secs(1)).await;
            }
            if control.stopped.load(Ordering::SeqCst) {
                log("warning", "Chiến dịch comment đã bị dừng");
                break 'outer;
            }

            let outcome = match comment_one(&client, &fb, &parsed_post, item).await {
                Ok((comment_id, raw)) => {
                    ok += 1;
                    log("info", &format!("Response Facebook (Comment #{}): {raw}", ci + 1));
                    let suffix = comment_id.as_deref().map(|id| format!(" — ID: {id}")).unwrap_or_default();
                    log("success", &format!("Comment #{} thành công trên {post_url}{suffix}", ci + 1));
                    Ok(None)
                }
                Err(e) => {
                    fail += 1;
                    let msg = e.to_string();
                    log("error", &format!("Comment #{} lỗi trên {post_url}: {msg}", ci + 1));
                    Err(msg)
                }
            };
            save_result(app, job, post_url, &item.text, &outcome);

            if ci + 1 < job.comments.len() && job.delay_comment_ms > 0 {
                interruptible_sleep(control, job.delay_comment_ms).await;
            }
        }

        if pi + 1 < total_posts && job.delay_post_ms > 0 {
            interruptible_sleep(control, job.delay_post_ms).await;
        }
    }

    let stopped = control.stopped.load(Ordering::SeqCst);
    let summary = format!(
        "{ok} thành công, {fail} thất bại{}",
        if stopped { " (đã dừng)" } else { "" }
    );
    log(
        if fail == 0 { "success" } else { "warning" },
        &format!("Kết thúc đợt {}: {summary}", job.run_no),
    );
    let status = if stopped {
        "stopped"
    } else if ok == 0 && fail > 0 {
        "failed"
    } else {
        "completed"
    };
    (status, summary)
}

async fn comment_one(
    client: &reqwest::Client,
    fb: &crate::automation::FbSession,
    post: &fb_api::ParsedPostUrl,
    item: &CommentItem,
) -> AppResult<(Option<String>, String)> {
    let photo_id = match &item.image_path {
        Some(path) => Some(fb_api::upload_photo(client, fb, path).await?),
        None => None,
    };
    fb_api::comment_on_post(client, fb, post, &item.text, photo_id.as_deref()).await
}
