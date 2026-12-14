import { useCallback, useState } from "react";
import HeaderTitle from "@/components/HeaderTitle";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import AccountFormDialog from "./components/AccountFormDialog";
import AccountPagesDialog from "./components/AccountPagesDialog";
import AccountsTable from "./components/AccountsTable";
import { useAccounts } from "./hooks/useAccounts";
import type { AccountFormValues } from "./schema";
import type { FbAccount } from "./types";

export default function AccountsScreen() {
  const { accounts, add, update, check, remove } = useAccounts();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FbAccount | null>(null);
  const [pagesAccountId, setPagesAccountId] = useState<number | null>(null);
  const pagesAccount = accounts.find((a) => a.id === pagesAccountId) ?? null;

  const openAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const handlePages = useCallback((account: FbAccount) => {
    setPagesAccountId(account.id);
  }, []);

  const handleEdit = useCallback((account: FbAccount) => {
    setEditing(account);
    setDialogOpen(true);
  }, []);

  const handleSubmit = useCallback(
    (values: AccountFormValues) =>
      editing ? update(editing.id, values) : add(values),
    [editing, add, update],
  );

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <HeaderTitle title={"Danh sách tài khoản Facebook"} />
        <Button onClick={openAdd}>
          <Plus size={16} />
          Thêm tài khoản
        </Button>
      </div>

      <AccountsTable
        accounts={accounts}
        onPages={handlePages}
        onCheck={check}
        onEdit={handleEdit}
        onDelete={remove}
      />

      <AccountFormDialog
        open={dialogOpen}
        account={editing}
        onOpenChange={setDialogOpen}
        onSubmit={handleSubmit}
      />

      <AccountPagesDialog
        account={pagesAccount}
        onClose={() => setPagesAccountId(null)}
      />
    </div>
  );
}
