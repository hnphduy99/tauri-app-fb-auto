import { memo } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { copyText } from "@/lib/clipboard";
import { formatUtc } from "@/lib/format";
import type { CommentResult } from "../types";

interface Props {
  result: CommentResult;
  onOpen: (url: string) => void;
}

function CommentResultRow({ result: r, onOpen }: Props) {
  return (
    <TableRow>
      <TableCell className="max-w-56 truncate" title={r.postUrl}>
        {r.postUrl}
      </TableCell>
      <TableCell className="max-w-48 truncate" title={r.commentText}>
        {r.commentText || "—"}
      </TableCell>
      <TableCell
        className={`max-w-72 whitespace-normal wrap-break-word select-text ${
          r.success ? "text-green-500" : "text-destructive"
        }`}
      >
        {r.success ? "Thành công" : (r.error ?? "Thất bại")}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {formatUtc(r.createdAt)}
      </TableCell>
      <TableCell>
        {r.success && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Mở bằng tài khoản đã comment"
            title="Mở bằng tài khoản đã comment"
            onClick={() => onOpen(r.commentUrl ?? r.postUrl)}
          >
            <ExternalLink />
          </Button>
        )}
        {!r.success && r.error && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Sao chép lỗi"
            onClick={() => void copyText(r.error!)}
          >
            <Copy />
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

export default memo(CommentResultRow);
