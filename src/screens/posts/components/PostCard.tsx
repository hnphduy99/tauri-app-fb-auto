import { memo } from "react";
import { RefreshCw, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatUtc } from "@/lib/format";
import type { PostItem } from "../types";
import PostStatusBadge from "./PostStatusBadge";

export interface PostActions {
  onOpen: (post: PostItem) => void;
  onCheck: (post: PostItem) => void;
  onDelete: (post: PostItem) => void;
}

interface Props extends PostActions {
  post: PostItem;
  checking: boolean;
}

function PostCard({ post, checking, onOpen, onCheck, onDelete }: Props) {
  return (
    <article className="rounded-xl border bg-card p-4 text-card-foreground">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <button
            type="button"
            title="Mở bằng tài khoản đã đăng"
            onClick={() => onOpen(post)}
            className="block max-w-full truncate text-left text-sm font-medium text-violet-500 hover:underline"
          >
            {post.postUrl}
          </button>
          <PostStatusBadge status={post.status} />
        </div>

        <div className="flex shrink-0 gap-2">
          {post.status === "pending" && (
            <Button
              size="sm"
              variant="outline"
              className="text-orange-500"
              disabled={checking}
              onClick={() => onCheck(post)}
            >
              <RefreshCw className={checking ? "animate-spin" : undefined} />
              Kiểm tra duyệt
            </Button>
          )}
          <Button
            size="icon-sm"
            variant="outline"
            className="text-destructive"
            aria-label="Xoá bài đăng"
            disabled={checking}
            onClick={() => onDelete(post)}
          >
            <Trash2 />
          </Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-x-8 gap-y-2 text-sm">
        <p className="min-w-0 flex-1 basis-64 wrap-break-word">
          <span className="font-semibold">Chiến dịch:</span> {post.campaignName}
        </p>
        <p>
          <span className="font-semibold">Ngày đăng:</span> {formatUtc(post.createdAt)}
        </p>
        <span className="inline-flex items-center gap-2">
          <User className="size-4 text-blue-500" />
          {post.accountContact}
        </span>
      </div>
    </article>
  );
}

export default memo(PostCard);
