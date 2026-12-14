import { memo } from "react";
import { useNavigate } from "react-router-dom";
import { ScrollText, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatUtc } from "@/lib/format";
import LevelBadge from "@/screens/logs/components/LevelBadge";
import type { RecentLogItem } from "../types";

interface RecentActivityProps {
  logs: RecentLogItem[];
}

const RecentActivity = memo(function RecentActivity({
  logs,
}: RecentActivityProps) {
  const navigate = useNavigate();

  return (
    <section className="flex flex-col rounded-xl border border-border bg-card p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ScrollText className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Nhật ký gần nhất</h2>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-xs text-muted-foreground"
          onClick={() => navigate("/logs")}
        >
          Xem tất cả
          <ArrowRight className="size-3.5" />
        </Button>
      </div>

      {logs.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border py-8 text-xs text-muted-foreground">
          Chưa có nhật ký hoạt động nào
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {logs.map((log) => (
            <li
              key={log.id}
              className="flex flex-col gap-1 py-2.5 first:pt-1 last:pb-0"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <LevelBadge level={log.level} />
                  <span className="truncate text-xs font-medium text-muted-foreground">
                    {log.accountContact ?? log.action}
                  </span>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                  {formatUtc(log.createdAt)}
                </span>
              </div>
              <p className="line-clamp-1 text-xs text-foreground/90" title={log.message}>
                {log.message}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});

export default RecentActivity;
