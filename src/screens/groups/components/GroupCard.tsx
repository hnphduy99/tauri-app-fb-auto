import { memo } from "react";
import { ExternalLink, Trash2, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AccountGroup } from "../types";

export interface GroupActions {
  onOpen: (group: AccountGroup) => void;
  onDelete: (group: AccountGroup) => void;
}

function GroupCard({
  group,
  onOpen,
  onDelete,
}: { group: AccountGroup } & GroupActions) {
  return (
    <article className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3.5 text-card-foreground">
      <div className="flex min-w-0 items-center gap-3">
        {group.avatarUrl ? (
          <img
            src={group.avatarUrl}
            alt=""
            loading="lazy"
            className="size-11 shrink-0 rounded-lg border object-cover"
          />
        ) : (
          <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border bg-muted">
            <UsersRound className="size-5 text-muted-foreground" />
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate font-semibold" title={group.name}>
            {group.name}
          </p>
          <button
            type="button"
            onClick={() => onOpen(group)}
            className="block max-w-full truncate text-left text-xs text-violet-500 hover:underline"
          >
            {group.url}
          </button>
          <p className="font-mono text-[11px] text-muted-foreground">
            ID: {group.groupId}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 gap-1.5">
        <Button
          variant="ghost"
          size="icon-sm"
          title="Mở nhóm bằng tài khoản"
          aria-label="Mở nhóm bằng tài khoản"
          onClick={() => onOpen(group)}
        >
          <ExternalLink />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-destructive"
          title="Xoá khỏi danh sách"
          aria-label="Xoá khỏi danh sách"
          onClick={() => onDelete(group)}
        >
          <Trash2 />
        </Button>
      </div>
    </article>
  );
}

export default memo(GroupCard);
