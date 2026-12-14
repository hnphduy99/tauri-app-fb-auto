import { memo } from "react";
import { CheckCircle2, Clock } from "lucide-react";
import { cn } from "cn";
import type { PostStatus } from "../types";

const META: Record<PostStatus, { label: string; className: string; icon: typeof Clock }> = {
  approved: {
    label: "Đã đăng",
    className: "bg-green-500/15 text-green-600 dark:text-green-400",
    icon: CheckCircle2,
  },
  pending: {
    label: "Chờ duyệt",
    className: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
    icon: Clock,
  },
};

function PostStatusBadge({ status }: { status: PostStatus }) {
  const { label, className, icon: Icon } = META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium",
        className,
      )}
    >
      <Icon className="size-3" />
      {label}
    </span>
  );
}

export default memo(PostStatusBadge);
