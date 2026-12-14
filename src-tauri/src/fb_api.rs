//! Facebook HTTP calls for posting to groups.
//! Port of `electron/api-facebook.ts` + `uploadPhoto` from `electron/fb-shared.ts`.

use std::path::Path;

use regex::Regex;
use reqwest::{multipart, Client, RequestBuilder};
use serde_json::{json, Value};

use crate::{
    automation::{FbSession, StoredCookie, FACEBOOK_URL},
    error::{AppError, AppResult},
};

pub fn build_client() -> AppResult<Client> {
    Ok(Client::builder()
        .user_agent(crate::automation::user_agent())
        .build()?)
}

fn calc_jazoest(dtsg: &str) -> String {
    let sum: u32 = dtsg.chars().map(|c| c as u32).sum();
    format!("2{sum}")
}

fn with_session(req: RequestBuilder, session: &FbSession) -> RequestBuilder {
    req.header("cookie", session.cookie_header())
        .header("accept", "*/*")
        .header("origin", FACEBOOK_URL)
        .header("referer", FACEBOOK_URL)
        .header("priority", "u=1, i")
        .header("sec-fetch-dest", "empty")
        .header("sec-fetch-mode", "cors")
}

fn strip_prefix(text: &str) -> &str {
    text.trim_start().trim_start_matches("for (;;);").trim_start_matches("for(;;);")
}

/// Facebook XHR error format: `for (;;);{"error":1357001,...}` or GraphQL `errors` array.
fn has_fb_error(text: &str) -> bool {
    let t = text.trim_start();
    if t.starts_with("for (;;);") || t.starts_with("for(;;);") {
        let is_err = serde_json::from_str::<Value>(strip_prefix(t))
            .ok()
            .and_then(|v| v.get("error").and_then(Value::as_i64))
            .is_some_and(|e| e != 0);
        if is_err {
            return true;
        }
    }
    extract_graphql_error(text).is_some()
}

fn extract_graphql_error(text: &str) -> Option<String> {
    for line in strip_prefix(text).lines().filter(|l| !l.trim().is_empty()) {
        if let Ok(v) = serde_json::from_str::<Value>(line) {
            if let Some(errs) = v.get("errors").and_then(Value::as_array) {
                if let Some(first) = errs.first() {
                    let msg = first
                        .get("message")
                        .or_else(|| first.get("summary"))
                        .and_then(Value::as_str)
                        .unwrap_or("GraphQL error");
                    return Some(msg.to_string());
                }
            }
        }
    }
    None
}

/// Resolves the numeric group id from a numeric, share (`/share/g/..`) or slug URL.
pub async fn resolve_group_id(
    client: &Client,
    session: &FbSession,
    group_url: &str,
) -> AppResult<Option<String>> {
    let numeric = Regex::new(r"/groups/(\d+)").unwrap();
    if let Some(c) = numeric.captures(group_url) {
        return Ok(Some(c[1].to_string()));
    }

    let mut url = group_url.to_string();
    if url.to_lowercase().contains("/share/g/") {
        let resp = client.head(&url).send().await?;
        let final_url = resp.url().to_string();
        if let Some(c) = numeric.captures(&final_url) {
            return Ok(Some(c[1].to_string()));
        }
        url = final_url;
    }

    let html = client
        .get(&url)
        .header("cookie", session.cookie_header())
        .header("accept", "*/*")
        .header("sec-fetch-dest", "document")
        .header("sec-fetch-mode", "navigate")
        .header("sec-fetch-site", "none")
        .header("referer", FACEBOOK_URL)
        .send()
        .await?
        .text()
        .await?;

    for pattern in [
        r#""(?:groupID|group_id)":"?(\d+)"?"#,
        r#""pageID":"(\d+)""#,
        r#"\\"groupID\\":\\"(\d+)\\""#,
    ] {
        if let Some(c) = Regex::new(pattern).unwrap().captures(&html) {
            return Ok(Some(c[1].to_string()));
        }
    }
    Ok(None)
}

/// Uploads one image, returns its Facebook photo id.
pub async fn upload_photo(
    client: &Client,
    session: &FbSession,
    path: &str,
) -> AppResult<String> {
    let p = Path::new(path);
    let bytes = tokio::fs::read(p)
        .await
        .map_err(|e| AppError::msg(format!("Không đọc được ảnh {path}: {e}")))?;
    let name = p
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("image.jpg")
        .to_string();
    let mime = match p.extension().and_then(|e| e.to_str()).map(str::to_lowercase).as_deref() {
        Some("png") => "image/png",
        Some("webp") => "image/webp",
        Some("gif") => "image/gif",
        _ => "image/jpeg",
    };
    let upload_id = format!("jsc_c_{}", uuid::Uuid::new_v4().as_u128() % 10);
    let form = multipart::Form::new()
        .text("source", "8")
        .text("profile_id", session.acting_id().to_string())
        .text("waterfallxapp", "comet")
        .part(
            "farr",
            multipart::Part::bytes(bytes).file_name(name).mime_str(mime)?,
        )
        .text("upload_id", upload_id);

    let query = [
        ("av", session.acting_id()),
        ("__user", session.acting_id()),
        ("__a", "1"),
        ("__req", "1f"),
        ("__comet_req", "15"),
        ("fb_dtsg", session.dtsg.as_str()),
        ("jazoest", &calc_jazoest(&session.dtsg)),
        ("__crn", "comet.fbweb.CometGroupDiscussionRoute"),
    ];
    let text = with_session(
        client.post("https://upload.facebook.com/ajax/react_composer/attachments/photo/upload"),
        session,
    )
    .header("sec-fetch-site", "same-site")
    .query(&query)
    .multipart(form)
    .send()
    .await?
    .text()
    .await?;

    let json: Value = serde_json::from_str(strip_prefix(&text)).map_err(|_| {
        AppError::msg(format!("Upload ảnh trả về dữ liệu lạ: {}", truncate(&text, 200)))
    })?;
    match json.pointer("/payload/photoID") {
        Some(Value::String(s)) => Ok(s.clone()),
        Some(Value::Number(n)) => Ok(n.to_string()),
        _ => Err(AppError::msg(format!(
            "Upload ảnh thất bại: {}",
            truncate(&text, 200)
        ))),
    }
}

fn truncate(s: &str, n: usize) -> String {
    s.chars().take(n).collect()
}

/// Creates the post, returns the post url when Facebook provides one.
pub async fn post_to_group(
    client: &Client,
    session: &FbSession,
    target_id: &str,
    message: &str,
    photo_ids: &[String],
) -> AppResult<(Option<String>, String)> {
    let attachments: Vec<Value> = photo_ids.iter().map(|id| json!({ "photo": { "id": id } })).collect();
    let variables = json!({
        "input": {
            "composer_entry_point": "inline_composer",
            "composer_source_surface": "group",
            "composer_type": "group",
            "logging": { "composer_session_id": uuid::Uuid::new_v4().to_string() },
            "source": "WWW",
            "message": { "ranges": [], "text": message },
            "with_tags_ids": null,
            "inline_activities": [],
            "text_format_preset_id": "0",
            "group_flair": { "flair_id": null },
            "attachments": attachments,
            "composed_text": {
                "block_data": ["{}"],
                "block_depths": [0],
                "block_types": [0],
                "blocks": [message],
                "entities": ["[]"],
                "entity_map": "{}",
                "inline_styles": ["[]"],
            },
            "navigation_data": {
                "attribution_id_v2": "CometGroupDiscussionRoot.react,comet.group,unexpected,1785134747897,366455,2361831622,,;CometHomeRoot.react,comet.home,via_cold_start,1785134668865,673974,4748854339,304#10#230#301,",
            },
            "tracking": [null],
            "event_share_metadata": { "surface": "newsfeed" },
            "audience": { "to_id": target_id },
            "actor_id": session.acting_id(),
            "client_mutation_id": "1",
        },
        "feedLocation": "GROUP",
        "feedbackSource": 0,
        "focusCommentID": null,
        "gridMediaWidth": null,
        "groupID": null,
        "scale": 2,
        "privacySelectorRenderLocation": "COMET_STREAM",
        "checkPhotosToReelsUpsellEligibility": false,
        "referringStoryRenderLocation": null,
        "renderLocation": "group",
        "useDefaultActor": false,
        "inviteShortLinkKey": null,
        "isFeed": false,
        "isFundraiser": false,
        "isFunFactPost": false,
        "isGroup": true,
        "isEvent": false,
        "isTimeline": false,
        "isSocialLearning": false,
        "isPageNewsFeed": false,
        "isProfileReviews": false,
        "isWorkSharedDraft": false,
        "__relay_internal__pv__GeminiUFISaveToKnowledgeHubGKrelayprovider": false,
        "__relay_internal__pv__CometUFIShareActionMigrationrelayprovider": true,
        "__relay_internal__pv__GHLShouldChangeSponsoredDataFieldNamerelayprovider": true,
        "__relay_internal__pv__GHLShouldChangeAdIdFieldNamerelayprovider": true,
        "__relay_internal__pv__CometUFI_dedicated_comment_routable_dialog_gkrelayprovider": true,
        "__relay_internal__pv__CometUFICommentAutoTranslationTyperelayprovider": "AUTO_TRANSLATE",
        "__relay_internal__pv__CometUFICommentAvatarStickerAnimatedImagerelayprovider": false,
        "__relay_internal__pv__CometUFICommentActionLinksRewriteEnabledrelayprovider": false,
        "__relay_internal__pv__CometUFICommentActionLinkStableIDsrelayprovider": false,
        "__relay_internal__pv__ShowWorkplaceAgentAttributionrelayprovider": false,
        "__relay_internal__pv__IsWorkUserrelayprovider": false,
        "__relay_internal__pv__CometUFIReactionsEnableShortNamerelayprovider": false,
        "__relay_internal__pv__CometUFISingleLineUFIrelayprovider": true,
        "__relay_internal__pv__CometFeedStory_enable_reactor_facepilerelayprovider": false,
        "__relay_internal__pv__CometFeedStory_enable_social_bubblesrelayprovider": false,
        "__relay_internal__pv__CometFeedStory_enable_post_permalink_white_space_clickrelayprovider": false,
        "__relay_internal__pv__TestPilotShouldIncludeDemoAdUseCaserelayprovider": false,
        "__relay_internal__pv__FBReels_deprecate_short_form_video_context_gkrelayprovider": true,
        "__relay_internal__pv__FBReels_enable_view_dubbed_audio_type_gkrelayprovider": true,
        "__relay_internal__pv__CometFeedShareMedia_shouldPrefetchShareImagerelayprovider": false,
        "__relay_internal__pv__CometImmersivePhotoCanUserDisable3DMotionrelayprovider": false,
        "__relay_internal__pv__WorkCometIsEmployeeGKProviderrelayprovider": false,
        "__relay_internal__pv__IsMergQAPollsrelayprovider": false,
        "__relay_internal__pv__FBReelsMediaFooter_comet_enable_reels_ads_gkrelayprovider": true,
        "__relay_internal__pv__relay_provider_comet_ufi_ssr_seo_deferrelayprovider": true,
        "__relay_internal__pv__ReelsIFUCard_reelsIFULikeCountrelayprovider": false,
        "__relay_internal__pv__FBReelsIFUTileContent_reelsIFUPlayOnHoverrelayprovider": true,
        "__relay_internal__pv__GroupsCometGYSJFeedItemHeightrelayprovider": 206,
        "__relay_internal__pv__StoriesShouldEnablePhotosensitiveContentWarningrelayprovider": true,
        "__relay_internal__pv__ShouldEnableBakedInTextStoriesrelayprovider": false,
        "__relay_internal__pv__StoriesShouldIncludeFbNotesrelayprovider": false,
        "__relay_internal__pv__groups_comet_use_glvrelayprovider": false,
        "__relay_internal__pv__GHLShouldChangeSponsoredAuctionDistanceFieldNamerelayprovider": true,
        "__relay_internal__pv__GHLShouldUseSponsoredAuctionLabelFieldNameV1relayprovider": true,
        "__relay_internal__pv__GHLShouldUseSponsoredAuctionLabelFieldNameV2relayprovider": false,
    });

    let form = [
        ("av", session.acting_id().to_string()),
        ("__aaid", "0".into()),
        ("__user", session.acting_id().to_string()),
        ("__a", "1".into()),
        ("__req", "1a".into()),
        ("dpr", "2".into()),
        ("__comet_req", "15".into()),
        ("fb_dtsg", session.dtsg.clone()),
        ("jazoest", calc_jazoest(&session.dtsg)),
        ("__crn", "comet.fbweb.CometGroupDiscussionRoute".into()),
        ("fb_api_caller_class", "RelayModern".into()),
        ("fb_api_req_friendly_name", "ComposerStoryCreateMutation".into()),
        ("server_timestamps", "true".into()),
        ("variables", variables.to_string()),
        ("doc_id", "29742096768806952".into()),
    ];

    let text = with_session(client.post("https://www.facebook.com/api/graphql/"), session)
        .header("x-fb-friendly-name", "ComposerStoryCreateMutation")
        .header("x-asbd-id", "359341")
        .header("sec-ch-ua-mobile", "?0")
        .header("sec-ch-prefers-color-scheme", "dark")
        .header("sec-fetch-site", "same-origin")
        .form(&form)
        .send()
        .await?
        .text()
        .await?;

    if has_fb_error(&text) {
        return Err(AppError::msg(format!(
            "Facebook trả về lỗi: {}",
            truncate(&text, 300)
        )));
    }

    // The response is newline-delimited JSON; the story url lives in one chunk.
    let post_url = text
        .lines()
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| serde_json::from_str::<Value>(l).ok())
        .find_map(|j| {
            j.pointer("/data/story_create/story/url")
                .and_then(Value::as_str)
                .map(str::to_string)
        });
    Ok((post_url, truncate(&text, 500)))
}


pub struct ParsedPostUrl {
    pub post_id: String,
    pub group_id: Option<String>,
    pub feedback_id: String,
    pub lsd: Option<String>,
}

/// Extracts `post_id` and optional `group_id` from a Facebook post URL.
pub fn parse_post_url(url: &str) -> AppResult<(String, Option<String>)> {
    if let Some(c) = Regex::new(r"/groups/(\d+)/permalink/(\d+)").unwrap().captures(url) {
        return Ok((c[2].to_string(), Some(c[1].to_string())));
    }
    if let Some(c) = Regex::new(r"/groups/(\d+)/posts/(\d+)").unwrap().captures(url) {
        return Ok((c[2].to_string(), Some(c[1].to_string())));
    }
    for pat in [
        r"/permalink/(\d+)",
        r"/posts/(\d+)",
        r"story_fbid=(\d+)",
        r"fbid=(\d+)",
    ] {
        if let Some(c) = Regex::new(pat).unwrap().captures(url) {
            return Ok((c[1].to_string(), None));
        }
    }
    Err(AppError::msg("Không thể trích xuất Post ID từ URL"))
}

fn encode_base64(raw: &str) -> String {
    const TABLE: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut enc = String::with_capacity(raw.len().div_ceil(3) * 4);
    for chunk in raw.as_bytes().chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        enc.push(TABLE[((n >> 18) & 63) as usize] as char);
        enc.push(TABLE[((n >> 12) & 63) as usize] as char);
        enc.push(if chunk.len() > 1 { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
        enc.push(if chunk.len() > 2 { TABLE[(n & 63) as usize] as char } else { '=' });
    }
    enc
}

/// Encodes `feedback:<post_id>` in base64.
pub fn build_feedback_id(post_id: &str) -> String {
    encode_base64(&format!("feedback:{post_id}"))
}

/// Encodes `S:_I<uid>:VK:<post_id>` in base64 for `useCometFeedStoryDeleteMutation`.
pub fn build_story_id(uid: &str, post_id: &str) -> String {
    encode_base64(&format!("S:_I{uid}:VK:{post_id}"))
}

/// Extracts the post's own `feedback_id` (not a comment's `feedback_id`) from HTML.
fn extract_post_feedback_id(html: &str, post_id: &str) -> Option<String> {
    let re_id = Regex::new(r#""id":"(ZmVlZGJhY2s6[^"]+)""#).ok()?;

    // 1. Best match: the `"feedback":{"id":"ZmVlZGJhY2s6..."}` right before `"post_id":"<post_id>"`.
    let marker = format!(r#""post_id":"{post_id}""#);
    if let Some(pos) = html.find(&marker) {
        let start = pos.saturating_sub(2000);
        let window = &html[start..pos];
        if let Some(last) = re_id.captures_iter(window).last() {
            return Some(last[1].to_string());
        }
    }

    // 2. Fallback: look for `"feedback_id":"ZmVlZGJhY2s6..."` not inside a comment node.
    let re_fb_id = Regex::new(r#""feedback_id":"(ZmVlZGJhY2s6[^"]+)""#).ok()?;
    re_fb_id.captures(html).map(|c| c[1].to_string())
}

/// Resolves `feedback_id` (pfbid-based when present in HTML), `group_id` and `lsd` from the post page.
pub async fn resolve_post_target(
    client: &Client,
    session: &FbSession,
    post_url: &str,
) -> AppResult<ParsedPostUrl> {
    let (post_id, mut group_id) = parse_post_url(post_url)?;

    let html = client
        .get(post_url)
        .header("cookie", session.cookie_header())
        .header("accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
        .header("sec-fetch-dest", "document")
        .header("sec-fetch-mode", "navigate")
        .header("sec-fetch-site", "none")
        .header("referer", FACEBOOK_URL)
        .send()
        .await?
        .text()
        .await?;

    let feedback_id = extract_post_feedback_id(&html, &post_id)
        .unwrap_or_else(|| build_feedback_id(&post_id));

    if group_id.is_none() {
        group_id = Regex::new(r#""(?:groupID|group_id)":"?(\d+)"?"#)
            .ok()
            .and_then(|re| re.captures(&html))
            .map(|c| c[1].to_string());
    }

    let lsd = Regex::new(r#""LSD",\[\],\{"token":"([^"]+)""#)
        .ok()
        .and_then(|re| re.captures(&html))
        .map(|c| c[1].to_string());

    Ok(ParsedPostUrl {
        post_id,
        group_id,
        feedback_id,
        lsd,
    })
}

/// Posts a comment on a Facebook post via `useCometUFICreateCommentMutation`
/// matching the live browser GraphQL payload. Returns `(comment_id, raw_response_snippet)`.
pub async fn comment_on_post(
    client: &Client,
    session: &FbSession,
    post: &ParsedPostUrl,
    message: &str,
    photo_id: Option<&str>,
) -> AppResult<(Option<String>, String)> {
    let session_id = uuid::Uuid::new_v4().to_string();
    let idempotence_token = format!("client:{}", uuid::Uuid::new_v4());
    let mutation_id = (uuid::Uuid::new_v4().as_u128() % 100).to_string();
    let tracking_payload = json!({
        "assistant_caller": "comet_above_composer",
        "conversation_guide_session_id": session_id,
        "conversation_guide_shown": null,
    })
    .to_string();

    let attachments: Value = match photo_id {
        Some(id) => json!([{ "media": { "id": id } }]),
        None => Value::Null,
    };

    let mut variables = json!({
        "feedLocation": "POST_PERMALINK_DIALOG",
        "feedbackSource": 2,
        "input": {
            "actor_id": session.acting_id(),
            "client_mutation_id": mutation_id,
            "attachments": attachments,
            "feedback_id": post.feedback_id,
            "formatting_style": null,
            "is_self_disclosed_as_ai_generated": false,
            "message": { "ranges": [], "text": message },
            "reply_target_clicked": false,
            "attribution_id_v2": "",
            "vod_video_timestamp": null,
            "is_tracking_encrypted": true,
            "tracking": [tracking_payload],
            "feedback_source": "OBJECT",
            "idempotence_token": idempotence_token,
            "session_id": session_id,
        },
        "inviteShortLinkKey": null,
        "renderLocation": null,
        "scale": 2,
        "useDefaultActor": false,
        "focusCommentID": null,
        "translationType": "AUTO_TRANSLATE",
        "canUseNicknameOnComet": false,
        "__relay_internal__pv__groups_comet_use_glvrelayprovider": false,
        "__relay_internal__pv__CometUFICommentActionLinksRewriteEnabledrelayprovider": false,
        "__relay_internal__pv__IsWorkUserrelayprovider": false,
        "__relay_internal__pv__CometUFICommentAvatarStickerAnimatedImagerelayprovider": false,
        "__relay_internal__pv__CometUFICommentActionLinkStableIDsrelayprovider": false,
        "__relay_internal__pv__ShowWorkplaceAgentAttributionrelayprovider": false,
        "__relay_internal__pv__CometUFICommentAutoTranslationTyperelayprovider": "AUTO_TRANSLATE",
    });
    if let Some(gid) = &post.group_id {
        variables["groupID"] = json!(gid);
    }

    let mut form = vec![
        ("av", session.acting_id().to_string()),
        ("__aaid", "0".into()),
        ("__user", session.acting_id().to_string()),
        ("__a", "1".into()),
        ("__req", "3c".into()),
        ("dpr", "2".into()),
        ("__comet_req", "15".into()),
        ("fb_dtsg", session.dtsg.clone()),
        ("jazoest", calc_jazoest(&session.dtsg)),
        ("fb_api_caller_class", "RelayModern".into()),
        ("fb_api_req_friendly_name", "useCometUFICreateCommentMutation".into()),
        ("server_timestamps", "true".into()),
        ("variables", variables.to_string()),
        ("doc_id", "29789507123974772".into()),
    ];
    if let Some(lsd) = &post.lsd {
        form.push(("lsd", lsd.clone()));
    }

    let mut req = with_session(client.post("https://www.facebook.com/api/graphql/"), session)
        .header("x-fb-friendly-name", "useCometUFICreateCommentMutation")
        .header("x-asbd-id", "359341")
        .header("sec-ch-ua-mobile", "?0")
        .header("sec-ch-prefers-color-scheme", "dark")
        .header("sec-fetch-site", "same-origin");
    if let Some(lsd) = &post.lsd {
        req = req.header("x-fb-lsd", lsd);
    }

    let text = req.form(&form).send().await?.text().await?;

    let snippet = truncate(&text, 500);
    if has_fb_error(&text) {
        return Err(AppError::msg(format!("Facebook trả về lỗi: {snippet}")));
    }

    let comment_id = strip_prefix(&text)
        .lines()
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| serde_json::from_str::<Value>(l).ok())
        .find_map(|j| {
            j.pointer("/data/comment_create/feedback_comment_edge/node/id")
                .or_else(|| j.pointer("/data/comment_create/story_comment_edge/node/id"))
                .and_then(Value::as_str)
                .map(str::to_string)
        });
    Ok((comment_id, snippet))
}

/// Deletes a Facebook post via `useCometFeedStoryDeleteMutation` (from `postman.json`).
/// Returns the raw response snippet.
pub async fn delete_story(
    client: &Client,
    session: &FbSession,
    post_url: &str,
) -> AppResult<String> {
    let (post_id, group_id) = parse_post_url(post_url)?;
    let story_id = build_story_id(&session.uid, &post_id);

    let variables = json!({
        "input": {
            "story_id": story_id,
            "story_location": "PERMALINK",
            "actor_id": session.uid,
            "client_mutation_id": "4",
        },
        "groupID": Value::Null,
        "inviteShortLinkKey": Value::Null,
        "renderLocation": Value::Null,
        "scale": 2,
        "__relay_internal__pv__groups_comet_use_glvrelayprovider": false,
    });

    let form = [
        ("av", session.uid.clone()),
        ("__aaid", "0".into()),
        ("__user", session.uid.clone()),
        ("__a", "1".into()),
        ("__req", "9d".into()),
        ("dpr", "2".into()),
        ("__comet_req", "15".into()),
        ("fb_dtsg", session.dtsg.clone()),
        ("jazoest", calc_jazoest(&session.dtsg)),
        ("__crn", "comet.fbweb.CometGroupDiscussionRoute".into()),
        ("fb_api_caller_class", "RelayModern".into()),
        ("fb_api_req_friendly_name", "useCometFeedStoryDeleteMutation".into()),
        ("server_timestamps", "true".into()),
        ("variables", variables.to_string()),
        ("doc_id", "29557927263819997".into()),
    ];

    let referer = group_id
        .as_ref()
        .map(|gid| format!("{FACEBOOK_URL}/groups/{gid}"))
        .unwrap_or_else(|| post_url.to_string());

    let text = with_session(client.post("https://www.facebook.com/api/graphql/"), session)
        .header("referer", referer)
        .header("x-fb-friendly-name", "useCometFeedStoryDeleteMutation")
        .header("x-asbd-id", "359341")
        .header("sec-ch-ua-mobile", "?0")
        .header("sec-ch-prefers-color-scheme", "dark")
        .header("sec-fetch-site", "same-origin")
        .form(&form)
        .send()
        .await?
        .text()
        .await?;

    let snippet = truncate(&text, 500);
    if has_fb_error(&text) {
        return Err(AppError::msg(format!("Facebook trả về lỗi: {snippet}")));
    }
    Ok(snippet)
}

#[derive(Debug, Clone)]
pub struct FetchedPage {
    pub page_id: String,
    pub delegate_page_id: Option<String>,
    pub name: String,
    pub avatar_url: Option<String>,
    pub page_url: Option<String>,
}

/// Fetches Fanpages managed by the account (`PageCometLaunchpointLeftNavMenuRootQuery` from `dsFP.md`).
pub async fn fetch_account_pages(
    client: &Client,
    session: &FbSession,
) -> AppResult<(Vec<FetchedPage>, String)> {
    let variables = json!({
        "useAdminedPagesForActingAccount": false,
        "useNewPagesYouManage": true,
    });
    let form = [
        ("av", session.uid.clone()),
        ("__aaid", "0".into()),
        ("__user", session.uid.clone()),
        ("__a", "1".into()),
        ("__req", "1d".into()),
        ("dpr", "2".into()),
        ("__comet_req", "15".into()),
        ("fb_dtsg", session.dtsg.clone()),
        ("jazoest", calc_jazoest(&session.dtsg)),
        ("__crn", "comet.fbweb.CometHomeRoute".into()),
        ("fb_api_caller_class", "RelayModern".into()),
        ("fb_api_req_friendly_name", "PageCometLaunchpointLeftNavMenuRootQuery".into()),
        ("server_timestamps", "true".into()),
        ("variables", variables.to_string()),
        ("doc_id", "29864507296489939".into()),
    ];

    let text = with_session(client.post("https://www.facebook.com/api/graphql/"), session)
        .header("x-fb-friendly-name", "PageCometLaunchpointLeftNavMenuRootQuery")
        .header("x-asbd-id", "359341")
        .header("sec-ch-ua-mobile", "?0")
        .header("sec-ch-prefers-color-scheme", "dark")
        .header("sec-fetch-site", "same-origin")
        .form(&form)
        .send()
        .await?
        .text()
        .await?;

    let snippet = truncate(&text, 500);
    if has_fb_error(&text) {
        return Err(AppError::msg(format!("Facebook trả về lỗi: {snippet}")));
    }

    let pages = parse_fetched_pages(&text);
    Ok((pages, snippet))
}

fn parse_fetched_pages(text: &str) -> Vec<FetchedPage> {
    let mut out = Vec::new();
    for line in strip_prefix(text).lines().filter(|l| !l.trim().is_empty()) {
        let Ok(json) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        let Some(nodes) = json
            .pointer("/data/viewer/actor/profile_switcher_eligible_profiles/nodes")
            .and_then(Value::as_array)
        else {
            continue;
        };
        for node in nodes {
            let Some(profile) = node.get("profile") else {
                continue;
            };
            let Some(page_id) = profile.get("id").and_then(Value::as_str) else {
                continue;
            };
            let Some(name) = profile.get("name").and_then(Value::as_str) else {
                continue;
            };
            out.push(FetchedPage {
                page_id: page_id.to_string(),
                delegate_page_id: profile
                    .get("delegate_page_id")
                    .and_then(Value::as_str)
                    .map(str::to_string),
                name: name.to_string(),
                avatar_url: profile
                    .pointer("/profile_picture/uri")
                    .and_then(Value::as_str)
                    .map(str::to_string),
                page_url: profile
                    .get("url")
                    .and_then(Value::as_str)
                    .map(str::to_string),
            });
        }
    }
    out
}

/// Applies `Set-Cookie` headers from a response onto a copy of `base`, and sets/clears `i_user`.
fn merge_switched_cookies(
    base: &[StoredCookie],
    set_cookies: &[String],
    uid: &str,
    profile_id: &str,
) -> Vec<StoredCookie> {
    let mut cookies = base.to_vec();
    let mut upsert = |name: String, value: String, http_only: bool| {
        if value == "deleted" || value.is_empty() {
            cookies.retain(|c| c.name != name);
            return;
        }
        if let Some(existing) = cookies.iter_mut().find(|c| c.name == name) {
            existing.value = value;
        } else {
            cookies.push(StoredCookie {
                name,
                value,
                domain: ".facebook.com".into(),
                path: "/".into(),
                secure: true,
                http_only,
            });
        }
    };

    for raw in set_cookies {
        let mut parts = raw.split(';');
        if let Some(pair) = parts.next() {
            if let Some((k, v)) = pair.split_once('=') {
                let http_only = raw.to_lowercase().contains("httponly");
                upsert(k.trim().to_string(), v.trim().to_string(), http_only);
            }
        }
    }

    if profile_id == uid {
        cookies.retain(|c| c.name != "i_user");
    } else {
        upsert("i_user".into(), profile_id.to_string(), false);
    }
    cookies
}

/// Fetches a fresh `fb_dtsg` token for the current acting profile (e.g. after switching to a Fanpage).
pub async fn fetch_dtsg(client: &Client, session: &FbSession) -> Option<String> {
    let html = client
        .get(FACEBOOK_URL)
        .header("cookie", session.cookie_header())
        .header("accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
        .header("sec-fetch-dest", "document")
        .header("sec-fetch-mode", "navigate")
        .header("sec-fetch-site", "none")
        .send()
        .await
        .ok()?
        .text()
        .await
        .ok()?;
    let re = Regex::new(r#""DTSGInitialData"[^}]*"token":"([^"]+)""#).ok()?;
    re.captures(&html).map(|c| c[1].to_string())
}

/// Switches acting profile to a Fanpage (or back to user) via `CometProfileSwitchMutation` (`switchFP.md`).
/// Returns `(raw_response_snippet, updated_cookies)`.
pub async fn switch_profile(
    client: &Client,
    session: &FbSession,
    profile_id: &str,
) -> AppResult<(String, Vec<StoredCookie>)> {
    let variables = json!({ "profile_id": profile_id });
    let form = [
        ("av", session.uid.clone()),
        ("__aaid", "0".into()),
        ("__user", session.uid.clone()),
        ("__a", "1".into()),
        ("__req", "z".into()),
        ("dpr", "2".into()),
        ("__comet_req", "15".into()),
        ("fb_dtsg", session.dtsg.clone()),
        ("jazoest", calc_jazoest(&session.dtsg)),
        ("__crn", "comet.fbweb.CometProfileTimelineListViewRoute".into()),
        ("fb_api_caller_class", "RelayModern".into()),
        ("fb_api_req_friendly_name", "CometProfileSwitchMutation".into()),
        ("server_timestamps", "true".into()),
        ("variables", variables.to_string()),
        ("doc_id", "29569331136046912".into()),
    ];

    let resp = with_session(client.post("https://www.facebook.com/api/graphql/"), session)
        .header("x-fb-friendly-name", "CometProfileSwitchMutation")
        .header("x-asbd-id", "359341")
        .header("sec-ch-ua-mobile", "?0")
        .header("sec-ch-prefers-color-scheme", "dark")
        .header("sec-fetch-site", "same-origin")
        .form(&form)
        .send()
        .await?;

    let set_cookies: Vec<String> = resp
        .headers()
        .get_all(reqwest::header::SET_COOKIE)
        .iter()
        .filter_map(|h| h.to_str().ok().map(str::to_string))
        .collect();
    let text = resp.text().await?;
    let snippet = truncate(&text, 500);

    if has_fb_error(&text) {
        return Err(AppError::msg(format!("Facebook trả về lỗi khi chuyển Fanpage: {snippet}")));
    }

    let switched_id = strip_prefix(&text)
        .lines()
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| serde_json::from_str::<Value>(l).ok())
        .find_map(|j| {
            j.pointer("/data/profile_switcher_comet_login/id")
                .and_then(Value::as_str)
                .map(str::to_string)
        });
    if switched_id.is_none() {
        return Err(AppError::msg(format!("Chuyển Fanpage thất bại: {snippet}")));
    }

    let merged = merge_switched_cookies(&session.cookies, &set_cookies, &session.uid, profile_id);
    Ok((snippet, merged))
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchedGroup {
    pub group_id: String,
    pub name: String,
    pub url: String,
    pub avatar_url: Option<String>,
}

pub struct GroupsPageParsed {
    pub groups: Vec<FetchedGroup>,
    pub total_joined: Option<i64>,
    pub end_cursor: Option<String>,
    pub has_next_page: bool,
}

fn parse_groups_response(text: &str) -> GroupsPageParsed {
    let mut out = GroupsPageParsed {
        groups: Vec::new(),
        total_joined: None,
        end_cursor: None,
        has_next_page: false,
    };
    for line in strip_prefix(text).lines().filter(|l| !l.trim().is_empty()) {
        let Ok(json) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        let Some(joined) = json.pointer("/data/viewer/all_joined_groups") else {
            continue;
        };
        if out.total_joined.is_none() {
            out.total_joined = joined.get("total_joined_groups").and_then(Value::as_i64);
        }
        let Some(tab) = joined.get("tab_groups_list") else {
            continue;
        };
        if let Some(pi) = tab.get("page_info") {
            out.end_cursor = pi.get("end_cursor").and_then(Value::as_str).map(str::to_string);
            out.has_next_page = pi.get("has_next_page").and_then(Value::as_bool).unwrap_or(false);
        }
        if let Some(edges) = tab.get("edges").and_then(Value::as_array) {
            for edge in edges {
                let Some(node) = edge.get("node") else {
                    continue;
                };
                let Some(group_id) = node.get("id").and_then(Value::as_str) else {
                    continue;
                };
                let Some(name) = node.get("name").and_then(Value::as_str) else {
                    continue;
                };
                let url = node
                    .get("url")
                    .and_then(Value::as_str)
                    .map(str::to_string)
                    .unwrap_or_else(|| format!("{FACEBOOK_URL}/groups/{group_id}/"));
                out.groups.push(FetchedGroup {
                    group_id: group_id.to_string(),
                    name: name.to_string(),
                    url,
                    avatar_url: node
                        .pointer("/profile_picture/uri")
                        .and_then(Value::as_str)
                        .map(str::to_string),
                });
            }
        }
    }
    out
}

async fn call_groups_query(
    client: &Client,
    session: &FbSession,
    friendly_name: &str,
    doc_id: &str,
    crn: &str,
    referer: &str,
    variables: Value,
) -> AppResult<String> {
    let form = [
        ("av", session.uid.clone()),
        ("__aaid", "0".into()),
        ("__user", session.uid.clone()),
        ("__a", "1".into()),
        ("__req", "42".into()),
        ("dpr", "2".into()),
        ("__comet_req", "15".into()),
        ("fb_dtsg", session.dtsg.clone()),
        ("jazoest", calc_jazoest(&session.dtsg)),
        ("__crn", crn.into()),
        ("fb_api_caller_class", "RelayModern".into()),
        ("fb_api_req_friendly_name", friendly_name.into()),
        ("server_timestamps", "true".into()),
        ("variables", variables.to_string()),
        ("doc_id", doc_id.into()),
    ];

    let text = with_session(client.post("https://www.facebook.com/api/graphql/"), session)
        .header("referer", referer)
        .header("x-fb-friendly-name", friendly_name)
        .header("x-asbd-id", "359341")
        .header("sec-ch-ua-mobile", "?0")
        .header("sec-ch-prefers-color-scheme", "dark")
        .header("sec-fetch-site", "same-origin")
        .form(&form)
        .send()
        .await?
        .text()
        .await?;

    if has_fb_error(&text) {
        return Err(AppError::msg(format!(
            "Facebook trả về lỗi khi lấy danh sách nhóm: {}",
            truncate(&text, 300)
        )));
    }
    Ok(text)
}

/// Fetches ALL joined Facebook groups using the 2 GraphQL endpoints in `curl_fb/getGroupNew.md`:
/// 1. `GroupsCometJoinsRootQuery` (`24648931168042404`) for the first page.
/// 2. `GroupsCometAllJoinedGroupsSectionPaginationQuery` (`9974006939348139`) with `cursor`
///    in a loop until `has_next_page == false`.
pub async fn fetch_all_account_groups(
    client: &Client,
    session: &FbSession,
    progress: impl Fn(&str),
) -> AppResult<(Vec<FetchedGroup>, Option<i64>, String)> {
    const ROOT_DOC_ID: &str = "24648931168042404";
    const PAGE_DOC_ID: &str = "9974006939348139";
    const PAGE_SIZE: i64 = 20;
    const MAX_PAGES: usize = 100;

    let first_text = call_groups_query(
        client,
        session,
        "GroupsCometJoinsRootQuery",
        ROOT_DOC_ID,
        "comet.fbweb.CometGroupsCrossGroupFeedRoute",
        "https://www.facebook.com/groups/feed/",
        json!({ "ordering": ["viewer_added"], "scale": 2 }),
    )
    .await?;
    let snippet = truncate(&first_text, 500);
    let first = parse_groups_response(&first_text);
    let total_joined = first.total_joined;

    let mut seen = std::collections::HashSet::<String>::new();
    let mut collected = Vec::new();
    for g in first.groups {
        if seen.insert(g.group_id.clone()) {
            collected.push(g);
        }
    }

    let mut cursor = first.end_cursor;
    let mut has_next = first.has_next_page;

    for page_idx in 2..=MAX_PAGES {
        let Some(cur) = cursor.take().filter(|c| has_next && !c.is_empty()) else {
            break;
        };
        if let Some(total) = total_joined {
            progress(&format!("Đang tải trang #{page_idx} ({}/{total} nhóm)...", collected.len()));
        } else {
            progress(&format!("Đang tải trang #{page_idx} ({} nhóm)...", collected.len()));
        }

        tokio::time::sleep(std::time::Duration::from_millis(250)).await;

        let next_text = call_groups_query(
            client,
            session,
            "GroupsCometAllJoinedGroupsSectionPaginationQuery",
            PAGE_DOC_ID,
            "comet.fbweb.CometGroupsJoinsRoute",
            "https://www.facebook.com/groups/joins/?nav_source=tab&ordering=viewer_added",
            json!({
                "count": PAGE_SIZE,
                "cursor": cur,
                "ordering": ["viewer_added"],
                "scale": 2,
            }),
        )
        .await?;

        let page = parse_groups_response(&next_text);
        let mut added = 0usize;
        for g in page.groups {
            if seen.insert(g.group_id.clone()) {
                collected.push(g);
                added += 1;
            }
        }
        if added == 0 {
            break;
        }
        cursor = page.end_cursor;
        has_next = page.has_next_page;
    }

    Ok((collected, total_joined, snippet))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jazoest_sums_char_codes() {
        assert_eq!(calc_jazoest("ab"), "2195");
    }

    #[test]
    fn parses_group_and_permalink_post_urls() {
        let (pid, gid) = parse_post_url("https://www.facebook.com/groups/12345/permalink/67890/").unwrap();
        assert_eq!(gid.as_deref(), Some("12345"));
        assert_eq!(pid, "67890");

        let (pid2, gid2) = parse_post_url("https://www.facebook.com/groups/111/posts/222").unwrap();
        assert_eq!(gid2.as_deref(), Some("111"));
        assert_eq!(pid2, "222");

        let (pid3, gid3) = parse_post_url("https://www.facebook.com/photo?fbid=999").unwrap();
        assert_eq!(gid3, None);
        assert_eq!(pid3, "999");

        assert!(parse_post_url("https://www.facebook.com/groups/abc").is_err());
    }

    #[test]
    fn extracts_story_feedback_id_not_comment_feedback_id() {
        let html = r#"{"feedback":{"associated_group":{"id":"111"},"id":"ZmVlZGJhY2s6STORY_ID"},"post_id":"999"} ... [{"node":{"id":"Y29tbWVudDox","feedback":{"id":"ZmVlZGJhY2s6COMMENT_ID"},"feedback_id":"ZmVlZGJhY2s6COMMENT_ID"}}]"#;
        assert_eq!(
            extract_post_feedback_id(html, "999").as_deref(),
            Some("ZmVlZGJhY2s6STORY_ID")
        );
    }

    #[test]
    fn parses_groups_and_page_info_from_getgroup_response() {
        let json = r#"{"data":{"viewer":{"all_joined_groups":{"tab_groups_list":{"edges":[{"node":{"id":"1385451906420187","name":"Vibe Code","url":"https://www.facebook.com/groups/1385451906420187/","profile_picture":{"uri":"https://img/g.jpg"}}}],"page_info":{"end_cursor":"CUR1","has_next_page":true}},"total_joined_groups":54}}}}"#;
        let parsed = parse_groups_response(json);
        assert_eq!(parsed.groups.len(), 1);
        assert_eq!(parsed.groups[0].group_id, "1385451906420187");
        assert_eq!(parsed.groups[0].name, "Vibe Code");
        assert_eq!(parsed.total_joined, Some(54));
        assert_eq!(parsed.end_cursor.as_deref(), Some("CUR1"));
        assert!(parsed.has_next_page);
    }

    #[test]
    fn parses_fanpages_from_dsfp_response() {
        let json = r#"{"data":{"viewer":{"actor":{"profile_switcher_eligible_profiles":{"nodes":[{"profile":{"delegate_page_id":"1166263309898950","id":"61590610731087","name":"Dân Miền Tây","profile_picture":{"uri":"https://img/a.png"},"url":"https://www.facebook.com/profile.php?id=61590610731087"}}]}}}}}"#;
        let pages = parse_fetched_pages(json);
        assert_eq!(pages.len(), 1);
        assert_eq!(pages[0].page_id, "61590610731087");
        assert_eq!(pages[0].name, "Dân Miền Tây");
        assert_eq!(pages[0].delegate_page_id.as_deref(), Some("1166263309898950"));
    }

    #[test]
    fn merges_i_user_cookie_when_switching_profile() {
        let base = vec![StoredCookie {
            name: "c_user".into(),
            value: "100".into(),
            domain: ".facebook.com".into(),
            path: "/".into(),
            secure: true,
            http_only: false,
        }];
        let switched = merge_switched_cookies(&base, &[], "100", "6159");
        assert!(switched.iter().any(|c| c.name == "i_user" && c.value == "6159"));
        let back = merge_switched_cookies(&switched, &[], "100", "100");
        assert!(!back.iter().any(|c| c.name == "i_user"));
    }

    #[test]
    fn encodes_story_id_as_base64() {
        assert_eq!(
            build_story_id("100053550080326", "2589803504874341"),
            "UzpfSTEwMDA1MzU1MDA4MDMyNjpWSzoyNTg5ODAzNTA0ODc0MzQx"
        );
    }

    #[test]
    fn encodes_feedback_id_as_base64() {
        assert_eq!(build_feedback_id("2582143475640344"), "ZmVlZGJhY2s6MjU4MjE0MzQ3NTY0MDM0NA==");
    }

    #[test]
    fn detects_fb_error_only_with_prefix_and_nonzero() {
        assert!(has_fb_error(r#"for (;;);{"error":1357001}"#));
        assert!(!has_fb_error(r#"for (;;);{"error":0}"#));
        assert!(!has_fb_error(r#"{"error":5}"#));
    }
}
