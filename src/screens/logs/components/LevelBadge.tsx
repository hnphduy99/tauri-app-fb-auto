import { cn } from "cn";
import type { LogLevel } from "@/lib/logs-api";

const LEVEL_META: Record<LogLevel, { label: string; className: string }> = {
  info: { label: "Thông tin", className: "bg-muted text-muted-foreground" },
  success: {
    label: "Thành công",
    className: "bg-green-500/15 text-green-600 dark:text-green-400",
  },
  warning: {
    label: "Cảnh báo",
    className: "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400",
  },
  error: { label: "Lỗi", className: "bg-destructive/15 text-destructive" },
};

export const LEVELS = Object.keys(LEVEL_META) as LogLevel[];
export const levelLabel = (l: LogLevel) => LEVEL_META[l]?.label ?? l;

export default function LevelBadge({ level }: { level: LogLevel }) {
  const meta = LEVEL_META[level] ?? LEVEL_META.info;
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
        meta.className,
      )}
    >
      {meta.label}
    </span>
  );
}
