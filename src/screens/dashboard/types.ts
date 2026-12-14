import type { LogLevel } from "@/lib/logs-api";

export interface DailyStat {
  /** "YYYY-MM-DD" (UTC) */
  date: string;
  postsOk: number;
  postsFail: number;
  commentsOk: number;
  commentsFail: number;
}

export interface ScheduledItem {
  id: number;
  kind: "post" | "comment";
  name: string;
  accountContact: string;
  scheduledAt: string;
}

export interface RecentLogItem {
  id: number;
  accountContact: string | null;
  level: LogLevel;
  action: string;
  message: string;
  createdAt: string;
}

export interface DashboardStats {
  accountsTotal: number;
  accountsOk: number;
  accountsFailed: number;
  pagesTotal: number;
  groupsTotal: number;
  contentsTotal: number;
  postCampaignsTotal: number;
  postCampaignsRunning: number;
  postCampaignsScheduled: number;
  commentCampaignsTotal: number;
  commentCampaignsRunning: number;
  postsSuccess: number;
  postsFailed: number;
  postsPending: number;
  commentsSuccess: number;
  commentsFailed: number;
  daily: DailyStat[];
  upcomingSchedules: ScheduledItem[];
  recentLogs: RecentLogItem[];
}
