use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Result,
};

pub const EVENT_CHECK_UPDATE: &str = "system:check-update";
pub const EVENT_OPEN_ABOUT: &str = "system:open-about";

pub fn show_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

pub fn toggle_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let visible = w.is_visible().unwrap_or(false);
        let minimized = w.is_minimized().unwrap_or(false);
        if visible && !minimized {
            let _ = w.hide();
        } else {
            show_main_window(app);
        }
    }
}

pub fn setup(app: &AppHandle) -> Result<()> {
    let toggle = MenuItem::with_id(app, "toggle", "Mở / Ẩn cửa sổ", true, None::<&str>)?;
    let check_update =
        MenuItem::with_id(app, "check_update", "Kiểm tra cập nhật", true, None::<&str>)?;
    let about = MenuItem::with_id(app, "about", "Thông tin ứng dụng", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Thoát hẳn", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&toggle, &check_update, &about, &sep, &quit])?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("AutoPost FB — Đang chạy nền")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "toggle" => toggle_main_window(app),
            "check_update" => {
                show_main_window(app);
                let _ = app.emit(EVENT_CHECK_UPDATE, ());
            }
            "about" => {
                show_main_window(app);
                let _ = app.emit(EVENT_OPEN_ABOUT, ());
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}
