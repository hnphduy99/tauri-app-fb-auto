import { logsApi, type ActivityLog, type LogLevel } from "@/lib/logs-api";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

const REFRESH_DEBOUNCE_MS = 250;

export function useLogs() {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [level, setLevel] = useState<LogLevel | undefined>();

  const reload = useCallback(async () => {
    try {
      // API returns newest first; show oldest → newest like a console.
      setLogs(await logsApi.list({ level }));
    } catch (e) {
      toast.error(String(e));
    }
  }, [level]);

  useEffect(() => {
    void reload();
    // Automation can emit bursts of logs; coalesce them into one refresh.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unlisten = logsApi.onAdded(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), REFRESH_DEBOUNCE_MS);
    });
    return () => {
      clearTimeout(timer);
      void unlisten.then((fn) => fn());
    };
  }, [reload]);

  const clear = useCallback(async () => {
    try {
      await logsApi.clear();
    } catch (e) {
      toast.error(String(e));
    }
  }, []);

  return { logs, level, setLevel, clear };
}
