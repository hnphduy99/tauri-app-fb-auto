import { useEffect, useRef } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ActivityLog } from "@/lib/logs-api";
import LogRow from "./LogRow";

const NEAR_BOTTOM_PX = 48;

interface Props {
  logs: ActivityLog[];
  autoScroll: boolean;
  /** Called when the user scrolls away from the bottom while auto-scroll is on. */
  onUserScrollUp: () => void;
}

export default function LogsTable({ logs, autoScroll, onUserScrollUp }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Logs are oldest → newest, so following the newest means sticking to the bottom.
  useEffect(() => {
    const el = scrollRef.current;
    if (autoScroll && el) el.scrollTop = el.scrollHeight;
  }, [logs, autoScroll]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (autoScroll && el && el.scrollHeight - el.scrollTop - el.clientHeight > NEAR_BOTTOM_PX) {
      onUserScrollUp();
    }
  };

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="min-h-0 flex-1 overflow-y-auto rounded-lg border"
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Thời gian</TableHead>
            <TableHead>Mức độ</TableHead>
            <TableHead>Tài khoản</TableHead>
            <TableHead>Thao tác</TableHead>
            <TableHead className="w-full">Nội dung</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {logs.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={6}
                className="h-24 text-center text-muted-foreground"
              >
                Chưa có nhật ký nào
              </TableCell>
            </TableRow>
          )}
          {logs.map((log) => (
            <LogRow key={log.id} log={log} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
