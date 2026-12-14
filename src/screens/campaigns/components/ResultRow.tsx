import { memo } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { copyText } from "@/lib/clipboard";
import { formatUtc } from "@/lib/format";
import type { CampaignResult } from "../types";

interface Props {
  result: CampaignResult;
  onOpen: (url: string) => void;
}

function ResultRow({ result: r, onOpen }: Props) {
  return (
    <TableRow>
      <TableCell className="max-w-64 truncate" title={r.groupUrl}>
        {r.groupUrl}
      </TableCell>
      <TableCell
        className={`max-w-80 whitespace-normal wrap-break-word select-text ${
          r.success ? "text-green-500" : "text-destructive"
        }`}
      >
        {r.success ? "Thành công" : (r.error ?? "Thất bại")}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {formatUtc(r.createdAt)}
      </TableCell>
      <TableCell>
        {r.success && r.postUrl && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Mở bài đăng bằng tài khoản đã đăng"
            title="Mở bằng tài khoản đã đăng"
            onClick={() => onOpen(r.postUrl!)}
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

export default memo(ResultRow);
