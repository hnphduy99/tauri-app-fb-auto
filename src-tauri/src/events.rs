use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::error::AppResult;

pub const ACCOUNT_CHECK_PROGRESS: &str = "account:check-progress";
pub const ACCOUNT_UPDATED: &str = "account:updated";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckProgress {
    pub account_id: i64,
    /// "started" | "success" | "failed"
    pub stage: String,
    pub message: String,
}

pub fn emit_progress(app: &AppHandle, account_id: i64, stage: &str, message: &str) -> AppResult<()> {
    app.emit(
        ACCOUNT_CHECK_PROGRESS,
        CheckProgress {
            account_id,
            stage: stage.into(),
            message: message.into(),
        },
    )?;
    Ok(())
}

pub fn emit_account_updated(app: &AppHandle, account_id: i64) -> AppResult<()> {
    app.emit(ACCOUNT_UPDATED, account_id)?;
    Ok(())
}
