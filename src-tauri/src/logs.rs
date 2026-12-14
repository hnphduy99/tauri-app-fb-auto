use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::{db::Db, error::AppResult};

pub const LOG_ADDED: &str = "log:added";
const MAX_LOGS: i64 = 5000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLog {
    pub id: i64,
    pub account_id: Option<i64>,
    pub account_contact: Option<String>,
    /// "info" | "success" | "warning" | "error"
    pub level: String,
    pub action: String,
    pub message: String,
    pub created_at: String,
}

/// Best-effort: logging must never break the automation itself.
pub fn add(
    app: &AppHandle,
    account: Option<(i64, &str)>,
    level: &str,
    action: &str,
    message: &str,
) {
    let db = app.state::<Db>();
    {
        let conn = db.0.lock().unwrap();
        let _ = conn.execute(
            "INSERT INTO activity_logs (account_id, account_contact, level, action, message) \
            VALUES (?1, ?2, ?3, ?4, ?5)",
            (account.map(|a| a.0), account.map(|a| a.1), level, action, message),
        );
        // Retention: keep only the newest MAX_LOGS rows.
        let _ = conn.execute(
            "DELETE FROM activity_logs WHERE id <= (SELECT MAX(id) FROM activity_logs) - ?1",
            [MAX_LOGS],
        );
    }
    let _ = app.emit(LOG_ADDED, ());
}

#[tauri::command]
pub fn list_logs(
    db: State<Db>,
    level: Option<String>,
    account_id: Option<i64>,
    limit: Option<i64>,
) -> AppResult<Vec<ActivityLog>> {
    let conn = db.0.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT id, account_id, account_contact, level, action, message, created_at \
        FROM activity_logs \
        WHERE (?1 IS NULL OR level = ?1) AND (?2 IS NULL OR account_id = ?2) \
        ORDER BY id ASC LIMIT ?3",
    )?;
    let rows = stmt.query_map((level, account_id, limit.unwrap_or(500).clamp(1, 5000)), |r| {
        Ok(ActivityLog {
            id: r.get(0)?,
            account_id: r.get(1)?,
            account_contact: r.get(2)?,
            level: r.get(3)?,
            action: r.get(4)?,
            message: r.get(5)?,
            created_at: r.get(6)?,
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[tauri::command]
pub fn clear_logs(app: AppHandle, db: State<Db>) -> AppResult<()> {
    db.0.lock().unwrap().execute("DELETE FROM activity_logs", [])?;
    app.emit(LOG_ADDED, ())?;
    Ok(())
}
