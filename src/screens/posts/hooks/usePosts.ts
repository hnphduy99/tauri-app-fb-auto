import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { campaignsApi } from "@/lib/campaigns-api";
import { postsApi } from "@/lib/posts-api";
import type { Campaign } from "@/screens/campaigns/types";
import type { PostItem } from "../types";

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;
const REFRESH_DEBOUNCE_MS = 200;

const errorMessage = (e: unknown) => (typeof e === "string" ? e : String(e));

export function usePosts() {
  const [items, setItems] = useState<PostItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [campaignId, setCampaignId] = useState<number | undefined>();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [checkingIds, setCheckingIds] = useState<Set<number>>(new Set());
  const [deletingPost, setDeletingPost] = useState<PostItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Responses of superseded requests (older filter/search) are ignored.
  const requestId = useRef(0);
  const itemsLength = useRef(0);
  itemsLength.current = items.length;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    void campaignsApi.list().then(setCampaigns).catch(() => undefined);
  }, []);

  /** Loads from `offset 0` up to `limit` rows and replaces the list. */
  const loadFirst = useCallback(
    async (limit: number, showSkeleton: boolean) => {
      const id = ++requestId.current;
      if (showSkeleton) setLoading(true);
      try {
        const page = await postsApi.list({
          search: debouncedSearch,
          campaignId,
          offset: 0,
          limit,
        });
        if (id !== requestId.current) return;
        setItems(page.items);
        setTotal(page.total);
        setPendingTotal(page.pendingTotal);
      } catch (e) {
        if (id === requestId.current) toast.error(errorMessage(e));
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [debouncedSearch, campaignId],
  );

  // Filter / search changed → back to the first page.
  useEffect(() => {
    void loadFirst(PAGE_SIZE, true);
  }, [loadFirst]);

  const loadMore = useCallback(async () => {
    if (loadingMore || loading || items.length >= total) return;
    const id = requestId.current;
    setLoadingMore(true);
    try {
      const page = await postsApi.list({
        search: debouncedSearch,
        campaignId,
        offset: items.length,
        limit: PAGE_SIZE,
      });
      if (id !== requestId.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...page.items.filter((p) => !seen.has(p.id))];
      });
      setTotal(page.total);
      setPendingTotal(page.pendingTotal);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, loading, items.length, total, debouncedSearch, campaignId]);

  // Backend events: re-fetch what is currently loaded (no skeleton flash).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unUpdated = postsApi.onUpdated(() => {
      clearTimeout(timer);
      timer = setTimeout(
        () => void loadFirst(Math.max(itemsLength.current, PAGE_SIZE), false),
        REFRESH_DEBOUNCE_MS,
      );
    });
    const unChecking = postsApi.onChecking((ids) => setCheckingIds(new Set(ids)));
    void postsApi.listChecking().then((ids) => setCheckingIds(new Set(ids)));
    return () => {
      clearTimeout(timer);
      void unUpdated.then((fn) => fn());
      void unChecking.then((fn) => fn());
    };
  }, [loadFirst]);

  const requestDelete = useCallback((post: PostItem) => {
    setDeletingPost(post);
  }, []);

  const closeDelete = useCallback(() => {
    if (!deleting) setDeletingPost(null);
  }, [deleting]);

  const confirmDelete = useCallback(async () => {
    if (!deletingPost || deleting) return;
    setDeleting(true);
    try {
      await postsApi.remove(deletingPost.id);
      toast.success("Đã xoá bài đăng");
      setDeletingPost(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDeleting(false);
    }
  }, [deletingPost, deleting]);

  const check = useCallback(async (post: PostItem) => {
    try {
      if ((await postsApi.check(post.id)) === 0) {
        toast.info("Bài này không cần kiểm tra hoặc đang được kiểm tra");
      }
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  const checkAll = useCallback(async () => {
    try {
      const queued = await postsApi.checkAll(campaignId);
      toast.info(queued === 0 ? "Không có bài nào cần kiểm tra" : `Đang kiểm tra ${queued} bài chờ duyệt`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, [campaignId]);

  const openPost = useCallback(async (post: PostItem) => {
    try {
      await campaignsApi.openAsAccount(post.accountId, post.postUrl);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }, []);

  return {
    items,
    total,
    pendingTotal,
    loading,
    loadingMore,
    hasMore: items.length < total,
    search,
    setSearch,
    campaignId,
    setCampaignId,
    campaigns,
    checkingIds,
    deletingPost,
    deleting,
    loadMore,
    requestDelete,
    closeDelete,
    confirmDelete,
    check,
    checkAll,
    openPost,
  };
}
