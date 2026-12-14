import { memo } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "cn";
import type { CampaignStatus } from "../types";

const META: Record<CampaignStatus, { label: string; className: string }> = {
  idle: { label: "Chưa chạy", className: "bg-muted text-muted-foreground" },
  running: { label: "Đang chạy", className: "bg-blue-500/15 text-blue-600 dark:text-blue-400" },
  paused: { label: "Tạm dừng", className: "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400" },
  completed: { label: "Hoàn thành", className: "bg-green-500/15 text-green-600 dark:text-green-400" },
  stopped: { label: "Đã dừng", className: "bg-orange-500/15 text-orange-600 dark:text-orange-400" },
  failed: { label: "Lỗi", className: "bg-destructive/15 text-destructive" },
};

function CampaignStatusBadge({ status }: { status: CampaignStatus }) {
  const meta = META[status] ?? META.idle;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
        meta.className,
      )}
    >
      {status === "running" && <Loader2 className="size-3 animate-spin" />}
      {meta.label}
    </span>
  );
}

export default memo(CampaignStatusBadge);
