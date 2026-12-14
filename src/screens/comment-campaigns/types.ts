import type { CampaignStatus } from "@/screens/campaigns/types";

export interface CommentItem {
  text: string;
  imagePath: string | null;
}

export interface CommentCampaign {
  id: number;
  name: string;
  accountId: number;
  accountName: string | null;
  accountContact: string;
  pageId: number | null;
  pageName: string | null;
  comments: CommentItem[];
  postUrls: string[];
  delayCommentSec: number;
  delayPostSec: number;
  status: CampaignStatus;
  scheduledAt: string | null;
  totalRuns: number;
  successCount: number;
  attemptCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CommentCampaignInput {
  name: string;
  accountId: number;
  pageId: number | null;
  comments: CommentItem[];
  postUrls: string[];
  delayCommentSec: number;
  delayPostSec: number;
}

export interface CommentResult {
  id: number;
  runNo: number;
  postUrl: string;
  commentText: string;
  success: boolean;
  commentUrl: string | null;
  error: string | null;
  createdAt: string;
}

export interface PostedPost {
  id: number;
  postUrl: string;
  campaignName: string;
  contentTitle: string;
  createdAt: string;
}

export interface CommentRunGroup {
  runNo: number;
  items: CommentResult[];
  successCount: number;
}

export type PostSourceMode = "existing" | "manual" | "both";
