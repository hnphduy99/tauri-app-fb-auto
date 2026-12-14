import { memo } from "react";
import { cn } from "cn";
import type { ScheduleFilter } from "../types";

interface Props {
  value: ScheduleFilter;
  counts: { all: number; post: number; comment: number };
  onChange: (value: ScheduleFilter) => void;
}

const OPTIONS: Array<{ value: ScheduleFilter; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "post", label: "Đăng bài" },
  { value: "comment", label: "Comment" },
];

const ScheduleFilterBar = memo(function ScheduleFilterBar({
  value,
  counts,
  onChange,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80",
            )}
          >
            <span>{opt.label}</span>
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                active
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-background/60 text-muted-foreground",
              )}
            >
              {counts[opt.value]}
            </span>
          </button>
        );
      })}
    </div>
  );
});

export default ScheduleFilterBar;
