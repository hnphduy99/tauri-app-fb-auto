import { v4 as uuidv4 } from "uuid";
import {
  FbSession,
  calcJazoest,
  fbGraphqlRequest,
  getFbSession,
  hasFbError,
  sleep,
  uploadPhoto,
} from "./fb-shared";
import { sendLog } from "./utils";

const JOB_ID = "api-comment";
const LOG_PREFIX = "[API Comment]";

const activeCommentCampaigns = new Set<string>();
const pausedCommentCampaigns = new Set<string>();

export function stopApiCommentCampaign(jobId: string) {
  activeCommentCampaigns.delete(jobId);
  pausedCommentCampaigns.delete(jobId);
}
export function pauseApiCommentCampaign(jobId: string) {
  pausedCommentCampaigns.add(jobId);
}
export function resumeApiCommentCampaign(jobId: string) {
  pausedCommentCampaigns.delete(jobId);
}

export interface ApiCommentInput {
  text: string;
  images?: string[];
}

export interface ApiCommentTarget {
  postUrl: string;
  comments: ApiCommentInput[];
}

export interface ApiCommentParams {
  accountId: string;
  targets: ApiCommentTarget[];
  delayBetweenCommentsMin?: number;
  delayBetweenCommentsMax?: number;
  delayBetweenPostsMin?: number;
  delayBetweenPostsMax?: number;
  jobId?: string;
}

export interface ApiCommentResult {
  postUrl: string;
  comments: {
    index: number;
    success: boolean;
    commentId?: string;
    error?: string;
  }[];
}

/**
 * Extract post numeric ID and group ID from a Facebook permalink URL.
 *
 * Supported formats:
 *   /groups/{groupId}/permalink/{postId}/
 *   /permalink/{postId}/
 *   /{pageSlug}/posts/{postId}
 *   /photo?fbid={postId}
 */
function parsePostUrl(url: string): {
  postId: string | null;
  groupId: string | null;
} {
  // /groups/{groupId}/permalink/{postId}
  const groupPermalink = url.match(/\/groups\/(\d+)\/permalink\/(\d+)/);
  if (groupPermalink)
    return { postId: groupPermalink[2], groupId: groupPermalink[1] };

  // /groups/{groupId}/posts/{postId}
  const groupPost = url.match(/\/groups\/(\d+)\/posts\/(\d+)/);
  if (groupPost) return { postId: groupPost[2], groupId: groupPost[1] };

  const postId =
    url.match(/\/permalink\/(\d+)/)?.[1] ??
    url.match(/\/posts\/(\d+)/)?.[1] ??
    url.match(/story_fbid=(\d+)/)?.[1] ??
    url.match(/fbid=(\d+)/)?.[1] ??
    null;

  return { postId, groupId: null };
}

function buildFeedbackId(postId: string): string {
  return Buffer.from(`feedback:${postId}`).toString("base64");
}

function randomDelay(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

interface PostCommentOptions {
  session: FbSession;
  postId: string;
  groupId: string | null;
  text: string;
  photoIds?: string[];
  jobId: string;
}

async function postComment(
  opts: PostCommentOptions,
): Promise<{ ok: boolean; commentId?: string }> {
  const { session, postId, groupId, text, photoIds } = opts;

  const feedbackId = buildFeedbackId(postId);
  const jazoest = calcJazoest(session.dtsg);
  const mutationId = String(Math.floor(Math.random() * 100));
  const sessionId = uuidv4();
  const idempotenceToken = `client:${uuidv4()}`;

  const attachments =
    photoIds && photoIds.length > 0
      ? photoIds.map((id) => ({ media: { id } }))
      : [];

  const variables = {
    feedLocation: "POST_PERMALINK_DIALOG",
    feedbackSource: 2,
    groupID: groupId ?? undefined,
    input: {
      actor_id: session.uid,
      client_mutation_id: mutationId,
      attachments,
      feedback_id: feedbackId,
      formatting_style: null,
      message: { ranges: [], text },
      reply_target_clicked: false,
      attribution_id_v2: "",
      vod_video_timestamp: null,
      is_tracking_encrypted: true,
      tracking: [
        JSON.stringify({
          assistant_caller: "comet_above_composer",
          conversation_guide_session_id: sessionId,
          conversation_guide_shown: null,
        }),
      ],
      feedback_source: "OBJECT",
      idempotence_token: idempotenceToken,
      session_id: sessionId,
    },
    inviteShortLinkKey: null,
    renderLocation: null,
    scale: 1,
    useDefaultActor: false,
    focusCommentID: null,
    __relay_internal__pv__groups_comet_use_glvrelayprovider: false,
    __relay_internal__pv__CometUFICommentActionLinksRewriteEnabledrelayprovider: false,
    __relay_internal__pv__CometUFICommentAvatarStickerAnimatedImagerelayprovider: false,
    __relay_internal__pv__IsWorkUserrelayprovider: false,
    __relay_internal__pv__CometUFICommentAutoTranslationTyperelayprovider:
      "ORIGINAL",
  };

  const params = new URLSearchParams({
    av: session.uid,
    __user: session.uid,
    __a: "1",
    __comet_req: "15",
    fb_dtsg: session.dtsg,
    jazoest,
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: "useCometUFICreateCommentMutation",
    server_timestamps: "true",
    variables: JSON.stringify(variables),
    doc_id: "26413427095016754",
  });

  const resText = await fbGraphqlRequest(session, params.toString());
  const ok = !hasFbError(resText);

  let commentId: string | undefined;
  if (ok) {
    for (const line of resText.split("\n")) {
      if (!line.trim()) continue;
      try {
        const json = JSON.parse(line.replace("for (;;);", ""));
        const created =
          json?.data?.comment_create?.feedback_comment_edge?.node?.id ||
          json?.data?.comment_create?.story_comment_edge?.node?.id;
        if (created) {
          commentId = created;
          break;
        }
      } catch {
        /* ignore malformed lines */
      }
    }
  }

  return { ok, commentId };
}

async function waitWhilePaused(jobId: string): Promise<boolean> {
  while (
    pausedCommentCampaigns.has(jobId) &&
    activeCommentCampaigns.has(jobId)
  ) {
    await sleep(1000);
  }
  return activeCommentCampaigns.has(jobId);
}

export async function runApiCommentCampaign(
  params: ApiCommentParams,
): Promise<ApiCommentResult[]> {
  const {
    accountId,
    targets,
    delayBetweenCommentsMin = 2000,
    delayBetweenCommentsMax = 4000,
    delayBetweenPostsMin = 3000,
    delayBetweenPostsMax = 6000,
    jobId = JOB_ID,
  } = params;

  activeCommentCampaigns.add(jobId);
  const totalComments = targets.reduce((s, t) => s + t.comments.length, 0);
  sendLog(
    `${LOG_PREFIX} Bắt đầu: ${targets.length} bài × ${totalComments} comments`,
    "info",
    jobId,
  );

  let session: FbSession;
  try {
    session = await getFbSession(accountId, jobId, LOG_PREFIX);
  } catch (err: any) {
    activeCommentCampaigns.delete(jobId);
    sendLog(
      `${LOG_PREFIX} Lỗi khởi tạo session: ${err.message}`,
      "error",
      jobId,
    );
    return [];
  }

  const results: ApiCommentResult[] = [];

  try {
    for (let pi = 0; pi < targets.length; pi++) {
      if (!(await waitWhilePaused(jobId))) {
        sendLog(`${LOG_PREFIX} Chiến dịch đã bị dừng!`, "warning", jobId);
        break;
      }

      const target = targets[pi];
      const postPrefix = `[Bài ${pi + 1}/${targets.length}] `;
      sendLog(`${postPrefix}${target.postUrl}`, "info", jobId);

      const { postId, groupId } = parsePostUrl(target.postUrl);
      if (!postId) {
        sendLog(
          `${postPrefix}Không thể trích xuất Post ID từ URL`,
          "error",
          jobId,
        );
        results.push({
          postUrl: target.postUrl,
          comments: target.comments.map((_, i) => ({
            index: i,
            success: false,
            error: "Không thể trích xuất Post ID từ URL",
          })),
        });
        continue;
      }

      sendLog(
        `${postPrefix}Post ID: ${postId}${groupId ? ` | Group ID: ${groupId}` : ""}`,
        "info",
        jobId,
      );

      const commentResults: ApiCommentResult["comments"] = [];

      for (let ci = 0; ci < target.comments.length; ci++) {
        if (!(await waitWhilePaused(jobId))) {
          sendLog(`${LOG_PREFIX} Chiến dịch đã bị dừng!`, "warning", jobId);
          break;
        }

        const cmt = target.comments[ci];
        const cPrefix = `${postPrefix}[Comment ${ci + 1}/${target.comments.length}] `;
        sendLog(`${cPrefix}Đang gửi...`, "info", jobId);

        try {
          const photoIds: string[] = [];
          for (const imgPath of cmt.images ?? []) {
            const pid = await uploadPhoto(session, imgPath, jobId, LOG_PREFIX);
            if (pid) photoIds.push(pid);
          }

          const { ok, commentId } = await postComment({
            session,
            postId,
            groupId,
            text: cmt.text,
            photoIds: photoIds.length > 0 ? photoIds : undefined,
            jobId,
          });

          if (ok) {
            sendLog(
              `${cPrefix}✅ Thành công${commentId ? ` — ID: ${commentId}` : ""}`,
              "success",
              jobId,
            );
            commentResults.push({ index: ci, success: true, commentId });
          } else {
            sendLog(`${cPrefix}❌ API trả về lỗi`, "error", jobId);
            commentResults.push({
              index: ci,
              success: false,
              error: "API Facebook trả về lỗi",
            });
          }
        } catch (err: any) {
          sendLog(`${cPrefix}❌ ${err.message}`, "error", jobId);
          commentResults.push({
            index: ci,
            success: false,
            error: err.message,
          });
        }

        if (
          ci < target.comments.length - 1 &&
          activeCommentCampaigns.has(jobId)
        ) {
          const wait = randomDelay(
            delayBetweenCommentsMin,
            delayBetweenCommentsMax,
          );
          sendLog(
            `${cPrefix}⏳ Nghỉ ${(wait / 1000).toFixed(1)}s...`,
            "info",
            jobId,
          );
          await sleep(wait);
        }
      }

      results.push({ postUrl: target.postUrl, comments: commentResults });

      if (pi < targets.length - 1 && activeCommentCampaigns.has(jobId)) {
        const wait = randomDelay(delayBetweenPostsMin, delayBetweenPostsMax);
        sendLog(
          `${postPrefix}⏳ Nghỉ ${(wait / 1000).toFixed(1)}s trước bài tiếp...`,
          "info",
          jobId,
        );
        await sleep(wait);
      }
    }
  } finally {
    activeCommentCampaigns.delete(jobId);
    sendLog(`${LOG_PREFIX} ✅ Chiến dịch hoàn tất!`, "success", jobId);
  }

  return results;
}
