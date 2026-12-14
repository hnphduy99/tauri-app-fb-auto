import { memo } from "react";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CampaignResult } from "../types";
import ResultRow from "./ResultRow";

interface Props {
  items: CampaignResult[];
  onOpen: (url: string) => void;
}

function ResultsTable({ items, onOpen }: Props) {
  return (
    <div className="max-h-[55vh] overflow-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nhóm</TableHead>
            <TableHead>Kết quả</TableHead>
            <TableHead>Thời gian</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((r) => (
            <ResultRow key={r.id} result={r} onOpen={onOpen} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default memo(ResultsTable);
