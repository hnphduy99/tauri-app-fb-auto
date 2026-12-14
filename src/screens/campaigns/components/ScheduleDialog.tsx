import { useEffect, useState } from "react";
import DateTimePicker, {
  dateToUtcString,
  utcStringToDate,
} from "@/components/DateTimePicker";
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

export interface SchedulableTarget {
  id: number;
  name?: string;
  scheduledAt: string | null;
}

interface Props {
  campaign: SchedulableTarget | null;
  onClose: () => void;
  onSubmit: (id: number, scheduledAtUtc: string | null) => Promise<boolean>;
}

export default function ScheduleDialog({ campaign, onClose, onSubmit }: Props) {
  const [value, setValue] = useState<Date | undefined>(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    setValue(
      campaign?.scheduledAt ? utcStringToDate(campaign.scheduledAt) : undefined,
    );
    setError("");
  }, [campaign]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaign) return;
    if (!value || value.getTime() <= Date.now()) {
      setError("Vui lòng chọn thời gian trong tương lai");
      return;
    }
    if (await onSubmit(campaign.id, dateToUtcString(value))) onClose();
  };

  const cancelSchedule = async () => {
    if (campaign && (await onSubmit(campaign.id, null))) onClose();
  };

  return (
    <Dialog open={!!campaign} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Hẹn lịch chạy</DialogTitle>
            <DialogDescription>
              Ứng dụng cần đang chạy (có thể thu nhỏ xuống khay hệ thống) để chiến dịch tự khởi động đúng giờ.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="schedule-at" className="font-medium">
              Thời gian chạy
            </Label>
            <DateTimePicker
              id="schedule-at"
              value={value}
              invalid={!!error}
              onChange={(d) => {
                setValue(d);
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
            {campaign?.scheduledAt && (
              <Button
                type="button"
                variant="outline"
                className="mr-auto"
                onClick={cancelSchedule}
              >
                Huỷ hẹn
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              Đóng
            </Button>
            <Button type="submit">Lưu lịch</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
