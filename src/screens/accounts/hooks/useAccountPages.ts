import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { pagesApi } from "@/lib/pages-api";
import type { AccountPage } from "../types";

const errorMessage = (e: unknown) => (typeof e === "string" ? e : String(e));

export function useAccountPages(accountId: number | null) {
  const [pages, setPages] = useState<AccountPage[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [switchingId, setSwitchingId] = useState<number | null>(null);

  useEffect(() => {
    if (accountId === null) {
      setPages([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void pagesApi
      .list(accountId)
      .then((list) => !cancelled && setPages(list))
      .catch((e) => !cancelled && toast.error(errorMessage(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  const sync = useCallback(async () => {
    if (accountId === null || syncing) return;
    setSyncing(true);
    try {
      const next = await pagesApi.sync(accountId);
      setPages(next);
      toast.success(`Đã đồng bộ ${next.length} Fanpage`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSyncing(false);
    }
  }, [accountId, syncing]);

  const switchPage = useCallback(async (page: AccountPage) => {
    setSwitchingId(page.id);
    try {
      const updated = await pagesApi.switchTo(page.id);
      setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      toast.success(`Đã chuyển & lưu cookie Fanpage "${page.name}"`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSwitchingId(null);
    }
  }, []);

  const openPage = useCallback(async (page: AccountPage) => {
    try {
      await pagesApi.openBrowser(page.id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  return { pages, loading, syncing, switchingId, sync, switchPage, openPage };
}
