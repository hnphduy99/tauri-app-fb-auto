import { memo } from "react";
import { Clock, ImageIcon, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatUtc } from "@/lib/format";
import ImageThumb from "./ImageThumb";
import type { PostContent } from "../types";

interface Props {
  content: PostContent;
  onEdit: (content: PostContent) => void;
  onDelete: (content: PostContent) => void;
}

const MAX_THUMBS = 5;

function ContentCard({ content, onEdit, onDelete }: Props) {
  return (
    <article className="relative rounded-xl border bg-card p-5 text-card-foreground">
      <div className="absolute top-3 right-3 flex gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Sửa nội dung"
          onClick={() => onEdit(content)}
        >
          <Pencil />
        </Button>
        <Button
          variant="destructive"
          size="icon-sm"
          aria-label="Xoá nội dung"
          onClick={() => onDelete(content)}
        >
          <Trash2 />
        </Button>
      </div>

      <h2 className="pr-20 text-base font-bold break-words uppercase">
        {content.title}
      </h2>
      <p className="mt-2 line-clamp-4 text-sm break-words whitespace-pre-line text-muted-foreground">
        {content.body}
      </p>

      {content.imagePaths.length > 0 && (
        <div className="mt-3 flex gap-2">
          {content.imagePaths.slice(0, MAX_THUMBS).map((p, i) => (
            <div
              key={p}
              className="relative size-16 overflow-hidden rounded-lg border bg-muted"
            >
              <ImageThumb path={p} />
              {i === MAX_THUMBS - 1 && content.imagePaths.length > MAX_THUMBS && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm font-semibold text-white">
                  +{content.imagePaths.length - MAX_THUMBS + 1}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <ImageIcon className="size-3.5" />
          {content.imagePaths.length} ảnh
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3.5" />
          {formatUtc(content.createdAt)}
        </span>
      </div>
    </article>
  );
}

export default memo(ContentCard);
