//! Aggregated statistics for the Dashboard screen.

use std::collections::HashMap;

use serde::Serialize;
use tauri::State;

use crate::{db::Db, error::AppResult};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyStat {
    /// "YYYY-MM-DD" (UTC)
    pub date: String,
    pub posts_ok: i64,
    pub posts_fail: i64,
    pub comments_ok: i64,
    pub comments_fail: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledItem {
    pub id: i64,
    pub kind: String,
    pub name: String,
    pub account_contact: String,
    pub scheduled_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentLogItem {
    pub id: i64,
    pub account_contact: Option<String>,
    pub level: String,
    pub action: String,
    pub message: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardStats {
    pub accounts_total: i64,
    pub accounts_ok: i64,
    pub accounts_failed: i64,
    pub pages_total: i64,
    pub groups_total: i64,
    pub contents_total: i64,
    pub post_campaigns_total: i64,
    pub post_campaigns_running: i64,
    pub post_campaigns_scheduled: i64,
    pub comment_campaigns_total: i64,
    pub comment_campaigns_running: i64,
    pub posts_success: i64,
    pub posts_failed: i64,
    pub posts_pending: i64,
    pub comments_success: i64,
    pub comments_failed: i64,
    pub daily: Vec<DailyStat>,
    pub upcoming_schedules: Vec<ScheduledItem>,
    pub recent_logs: Vec<RecentLogItem>,
}

fn count(conn: &rusqlite::Connection, sql: &str) -> AppResult<i64> {
    Ok(conn.query_row(sql, [], |r| r.get(0))?)
}

fn build_daily_stats(conn: &rusqlite::Connection) -> AppResult<Vec<DailyStat>> {
    // Generate the last 7 UTC dates (oldest -> newest) using SQLite date arithmetic.
    let mut dates_stmt = conn.prepare(
        "WITH RECURSIVE d(n) AS (SELECT -6 UNION ALL SELECT n + 1 FROM d WHERE n < 0) \
         SELECT date('now', n || ' days') FROM d",
    )?;
    let dates: Vec<String> = dates_stmt
        .query_map([], |r| r.get(0))?
        .collect::<Result<_, _>>()?;

    let mut map: HashMap<String, DailyStat> = dates
        .iter()
        .map(|d| {
            (
                d.clone(),
                DailyStat {
                    date: d.clone(),
                    posts_ok: 0,
                    posts_fail: 0,
                    comments_ok: 0,
                    comments_fail: 0,
                },
            )
        })
        .collect();

    let mut post_stmt = conn.prepare(
        "SELECT date(created_at), \
                SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END), \
                SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) \
         FROM campaign_results \
         WHERE created_at >= datetime('now', '-6 days', 'start of day') \
         GROUP BY date(created_at)",
    )?;
    for row in post_stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?)))? {
        let (day, ok, fail) = row?;
        if let Some(entry) = map.get_mut(&day) {
            entry.posts_ok = ok;
            entry.posts_fail = fail;
        }
    }

    let mut cmt_stmt = conn.prepare(
        "SELECT date(created_at), \
                SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END), \
                SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) \
         FROM comment_results \
         WHERE created_at >= datetime('now', '-6 days', 'start of day') \
         GROUP BY date(created_at)",
    )?;
    for row in cmt_stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?)))? {
        let (day, ok, fail) = row?;
        if let Some(entry) = map.get_mut(&day) {
            entry.comments_ok = ok;
            entry.comments_fail = fail;
        }
    }

    Ok(dates.into_iter().filter_map(|d| map.remove(&d)).collect())
}

#[tauri::command]
pub fn get_dashboard_stats(db: State<Db>) -> AppResult<DashboardStats> {
    let conn = db.0.lock().unwrap();

    let accounts_total = count(&conn, "SELECT COUNT(*) FROM accounts")?;
    let accounts_ok = count(&conn, "SELECT COUNT(*) FROM accounts WHERE status = 'ok'")?;
    let accounts_failed = count(&conn, "SELECT COUNT(*) FROM accounts WHERE status = 'failed'")?;
    let pages_total = count(&conn, "SELECT COUNT(*) FROM account_pages")?;
    let groups_total = count(&conn, "SELECT COUNT(*) FROM account_groups")?;
    let contents_total = count(&conn, "SELECT COUNT(*) FROM contents")?;

    let post_campaigns_total = count(&conn, "SELECT COUNT(*) FROM campaigns")?;
    let post_campaigns_running = count(
        &conn,
        "SELECT COUNT(*) FROM campaigns WHERE status IN ('running', 'paused')",
    )?;
    let post_campaigns_scheduled = count(
        &conn,
        "SELECT (SELECT COUNT(*) FROM campaigns WHERE scheduled_at IS NOT NULL) \
         + (SELECT COUNT(*) FROM comment_campaigns WHERE scheduled_at IS NOT NULL)",
    )?;
    let comment_campaigns_total = count(&conn, "SELECT COUNT(*) FROM comment_campaigns")?;
    let comment_campaigns_running = count(
        &conn,
        "SELECT COUNT(*) FROM comment_campaigns WHERE status IN ('running', 'paused')",
    )?;

    let posts_success = count(&conn, "SELECT COUNT(*) FROM campaign_results WHERE success = 1")?;
    let posts_failed = count(&conn, "SELECT COUNT(*) FROM campaign_results WHERE success = 0")?;
    let posts_pending = count(
        &conn,
        "SELECT COUNT(*) FROM campaign_results WHERE success = 1 AND post_url LIKE '%pending%'",
    )?;
    let comments_success = count(&conn, "SELECT COUNT(*) FROM comment_results WHERE success = 1")?;
    let comments_failed = count(&conn, "SELECT COUNT(*) FROM comment_results WHERE success = 0")?;

    let daily = build_daily_stats(&conn)?;

    let mut sched_stmt = conn.prepare(
        "SELECT id, kind, name, account_contact, scheduled_at FROM ( \
            SELECT c.id, 'post' AS kind, c.name, a.contact AS account_contact, c.scheduled_at \
            FROM campaigns c JOIN accounts a ON a.id = c.account_id \
            WHERE c.scheduled_at IS NOT NULL \
            UNION ALL \
            SELECT c.id, 'comment' AS kind, c.name, a.contact AS account_contact, c.scheduled_at \
            FROM comment_campaigns c JOIN accounts a ON a.id = c.account_id \
            WHERE c.scheduled_at IS NOT NULL \
         ) ORDER BY scheduled_at ASC LIMIT 5",
    )?;
    let upcoming_schedules = sched_stmt
        .query_map([], |r| {
            Ok(ScheduledItem {
                id: r.get(0)?,
                kind: r.get(1)?,
                name: r.get(2)?,
                account_contact: r.get(3)?,
                scheduled_at: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut log_stmt = conn.prepare(
        "SELECT id, account_contact, level, action, message, created_at \
         FROM activity_logs ORDER BY id DESC LIMIT 8",
    )?;
    let recent_logs = log_stmt
        .query_map([], |r| {
            Ok(RecentLogItem {
                id: r.get(0)?,
                account_contact: r.get(1)?,
                level: r.get(2)?,
                action: r.get(3)?,
                message: r.get(4)?,
                created_at: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(DashboardStats {
        accounts_total,
        accounts_ok,
        accounts_failed,
        pages_total,
        groups_total,
        contents_total,
        post_campaigns_total,
        post_campaigns_running,
        post_campaigns_scheduled,
        comment_campaigns_total,
        comment_campaigns_running,
        posts_success,
        posts_failed,
        posts_pending,
        comments_success,
        comments_failed,
        daily,
        upcoming_schedules,
        recent_logs,
    })
}
