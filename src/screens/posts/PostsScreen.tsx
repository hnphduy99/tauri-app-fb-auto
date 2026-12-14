import { RefreshCw } from "lucide-react";
import HeaderTitle from "@/components/HeaderTitle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import DeletePostDialog from "./components/DeletePostDialog";
import PostList from "./components/PostList";
import PostsToolbar from "./components/PostsToolbar";
import { usePosts } from "./hooks/usePosts";

export default function PostsScreen() {
  const p = usePosts();
  const busy = p.checkingIds.size > 0;

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <HeaderTitle title={"Danh sách bài đã đăng"} />
        <Button
          variant="outline"
          className="text-orange-500"
          disabled={busy || p.pendingTotal === 0}
          onClick={() => void p.checkAll()}
        >
          <RefreshCw className={busy ? "animate-spin" : undefined} />
          Kiểm tra tất cả ({p.pendingTotal})
        </Button>
      </div>

      <PostsToolbar
        search={p.search}
        onSearchChange={p.setSearch}
        campaigns={p.campaigns}
        campaignId={p.campaignId}
        onCampaignChange={p.setCampaignId}
      />

      {p.loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <PostList
          posts={p.items}
          checkingIds={p.checkingIds}
          hasMore={p.hasMore}
          loadingMore={p.loadingMore}
          onLoadMore={() => void p.loadMore()}
          onOpen={p.openPost}
          onCheck={p.check}
          onDelete={p.requestDelete}
        />
      )}

      <DeletePostDialog
        post={p.deletingPost}
        deleting={p.deleting}
        onClose={p.closeDelete}
        onConfirm={() => void p.confirmDelete()}
      />
    </div>
  );
}
