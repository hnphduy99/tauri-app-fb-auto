import { Download, Loader2, Sparkles } from "lucide-react";
import type { Update } from "@tauri-apps/plugin-updater";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { UpdateStatus } from "@/hooks/useAppUpdater";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  update: Update | null;
  status: UpdateStatus;
  progress: number;
  error: string;
  onInstall: () => void;
}

export default function UpdateDialog({
  open,
  onOpenChange,
  update,
  status,
  progress,
  error,
  onInstall,
}: Props) {
  const downloading = status === "downloading";

  return (
    <Dialog
      open={open && !!update}
      onOpenChange={(next) => {
        if (!downloading) onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            Có phiên bản mới v{update?.version}
          </DialogTitle>
          <DialogDescription>
            Phiên bản hiện tại: v{update?.currentVersion}. Tải xuống và khởi động lại để áp dụng bản cập nhật.
          </DialogDescription>
        </DialogHeader>

        {update?.body && (
          <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-muted/40 p-3 text-xs whitespace-pre-wrap text-foreground/90">
            {update.body}
          </div>
        )}

        {downloading && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Đang tải bản cập nhật...</span>
              <span className="font-medium tabular-nums">{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={downloading}
            onClick={() => onOpenChange(false)}
          >
            Để sau
          </Button>
          <Button type="button" disabled={downloading} onClick={onInstall}>
            {downloading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Đang cập nhật...
              </>
            ) : (
              <>
                <Download className="size-4" />
                Tải & Cập nhật
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
