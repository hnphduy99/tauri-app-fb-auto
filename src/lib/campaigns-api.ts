import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  Campaign,
  CampaignInput,
  CampaignResult,
} from "@/screens/campaigns/types";

export const campaignsApi = {
  list: () => invoke<Campaign[]>("list_campaigns"),
  create: (input: CampaignInput) => invoke<Campaign>("create_campaign", { input }),
  update: (id: number, input: CampaignInput) =>
    invoke<Campaign>("update_campaign", { id, input }),
  remove: (id: number) => invoke<void>("delete_campaign", { id }),
  results: (campaignId: number) =>
    invoke<CampaignResult[]>("list_campaign_results", { campaignId }),
  deleteRun: (campaignId: number, runNo: number) =>
    invoke<void>("delete_campaign_run", { campaignId, runNo }),
  run: (id: number) => invoke<void>("run_campaign", { id }),
  pause: (id: number) => invoke<void>("pause_campaign", { id }),
  resume: (id: number) => invoke<void>("resume_campaign", { id }),
  stop: (id: number) => invoke<void>("stop_campaign", { id }),
  /** `scheduledAt` is UTC "YYYY-MM-DD HH:MM:SS"; null cancels the schedule. */
  schedule: (id: number, scheduledAt: string | null) =>
    invoke<void>("schedule_campaign", { id, scheduledAt }),
  /** Opens the link in Chrome logged in as the account (cookies injected). */
  openAsAccount: (accountId: number, url: string) =>
    invoke<void>("open_url_as_account", { accountId, url }),
  onUpdated: (cb: () => void): Promise<UnlistenFn> =>
    listen("campaign:updated", () => cb()),
};
