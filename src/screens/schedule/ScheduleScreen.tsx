import { useCallback, useMemo, useState } from "react";
import { CalendarDays, Plus } from "lucide-react";
import HeaderTitle from "@/components/HeaderTitle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ScheduleDialog from "@/screens/campaigns/components/ScheduleDialog";
import { useSchedules } from "./hooks/useSchedules";
import ScheduleFilterBar from "./components/ScheduleFilterBar";
import ScheduleCard from "./components/ScheduleCard";
import CreateScheduleDialog from "./components/CreateScheduleDialog";
import type { ScheduleFilter, ScheduleItem } from "./types";

export default function ScheduleScreen() {
  const { items, loading, setSchedule, cancel, runNow } = useSchedules();
  const [filter, setFilter] = useState<ScheduleFilter>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleItem | null>(null);

  const counts = useMemo(() => {
    let post = 0;
    let comment = 0;
    for (const item of items) {
      if (item.kind === "post") post++;
      else comment++;
    }
    return { all: items.length, post, comment };
  }, [items]);

  const filtered = useMemo(
    () => (filter === "all" ? items : items.filter((i) => i.kind === filter)),
    [items, filter],
  );

  const handleUpdateTime = useCallback(
    (id: number, scheduledAt: string | null) => {
      if (!editing) return Promise.resolve(false);
      return setSchedule(editing.kind, id, scheduledAt);
    },
    [editing, setSchedule],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <HeaderTitle title="Lịch hẹn" />
        <Button onClick={() => setCreateOpen(true)}>
          <Plus size={16} />
          Tạo lịch hẹn
        </Button>
      </div>

      <ScheduleFilterBar value={filter} counts={counts} onChange={setFilter} />

      {loading ? (
        <div className="grid gap-4">
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-12 text-center text-muted-foreground">
          <CalendarDays className="size-9 opacity-40" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              Chưa có lịch hẹn nào
            </p>
            <p className="text-xs">
              Bấm &quot;Tạo lịch hẹn&quot; hoặc hẹn lịch trực tiếp từ màn hình Chiến dịch đăng / Chiến dịch comment.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid gap-4">
          {filtered.map((item) => (
            <ScheduleCard
              key={`${item.kind}-${item.id}`}
              item={item}
              onRunNow={runNow}
              onEditTime={setEditing}
              onCancel={cancel}
            />
          ))}
        </div>
      )}

      <CreateScheduleDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={setSchedule}
      />

      <ScheduleDialog
        campaign={editing}
        onClose={() => setEditing(null)}
        onSubmit={handleUpdateTime}
      />
    </div>
  );
}
