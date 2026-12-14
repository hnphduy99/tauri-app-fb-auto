import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { toast } from "sonner";
import { dashboardApi } from "@/lib/dashboard-api";
import type { DashboardStats } from "../types";

const LIVE_EVENTS = [
  "account:updated",
  "campaign:updated",
  "comment_campaign:updated",
  "posts:updated",
  "log:added",
] as const;

export function useDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const debounceRef = useRef<number | null>(null);

  const load = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const data = await dashboardApi.getStats();
      setStats(data);
    } catch (err) {
      toast.error(`Không thể tải dữ liệu tổng quan: ${String(err)}`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    let active = true;
    const unsubs: Array<() => void> = [];

    const scheduleRefresh = () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
      debounceRef.current = window.setTimeout(() => {
        if (active) load(true);
      }, 400);
    };

    Promise.all(LIVE_EVENTS.map((ev) => listen(ev, scheduleRefresh))).then(
      (fns) => {
        if (!active) {
          fns.forEach((fn) => fn());
        } else {
          unsubs.push(...fns);
        }
      },
    );

    return () => {
      active = false;
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
      unsubs.forEach((fn) => fn());
    };
  }, [load]);

  const reload = useCallback(() => load(true), [load]);

  return { stats, loading, refreshing, reload };
}
