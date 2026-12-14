import { invoke } from "@tauri-apps/api/core";
import type { AccountGroup, SyncGroupsResult } from "@/screens/groups/types";

export const groupsApi = {
  list: (accountId: number, search?: string) =>
    invoke<AccountGroup[]>("list_account_groups", {
      accountId,
      search: search?.trim() || null,
    }),
  sync: (accountId: number) =>
    invoke<SyncGroupsResult>("sync_account_groups", { accountId }),
  remove: (id: number) => invoke<void>("delete_account_group", { id }),
  openBrowser: (id: number) => invoke<void>("open_group_browser", { id }),
};
