import { useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { contentApi } from "@/lib/content-api";
import ImageLightbox from "./ImageLightbox";
import ImageThumb from "./ImageThumb";

interface Props {
  value: string[];
  onChange: (paths: string[]) => void;
}

export default function ImagePicker({ value, onChange }: Props) {
  const [preview, setPreview] = useState<string | null>(null);

  const handlePick = async () => {
    try {
      const picked = await contentApi.pickImages();
      if (picked.length) onChange([...new Set([...value, ...picked])]);
    } catch (e) {
      toast.error(String(e));
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-3">
        {value.map((p) => (
          <div
            key={p}
            className="group relative size-24 overflow-hidden rounded-xl border bg-muted"
          >
            <button
              type="button"
              aria-label="Xem ảnh"
              className="size-full cursor-zoom-in"
              onClick={() => setPreview(p)}
            >
              <ImageThumb path={p} />
            </button>
            <button
              type="button"
              aria-label="Bỏ ảnh"
              className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
              onClick={() => onChange(value.filter((x) => x !== p))}
            >
              <X className="size-3" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={handlePick}
          className="flex size-24 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-xs text-muted-foreground transition-colors hover:border-violet-500/60 hover:text-foreground"
        >
          <ImagePlus className="size-5" />
          Thêm ảnh
        </button>
      </div>
      <ImageLightbox path={preview} onClose={() => setPreview(null)} />
    </>
  );
}
