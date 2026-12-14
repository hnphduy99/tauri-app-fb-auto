import { invoke } from "@tauri-apps/api/core";
import { campaignsApi } from "@/lib/campaigns-api";
import { commentCampaignsApi } from "@/lib/comment-campaigns-api";
import type { ScheduleItem, ScheduleKind } from "@/screens/schedule/types";

export const scheduleApi = {
  list: () => invoke<ScheduleItem[]>("list_schedules"),
  setSchedule: (kind: ScheduleKind, id: number, scheduledAt: string | null) =>
    kind === "post"
      ? campaignsApi.schedule(id, scheduledAt)
      : commentCampaignsApi.schedule(id, scheduledAt),
  runNow: (kind: ScheduleKind, id: number) =>
    kind === "post" ? campaignsApi.run(id) : commentCampaignsApi.run(id),
};
