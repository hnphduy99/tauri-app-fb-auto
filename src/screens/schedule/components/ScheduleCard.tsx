import { memo } from "react";
import {
  CalendarClock,
  Flag,
  Layers,
  MessageCircle,
  Play,
  Rocket,
  Trash2,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatUtc } from "@/lib/format";
import type { ScheduleItem } from "../types";

interface Props {
  item: ScheduleItem;
  onRunNow: (item: ScheduleItem) => void;
  onEditTime: (item: ScheduleItem) => void;
  onCancel: (item: ScheduleItem) => void;
}

function formatCountdown(utc: string): string {
  const diffMs = new Date(utc.replace(" ", "T") + "Z").getTime() - Date.now();
  if (diffMs <= 0) return "Sắp chạy...";
  const totalMins = Math.ceil(diffMs / 60000);
  if (totalMins < 60) return `Còn ${totalMins} phút`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) return mins > 0 ? `Còn ${hours}g ${mins}p` : `Còn ${hours} giờ`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `Còn ${days} ngày ${remHours}g` : `Còn ${days} ngày`;
}

const ScheduleCard = memo(function ScheduleCard({
  item,
  onRunNow,
  onEditTime,
  onCancel,
}: Props) {
  const isPost = item.kind === "post";

  return (
    <article className="rounded-xl border border-border bg-card p-5 text-card-foreground">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={
                isPost
                  ? "inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2.5 py-0.5 text-xs font-medium text-blue-600 dark:text-blue-400"
                  : "inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-xs font-medium text-violet-600 dark:text-violet-400"
              }
            >
              {isPost ? (
                <Rocket className="size-3" />
              ) : (
                <MessageCircle className="size-3" />
              )}
              {isPost ? "Đăng bài" : "Comment"}
            </span>
            <h2 className="text-lg font-extrabold break-words uppercase">
              {item.name}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <User className="size-3.5 text-blue-500" />
              {item.accountName ?? item.accountContact}
            </span>
            {item.pageName && (
              <span className="inline-flex items-center gap-1.5">
                <Flag className="size-3.5 text-violet-500" />
                Fanpage: {item.pageName}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Layers className="size-3.5 text-blue-500" />
              {item.targetSummary}
            </span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-600 tabular-nums dark:text-amber-400">
            <CalendarClock className="size-3.5" />
            {formatUtc(item.scheduledAt)}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {formatCountdown(item.scheduledAt)}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3.5">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            className="text-green-600 dark:text-green-400"
            onClick={() => onRunNow(item)}
          >
            <Play className="size-3.5" />
            Chạy ngay
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onEditTime(item)}
          >
            <CalendarClock className="size-3.5" />
            Đổi giờ
          </Button>
        </div>

        <Button
          size="sm"
          variant="outline"
          className="text-destructive"
          onClick={() => onCancel(item)}
        >
          <Trash2 className="size-3.5" />
          Huỷ lịch
        </Button>
      </div>
    </article>
  );
});

export default ScheduleCard;
