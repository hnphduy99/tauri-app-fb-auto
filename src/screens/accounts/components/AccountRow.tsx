import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { Flag, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { memo } from "react";
import type { FbAccount } from "../types";
import StatusBadge from "./StatusBadge";

interface Props {
  account: FbAccount;
  onPages: (account: FbAccount) => void;
  onCheck: (account: FbAccount) => void;
  onEdit: (account: FbAccount) => void;
  onDelete: (account: FbAccount) => void;
}

function Pending() {
  return <span className="text-muted-foreground italic">Chưa cập nhật</span>;
}

function AccountRow({ account, onPages, onCheck, onEdit, onDelete }: Props) {
  return (
    <TableRow className="[&_td]:text-center">
      <TableCell className="font-medium">
        {account.name ?? <Pending />}
      </TableCell>
      <TableCell>{account.fbId ?? <Pending />}</TableCell>
      <TableCell>{account.contact}</TableCell>
      <TableCell>
        {account.pageCount > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-xs font-medium text-violet-600 dark:text-violet-400">
            <Flag className="size-3" />
            {account.pageCount} Fanpage
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        <StatusBadge status={account.status} />
      </TableCell>
      <TableCell>
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={account.status !== "ok"}
            title={
              account.status === "ok"
                ? "Quản lý Fanpage"
                : "Cần đăng nhập tài khoản trước"
            }
            onClick={() => onPages(account)}
          >
            <Flag />
            Fanpage
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={account.status === "checking"}
            onClick={() => onCheck(account)}
          >
            <ShieldCheck />
            Kiểm tra
          </Button>
          <Button variant="outline" size="sm" onClick={() => onEdit(account)}>
            <Pencil />
            Sửa
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onDelete(account)}
          >
            <Trash2 />
            Xoá
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

export default memo(AccountRow);
