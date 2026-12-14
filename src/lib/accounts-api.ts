import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { AccountFormValues } from "@/screens/accounts/schema";
import type { FbAccount } from "@/screens/accounts/types";

export type CheckStage = "started" | "success" | "failed";

export interface CheckProgress {
  accountId: number;
  stage: CheckStage;
  message: string;
}

export const accountsApi = {
  list: () => invoke<FbAccount[]>("list_accounts"),
  create: (input: AccountFormValues) =>
    invoke<FbAccount>("create_account", { input }),
  update: (id: number, input: AccountFormValues) =>
    invoke<FbAccount>("update_account", { id, input }),
  remove: (id: number) => invoke<void>("delete_account", { id }),
  check: (id: number) => invoke<void>("check_account", { id }),
};

export const accountEvents = {
  onCheckProgress: (cb: (p: CheckProgress) => void): Promise<UnlistenFn> =>
    listen<CheckProgress>("account:check-progress", (e) => cb(e.payload)),
  onUpdated: (cb: (id: number) => void): Promise<UnlistenFn> =>
    listen<number>("account:updated", (e) => cb(e.payload)),
};
