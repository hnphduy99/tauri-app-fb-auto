export interface FbAccount {
  id: number;
  /** Filled automatically after a successful check (cookie available). */
  name: string | null;
  /** Filled automatically after a successful check (cookie available). */
  fbId: string | null;
  contact: string;
  password: string;
  status: "pending" | "checking" | "ok" | "failed";
  createdAt: string;
  updatedAt: string;
  pageCount: number;
  groupCount: number;
}

export interface AccountPage {
  id: number;
  accountId: number;
  pageId: string;
  delegatePageId: string | null;
  name: string;
  avatarUrl: string | null;
  pageUrl: string | null;
  hasCookies: boolean;
  updatedAt: string;
}
