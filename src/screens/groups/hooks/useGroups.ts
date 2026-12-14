import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { accountsApi } from "@/lib/accounts-api";
import { groupsApi } from "@/lib/groups-api";
import type { FbAccount } from "@/screens/accounts/types";
import type { AccountGroup } from "../types";

const SEARCH_DEBOUNCE_MS = 250;
const errorMessage = (e: unknown) => (typeof e === "string" ? e : String(e));

export function useGroups() {
  const [accounts, setAccounts] = useState<FbAccount[]>([]);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [groups, setGroups] = useState<AccountGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    void accountsApi
      .list()
      .then((list) => {
        if (cancelled) return;
        setAccounts(list);
        const preferred = list.find((a) => a.status === "ok") ?? list[0];
        setAccountId(preferred?.id ?? null);
        if (!preferred) setLoading(false);
      })
      .catch((e) => {
        if (!cancelled) {
          toast.error(errorMessage(e));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const reload = useCallback(async () => {
    if (accountId === null) {
      setGroups([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setGroups(await groupsApi.list(accountId, debouncedSearch));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [accountId, debouncedSearch]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const sync = useCallback(async () => {
    if (accountId === null || syncing) return;
    setSyncing(true);
    try {
      const res = await groupsApi.sync(accountId);
      setGroups(
        debouncedSearch
          ? await groupsApi.list(accountId, debouncedSearch)
          : res.groups,
      );
      const label =
        res.totalJoined !== null
          ? `Đã đồng bộ ${res.fetchedCount}/${res.totalJoined} nhóm`
          : `Đã đồng bộ ${res.fetchedCount} nhóm`;
      toast.success(label);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSyncing(false);
    }
  }, [accountId, syncing, debouncedSearch]);

  const remove = useCallback(async (group: AccountGroup) => {
    try {
      await groupsApi.remove(group.id);
      setGroups((prev) => prev.filter((g) => g.id !== group.id));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  const openGroup = useCallback(async (group: AccountGroup) => {
    try {
      await groupsApi.openBrowser(group.id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  return {
    accounts,
    accountId,
    setAccountId,
    groups,
    loading,
    syncing,
    search,
    setSearch,
    sync,
    remove,
    openGroup,
  };
}
