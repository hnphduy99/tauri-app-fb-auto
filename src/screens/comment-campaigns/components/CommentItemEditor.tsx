import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { ImagePlus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { IMAGE_EXTENSIONS } from "@/lib/content-api";
import ImageLightbox from "@/screens/content/components/ImageLightbox";
import ImageThumb from "@/screens/content/components/ImageThumb";
import type { CommentItem } from "../types";

interface Props {
  index: number;
  value: CommentItem;
  canRemove: boolean;
  error?: string;
  onChange: (next: CommentItem) => void;
  onRemove: () => void;
}

export default function CommentItemEditor({
  index,
  value,
  canRemove,
  error,
  onChange,
  onRemove,
}: Props) {
  const [preview, setPreview] = useState(false);

  const pickImage = async () => {
    try {
      const picked = await open({
        multiple: false,
        filters: [{ name: "Ảnh", extensions: IMAGE_EXTENSIONS }],
      });
      if (typeof picked === "string") {
        onChange({ ...value, imagePath: picked });
      }
    } catch (e) {
      toast.error(String(e));
    }
  };

  return (
    <div className="rounded-xl border bg-muted/20 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-muted-foreground">
          #{index + 1}
        </span>
        {canRemove && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="text-destructive"
            aria-label="Xoá mẫu comment"
            onClick={onRemove}
          >
            <Trash2 />
          </Button>
        )}
      </div>

      <div className="flex gap-3">
        <Textarea
          rows={3}
          placeholder="Nội dung comment"
          className="min-h-24 flex-1 resize-y"
          value={value.text}
          aria-invalid={!!error}
          onChange={(e) => onChange({ ...value, text: e.target.value })}
        />

        {value.imagePath ? (
          <div className="group relative size-24 shrink-0 overflow-hidden rounded-xl border bg-muted">
            <button
              type="button"
              aria-label="Xem ảnh"
              className="size-full cursor-zoom-in"
              onClick={() => setPreview(true)}
            >
              <ImageThumb path={value.imagePath} />
            </button>
            <button
              type="button"
              aria-label="Bỏ ảnh"
              className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
              onClick={() => onChange({ ...value, imagePath: null })}
            >
              <X className="size-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void pickImage()}
            className="flex size-24 shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-xs text-muted-foreground transition-colors hover:border-violet-500/60 hover:text-foreground"
          >
            <ImagePlus className="size-5" />
            Thêm ảnh
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      )}

      <ImageLightbox
        path={preview ? value.imagePath : null}
        onClose={() => setPreview(false)}
      />
    </div>
  );
}
