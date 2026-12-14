import { campaignsApi } from "@/lib/campaigns-api";
import { ask } from "@tauri-apps/plugin-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Campaign, CampaignInput } from "../types";

const errorMessage = (e: unknown) => (typeof e === "string" ? e : String(e));
const REFRESH_DEBOUNCE_MS = 200;

/** Runs an API action and surfaces its error as a toast. Returns success. */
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

export function useCampaigns() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  console.log("🚀 ~ useCampaigns ~ campaigns:", campaigns);
  const [loading, setLoading] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reload = useCallback(async () => {
    try {
      setCampaigns(await campaignsApi.list());
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    // The runner emits an event per posted group; coalesce into one refresh.
    const unlisten = campaignsApi.onUpdated(() => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void reload(), REFRESH_DEBOUNCE_MS);
    });
    return () => {
      clearTimeout(timer.current);
      void unlisten.then((fn) => fn());
    };
  }, [reload]);

  const save = useCallback(
    async (input: CampaignInput, id?: number) => {
      const ok = await attempt(
        () =>
          id ? campaignsApi.update(id, input) : campaignsApi.create(input),
        id ? "Đã cập nhật chiến dịch" : "Đã tạo chiến dịch",
      );
      if (ok) await reload();
      return ok;
    },
    [reload],
  );

  const remove = useCallback(
    async (c: Campaign) => {
      const confirmed = await ask(
        `Xoá chiến dịch "${c.name}"? Kết quả đăng cũng sẽ bị xoá.`,
        { title: "Xác nhận xoá", kind: "warning" },
      );
      if (confirmed && (await attempt(() => campaignsApi.remove(c.id))))
        await reload();
    },
    [reload],
  );

  const run = useCallback(
    (c: Campaign) => attempt(() => campaignsApi.run(c.id)),
    [],
  );
  const pause = useCallback(
    (c: Campaign) => attempt(() => campaignsApi.pause(c.id)),
    [],
  );
  const resume = useCallback(
    (c: Campaign) => attempt(() => campaignsApi.resume(c.id)),
    [],
  );
  const stop = useCallback(
    (c: Campaign) => attempt(() => campaignsApi.stop(c.id)),
    [],
  );

  const schedule = useCallback(
    async (id: number, scheduledAt: string | null) => {
      const ok = await attempt(
        () => campaignsApi.schedule(id, scheduledAt),
        scheduledAt ? "Đã hẹn lịch chạy" : "Đã huỷ hẹn lịch",
      );
      if (ok) await reload();
      return ok;
    },
    [reload],
  );

  return {
    campaigns,
    loading,
    save,
    remove,
    run,
    pause,
    resume,
    stop,
    schedule,
  };
}
