import { useMemo, useState } from "react";
import { RefreshCw, Search, UsersRound } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AccountGroup } from "@/screens/groups/types";
import { parseGroups } from "../schema";

export type GroupSourceMode = "account" | "manual" | "both";

interface Props {
  mode: GroupSourceMode;
  onModeChange: (mode: GroupSourceMode) => void;
  accountSelected: boolean;
  groups: AccountGroup[];
  syncing: boolean;
  onSync: () => void;
  selectedUrls: string[];
  onSelectedChange: (urls: string[]) => void;
  manualText: string;
  onManualTextChange: (text: string) => void;
  selectedError?: string;
  manualError?: string;
}

const MODES: { value: GroupSourceMode; label: string }[] = [
  { value: "account", label: "Từ tài khoản FB" },
  { value: "manual", label: "Nhập URL" },
  { value: "both", label: "Cả hai" },
];

export default function GroupTargetSelector({
  mode,
  onModeChange,
  accountSelected,
  groups,
  syncing,
  onSync,
  selectedUrls,
  onSelectedChange,
  manualText,
  onManualTextChange,
  selectedError,
  manualError,
}: Props) {
  const [filter, setFilter] = useState("");
  const showAccount = mode === "account" || mode === "both";
  const showManual = mode === "manual" || mode === "both";

  const visibleGroups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.groupId.includes(q) ||
        g.url.toLowerCase().includes(q),
    );
  }, [groups, filter]);

  const visibleUrls = visibleGroups.map((g) => g.url);
  const allVisibleSelected =
    visibleUrls.length > 0 &&
    visibleUrls.every((u) => selectedUrls.includes(u));

  const toggleOne = (url: string) => {
    if (selectedUrls.includes(url)) {
      onSelectedChange(selectedUrls.filter((u) => u !== url));
    } else {
      onSelectedChange([...selectedUrls, url]);
    }
  };

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleUrls);
      onSelectedChange(selectedUrls.filter((u) => !visibleSet.has(u)));
    } else {
      onSelectedChange([...new Set([...selectedUrls, ...visibleUrls])]);
    }
  };

  const manualCount = parseGroups(manualText).length;

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="font-medium">
          Danh sách nhóm <span className="text-red-500">*</span>
        </Label>
        <div className="inline-flex overflow-hidden rounded-lg border bg-muted/40 p-0.5 text-xs">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => onModeChange(m.value)}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium transition-colors",
                mode === m.value
                  ? "bg-violet-500 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {showAccount && (
        <div className="grid gap-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-8 pl-8 text-xs"
                placeholder="Tìm nhóm theo tên hoặc ID..."
                disabled={!accountSelected}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!accountSelected || syncing}
              onClick={onSync}
            >
              <RefreshCw className={syncing ? "animate-spin" : undefined} />
              {syncing ? "Đang đồng bộ..." : "Đồng bộ"}
            </Button>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {selectedUrls.length} / {groups.length} nhóm đã chọn
            </span>
            {visibleGroups.length > 0 && (
              <button
                type="button"
                className="font-medium text-violet-500 hover:underline"
                onClick={toggleAllVisible}
              >
                {allVisibleSelected ? "Bỏ chọn tất cả" : "Chọn tất cả"}
              </button>
            )}
          </div>

          <div className="max-h-48 divide-y overflow-y-auto rounded-lg border bg-background/40">
            {!accountSelected ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                Vui lòng chọn tài khoản trước.
              </p>
            ) : visibleGroups.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                {groups.length === 0
                  ? 'Chưa có nhóm nào. Bấm "Đồng bộ" để lấy danh sách nhóm từ Facebook.'
                  : "Không tìm thấy nhóm phù hợp."}
              </p>
            ) : (
              visibleGroups.map((g) => {
                const checked = selectedUrls.includes(g.url);
                return (
                  <label
                    key={g.id}
                    className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs hover:bg-muted/40"
                  >
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-violet-500"
                      checked={checked}
                      onChange={() => toggleOne(g.url)}
                    />
                    {g.avatarUrl ? (
                      <img
                        src={g.avatarUrl}
                        alt=""
                        loading="lazy"
                        className="size-7 shrink-0 rounded object-cover"
                      />
                    ) : (
                      <div className="flex size-7 shrink-0 items-center justify-center rounded bg-muted">
                        <UsersRound className="size-3.5 text-muted-foreground" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{g.name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {g.url}
                      </p>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          {selectedError && (
            <p role="alert" className="text-xs text-destructive">
              {selectedError}
            </p>
          )}
        </div>
      )}

      {showManual && (
        <div className="grid gap-1.5">
          <span className="text-xs text-muted-foreground">
            Mỗi nhóm một dòng · {manualCount} nhóm
          </span>
          <Textarea
            rows={5}
            className="font-mono text-xs"
            placeholder={
              "https://www.facebook.com/groups/123456789\nhttps://www.facebook.com/groups/ten-nhom"
            }
            value={manualText}
            aria-invalid={!!manualError}
            onChange={(e) => onManualTextChange(e.target.value)}
          />
          {manualError && (
            <p role="alert" className="text-xs text-destructive">
              {manualError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
