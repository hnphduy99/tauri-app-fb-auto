import { useEffect, useState } from "react";
import { accountsApi } from "@/lib/accounts-api";
import { contentApi } from "@/lib/content-api";
import type { FbAccount } from "@/screens/accounts/types";
import type { PostContent } from "@/screens/content/types";

/** Accounts and contents to pick from; fetched fresh each time the form opens. */
export function useCampaignOptions(open: boolean) {
  const [accounts, setAccounts] = useState<FbAccount[]>([]);
  const [contents, setContents] = useState<PostContent[]>([]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.all([accountsApi.list(), contentApi.list()]).then(([a, c]) => {
      if (cancelled) return;
      setAccounts(a);
      setContents(c);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return { accounts, contents };
}
