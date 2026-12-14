import { memo } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarClock, ArrowRight, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatUtc } from "@/lib/format";
import type { ScheduledItem } from "../types";

interface UpcomingSchedulesProps {
  items: ScheduledItem[];
}

const UpcomingSchedules = memo(function UpcomingSchedules({
  items,
}: UpcomingSchedulesProps) {
  const navigate = useNavigate();

  return (
    <section className="flex flex-col rounded-xl border border-border bg-card p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Lịch chạy sắp tới</h2>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-xs text-muted-foreground"
          onClick={() => navigate("/schedule")}
        >
          Xem lịch hẹn
          <ArrowRight className="size-3.5" />
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border py-8 text-xs text-muted-foreground">
          Không có chiến dịch nào đang hẹn lịch
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li
              key={`${item.kind}-${item.id}`}
              className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={
                      item.kind === "post"
                        ? "shrink-0 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400"
                        : "shrink-0 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-medium text-violet-600 dark:text-violet-400"
                    }
                  >
                    {item.kind === "post" ? "Đăng bài" : "Comment"}
                  </span>
                  <p className="truncate text-sm font-medium uppercase">
                    {item.name}
                  </p>
                </div>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <User className="size-3 shrink-0" />
                  <span className="truncate">{item.accountContact}</span>
                </p>
              </div>
              <span className="shrink-0 rounded-md bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-600 tabular-nums dark:text-amber-400">
                {formatUtc(item.scheduledAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});

export default UpcomingSchedules;
