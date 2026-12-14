import { memo, useMemo } from "react";
import { BarChart3 } from "lucide-react";
import type { DailyStat } from "../types";

interface ActivityChartProps {
  daily: DailyStat[];
}

function formatDayLabel(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

const ActivityChart = memo(function ActivityChart({ daily }: ActivityChartProps) {
  const { maxVal, totalPosts, totalComments } = useMemo(() => {
    let max = 0;
    let posts = 0;
    let comments = 0;
    for (const d of daily) {
      max = Math.max(max, d.postsOk, d.commentsOk);
      posts += d.postsOk;
      comments += d.commentsOk;
    }
    return { maxVal: Math.max(max, 1), totalPosts: posts, totalComments: comments };
  }, [daily]);

  const hasActivity = totalPosts > 0 || totalComments > 0;

  return (
    <section className="flex flex-col rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Hoạt động 7 ngày gần đây</h2>
        </div>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-blue-500" />
            Bài đăng ({totalPosts.toLocaleString("vi-VN")})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-emerald-500" />
            Comment ({totalComments.toLocaleString("vi-VN")})
          </span>
        </div>
      </div>

      {!hasActivity ? (
        <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
          Chưa có hoạt động đăng bài hoặc comment trong 7 ngày qua
        </div>
      ) : (
        <div className="grid h-44 grid-cols-7 items-end gap-2 pt-4">
          {daily.map((day) => {
            const postPct = Math.round((day.postsOk / maxVal) * 100);
            const cmtPct = Math.round((day.commentsOk / maxVal) * 100);
            const tooltip = [
              `Ngày ${formatDayLabel(day.date)}`,
              `Bài đăng: ${day.postsOk} thành công / ${day.postsFail} lỗi`,
              `Comment: ${day.commentsOk} thành công / ${day.commentsFail} lỗi`,
            ].join("\n");

            return (
              <div
                key={day.date}
                title={tooltip}
                className="flex h-full flex-col items-center justify-end gap-1.5"
              >
                <div className="flex w-full flex-1 items-end justify-center gap-1.5">
                  <div className="flex h-full w-3.5 flex-col items-center justify-end sm:w-4">
                    {day.postsOk > 0 && (
                      <span className="mb-1 text-[10px] font-medium text-muted-foreground tabular-nums">
                        {day.postsOk}
                      </span>
                    )}
                    <div
                      className="w-full rounded-t bg-blue-500/85 transition-all hover:bg-blue-500"
                      style={{
                        height: day.postsOk > 0 ? `${Math.max(postPct, 8)}%` : "2px",
                        opacity: day.postsOk > 0 ? 1 : 0.2,
                      }}
                    />
                  </div>
                  <div className="flex h-full w-3.5 flex-col items-center justify-end sm:w-4">
                    {day.commentsOk > 0 && (
                      <span className="mb-1 text-[10px] font-medium text-muted-foreground tabular-nums">
                        {day.commentsOk}
                      </span>
                    )}
                    <div
                      className="w-full rounded-t bg-emerald-500/85 transition-all hover:bg-emerald-500"
                      style={{
                        height: day.commentsOk > 0 ? `${Math.max(cmtPct, 8)}%` : "2px",
                        opacity: day.commentsOk > 0 ? 1 : 0.2,
                      }}
                    />
                  </div>
                </div>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {formatDayLabel(day.date)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});

export default ActivityChart;
