import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { copyText } from "@/lib/clipboard";
import { formatUtc } from "@/lib/format";
import type { ActivityLog } from "@/lib/logs-api";
import { cn } from "cn";
import { Copy } from "lucide-react";
import { memo } from "react";
import LevelBadge from "./LevelBadge";

export const formatLogLine = (log: ActivityLog) =>
  `[${formatUtc(log.createdAt)}] [${log.level.toUpperCase()}] ${
    log.accountContact ?? "-"
  } ${log.action}: ${log.message}`;

function LogRow({ log }: { log: ActivityLog }) {
  return (
    <TableRow>
      <TableCell className="text-muted-foreground">
        {formatUtc(log.createdAt)}
      </TableCell>
      <TableCell>
        <LevelBadge level={log.level} />
      </TableCell>
      <TableCell>{log.accountContact ?? "—"}</TableCell>
      <TableCell className="font-mono text-xs">{log.action}</TableCell>
      <TableCell
        className={cn(
          "wrap-break-word whitespace-normal select-text",
          log.level === "error" && "text-destructive",
        )}
      >
        {log.message}
      </TableCell>
      <TableCell>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Sao chép dòng log"
          onClick={() => void copyText(formatLogLine(log))}
        >
          <Copy />
        </Button>
      </TableCell>
    </TableRow>
  );
}

export default memo(LogRow);
