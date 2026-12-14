import { memo } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { FbAccount } from "@/screens/accounts/types";

interface Props {
  accounts: FbAccount[];
  accountId: number | null;
  onAccountChange: (id: number | null) => void;
  search: string;
  onSearchChange: (value: string) => void;
  syncing: boolean;
  onSync: () => void;
}

function GroupsToolbar({
  accounts,
  accountId,
  onAccountChange,
  search,
  onSearchChange,
  syncing,
  onSync,
}: Props) {
  const selected = accounts.find((a) => a.id === accountId);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <NativeSelect
        className="h-10 w-64"
        aria-label="Chọn tài khoản"
        value={accountId ?? ""}
        onChange={(e) =>
          onAccountChange(e.target.value ? Number(e.target.value) : null)
        }
      >
        {accounts.length === 0 && <option value="">Chưa có tài khoản</option>}
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name ? `${a.name} (${a.contact})` : a.contact}
          </option>
        ))}
      </NativeSelect>

      <div className="relative min-w-52 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="h-10 pl-9"
          placeholder="Tìm theo tên nhóm, ID hoặc link..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>

      <Button
        variant="outline"
        className="h-10"
        disabled={!selected || selected.status !== "ok" || syncing}
        title={
          selected?.status === "ok"
            ? "Đồng bộ danh sách nhóm từ Facebook"
            : "Tài khoản cần đăng nhập trước"
        }
        onClick={onSync}
      >
        <RefreshCw className={syncing ? "animate-spin" : undefined} />
        {syncing ? "Đang đồng bộ..." : "Đồng bộ nhóm"}
      </Button>
    </div>
  );
}

export default memo(GroupsToolbar);
