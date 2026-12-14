import { UsersRound } from "lucide-react";
import type { AccountGroup } from "../types";
import GroupCard, { type GroupActions } from "./GroupCard";

interface Props extends GroupActions {
  groups: AccountGroup[];
}

export default function GroupList({ groups, ...actions }: Props) {
  if (groups.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
        <UsersRound className="size-6 opacity-60" />
        <span>
          Chưa có nhóm nào. Chọn tài khoản đã đăng nhập rồi bấm &quot;Đồng bộ
          nhóm&quot;.
        </span>
      </div>
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {groups.map((g) => (
        <GroupCard key={g.id} group={g} {...actions} />
      ))}
    </div>
  );
}
