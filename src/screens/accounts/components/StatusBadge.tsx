import { cn } from "cn";
import { Loader2 } from "lucide-react";
import type { FbAccount } from "../types";

const STATUS_META: Record<
  FbAccount["status"],
  { label: string; className: string }
> = {
  pending: {
    label: "Chưa đăng nhập",
    className: "bg-muted text-muted-foreground",
  },
  checking: {
    label: "Đang kiểm tra",
    className: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  },
  ok: {
    label: "Đã đăng nhập",
    className: "bg-green-500/15 text-green-600 dark:text-green-400",
  },
  failed: {
    label: "Lỗi",
    className: "bg-destructive/15 text-destructive",
  },
};

export default function StatusBadge({ status }: { status: FbAccount["status"] }) {
  const meta = STATUS_META[status] ?? STATUS_META.pending;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        meta.className,
      )}
    >
      {status === "checking" ? (
        <Loader2 className="size-3 animate-spin" />
      ) : (
        <span className="size-1.5 rounded-full bg-current" />
      )}
      {meta.label}
    </span>
  );
}
