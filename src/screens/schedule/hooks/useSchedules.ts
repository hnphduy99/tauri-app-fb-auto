import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { ask } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import { scheduleApi } from "@/lib/schedule-api";
import type { ScheduleItem, ScheduleKind } from "../types";

const errorMessage = (e: unknown) => (typeof e === "string" ? e : String(e));

export function useSchedules() {
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const timerRef = useRef<number | null>(null);

  const reload = useCallback(async () => {
    try {
      setItems(await scheduleApi.list());
    } catch (e) {
      toast.error(`Không thể tải danh sách lịch hẹn: ${errorMessage(e)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    let active = true;
    const unsubs: Array<() => void> = [];

    const debouncedReload = () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        if (active) void reload();
      }, 200);
    };

    Promise.all([
      listen("campaign:updated", debouncedReload),
      listen("comment_campaign:updated", debouncedReload),
    ]).then((fns) => {
      if (!active) fns.forEach((f) => f());
      else unsubs.push(...fns);
    });

    return () => {
      active = false;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      unsubs.forEach((f) => f());
    };
  }, [reload]);

  const setSchedule = useCallback(
    async (kind: ScheduleKind, id: number, scheduledAt: string | null) => {
      try {
        await scheduleApi.setSchedule(kind, id, scheduledAt);
        toast.success(scheduledAt ? "Đã lưu lịch hẹn" : "Đã huỷ lịch hẹn");
        await reload();
        return true;
      } catch (e) {
        toast.error(errorMessage(e));
        return false;
      }
    },
    [reload],
  );

  const cancel = useCallback(
    async (item: ScheduleItem) => {
      const ok = await ask(`Huỷ lịch hẹn cho "${item.name}"?`, {
        title: "Xác nhận huỷ lịch",
        kind: "warning",
      });
      if (!ok) return;
      await setSchedule(item.kind, item.id, null);
    },
    [setSchedule],
  );

  const runNow = useCallback(async (item: ScheduleItem) => {
    try {
      await scheduleApi.runNow(item.kind, item.id);
      toast.success(`Đang chạy "${item.name}"`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  return { items, loading, reload, setSchedule, cancel, runNow };
}
