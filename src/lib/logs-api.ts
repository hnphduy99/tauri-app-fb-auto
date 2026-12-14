import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export type LogLevel = "info" | "success" | "warning" | "error";

export interface ActivityLog {
  id: number;
  accountId: number | null;
  accountContact: string | null;
  level: LogLevel;
  action: string;
  message: string;
  /** UTC, "YYYY-MM-DD HH:MM:SS" */
  createdAt: string;
}

export const logsApi = {
  list: (filter: { level?: LogLevel; accountId?: number; limit?: number } = {}) =>
    invoke<ActivityLog[]>("list_logs", filter),
  clear: () => invoke<void>("clear_logs"),
  onAdded: (cb: () => void): Promise<UnlistenFn> =>
    listen("log:added", () => cb()),
};
