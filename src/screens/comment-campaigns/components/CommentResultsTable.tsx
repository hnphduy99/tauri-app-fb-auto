import { memo } from "react";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CommentResult } from "../types";
import CommentResultRow from "./CommentResultRow";

interface Props {
  items: CommentResult[];
  onOpen: (url: string) => void;
}

function CommentResultsTable({ items, onOpen }: Props) {
  return (
    <div className="max-h-[55vh] overflow-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Bài viết</TableHead>
            <TableHead>Nội dung</TableHead>
            <TableHead>Kết quả</TableHead>
            <TableHead>Thời gian</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((r) => (
            <CommentResultRow key={r.id} result={r} onOpen={onOpen} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default memo(CommentResultsTable);
