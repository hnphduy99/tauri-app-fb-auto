#![recursion_limit = "512"]

mod automation;
mod campaign;
mod commands;
mod comment_campaign;
mod content;
mod dashboard;
mod db;
mod error;
mod fb_api;
mod groups;
mod events;
mod logs;
mod models;
mod pages;
mod posts;
mod schedule;
mod session;
mod system;
mod tray;

use tauri::{Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_main_window(app);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            app.manage(db::Db::open(&dir)?);
            app.manage(system::SystemState::load(&dir));
            app.manage(campaign::Runners::default());
            app.manage(comment_campaign::CommentRunners::default());
            app.manage(posts::PostChecks::default());
            system::restore_main_window(app.handle());
            schedule::spawn_scheduler(app.handle().clone());
            tray::setup(app.handle())?;
            Ok(())
        })
        // Persist window geometry and optionally hide to tray on close so automation keeps running.
        .on_window_event(|window, event| match event {
            WindowEvent::Resized(_) | WindowEvent::Moved(_) => {
                system::capture_window_state(window.app_handle(), window);
            }
            WindowEvent::CloseRequested { api, .. } => {
                system::capture_window_state(window.app_handle(), window);
                if window.label() == "main" && system::should_minimize_to_tray(window.app_handle()) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_accounts,
            commands::create_account,
            commands::update_account,
            commands::delete_account,
            commands::check_account,
            commands::open_url_as_account,
            dashboard::get_dashboard_stats,
            content::list_contents,
            content::create_content,
            content::update_content,
            content::delete_content,
            campaign::list_campaigns,
            campaign::create_campaign,
            campaign::update_campaign,
            campaign::delete_campaign,
            campaign::list_campaign_results,
            campaign::delete_campaign_run,
            campaign::schedule_campaign,
            campaign::run_campaign,
            campaign::pause_campaign,
            campaign::resume_campaign,
            campaign::stop_campaign,
            comment_campaign::list_comment_campaigns,
            comment_campaign::list_posted_urls,
            comment_campaign::create_comment_campaign,
            comment_campaign::update_comment_campaign,
            comment_campaign::delete_comment_campaign,
            comment_campaign::list_comment_results,
            comment_campaign::delete_comment_campaign_run,
            comment_campaign::schedule_comment_campaign,
            comment_campaign::run_comment_campaign,
            comment_campaign::pause_comment_campaign,
            comment_campaign::resume_comment_campaign,
            comment_campaign::stop_comment_campaign,
            groups::list_account_groups,
            groups::sync_account_groups,
            groups::delete_account_group,
            groups::open_group_browser,
            pages::list_account_pages,
            pages::sync_account_pages,
            pages::switch_to_page,
            pages::open_page_browser,
            posts::list_posts,
            posts::delete_post,
            posts::check_post,
            posts::check_all_pending,
            posts::list_checking_posts,
            schedule::list_schedules,
            system::get_system_info,
            system::set_minimize_to_tray,
            system::open_data_dir,
            system::reset_window_size,
            logs::list_logs,
            logs::clear_logs,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
