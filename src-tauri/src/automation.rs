//! Facebook login + session check, driven by a real Chrome via chromiumoxide.
//!
//! Flow (mirrors `electron/fb-shared.ts::getFbSession`, plus the login step):
//! 1. launch Chrome (headed, so the user can solve 2FA / checkpoints)
//! 2. restore saved cookies, open facebook.com
//! 3. if not logged in (no `c_user` cookie) → fill the login form and wait
//! 4. read `uid`, `fb_dtsg` and the display name, then persist cookies

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex, OnceLock,
    },
    time::Duration,
};

use chromiumoxide::{
    browser::{Browser, BrowserConfig},
    cdp::browser_protocol::network::CookieParam,
    Page,
};
use futures::StreamExt;
use regex::Regex;
use serde::{Deserialize, Serialize};
use tokio::{
    sync::oneshot,
    time::{sleep, Instant},
};

use crate::error::{AppError, AppResult};

pub const FACEBOOK_URL: &str = "https://www.facebook.com";

/// Fallback UA used only before Chrome is launched for the first time.
#[cfg(target_os = "macos")]
const DEFAULT_USER_AGENT: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
#[cfg(target_os = "linux")]
const DEFAULT_USER_AGENT: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
#[cfg(all(not(target_os = "macos"), not(target_os = "linux")))]
const DEFAULT_USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

static DETECTED_USER_AGENT: OnceLock<String> = OnceLock::new();

/// Returns the host Chrome's User-Agent (detected on first browser launch),
/// falling back to an OS-appropriate default before Chrome has run.
pub fn user_agent() -> &'static str {
    DETECTED_USER_AGENT
        .get()
        .map(String::as_str)
        .unwrap_or(DEFAULT_USER_AGENT)
}

async fn sync_user_agent(browser: &Browser) {
    if DETECTED_USER_AGENT.get().is_some() {
        return;
    }
    if let Ok(version) = browser.version().await {
        let ua = version.user_agent.trim();
        if !ua.is_empty() {
            let normalized = ua.replace("HeadlessChrome/", "Chrome/");
            let _ = DETECTED_USER_AGENT.set(normalized);
        }
    }
}
const LOGIN_TIMEOUT: Duration = Duration::from_secs(180);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredCookie {
    pub name: String,
    pub value: String,
    pub domain: String,
    pub path: String,
    pub secure: bool,
    pub http_only: bool,
}

#[derive(Debug)]
pub struct FbSession {
    pub uid: String,
    pub dtsg: String,
    pub name: Option<String>,
    pub cookies: Vec<StoredCookie>,
    /// When posting as a Fanpage, this holds the Page's profile ID (`av` / `actor_id`).
    pub actor_id: Option<String>,
}

impl FbSession {
    pub fn acting_id(&self) -> &str {
        self.actor_id.as_deref().unwrap_or(&self.uid)
    }
    pub fn cookie_header(&self) -> String {
        self.cookies
            .iter()
            .map(|c| format!("{}={}", c.name, c.value))
            .collect::<Vec<_>>()
            .join("; ")
    }
}

pub struct CheckRequest<'a> {
    pub contact: &'a str,
    pub password: &'a str,
    pub saved_cookies: Option<&'a str>,
    pub profile_dir: PathBuf,
    /// Headless is only safe when the saved session is expected to still be valid.
    pub headless: bool,
}

fn chrome_path() -> Option<PathBuf> {
    [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
    ]
    .into_iter()
    .map(PathBuf::from)
    .find(|p| p.exists())
}

fn launch_config(profile_dir: &Path, headless: bool) -> AppResult<BrowserConfig> {
    let mut cfg = BrowserConfig::builder()
        .disable_default_args()
        .window_size(540, 768)
        .viewport(None)
        .user_data_dir(profile_dir)
        .args([
            "--disable-blink-features=AutomationControlled",
            "--no-first-run",
            "--disable-notifications",
            "--no-default-browser-check",
            "--password-store=basic",
            "--no-startup-window",
            "--use-mock-keychain",
        ]);
    if let Some(ua) = DETECTED_USER_AGENT.get() {
        cfg = cfg.arg(format!("--user-agent={ua}"));
    }
    if !headless {
        cfg = cfg.with_head();
    }
    if let Some(p) = chrome_path() {
        cfg = cfg.chrome_executable(p);
    }
    cfg.build().map_err(AppError::msg)
}

/// Saved cookies (JSON) → CDP params. Unparseable input yields no cookies.
fn cookie_params(json: &str) -> Vec<CookieParam> {
    let Ok(saved) = serde_json::from_str::<Vec<StoredCookie>>(json) else {
        return Vec::new();
    };
    saved
        .into_iter()
        .filter_map(|c| {
            CookieParam::builder()
                // An explicit url is required: the page is still about:blank when set.
                .url(FACEBOOK_URL)
                .name(c.name)
                .value(c.value)
                .domain(c.domain)
                .path(c.path)
                .secure(c.secure)
                .http_only(c.http_only)
                .build()
                .ok()
        })
        .collect()
}

/// A browser window opened by [`open_url`] and still alive.
struct OpenWindow {
    id: u64,
    close_tx: oneshot::Sender<()>,
    closed_rx: oneshot::Receiver<()>,
}

static OPEN_WINDOWS: Mutex<Option<HashMap<PathBuf, OpenWindow>>> = Mutex::new(None);
static NEXT_WINDOW_ID: AtomicU64 = AtomicU64::new(1);
/// Serialises opens so a double click can't launch two Chromes on one profile.
static OPEN_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// Opens each url in a headless Chrome logged in with the saved cookies and reports
/// the final url after redirects (`on_result(index, final_url_or_error)`), reusing
/// one browser for the whole batch. Mirrors `checkPendingStatus` in `electron/post.ts`.
pub async fn resolve_urls(
    profile_dir: PathBuf,
    saved_cookies: Option<&str>,
    urls: &[String],
    mut on_result: impl FnMut(usize, AppResult<String>),
) -> AppResult<()> {
    let cfg = launch_config(&profile_dir, true)?;
    let (mut browser, mut handler) = Browser::launch(cfg)
        .await
        .map_err(|e| AppError::msg(format!("Không mở được Chrome: {e}")))?;
    let handler_task = tokio::spawn(async move { while handler.next().await.is_some() {} });

    let setup: AppResult<()> = async {
        if let Some(json) = saved_cookies {
            let params = cookie_params(json);
            if !params.is_empty() {
                browser.set_cookies(params).await.map_err(cdp)?;
            }
        }
        Ok(())
    }
    .await;

    if setup.is_ok() {
        for (i, url) in urls.iter().enumerate() {
            let result = async {
                let page = tokio::time::timeout(Duration::from_secs(25), browser.new_page(url.as_str()))
                    .await
                    .map_err(|_| AppError::msg("Quá thời gian tải trang"))?
                    .map_err(cdp)?;
                let final_url = page.url().await.map_err(cdp)?.unwrap_or_else(|| url.clone());
                let _ = page.close().await;
                Ok::<_, AppError>(final_url)
            }
            .await;
            on_result(i, result);
            sleep(Duration::from_millis(400)).await;
        }
    }

    let _ = browser.close().await;
    let _ = browser.wait().await;
    handler_task.abort();
    setup
}

/// Opens `url` in a visible Chrome that is already logged in as the account
/// (saved cookies injected) and leaves it open for the user. A window opened
/// earlier for the same profile is closed first.
pub async fn open_url(
    profile_dir: PathBuf,
    saved_cookies: Option<&str>,
    url: &str,
) -> AppResult<()> {
    let _serial = OPEN_LOCK.lock().await;

    let previous = OPEN_WINDOWS
        .lock()
        .unwrap()
        .get_or_insert_with(HashMap::new)
        .remove(&profile_dir);
    if let Some(old) = previous {
        let _ = old.close_tx.send(());
        // Wait until the old Chrome is gone so the profile lock is released.
        let _ = tokio::time::timeout(Duration::from_secs(10), old.closed_rx).await;
    }

    let cfg = launch_config(&profile_dir, false)?;
    let (mut browser, mut handler) = Browser::launch(cfg)
        .await
        .map_err(|e| AppError::msg(format!("Không mở được Chrome: {e}")))?;
    let mut handler_task = tokio::spawn(async move { while handler.next().await.is_some() {} });

    let setup = async {
        sync_user_agent(&browser).await;
        if let Some(json) = saved_cookies {
            let params = cookie_params(json);
            if !params.is_empty() {
                browser.set_cookies(params).await.map_err(cdp)?;
            }
        }
        browser.new_page(url).await.map_err(cdp)?;
        Ok::<_, AppError>(())
    }
    .await;
    if let Err(e) = setup {
        let _ = browser.close().await;
        handler_task.abort();
        return Err(e);
    }

    let id = NEXT_WINDOW_ID.fetch_add(1, Ordering::SeqCst);
    let (close_tx, close_rx) = oneshot::channel::<()>();
    let (closed_tx, closed_rx) = oneshot::channel::<()>();
    OPEN_WINDOWS
        .lock()
        .unwrap()
        .get_or_insert_with(HashMap::new)
        .insert(profile_dir.clone(), OpenWindow { id, close_tx, closed_rx });

    tokio::spawn(async move {
        // Ends when the user closes Chrome, or when a newer window replaces this one.
        match futures::future::select(&mut handler_task, close_rx).await {
            futures::future::Either::Right(_) => {
                let _ = browser.close().await;
                let _ = browser.wait().await;
            }
            futures::future::Either::Left(_) => {}
        }
        handler_task.abort();
        drop(browser);
        if let Some(map) = OPEN_WINDOWS.lock().unwrap().as_mut() {
            if map.get(&profile_dir).is_some_and(|w| w.id == id) {
                map.remove(&profile_dir);
            }
        }
        let _ = closed_tx.send(());
    });
    Ok(())
}

/// `progress` is called with human-readable step messages.
pub async fn check_account(
    req: CheckRequest<'_>,
    progress: impl Fn(&str),
) -> AppResult<FbSession> {
    let cfg = launch_config(&req.profile_dir, req.headless)?;

    progress("Đang mở trình duyệt...");
    let (mut browser, mut handler) = Browser::launch(cfg)
        .await
        .map_err(|e| AppError::msg(format!("Không mở được Chrome: {e}")))?;
    let handler_task = tokio::spawn(async move { while handler.next().await.is_some() {} });
    sync_user_agent(&browser).await;

    let result = run(&browser, &req, &progress).await;

    let _ = browser.close().await;
    let _ = browser.wait().await;
    handler_task.abort();
    result
}

async fn run(
    browser: &Browser,
    req: &CheckRequest<'_>,
    progress: &impl Fn(&str),
) -> AppResult<FbSession> {
    let page = browser.new_page("about:blank").await.map_err(cdp)?;
    if req.headless {
        let _ = page.set_user_agent(user_agent()).await;
    }

    if let Some(json) = req.saved_cookies {
        let params = cookie_params(json);
        if !params.is_empty() {
            browser.set_cookies(params).await.map_err(cdp)?;
            progress("Đã nạp cookie đã lưu");
        }
    }

    progress("Đang mở facebook.com...");
    page.goto(FACEBOOK_URL).await.map_err(cdp)?;
    sleep(Duration::from_secs(3)).await;

    if session_valid(&page).await? {
        progress("Cookie còn hạn, dùng lại phiên đăng nhập");
    } else {
        // Expired cookies can leave a stale `c_user` behind while Facebook shows
        // the login page, so wipe everything and log in from scratch.
        progress("Chưa đăng nhập hoặc cookie hết hạn, đăng nhập lại...");
        browser.clear_cookies().await.map_err(cdp)?;
        page.goto(FACEBOOK_URL).await.map_err(cdp)?;
        sleep(Duration::from_secs(3)).await;
        login(&page, req, progress).await?;
        page.goto(FACEBOOK_URL).await.map_err(cdp)?;
        sleep(Duration::from_secs(3)).await;
    }

    progress("Đang lấy thông tin phiên...");
    let uid = find_uid(&page)
        .await?
        .ok_or_else(|| AppError::msg("Không lấy được uid, đăng nhập thất bại"))?;
    let html = page.content().await.map_err(cdp)?;
    let dtsg = extract_dtsg(&page, &html)
        .await
        .ok_or_else(|| AppError::msg("Không lấy được fb_dtsg, đăng nhập có thể chưa hoàn tất"))?;
    let name = extract_name(&html);

    let cookies = page
        .get_cookies()
        .await
        .map_err(cdp)?
        .into_iter()
        .map(|c| StoredCookie {
            name: c.name,
            value: c.value,
            domain: c.domain,
            path: c.path,
            secure: c.secure,
            http_only: c.http_only,
        })
        .collect();

    Ok(FbSession { uid, dtsg, name, cookies, actor_id: None })
}

async fn login(page: &Page, req: &CheckRequest<'_>, progress: &impl Fn(&str)) -> AppResult<()> {
    progress("Đang đăng nhập...");
    let email = page
        .find_element("input[name='email']")
        .await
        .map_err(|_| AppError::msg("Không tìm thấy form đăng nhập"))?;
    email.click().await.map_err(cdp)?.type_str(req.contact).await.map_err(cdp)?;
    let pass = page.find_element("input[name='pass']").await.map_err(cdp)?;
    pass.click().await.map_err(cdp)?.type_str(req.password).await.map_err(cdp)?;
    pass.press_key("Enter").await.map_err(cdp)?;

    let deadline = Instant::now() + LOGIN_TIMEOUT;
    let mut warned = false;
    while Instant::now() < deadline {
        sleep(Duration::from_secs(2)).await;
        if find_uid(page).await?.is_some() {
            return Ok(());
        }
        let url = page.url().await.map_err(cdp)?.unwrap_or_default();
        if !warned && (url.contains("checkpoint") || url.contains("two_step")) {
            warned = true;
            progress("Cần xác minh thủ công trên cửa sổ trình duyệt...");
        }
    }
    Err(AppError::msg("Đăng nhập thất bại hoặc quá thời gian chờ xác minh"))
}

/// Logged in = `c_user` cookie present, no login form on the page, and a
/// `fb_dtsg` token available (same signal `fb-shared.ts` relies on).
async fn session_valid(page: &Page) -> AppResult<bool> {
    if find_uid(page).await?.is_none() {
        return Ok(false);
    }
    let url = page.url().await.map_err(cdp)?.unwrap_or_default();
    if url.contains("/login") || url.contains("checkpoint") {
        return Ok(false);
    }
    if page.find_element("input[name='pass']").await.is_ok() {
        return Ok(false);
    }
    let html = page.content().await.map_err(cdp)?;
    Ok(extract_dtsg(page, &html).await.is_some())
}

async fn find_uid(page: &Page) -> AppResult<Option<String>> {
    let cookies = page.get_cookies().await.map_err(cdp)?;
    Ok(cookies
        .into_iter()
        .find(|c| c.name == "c_user" && !c.value.is_empty())
        .map(|c| c.value))
}

async fn extract_dtsg(page: &Page, html: &str) -> Option<String> {
    let re = Regex::new(r#""DTSGInitialData"[^}]*"token":"([^"]+)""#).ok()?;
    if let Some(c) = re.captures(html) {
        return Some(c[1].to_string());
    }
    let js = r#"(() => { try { return window.require("DTSGInitialData").token || null } catch (e) { return null } })()"#;
    page.evaluate(js).await.ok()?.into_value::<Option<String>>().ok()?
}

fn extract_name(html: &str) -> Option<String> {
    let tail = &html[html.find("\"CurrentUserInitialData\"")?..];
    let re = Regex::new(r#""NAME":"((?:[^"\\]|\\.)*)""#).ok()?;
    let raw = re.captures(tail)?.get(1)?.as_str();
    let decoded: String = serde_json::from_str(&format!("\"{raw}\"")).ok()?;
    (!decoded.is_empty()).then_some(decoded)
}

fn cdp(e: impl std::fmt::Display) -> AppError {
    AppError::msg(format!("Lỗi trình duyệt: {e}"))
}

pub fn profile_dir(app_data: &Path, account_id: i64) -> PathBuf {
    app_data.join("profiles").join(account_id.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_name_with_unicode_escape() {
        let html = r#"..."CurrentUserInitialData",[],{"USER_ID":"1","NAME":"Nguy\u1ec5n V\u0103n A","SHORT_NAME":"A"}"#;
        assert_eq!(extract_name(html).as_deref(), Some("Nguyễn Văn A"));
    }

    #[test]
    fn no_name_when_missing() {
        assert_eq!(extract_name("<html></html>"), None);
    }
}
