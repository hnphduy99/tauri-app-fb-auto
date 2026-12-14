import { useCallback, useEffect, useRef, useState } from "react";
import { ask } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import { commentCampaignsApi } from "@/lib/comment-campaigns-api";
import type { CommentCampaign, CommentCampaignInput } from "../types";

const errorMessage = (e: unknown) => (typeof e === "string" ? e : String(e));
const REFRESH_DEBOUNCE_MS = 200;

async function attempt(action: () => Promise<unknown>, success?: string) {
  try {
    await action();
    if (success) toast.success(success);
    return true;
  } catch (e) {
    toast.error(errorMessage(e));
    return false;
  }
}

export function useCommentCampaigns() {
  const [campaigns, setCampaigns] = useState<CommentCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reload = useCallback(async () => {
    try {
      setCampaigns(await commentCampaignsApi.list());
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    const unlisten = commentCampaignsApi.onUpdated(() => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void reload(), REFRESH_DEBOUNCE_MS);
    });
    return () => {
      clearTimeout(timer.current);
      void unlisten.then((fn) => fn());
    };
  }, [reload]);

  const save = useCallback(
    async (input: CommentCampaignInput, id?: number) => {
      const ok = await attempt(
        () =>
          id
            ? commentCampaignsApi.update(id, input)
            : commentCampaignsApi.create(input),
        id ? "Đã cập nhật chiến dịch comment" : "Đã tạo chiến dịch comment",
      );
      if (ok) await reload();
      return ok;
    },
    [reload],
  );

  const remove = useCallback(
    async (c: CommentCampaign) => {
      const confirmed = await ask(
        `Xoá chiến dịch "${c.name}"? Kết quả comment cũng sẽ bị xoá.`,
        { title: "Xác nhận xoá", kind: "warning" },
      );
      if (confirmed && (await attempt(() => commentCampaignsApi.remove(c.id)))) {
        await reload();
      }
    },
    [reload],
  );

  const schedule = useCallback(
    (id: number, scheduledAt: string | null) =>
      attempt(
        () => commentCampaignsApi.schedule(id, scheduledAt),
        scheduledAt ? "Đã lưu lịch hẹn" : "Đã huỷ lịch hẹn",
      ),
    [],
  );

  const run = useCallback((c: CommentCampaign) => attempt(() => commentCampaignsApi.run(c.id)), []);
  const pause = useCallback((c: CommentCampaign) => attempt(() => commentCampaignsApi.pause(c.id)), []);
  const resume = useCallback((c: CommentCampaign) => attempt(() => commentCampaignsApi.resume(c.id)), []);
  const stop = useCallback((c: CommentCampaign) => attempt(() => commentCampaignsApi.stop(c.id)), []);

  return { campaigns, loading, save, remove, schedule, run, pause, resume, stop };
}
