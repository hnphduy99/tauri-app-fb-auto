import { memo } from "react";
import {
  Calendar,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  FileText,
  Flag,
  ListChecks,
  Pause,
  Pencil,
  Play,
  Square,
  Trash2,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatUtc } from "@/lib/format";
import CampaignStatusBadge from "@/screens/campaigns/components/CampaignStatusBadge";
import type { CommentCampaign } from "../types";

export interface CommentCampaignActions {
  onRun: (c: CommentCampaign) => void;
  onPause: (c: CommentCampaign) => void;
  onResume: (c: CommentCampaign) => void;
  onStop: (c: CommentCampaign) => void;
  onSchedule: (c: CommentCampaign) => void;
  onResults: (c: CommentCampaign) => void;
  onEdit: (c: CommentCampaign) => void;
  onDelete: (c: CommentCampaign) => void;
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

function CommentCampaignCard({
  campaign: c,
  ...a
}: { campaign: CommentCampaign } & CommentCampaignActions) {
  const active = c.status === "running" || c.status === "paused";
  return (
    <article className="rounded-xl border bg-card p-5 text-card-foreground">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-xl font-extrabold break-words uppercase">{c.name}</h2>
        <CampaignStatusBadge status={c.status} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-b pb-4 text-sm">
        <Meta icon={User} className="text-blue-500">
          {c.accountName ?? c.accountContact}
        </Meta>
        {c.pageName && (
          <Meta icon={Flag} className="text-violet-500">
            Fanpage: {c.pageName}
          </Meta>
        )}
        <Meta icon={FileText} className="text-blue-500">
          {c.comments.length} comment
        </Meta>
        <Meta icon={ListChecks} className="text-blue-500">
          {c.postUrls.length} bài đăng
        </Meta>
        <span className="inline-flex items-center gap-2">
          <CheckCircle2 className="size-4 text-green-500" />
          <span className="font-semibold">
            {c.successCount}/{c.attemptCount}
          </span>
        </span>
        <Meta icon={Calendar} className="text-blue-500">
          {formatUtc(c.createdAt)}
        </Meta>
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
            <CalendarCheck /> Xem kết quả
          </Button>
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Sửa chiến dịch comment"
            disabled={active}
            onClick={() => a.onEdit(c)}
          >
            <Pencil />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            className="text-destructive"
            aria-label="Xoá chiến dịch comment"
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

export default memo(CommentCampaignCard);
