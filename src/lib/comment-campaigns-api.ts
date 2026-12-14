import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  CommentCampaign,
  CommentCampaignInput,
  CommentResult,
  PostedPost,
} from "@/screens/comment-campaigns/types";

export const commentCampaignsApi = {
  list: () => invoke<CommentCampaign[]>("list_comment_campaigns"),
  listPostedUrls: () => invoke<PostedPost[]>("list_posted_urls"),
  create: (input: CommentCampaignInput) =>
    invoke<CommentCampaign>("create_comment_campaign", { input }),
  update: (id: number, input: CommentCampaignInput) =>
    invoke<CommentCampaign>("update_comment_campaign", { id, input }),
  remove: (id: number) => invoke<void>("delete_comment_campaign", { id }),
  results: (campaignId: number) =>
    invoke<CommentResult[]>("list_comment_results", { campaignId }),
  deleteRun: (campaignId: number, runNo: number) =>
    invoke<void>("delete_comment_campaign_run", { campaignId, runNo }),
  schedule: (id: number, scheduledAt: string | null) =>
    invoke<void>("schedule_comment_campaign", { id, scheduledAt }),
  run: (id: number) => invoke<void>("run_comment_campaign", { id }),
  pause: (id: number) => invoke<void>("pause_comment_campaign", { id }),
  resume: (id: number) => invoke<void>("resume_comment_campaign", { id }),
  stop: (id: number) => invoke<void>("stop_comment_campaign", { id }),
  onUpdated: (cb: () => void): Promise<UnlistenFn> =>
    listen("comment_campaign:updated", () => cb()),
};
