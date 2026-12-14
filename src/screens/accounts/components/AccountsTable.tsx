import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { FbAccount } from "../types";
import AccountRow from "./AccountRow";

interface Props {
  accounts: FbAccount[];
  onPages: (account: FbAccount) => void;
  onCheck: (account: FbAccount) => void;
  onEdit: (account: FbAccount) => void;
  onDelete: (account: FbAccount) => void;
}

export default function AccountsTable({ accounts, ...actions }: Props) {
  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow className="[&_th]:text-center [&_th]:font-bold uppercase">
            <TableHead>Tên tài khoản</TableHead>
            <TableHead>FB ID</TableHead>
            <TableHead>SĐT / Email</TableHead>
            <TableHead>Fanpage</TableHead>
            <TableHead>Trạng thái</TableHead>
            <TableHead>Thao tác</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {accounts.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={6}
                className="h-24 text-center text-muted-foreground"
              >
                Chưa có tài khoản nào
              </TableCell>
            </TableRow>
          )}
          {accounts.map((account) => (
            <AccountRow key={account.id} account={account} {...actions} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
