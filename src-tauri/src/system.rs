//! Window geometry persistence, close-to-tray preference, and About / system info commands.

use std::{fs, path::PathBuf, sync::Mutex};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, Window};
use tauri_plugin_opener::OpenerExt;

use crate::error::{AppError, AppResult};

const DEFAULT_WIDTH: u32 = 1280;
const DEFAULT_HEIGHT: u32 = 760;
const MIN_WIDTH: u32 = 1024;
const MIN_HEIGHT: u32 = 640;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowPrefs {
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub x: Option<i32>,
    pub y: Option<i32>,
    #[serde(default)]
    pub maximized: bool,
    #[serde(default = "default_true")]
    pub minimize_to_tray: bool,
}

fn default_true() -> bool {
    true
}

impl Default for WindowPrefs {
    fn default() -> Self {
        Self {
            width: None,
            height: None,
            x: None,
            y: None,
            maximized: false,
            minimize_to_tray: true,
        }
    }
}

pub struct SystemState {
    path: PathBuf,
    prefs: Mutex<WindowPrefs>,
}

impl SystemState {
    pub fn load(app_data_dir: &std::path::Path) -> Self {
        let path = app_data_dir.join("window-state.json");
        let prefs = fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<WindowPrefs>(&s).ok())
            .unwrap_or_default();
        Self {
            path,
            prefs: Mutex::new(prefs),
        }
    }

    fn persist(&self, prefs: &WindowPrefs) {
        if let Ok(json) = serde_json::to_string_pretty(prefs) {
            let _ = fs::write(&self.path, json);
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    pub app_name: String,
    pub app_version: String,
    pub tauri_version: String,
    pub os: String,
    pub arch: String,
    pub data_dir: String,
    pub minimize_to_tray: bool,
}

pub fn restore_main_window(app: &AppHandle) {
    let Some(w) = app.get_webview_window("main") else {
        return;
    };
    let state = app.state::<SystemState>();
    let prefs = state.prefs.lock().unwrap().clone();

    if let (Some(width), Some(height)) = (prefs.width, prefs.height) {
        let clamped_w = width.max(MIN_WIDTH);
        let clamped_h = height.max(MIN_HEIGHT);
        let _ = w.set_size(PhysicalSize::new(clamped_w, clamped_h));
    }
    if let (Some(x), Some(y)) = (prefs.x, prefs.y) {
        if (-32000..=32000).contains(&x) && (-32000..=32000).contains(&y) {
            let _ = w.set_position(PhysicalPosition::new(x, y));
        }
    }
    if prefs.maximized {
        let _ = w.maximize();
    }
}

pub fn capture_window_state(app: &AppHandle, window: &Window) {
    if window.label() != "main" {
        return;
    }
    let minimized = window.is_minimized().unwrap_or(false);
    if minimized {
        return;
    }
    let maximized = window.is_maximized().unwrap_or(false);
    let state = app.state::<SystemState>();
    let mut prefs = state.prefs.lock().unwrap();
    prefs.maximized = maximized;
    if !maximized {
        if let Ok(size) = window.inner_size() {
            if size.width >= MIN_WIDTH && size.height >= MIN_HEIGHT {
                prefs.width = Some(size.width);
                prefs.height = Some(size.height);
            }
        }
        if let Ok(pos) = window.outer_position() {
            prefs.x = Some(pos.x);
            prefs.y = Some(pos.y);
        }
    }
    state.persist(&prefs);
}

pub fn should_minimize_to_tray(app: &AppHandle) -> bool {
    app.state::<SystemState>()
        .prefs
        .lock()
        .unwrap()
        .minimize_to_tray
}

#[tauri::command]
pub fn get_system_info(app: AppHandle) -> AppResult<SystemInfo> {
    let pkg = app.package_info();
    let data_dir = app
        .path()
        .app_data_dir()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let minimize_to_tray = should_minimize_to_tray(&app);

    Ok(SystemInfo {
        app_name: pkg.name.clone(),
        app_version: pkg.version.to_string(),
        tauri_version: tauri::VERSION.to_string(),
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        data_dir,
        minimize_to_tray,
    })
}

#[tauri::command]
pub fn set_minimize_to_tray(app: AppHandle, enabled: bool) -> AppResult<bool> {
    let state = app.state::<SystemState>();
    let mut prefs = state.prefs.lock().unwrap();
    prefs.minimize_to_tray = enabled;
    state.persist(&prefs);
    Ok(enabled)
}

#[tauri::command]
pub fn open_data_dir(app: AppHandle) -> AppResult<()> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::msg(e.to_string()))?;
    app.opener()
        .open_path(dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| AppError::msg(format!("Không mở được thư mục dữ liệu: {e}")))?;
    Ok(())
}

#[tauri::command]
pub fn reset_window_size(app: AppHandle) -> AppResult<()> {
    let Some(w) = app.get_webview_window("main") else {
        return Ok(());
    };
    let _ = w.unmaximize();
    let _ = w.set_size(tauri::LogicalSize::new(DEFAULT_WIDTH, DEFAULT_HEIGHT));
    let _ = w.center();
    let state = app.state::<SystemState>();
    let mut prefs = state.prefs.lock().unwrap();
    prefs.width = None;
    prefs.height = None;
    prefs.x = None;
    prefs.y = None;
    prefs.maximized = false;
    state.persist(&prefs);
    Ok(())
}
