import {
  ArrowLeftRight,
  CheckCircle2,
  ExternalLink,
  Flag,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAccountPages } from "../hooks/useAccountPages";
import type { FbAccount } from "../types";

interface Props {
  account: FbAccount | null;
  onClose: () => void;
}

export default function AccountPagesDialog({ account, onClose }: Props) {
  const { pages, loading, syncing, switchingId, sync, switchPage, openPage } =
    useAccountPages(account?.id ?? null);

  return (
    <Dialog open={!!account} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle>
                Fanpage của {account?.name ?? account?.contact}
              </DialogTitle>
              <DialogDescription>
                Đồng bộ danh sách Fanpage từ Facebook, chuyển đổi và lưu cookie
                để đăng bài với vai trò Fanpage.
              </DialogDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={syncing || switchingId !== null}
              onClick={() => void sync()}
            >
              <RefreshCw className={syncing ? "animate-spin" : undefined} />
              {syncing ? "Đang đồng bộ..." : "Đồng bộ Fanpage"}
            </Button>
          </div>
        </DialogHeader>

        {loading ? (
          <Skeleton className="h-32 w-full" />
        ) : pages.length === 0 ? (
          <div className="flex h-28 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground">
            <Flag className="size-5 opacity-60" />
            <span>
              Chưa có Fanpage nào. Bấm &quot;Đồng bộ Fanpage&quot; để lấy từ
              Facebook.
            </span>
          </div>
        ) : (
          <div className="max-h-[55vh] divide-y overflow-y-auto rounded-lg border">
            {pages.map((p) => {
              const busy = switchingId === p.id;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {p.avatarUrl ? (
                      <img
                        src={p.avatarUrl}
                        alt=""
                        className="size-10 shrink-0 rounded-full border object-cover"
                      />
                    ) : (
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-full border bg-muted">
                        <Flag className="size-4 text-muted-foreground" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.name}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono">ID: {p.pageId}</span>
                        {p.hasCookies && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-green-500/15 px-2 py-0.5 text-green-600 dark:text-green-400">
                            <CheckCircle2 className="size-3" />
                            Đã lưu cookie
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={syncing || switchingId !== null}
                      onClick={() => void switchPage(p)}
                    >
                      {busy ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <ArrowLeftRight />
                      )}
                      {busy ? "Đang chuyển..." : "Chuyển & lấy cookie"}
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title="Mở Fanpage trên trình duyệt"
                      aria-label="Mở Fanpage trên trình duyệt"
                      onClick={() => void openPage(p)}
                    >
                      <ExternalLink />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
