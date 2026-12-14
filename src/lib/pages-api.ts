import { invoke } from "@tauri-apps/api/core";
import type { AccountPage } from "@/screens/accounts/types";

export const pagesApi = {
  list: (accountId: number) =>
    invoke<AccountPage[]>("list_account_pages", { accountId }),
  sync: (accountId: number) =>
    invoke<AccountPage[]>("sync_account_pages", { accountId }),
  switchTo: (id: number) => invoke<AccountPage>("switch_to_page", { id }),
  openBrowser: (id: number) => invoke<void>("open_page_browser", { id }),
};
