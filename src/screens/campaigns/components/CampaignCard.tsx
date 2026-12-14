import { Button } from "@/components/ui/button";
import { formatUtc } from "@/lib/format";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  FileText,
  Flag,
  Link2,
  Pause,
  Pencil,
  Play,
  Square,
  Trash2,
  User,
} from "lucide-react";
import { memo } from "react";
import type { Campaign } from "../types";
import CampaignStatusBadge from "./CampaignStatusBadge";

export interface CampaignActions {
  onRun: (c: Campaign) => void;
  onPause: (c: Campaign) => void;
  onResume: (c: Campaign) => void;
  onStop: (c: Campaign) => void;
  onSchedule: (c: Campaign) => void;
  onResults: (c: Campaign) => void;
  onEdit: (c: Campaign) => void;
  onDelete: (c: Campaign) => void;
}

function Meta({
  icon: Icon,
  className,
  children,
}: {
  icon: typeof User;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <Icon className={`size-4 shrink-0 ${className}`} />
      <span className="truncate">{children}</span>
    </span>
  );
}

function CampaignCard({
  campaign: c,
  ...a
}: { campaign: Campaign } & CampaignActions) {
  const active = c.status === "running" || c.status === "paused";
  return (
    <article className="rounded-xl border bg-card p-5 text-card-foreground">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-xl font-extrabold wrap-break-word uppercase">
          {c.name}
        </h2>
        <CampaignStatusBadge status={c.status} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-b pb-4 text-sm">
        <Meta icon={User} className="text-blue-500">
          {c.accountName}
        </Meta>
        {c.pageName && (
          <Meta icon={Flag} className="text-violet-500">
            Fanpage: {c.pageName}
          </Meta>
        )}
        <Meta icon={FileText} className="text-blue-500">
          {c.contentTitle}
        </Meta>
        <Meta icon={Link2} className="text-blue-500">
          {c.groupCount} Nhóm
        </Meta>
        <span className="inline-flex items-center gap-2">
          <CheckCircle2 className="size-4 text-green-500" />
          <span className="font-semibold">
            {c.successCount}/{c.attemptCount}
          </span>
          <span className="text-xs text-muted-foreground">
            ({c.totalRuns} Đợt đăng)
          </span>
        </span>
        {c.scheduledAt && (
          <Meta icon={CalendarClock} className="text-violet-500">
            Hẹn: {formatUtc(c.scheduledAt)}
          </Meta>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {c.status === "running" && (
            <Button size="sm" variant="secondary" onClick={() => a.onPause(c)}>
              <Pause /> Tạm dừng
            </Button>
          )}
          {c.status === "paused" && (
            <Button
              size="sm"
              variant="secondary"
              className="text-green-500"
              onClick={() => a.onResume(c)}
            >
              <Play /> Tiếp tục
            </Button>
          )}
          {active ? (
            <Button
              size="sm"
              variant="secondary"
              className="text-destructive"
              onClick={() => a.onStop(c)}
            >
              <Square /> Dừng
            </Button>
          ) : (
            <>
              <Button
                size="sm"
                variant="secondary"
                className="text-green-500"
                onClick={() => a.onRun(c)}
              >
                <Play /> Chạy ngay
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => a.onSchedule(c)}
              >
                <CalendarDays /> Hẹn lịch
              </Button>
            </>
          )}
          <Button size="sm" variant="secondary" onClick={() => a.onResults(c)}>
            Xem kết quả
          </Button>
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Sửa chiến dịch"
            disabled={active}
            onClick={() => a.onEdit(c)}
          >
            <Pencil />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            className="text-destructive"
            aria-label="Xoá chiến dịch"
            disabled={active}
            onClick={() => a.onDelete(c)}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
    </article>
  );
}

export default memo(CampaignCard);
