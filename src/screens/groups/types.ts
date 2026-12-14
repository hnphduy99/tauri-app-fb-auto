export interface AccountGroup {
  id: number;
  accountId: number;
  groupId: string;
  name: string;
  url: string;
  avatarUrl: string | null;
  updatedAt: string;
}

export interface SyncGroupsResult {
  groups: AccountGroup[];
  fetchedCount: number;
  totalJoined: number | null;
}
