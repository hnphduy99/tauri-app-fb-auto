import { memo, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "cn";

interface StatCardProps {
  title: string;
  value: number | string;
  icon: LucideIcon;
  iconClassName?: string;
  subtitle?: ReactNode;
  to?: string;
}

const StatCard = memo(function StatCard({
  title,
  value,
  icon: Icon,
  iconClassName,
  subtitle,
  to,
}: StatCardProps) {
  const navigate = useNavigate();

  return (
    <div
      role={to ? "button" : undefined}
      tabIndex={to ? 0 : undefined}
      onClick={to ? () => navigate(to) : undefined}
      onKeyDown={
        to
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                navigate(to);
              }
            }
          : undefined
      }
      className={cn(
        "group rounded-xl border border-border bg-card p-4 transition-colors",
        to && "cursor-pointer hover:border-primary/40 hover:bg-accent/30",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>
          <p className="text-2xl font-bold tracking-tight tabular-nums">
            {typeof value === "number" ? value.toLocaleString("vi-VN") : value}
          </p>
        </div>
        <div
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary",
            iconClassName,
          )}
        >
          <Icon className="size-4" />
        </div>
      </div>

      {subtitle && (
        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {subtitle}
          </div>
          {to && (
            <ArrowUpRight className="size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
          )}
        </div>
      )}
    </div>
  );
});

export default StatCard;
