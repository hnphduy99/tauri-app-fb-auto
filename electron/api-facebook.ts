import https from "https";
import { v4 as uuidv4 } from "uuid";
import {
  FACEBOOK_URL,
  FbSession,
  calcJazoest,
  getFbSession,
  hasFbError,
  sleep,
  uploadPhoto,
} from "./fb-shared";
import { sendLog } from "./utils";

const JOB_ID = "api-facebook";
const LOG_PREFIX = "[API Post]";

const activeApiCampaigns = new Set<string>();
const pausedApiCampaigns = new Set<string>();

export function stopApiFacebookCampaign(jobId: string) {
  activeApiCampaigns.delete(jobId);
  pausedApiCampaigns.delete(jobId);
}
export function pauseApiFacebookCampaign(jobId: string) {
  pausedApiCampaigns.add(jobId);
}
export function resumeApiFacebookCampaign(jobId: string) {
  pausedApiCampaigns.delete(jobId);
}

export interface ApiFacebookPostParams {
  accountId: string;
  groupUrls: string[];
  message: string;
  imagePaths?: string[];
  delayMin?: number;
  delayMax?: number;
  jobId?: string;
}

export interface ApiFacebookPostResult {
  groupUrl: string;
  success: boolean;
  photoIds?: string[];
  error?: string;
  postUrl?: string;
}

/** Follow HTTP redirect chain, return final URL */
async function followRedirects(url: string, maxHops = 5): Promise<string> {
  let current = url;
  for (let i = 0; i < maxHops; i++) {
    const location = await new Promise<string | null>((resolve) => {
      try {
        const parsed = new URL(current);
        const req = https.request(
          {
            hostname: parsed.hostname,
            path: parsed.pathname + parsed.search,
            method: "HEAD",
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            },
          },
          (res) => {
            res.resume();
            if (
              res.statusCode &&
              res.statusCode >= 300 &&
              res.statusCode < 400 &&
              res.headers.location
            ) {
              resolve(res.headers.location);
            } else {
              resolve(null);
            }
          },
        );
        req.on("error", () => resolve(null));
        req.end();
      } catch {
        resolve(null);
      }
    });

    if (!location) break;
    current = location.startsWith("http")
      ? location
      : `${FACEBOOK_URL}${location}`;
    if (/\/groups\/\d+/.test(current)) break;
  }
  return current;
}

/** Fetch page HTML using session cookies, extract group numeric ID */
async function fetchGroupIdFromPage(
  groupUrl: string,
  session: FbSession,
): Promise<string | null> {
  const html = await new Promise<string>((resolve, reject) => {
    const parsed = new URL(groupUrl);
    const req = https.request(
      {
        hostname: parsed.hostname,
        path: parsed.pathname + parsed.search,
        method: "GET",
        headers: {
          cookie: session.cookieHeader,
          "user-agent": session.ua,
          accept: "*/*",
          "content-type": "application/x-www-form-urlencoded",
          "sec-fetch-dest": "document",
          "sec-fetch-mode": "navigate",
          "sec-fetch-site": "none",
          referer: FACEBOOK_URL,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve(data));
      },
    );
    req.on("error", reject);
    req.end();
  });

  const patterns = [
    /\"(?:groupID|group_id)\":\"?(\d+)\"?/,
    /\"pageID\":\"(\d+)\"/,
    /\\\"groupID\\\":\\\"(\d+)\\\"/,
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return match[1];
  }

  return null;
}

/** Resolve group numeric ID — handles numeric, share link, and slug URLs */
async function resolveGroupId(
  groupUrl: string,
  session?: FbSession,
): Promise<string | null> {
  // Case 1: numeric ID directly in URL
  const numMatch = groupUrl.match(/\/groups\/(\d+)/);
  if (numMatch) return numMatch[1];

  // Case 2: share link e.g. /share/g/18FMEh3pQL/
  if (/\/share\/g\//i.test(groupUrl)) {
    const finalUrl = await followRedirects(groupUrl);
    const resolvedNum = finalUrl.match(/\/groups\/(\d+)/);
    if (resolvedNum) return resolvedNum[1];
    groupUrl = finalUrl;
  }

  // Case 3: slug URL — needs cookies to fetch page HTML
  if (session) return fetchGroupIdFromPage(groupUrl, session);

  return null;
}

async function postToGroup(
  session: FbSession,
  targetId: string,
  message: string,
  photoIds?: string[] | null,
  jobId?: string,
): Promise<{ ok: boolean; postUrl?: string }> {
  const jazoest = calcJazoest(session.dtsg);
  const sessionID = uuidv4();

  const variables = {
    input: {
      composer_entry_point: "inline_composer",
      composer_source_surface: "group",
      composer_type: "group",
      logging: { composer_session_id: sessionID },
      source: "WWW",
      message: { ranges: [], text: message },
      with_tags_ids: null,
      inline_activities: [],
      text_format_preset_id: "0",
      group_flair: { flair_id: null },
      attachments: photoIds?.length
        ? photoIds.map((id) => ({ photo: { id } }))
        : [],
      composed_text: {
        block_data: ["{}"],
        block_depths: [0],
        block_types: [0],
        blocks: [message || ""],
        entities: ["[]"],
        entity_map: "{}",
        inline_styles: ["[]"],
      },
      navigation_data: {
        attribution_id_v2:
          "CometGroupDiscussionRoot.react,comet.group,unexpected,1785134747897,366455,2361831622,,;CometHomeRoot.react,comet.home,via_cold_start,1785134668865,673974,4748854339,304#10#230#301,",
      },
      tracking: [null],
      event_share_metadata: { surface: "newsfeed" },
      audience: { to_id: targetId },
      actor_id: session.uid,
      client_mutation_id: "1",
    },
    feedLocation: "GROUP",
    feedbackSource: 0,
    focusCommentID: null,
    gridMediaWidth: null,
    groupID: null,
    scale: 2,
    privacySelectorRenderLocation: "COMET_STREAM",
    checkPhotosToReelsUpsellEligibility: false,
    referringStoryRenderLocation: null,
    renderLocation: "group",
    useDefaultActor: false,
    inviteShortLinkKey: null,
    isFeed: false,
    isFundraiser: false,
    isFunFactPost: false,
    isGroup: true,
    isEvent: false,
    isTimeline: false,
    isSocialLearning: false,
    isPageNewsFeed: false,
    isProfileReviews: false,
    isWorkSharedDraft: false,
    __relay_internal__pv__CometUFIShareActionMigrationrelayprovider: true,
    __relay_internal__pv__GHLShouldChangeSponsoredDataFieldNamerelayprovider: true,
    __relay_internal__pv__GHLShouldChangeAdIdFieldNamerelayprovider: true,
    __relay_internal__pv__CometUFI_dedicated_comment_routable_dialog_gkrelayprovider: true,
    __relay_internal__pv__CometUFICommentAutoTranslationTyperelayprovider:
      "AUTO_TRANSLATE",
    __relay_internal__pv__CometUFICommentAvatarStickerAnimatedImagerelayprovider: false,
    __relay_internal__pv__CometUFICommentActionLinksRewriteEnabledrelayprovider: false,
    __relay_internal__pv__IsWorkUserrelayprovider: false,
    __relay_internal__pv__CometUFIReactionsEnableShortNamerelayprovider: false,
    __relay_internal__pv__CometUFISingleLineUFIrelayprovider: true,
    __relay_internal__pv__CometFeedStory_enable_reactor_facepilerelayprovider: false,
    __relay_internal__pv__CometFeedStory_enable_social_bubblesrelayprovider: false,
    __relay_internal__pv__CometFeedStory_enable_post_permalink_white_space_clickrelayprovider: false,
    __relay_internal__pv__TestPilotShouldIncludeDemoAdUseCaserelayprovider: false,
    __relay_internal__pv__FBReels_deprecate_short_form_video_context_gkrelayprovider: true,
    __relay_internal__pv__FBReels_enable_view_dubbed_audio_type_gkrelayprovider: true,
    __relay_internal__pv__CometFeedShareMedia_shouldPrefetchShareImagerelayprovider: false,
    __relay_internal__pv__CometImmersivePhotoCanUserDisable3DMotionrelayprovider: false,
    __relay_internal__pv__WorkCometIsEmployeeGKProviderrelayprovider: false,
    __relay_internal__pv__IsMergQAPollsrelayprovider: false,
    __relay_internal__pv__FBReelsMediaFooter_comet_enable_reels_ads_gkrelayprovider: true,
    __relay_internal__pv__relay_provider_comet_ufi_ssr_seo_deferrelayprovider: true,
    __relay_internal__pv__ReelsIFUCard_reelsIFULikeCountrelayprovider: false,
    __relay_internal__pv__FBReelsIFUTileContent_reelsIFUPlayOnHoverrelayprovider: true,
    __relay_internal__pv__GroupsCometGYSJFeedItemHeightrelayprovider: 206,
    __relay_internal__pv__ShouldEnableBakedInTextStoriesrelayprovider: false,
    __relay_internal__pv__StoriesShouldIncludeFbNotesrelayprovider: false,
    __relay_internal__pv__groups_comet_use_glvrelayprovider: false,
    __relay_internal__pv__GHLShouldChangeSponsoredAuctionDistanceFieldNamerelayprovider: true,
    __relay_internal__pv__GHLShouldUseSponsoredAuctionLabelFieldNameV1relayprovider: true,
    __relay_internal__pv__GHLShouldUseSponsoredAuctionLabelFieldNameV2relayprovider: false,
  };

  const params = new URLSearchParams({
    av: session.uid,
    __user: session.uid,
    __a: "1",
    __req: "34",
    __comet_req: "15",
    fb_dtsg: session.dtsg,
    jazoest,
    __crn: "comet.fbweb.CometGroupDiscussionRoute",
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: "ComposerStoryCreateMutation",
    server_timestamps: "true",
    variables: JSON.stringify(variables),
    doc_id: "28311008938510566",
  });

  const reqBody = params.toString();

  const resText = await new Promise<string>((resolve, reject) => {
    const req = https.request(
      {
        hostname: "www.facebook.com",
        path: "/api/graphql/",
        method: "POST",
        headers: {
          accept: "*/*",
          "content-type": "application/x-www-form-urlencoded",
          "content-length": Buffer.byteLength(reqBody),
          cookie: session.cookieHeader,
          "user-agent": session.ua,
          origin: FACEBOOK_URL,
          referer: FACEBOOK_URL,
          priority: "u=1, i",
          "sec-fetch-dest": "empty",
          "sec-fetch-mode": "cors",
          "sec-fetch-site": "same-site",
        },
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve(data));
      },
    );
    req.on("error", reject);
    req.write(reqBody);
    req.end();
  });

  if (hasFbError(resText)) {
    sendLog(
      `${LOG_PREFIX} Lỗi đăng bài từ Facebook: ${resText}`,
      "error",
      jobId || JOB_ID,
    );
    return { ok: false };
  }

  let postUrl: string | undefined;
  try {
    for (const line of resText.split("\n")) {
      if (!line.trim()) continue;
      const json = JSON.parse(line);
      if (json?.data?.story_create?.story?.url) {
        postUrl = json.data.story_create.story.url;
        break;
      }
    }
  } catch {
    /* ignore */
  }

  sendLog(
    `${LOG_PREFIX} Thành công, Link bài đăng: ${postUrl || "Không có url"}`,
    "info",
    jobId || JOB_ID,
  );
  return { ok: true, postUrl };
}

export async function runApiFacebookPosts(
  params: ApiFacebookPostParams,
): Promise<ApiFacebookPostResult[]> {
  const {
    accountId,
    groupUrls,
    message,
    imagePaths,
    delayMin = 3000,
    delayMax = 5000,
    jobId = JOB_ID,
  } = params;

  activeApiCampaigns.add(jobId);
  sendLog(
    `${LOG_PREFIX} Bắt đầu chiến dịch: ${groupUrls.length} group(s)`,
    "info",
    jobId,
  );

  let session: FbSession;
  try {
    session = await getFbSession(accountId, jobId, LOG_PREFIX);
  } catch (err: any) {
    activeApiCampaigns.delete(jobId);
    sendLog(
      `${LOG_PREFIX} Lỗi khởi tạo session: ${err.message}`,
      "error",
      jobId,
    );
    return [];
  }

  const results: ApiFacebookPostResult[] = [];

  try {
    for (let i = 0; i < groupUrls.length; i++) {
      while (pausedApiCampaigns.has(jobId) && activeApiCampaigns.has(jobId)) {
        await sleep(1000);
      }

      if (!activeApiCampaigns.has(jobId)) {
        sendLog(`${LOG_PREFIX} Chiến dịch đã bị dừng!`, "warning", jobId);
        break;
      }

      const url = groupUrls[i];
      sendLog(
        `${LOG_PREFIX} [${i + 1}/${groupUrls.length}] ${url}`,
        "info",
        jobId,
      );

      try {
        const targetId = await resolveGroupId(url, session);
        if (!targetId) {
          results.push({
            groupUrl: url,
            success: false,
            error: "Không lấy được Group ID",
          });
          continue;
        }

        let currentPhotoIds: string[] = [];
        if (imagePaths?.length) {
          const pids = await Promise.all(
            imagePaths.map((p) => uploadPhoto(session, p, jobId, LOG_PREFIX)),
          );
          currentPhotoIds = pids.filter((pid): pid is string => Boolean(pid));
        }

        const { ok, postUrl } = await postToGroup(
          session,
          targetId,
          message,
          currentPhotoIds.length > 0 ? currentPhotoIds : null,
          jobId,
        );

        if (ok) {
          sendLog(`${LOG_PREFIX} ✅ Thành công: ${url}`, "success", jobId);
          results.push({
            groupUrl: url,
            success: true,
            photoIds: currentPhotoIds.length > 0 ? currentPhotoIds : undefined,
            postUrl,
          });
        } else {
          sendLog(`${LOG_PREFIX} ❌ Thất bại: ${url}`, "error", jobId);
          results.push({
            groupUrl: url,
            success: false,
            error: "API Facebook trả về lỗi",
          });
        }
      } catch (err: any) {
        sendLog(
          `${LOG_PREFIX} Lỗi nhóm ${url}: ${err.message}`,
          "error",
          jobId,
        );
        results.push({ groupUrl: url, success: false, error: err.message });
      }

      if (i < groupUrls.length - 1 && activeApiCampaigns.has(jobId)) {
        const wait =
          Math.floor(Math.random() * (delayMax - delayMin + 1)) + delayMin;
        sendLog(
          `${LOG_PREFIX} ⏳ Nghỉ ${(wait / 1000).toFixed(1)}s...`,
          "info",
          jobId,
        );
        await sleep(wait);
      }
    }
  } finally {
    activeApiCampaigns.delete(jobId);
  }

  return results;
}
