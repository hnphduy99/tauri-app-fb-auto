export type CampaignStatus =
  | "idle"
  | "running"
  | "paused"
  | "completed"
  | "stopped"
  | "failed";

export interface Campaign {
  id: number;
  name: string;
  accountId: number;
  accountContact: string;
  accountName: string;
  pageId: number | null;
  pageName: string | null;
  contentId: number;
  contentTitle: string;
  groupUrls: string[];
  groupCount: number;
  status: CampaignStatus;
  /** UTC "YYYY-MM-DD HH:MM:SS" */
  scheduledAt: string | null;
  totalRuns: number;
  successCount: number;
  attemptCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignInput {
  name: string;
  accountId: number;
  pageId: number | null;
  contentId: number;
  groupUrls: string[];
}

export interface CampaignResult {
  id: number;
  runNo: number;
  groupUrl: string;
  success: boolean;
  postUrl: string | null;
  error: string | null;
  createdAt: string;
}

export interface RunGroup {
  runNo: number;
  items: CampaignResult[];
  successCount: number;
}
