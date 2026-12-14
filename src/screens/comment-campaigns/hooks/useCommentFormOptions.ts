import { useEffect, useState } from "react";
import { accountsApi } from "@/lib/accounts-api";
import { commentCampaignsApi } from "@/lib/comment-campaigns-api";
import type { FbAccount } from "@/screens/accounts/types";
import type { PostedPost } from "../types";

export function useCommentFormOptions(open: boolean) {
  const [accounts, setAccounts] = useState<FbAccount[]>([]);
  const [postedPosts, setPostedPosts] = useState<PostedPost[]>([]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.all([
      accountsApi.list(),
      commentCampaignsApi.listPostedUrls(),
    ]).then(([a, posts]) => {
      if (cancelled) return;
      setAccounts(a);
      setPostedPosts(posts);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return { accounts, postedPosts };
}
