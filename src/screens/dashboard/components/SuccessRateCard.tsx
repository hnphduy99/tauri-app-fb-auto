import { memo } from "react";
import { CheckCircle2 } from "lucide-react";

interface SuccessRateCardProps {
  postsSuccess: number;
  postsPending: number;
  postsFailed: number;
  commentsSuccess: number;
  commentsFailed: number;
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

const SuccessRateCard = memo(function SuccessRateCard({
  postsSuccess,
  postsPending,
  postsFailed,
  commentsSuccess,
  commentsFailed,
}: SuccessRateCardProps) {
  const postsTotal = postsSuccess + postsFailed;
  const postsApproved = Math.max(postsSuccess - postsPending, 0);
  const postRate = pct(postsSuccess, postsTotal);

  const commentsTotal = commentsSuccess + commentsFailed;
  const commentRate = pct(commentsSuccess, commentsTotal);

  return (
    <section className="flex flex-col justify-between rounded-xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center gap-2">
        <CheckCircle2 className="size-4 text-primary" />
        <h2 className="text-sm font-semibold">Tỉ lệ thực thi</h2>
      </div>

      <div className="space-y-5">
        {/* Posting breakdown */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-medium">Đăng bài nhóm</span>
            <span className="font-semibold tabular-nums">
              {postRate}%{" "}
              <span className="font-normal text-muted-foreground">
                ({postsSuccess.toLocaleString("vi-VN")}/
                {postsTotal.toLocaleString("vi-VN")})
              </span>
            </span>
          </div>

          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
            {postsTotal > 0 && (
              <>
                <div
                  className="bg-emerald-500 transition-all"
                  style={{ width: `${pct(postsApproved, postsTotal)}%` }}
                  title={`Đã duyệt: ${postsApproved}`}
                />
                <div
                  className="bg-amber-500 transition-all"
                  style={{ width: `${pct(postsPending, postsTotal)}%` }}
                  title={`Chờ duyệt: ${postsPending}`}
                />
                <div
                  className="bg-destructive transition-all"
                  style={{ width: `${pct(postsFailed, postsTotal)}%` }}
                  title={`Thất bại: ${postsFailed}`}
                />
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-emerald-500" />
              Đã duyệt: <strong className="text-foreground">{postsApproved.toLocaleString("vi-VN")}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-amber-500" />
              Chờ duyệt: <strong className="text-foreground">{postsPending.toLocaleString("vi-VN")}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-destructive" />
              Lỗi: <strong className="text-foreground">{postsFailed.toLocaleString("vi-VN")}</strong>
            </span>
          </div>
        </div>

        {/* Commenting breakdown */}
        <div className="space-y-2 border-t border-border pt-4">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-medium">Comment bài viết</span>
            <span className="font-semibold tabular-nums">
              {commentRate}%{" "}
              <span className="font-normal text-muted-foreground">
                ({commentsSuccess.toLocaleString("vi-VN")}/
                {commentsTotal.toLocaleString("vi-VN")})
              </span>
            </span>
          </div>

          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
            {commentsTotal > 0 && (
              <>
                <div
                  className="bg-blue-500 transition-all"
                  style={{ width: `${pct(commentsSuccess, commentsTotal)}%` }}
                  title={`Thành công: ${commentsSuccess}`}
                />
                <div
                  className="bg-destructive transition-all"
                  style={{ width: `${pct(commentsFailed, commentsTotal)}%` }}
                  title={`Thất bại: ${commentsFailed}`}
                />
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-blue-500" />
              Thành công: <strong className="text-foreground">{commentsSuccess.toLocaleString("vi-VN")}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-destructive" />
              Lỗi: <strong className="text-foreground">{commentsFailed.toLocaleString("vi-VN")}</strong>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
});

export default SuccessRateCard;
