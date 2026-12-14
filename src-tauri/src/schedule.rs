//! Unified schedule listing & background scheduler for both posting and comment campaigns.

use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tokio::time::sleep;

use crate::{campaign, comment_campaign, db::Db, error::AppResult, logs};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduleItem {
    pub id: i64,
    /// "post" | "comment"
    pub kind: String,
    pub name: String,
    pub account_name: Option<String>,
    pub account_contact: String,
    pub page_name: Option<String>,
    pub target_summary: String,
    pub status: String,
    pub scheduled_at: String,
}

#[tauri::command]
pub fn list_schedules(db: State<Db>) -> AppResult<Vec<ScheduleItem>> {
    let conn = db.0.lock().unwrap();
    let mut items = Vec::new();

    let mut post_stmt = conn.prepare(
        "SELECT c.id, c.name, a.name, a.contact, p.name, c.group_urls, c.status, c.scheduled_at \
         FROM campaigns c \
         JOIN accounts a ON a.id = c.account_id \
         LEFT JOIN account_pages p ON p.id = c.page_id \
         WHERE c.scheduled_at IS NOT NULL",
    )?;
    for row in post_stmt.query_map([], |r| {
        let raw_groups: String = r.get(5)?;
        let count = serde_json::from_str::<Vec<String>>(&raw_groups)
            .map(|v| v.len())
            .unwrap_or(0);
        Ok(ScheduleItem {
            id: r.get(0)?,
            kind: "post".to_string(),
            name: r.get(1)?,
            account_name: r.get(2)?,
            account_contact: r.get(3)?,
            page_name: r.get(4)?,
            target_summary: format!("{count} nhóm"),
            status: r.get(6)?,
            scheduled_at: r.get(7)?,
        })
    })? {
        items.push(row?);
    }

    let mut cmt_stmt = conn.prepare(
        "SELECT c.id, c.name, a.name, a.contact, p.name, c.post_urls, c.comments_json, c.status, c.scheduled_at \
         FROM comment_campaigns c \
         JOIN accounts a ON a.id = c.account_id \
         LEFT JOIN account_pages p ON p.id = c.page_id \
         WHERE c.scheduled_at IS NOT NULL",
    )?;
    for row in cmt_stmt.query_map([], |r| {
        let raw_posts: String = r.get(5)?;
        let raw_cmts: String = r.get(6)?;
        let post_count = serde_json::from_str::<Vec<String>>(&raw_posts)
            .map(|v| v.len())
            .unwrap_or(0);
        let cmt_count = serde_json::from_str::<Vec<serde_json::Value>>(&raw_cmts)
            .map(|v| v.len())
            .unwrap_or(0);
        Ok(ScheduleItem {
            id: r.get(0)?,
            kind: "comment".to_string(),
            name: r.get(1)?,
            account_name: r.get(2)?,
            account_contact: r.get(3)?,
            page_name: r.get(4)?,
            target_summary: format!("{post_count} bài đăng · {cmt_count} comment"),
            status: r.get(7)?,
            scheduled_at: r.get(8)?,
        })
    })? {
        items.push(row?);
    }

    items.sort_by(|a, b| a.scheduled_at.cmp(&b.scheduled_at));
    Ok(items)
}

/// Checks for due posting and comment campaigns every 15 seconds and starts them.
pub fn spawn_scheduler(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            sleep(Duration::from_secs(15)).await;
            let (due_posts, due_comments): (Vec<i64>, Vec<i64>) = {
                let db = app.state::<Db>();
                let conn = db.0.lock().unwrap();
                let posts = conn
                    .prepare(
                        "SELECT id FROM campaigns WHERE scheduled_at IS NOT NULL \
                         AND scheduled_at <= datetime('now') AND status NOT IN ('running', 'paused')",
                    )
                    .and_then(|mut s| {
                        Ok(s.query_map([], |r| r.get(0))?
                            .flatten()
                            .collect::<Vec<i64>>())
                    })
                    .unwrap_or_default();
                let comments = conn
                    .prepare(
                        "SELECT id FROM comment_campaigns WHERE scheduled_at IS NOT NULL \
                         AND scheduled_at <= datetime('now') AND status NOT IN ('running', 'paused')",
                    )
                    .and_then(|mut s| {
                        Ok(s.query_map([], |r| r.get(0))?
                            .flatten()
                            .collect::<Vec<i64>>())
                    })
                    .unwrap_or_default();
                (posts, comments)
            };

            for id in due_posts {
                if let Err(e) = campaign::start(&app, id) {
                    logs::add(
                        &app,
                        None,
                        "error",
                        "campaign",
                        &format!("Chiến dịch đăng #{id} hẹn giờ không chạy được: {e}"),
                    );
                    let db = app.state::<Db>();
                    let _ = db
                        .0
                        .lock()
                        .unwrap()
                        .execute("UPDATE campaigns SET scheduled_at = NULL WHERE id = ?1", [id]);
                    campaign::notify_changed(&app);
                }
            }

            for id in due_comments {
                if let Err(e) = comment_campaign::start(&app, id) {
                    logs::add(
                        &app,
                        None,
                        "error",
                        "comment",
                        &format!("Chiến dịch comment #{id} hẹn giờ không chạy được: {e}"),
                    );
                    let db = app.state::<Db>();
                    let _ = db.0.lock().unwrap().execute(
                        "UPDATE comment_campaigns SET scheduled_at = NULL WHERE id = ?1",
                        [id],
                    );
                    comment_campaign::notify_changed(&app);
                }
            }
        }
    });
}
