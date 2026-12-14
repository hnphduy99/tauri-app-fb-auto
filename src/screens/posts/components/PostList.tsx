import { Loader2 } from "lucide-react";
import { useInfiniteScroll } from "../hooks/useInfiniteScroll";
import type { PostItem } from "../types";
import PostCard, { type PostActions } from "./PostCard";

interface Props extends PostActions {
  posts: PostItem[];
  checkingIds: Set<number>;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
}

export default function PostList({
  posts,
  checkingIds,
  hasMore,
  loadingMore,
  onLoadMore,
  ...actions
}: Props) {
  const sentinelRef = useInfiniteScroll(onLoadMore, hasMore);

  if (posts.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-muted-foreground">
        Chưa có bài đăng nào
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} checking={checkingIds.has(p.id)} {...actions} />
      ))}
      <div ref={sentinelRef} className="flex h-10 items-center justify-center text-xs text-muted-foreground">
        {loadingMore && <Loader2 className="size-4 animate-spin" />}
        {!hasMore && `Đã hiển thị tất cả ${posts.length} bài`}
      </div>
    </div>
  );
}
