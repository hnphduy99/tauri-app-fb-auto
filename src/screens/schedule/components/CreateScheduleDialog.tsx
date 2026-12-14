import { useEffect, useState } from "react";
import { MessageCircle, Rocket } from "lucide-react";
import { cn } from "cn";
import DateTimePicker, { dateToUtcString } from "@/components/DateTimePicker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { campaignsApi } from "@/lib/campaigns-api";
import { commentCampaignsApi } from "@/lib/comment-campaigns-api";
import type { Campaign } from "@/screens/campaigns/types";
import type { CommentCampaign } from "@/screens/comment-campaigns/types";
import type { ScheduleKind } from "../types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    kind: ScheduleKind,
    id: number,
    scheduledAtUtc: string,
  ) => Promise<boolean>;
}

export default function CreateScheduleDialog({
  open,
  onOpenChange,
  onSubmit,
}: Props) {
  const [kind, setKind] = useState<ScheduleKind>("post");
  const [postCampaigns, setPostCampaigns] = useState<Campaign[]>([]);
  const [commentCampaigns, setCommentCampaigns] = useState<CommentCampaign[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [dateTime, setDateTime] = useState<Date | undefined>(undefined);
  const [loadingList, setLoadingList] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setDateTime(undefined);
    setLoadingList(true);
    Promise.all([campaignsApi.list(), commentCampaignsApi.list()])
      .then(([posts, cmts]) => {
        const idlePosts = posts.filter(
          (c) => c.status !== "running" && c.status !== "paused",
        );
        const idleCmts = cmts.filter(
          (c) => c.status !== "running" && c.status !== "paused",
        );
        setPostCampaigns(idlePosts);
        setCommentCampaigns(idleCmts);
        const initialList = kind === "post" ? idlePosts : idleCmts;
        setSelectedId(initialList[0] ? String(initialList[0].id) : "");
      })
      .finally(() => setLoadingList(false));
  }, [open]);

  const activeList = kind === "post" ? postCampaigns : commentCampaigns;

  const handleKindChange = (next: ScheduleKind) => {
    setKind(next);
    setError("");
    const list = next === "post" ? postCampaigns : commentCampaigns;
    setSelectedId(list[0] ? String(list[0].id) : "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = Number(selectedId);
    if (!id) {
      setError("Vui lòng chọn chiến dịch cần hẹn lịch");
      return;
    }
    if (!dateTime || dateTime.getTime() <= Date.now()) {
      setError("Vui lòng chọn thời gian trong tương lai");
      return;
    }
    setSubmitting(true);
    try {
      const ok = await onSubmit(kind, id, dateToUtcString(dateTime));
      if (ok) onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Tạo lịch hẹn mới</DialogTitle>
            <DialogDescription>
              Chọn loại hành động, chiến dịch và thời gian tự động chạy. Ứng dụng cần đang mở (hoặc chạy ngầm ở khay hệ thống).
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label className="font-medium">Hành động</Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleKindChange("post")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                  kind === "post"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <Rocket className="size-4" />
                Đăng bài
              </button>
              <button
                type="button"
                onClick={() => handleKindChange("comment")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                  kind === "comment"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                <MessageCircle className="size-4" />
                Comment
              </button>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="schedule-campaign" className="font-medium">
              {kind === "post" ? "Chiến dịch đăng bài" : "Chiến dịch comment"}
            </Label>
            <NativeSelect
              id="schedule-campaign"
              value={selectedId}
              disabled={loadingList || activeList.length === 0}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {activeList.length === 0 ? (
                <option value="">
                  {loadingList
                    ? "Đang tải..."
                    : kind === "post"
                      ? "Chưa có chiến dịch đăng bài khả dụng"
                      : "Chưa có chiến dịch comment khả dụng"}
                </option>
              ) : (
                activeList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.scheduledAt ? " (đang có lịch)" : ""}
                  </option>
                ))
              )}
            </NativeSelect>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="create-schedule-at" className="font-medium">
              Thời gian chạy
            </Label>
            <DateTimePicker
              id="create-schedule-at"
              value={dateTime}
              invalid={!!error}
              onChange={(d) => {
                setDateTime(d);
                if (error) setError("");
              }}
            />
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Đóng
            </Button>
            <Button
              type="submit"
              disabled={submitting || activeList.length === 0}
            >
              Lưu lịch hẹn
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
