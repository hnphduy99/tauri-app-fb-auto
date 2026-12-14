import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { accountEvents, accountsApi } from "@/lib/accounts-api";
import type { AccountFormValues } from "../schema";
import type { FbAccount } from "../types";

const errorMessage = (e: unknown) => (typeof e === "string" ? e : String(e));

/** Keep previous object references for unchanged rows so memoized rows skip re-render. */
function keepStable(prev: FbAccount[], next: FbAccount[]): FbAccount[] {
  const byId = new Map(prev.map((a) => [a.id, a]));
  return next.map((n) => {
    const old = byId.get(n.id);
    return old && JSON.stringify(old) === JSON.stringify(n) ? old : n;
  });
}

export function useAccounts() {
  const [accounts, setAccounts] = useState<FbAccount[]>([]);

  const reload = useCallback(async () => {
    try {
      const next = await accountsApi.list();
      setAccounts((prev) => keepStable(prev, next));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void reload();
    const unlisten = accountEvents.onUpdated(() => void reload());
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [reload]);

  const add = useCallback(
    async (values: AccountFormValues) => {
      try {
        await accountsApi.create(values);
        await reload();
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [reload],
  );

  const update = useCallback(
    async (id: number, values: AccountFormValues) => {
      try {
        await accountsApi.update(id, values);
        await reload();
        toast.success("Đã cập nhật tài khoản");
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [reload],
  );

  const check = useCallback(async (account: FbAccount) => {
    try {
      await accountsApi.check(account.id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  const remove = useCallback(
    async (account: FbAccount) => {
      try {
        await accountsApi.remove(account.id);
        await reload();
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [reload],
  );

  return { accounts, add, update, check, remove };
}
