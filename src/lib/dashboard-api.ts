import { invoke } from "@tauri-apps/api/core";
import type { DashboardStats } from "@/screens/dashboard/types";

export const dashboardApi = {
  getStats: () => invoke<DashboardStats>("get_dashboard_stats"),
};
