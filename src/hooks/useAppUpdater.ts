import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { toast } from "sonner";

export type UpdateStatus =
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "up-to-date"
  | "error";

export function useAppUpdater() {
  const [status, setStatus] = useState<UpdateStatus>("idle");
  const [update, setUpdate] = useState<Update | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string>("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const checkingRef = useRef(false);

  const checkForUpdate = useCallback(async (silent = false) => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setStatus("checking");
    setError("");
    try {
      const result = await check();
      if (result) {
        setUpdate(result);
        setStatus("available");
        setDialogOpen(true);
        if (silent) {
          toast.info(`Có phiên bản mới v${result.version}`, {
            action: {
              label: "Xem",
              onClick: () => setDialogOpen(true),
            },
          });
        }
      } else {
        setUpdate(null);
        setStatus("up-to-date");
        if (!silent) {
          toast.success("Bạn đang sử dụng phiên bản mới nhất");
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setStatus("error");
      setError(msg);
      if (!silent) {
        toast.error(`Không thể kiểm tra cập nhật: ${msg}`);
      }
    } finally {
      checkingRef.current = false;
    }
  }, []);

  const installUpdate = useCallback(async () => {
    if (!update) return;
    setStatus("downloading");
    setProgress(0);
    setError("");
    let totalBytes = 0;
    let downloadedBytes = 0;

    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          totalBytes = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloadedBytes += event.data.chunkLength;
          if (totalBytes > 0) {
            setProgress(Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)));
          }
        } else if (event.event === "Finished") {
          setProgress(100);
        }
      });
      toast.success("Đã cài đặt bản cập nhật, đang khởi động lại...");
      await relaunch();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setStatus("error");
      setError(msg);
      toast.error(`Cập nhật thất bại: ${msg}`);
    }
  }, [update]);

  // Silent startup check (5s after launch) + System Tray listener
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkForUpdate(true);
    }, 5000);

    const unlisten = listen("system:check-update", () => {
      void checkForUpdate(false);
    });

    return () => {
      window.clearTimeout(timer);
      void unlisten.then((fn) => fn());
    };
  }, [checkForUpdate]);

  return {
    status,
    update,
    progress,
    error,
    dialogOpen,
    setDialogOpen,
    checkForUpdate,
    installUpdate,
  };
}
