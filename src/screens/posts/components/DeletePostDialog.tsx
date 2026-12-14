import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { PostItem } from "../types";

interface Props {
  post: PostItem | null;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export default function DeletePostDialog({
  post,
  deleting,
  onClose,
  onConfirm,
}: Props) {
  return (
    <Dialog
      open={!!post}
      onOpenChange={(open) => {
        if (!open && !deleting) onClose();
      }}
    >
      <DialogContent showCloseButton={!deleting}>
        <DialogHeader>
          <DialogTitle>Xác nhận xoá bài đăng</DialogTitle>
          <DialogDescription>
            Bài đăng sẽ bị xoá trên Facebook và khỏi danh sách đã đăng.
          </DialogDescription>
        </DialogHeader>

        {post && (
          <p className="rounded-lg border bg-muted/40 p-3 text-xs break-all text-muted-foreground">
            {post.postUrl}
          </p>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={deleting}
            onClick={onClose}
          >
            Huỷ
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={deleting}
            onClick={onConfirm}
          >
            {deleting && <Loader2 className="animate-spin" />}
            {deleting ? "Đang xoá..." : "Xoá bài"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
