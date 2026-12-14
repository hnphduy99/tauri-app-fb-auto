export type PostStatus = "pending" | "approved";

export interface PostItem {
  id: number;
  postUrl: string;
  status: PostStatus;
  campaignId: number;
  campaignName: string;
  accountId: number;
  accountContact: string;
  /** UTC "YYYY-MM-DD HH:MM:SS" */
  createdAt: string;
}

export interface PostsPage {
  items: PostItem[];
  total: number;
  pendingTotal: number;
}
