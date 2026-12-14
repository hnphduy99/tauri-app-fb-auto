import { useEffect, useState } from "react";
import {
  FolderOpen,
  Info,
  Loader2,
  Maximize2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { systemApi, type SystemInfo } from "@/lib/system-api";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  checkingUpdate: boolean;
  onCheckUpdate: () => void;
}

export default function AboutDialog({
  open,
  onOpenChange,
  checkingUpdate,
  onCheckUpdate,
}: Props) {
  const [info, setInfo] = useState<SystemInfo | null>(null);

  useEffect(() => {
    if (!open) return;
    systemApi
      .getInfo()
      .then(setInfo)
      .catch((e) => toast.error(String(e)));
  }, [open]);

  const toggleMinimizeToTray = async (checked: boolean) => {
    try {
      const next = await systemApi.setMinimizeToTray(checked);
      setInfo((prev) => (prev ? { ...prev, minimizeToTray: next } : prev));
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleResetWindow = async () => {
    try {
      await systemApi.resetWindowSize();
      toast.success("Đã đặt lại kích thước cửa sổ mặc định");
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleOpenDataDir = async () => {
    try {
      await systemApi.openDataDir();
    } catch (e) {
      toast.error(String(e));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Info className="size-4 text-primary" />
            Thông tin ứng dụng
          </DialogTitle>
          <DialogDescription>
            Công cụ tự động đăng bài nhóm & comment Facebook trên nền tảng Tauri.
          </DialogDescription>
        </DialogHeader>

        {info && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <div>
                <p className="text-muted-foreground">Ứng dụng</p>
                <p className="mt-0.5 font-semibold">{info.appName}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Phiên bản</p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  v{info.appVersion}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Tauri Runtime</p>
                <p className="mt-0.5 font-medium tabular-nums">
                  v{info.tauriVersion}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Hệ điều hành</p>
                <p className="mt-0.5 font-medium uppercase">
                  {info.os} ({info.arch})
                </p>
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-border p-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase">
                Cửa sổ & Chạy nền
              </p>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <Checkbox
                  checked={info.minimizeToTray}
                  onCheckedChange={(v) => toggleMinimizeToTray(v === true)}
                />
                <span>Thu nhỏ xuống khay hệ thống khi bấm đóng</span>
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleResetWindow}
                >
                  <Maximize2 className="size-3.5" />
                  Đặt lại kích thước cửa sổ
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleOpenDataDir}
                >
                  <FolderOpen className="size-3.5" />
                  Thư mục dữ liệu
                </Button>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="sm:justify-between">
          <Button
            type="button"
            variant="secondary"
            disabled={checkingUpdate}
            onClick={onCheckUpdate}
          >
            {checkingUpdate ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}
            Kiểm tra cập nhật
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
