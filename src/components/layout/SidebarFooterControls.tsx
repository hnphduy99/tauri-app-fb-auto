import { memo, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import AboutDialog from "@/components/system/AboutDialog";
import UpdateDialog from "@/components/system/UpdateDialog";
import { useAppUpdater } from "@/hooks/useAppUpdater";
import ThemeToggle from "./ThemeToggle";

function SidebarFooterControls() {
  const [aboutOpen, setAboutOpen] = useState(false);
  const updater = useAppUpdater();

  useEffect(() => {
    const unlisten = listen("system:open-about", () => setAboutOpen(true));
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  const hasUpdate = updater.status === "available";

  return (
    <>
      <div className="flex items-center gap-2 p-2 group-data-[collapsible=icon]:flex-col">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            hasUpdate ? updater.setDialogOpen(true) : setAboutOpen(true)
          }
          title={hasUpdate ? "Có phiên bản mới" : "Thông tin & Cập nhật"}
          className="relative h-9 flex-1 justify-start gap-2 px-3 text-muted-foreground group-data-[collapsible=icon]:size-9 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
        >
          <Info className="size-4 shrink-0" />
          <span className="truncate group-data-[collapsible=icon]:hidden">
            {hasUpdate ? `Có bản mới` : "Thông tin"}
          </span>
          {hasUpdate && (
            <span className="ml-auto size-2 shrink-0 rounded-full bg-emerald-500 group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:top-1.5 group-data-[collapsible=icon]:right-1.5" />
          )}
        </Button>
        <ThemeToggle />
      </div>

      <AboutDialog
        open={aboutOpen}
        onOpenChange={setAboutOpen}
        checkingUpdate={updater.status === "checking"}
        onCheckUpdate={() => void updater.checkForUpdate(false)}
      />

      <UpdateDialog
        open={updater.dialogOpen}
        onOpenChange={updater.setDialogOpen}
        update={updater.update}
        status={updater.status}
        progress={updater.progress}
        error={updater.error}
        onInstall={() => void updater.installUpdate()}
      />
    </>
  );
}

export default memo(SidebarFooterControls);
