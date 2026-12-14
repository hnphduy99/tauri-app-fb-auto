import { useNavigate } from "react-router-dom";
import {
  FileText,
  Flag,
  FolderKanban,
  Link2,
  MessageSquare,
  RefreshCw,
  Rocket,
  Users,
  UsersRound,
} from "lucide-react";
import { cn } from "cn";
import HeaderTitle from "@/components/HeaderTitle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "./hooks/useDashboard";
import StatCard from "./components/StatCard";
import ActivityChart from "./components/ActivityChart";
import SuccessRateCard from "./components/SuccessRateCard";
import UpcomingSchedules from "./components/UpcomingSchedules";
import RecentActivity from "./components/RecentActivity";

export default function DashboardScreen() {
  const navigate = useNavigate();
  const { stats, loading, refreshing, reload } = useDashboard();

  const runningTotal =
    (stats?.postCampaignsRunning ?? 0) + (stats?.commentCampaignsRunning ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <HeaderTitle title="Tổng quan" />
        <Button
          variant="outline"
          size="sm"
          onClick={reload}
          disabled={loading || refreshing}
          className="gap-2"
        >
          <RefreshCw
            className={cn("size-4", (loading || refreshing) && "animate-spin")}
          />
          Làm mới
        </Button>
      </div>

      {loading && !stats ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-60 rounded-xl" />
            <Skeleton className="h-60 rounded-xl" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-64 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
        </div>
      ) : stats ? (
        <>
          {/* Primary KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Tài khoản Facebook"
              value={stats.accountsTotal}
              icon={Users}
              iconClassName="bg-blue-500/15 text-blue-600 dark:text-blue-400"
              to="/accounts"
              subtitle={
                <>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {stats.accountsOk} hoạt động
                  </span>
                  {stats.accountsFailed > 0 && (
                    <span className="text-destructive">
                      {stats.accountsFailed} lỗi
                    </span>
                  )}
                </>
              }
            />

            <StatCard
              title="Bài đã đăng"
              value={stats.postsSuccess}
              icon={Link2}
              iconClassName="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              to="/posts"
              subtitle={
                <>
                  <span className="text-amber-600 dark:text-amber-400">
                    {stats.postsPending} chờ duyệt
                  </span>
                  {stats.postsFailed > 0 && (
                    <span className="text-destructive">
                      {stats.postsFailed} lỗi
                    </span>
                  )}
                </>
              }
            />

            <StatCard
              title="Lượt comment"
              value={stats.commentsSuccess}
              icon={MessageSquare}
              iconClassName="bg-violet-500/15 text-violet-600 dark:text-violet-400"
              to="/comment-campaigns"
              subtitle={
                stats.commentsFailed > 0 ? (
                  <span className="text-destructive">
                    {stats.commentsFailed} thất bại
                  </span>
                ) : (
                  <span>Không có lỗi</span>
                )
              }
            />

            <StatCard
              title="Chiến dịch đang chạy"
              value={runningTotal}
              icon={Rocket}
              iconClassName="bg-amber-500/15 text-amber-600 dark:text-amber-400"
              to="/campaigns"
              subtitle={
                <>
                  <span>{stats.postCampaignsScheduled} hẹn lịch</span>
                  <span>
                    {stats.postCampaignsTotal + stats.commentCampaignsTotal} tổng
                  </span>
                </>
              }
            />
          </div>

          {/* Resource summary strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => navigate("/accounts")}
              className="flex items-center justify-between rounded-lg border border-border bg-card/60 px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/30"
            >
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <Flag className="size-3.5 text-primary" />
                Fanpage đã đồng bộ
              </span>
              <span className="text-sm font-semibold tabular-nums">
                {stats.pagesTotal.toLocaleString("vi-VN")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/groups")}
              className="flex items-center justify-between rounded-lg border border-border bg-card/60 px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/30"
            >
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <UsersRound className="size-3.5 text-primary" />
                Nhóm Facebook
              </span>
              <span className="text-sm font-semibold tabular-nums">
                {stats.groupsTotal.toLocaleString("vi-VN")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/content")}
              className="flex items-center justify-between rounded-lg border border-border bg-card/60 px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/30"
            >
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <FileText className="size-3.5 text-primary" />
                Mẫu nội dung
              </span>
              <span className="text-sm font-semibold tabular-nums">
                {stats.contentsTotal.toLocaleString("vi-VN")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/campaigns")}
              className="flex items-center justify-between rounded-lg border border-border bg-card/60 px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/30"
            >
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <FolderKanban className="size-3.5 text-primary" />
                Chiến dịch (Đăng / Cmt)
              </span>
              <span className="text-sm font-semibold tabular-nums">
                {stats.postCampaignsTotal} / {stats.commentCampaignsTotal}
              </span>
            </button>
          </div>

          {/* Analytics row */}
          <div className="grid gap-4 lg:grid-cols-2">
            <ActivityChart daily={stats.daily} />
            <SuccessRateCard
              postsSuccess={stats.postsSuccess}
              postsPending={stats.postsPending}
              postsFailed={stats.postsFailed}
              commentsSuccess={stats.commentsSuccess}
              commentsFailed={stats.commentsFailed}
            />
          </div>

          {/* Operational feed row */}
          <div className="grid gap-4 lg:grid-cols-2">
            <UpcomingSchedules items={stats.upcomingSchedules} />
            <RecentActivity logs={stats.recentLogs} />
          </div>
        </>
      ) : null}
    </div>
  );
}
