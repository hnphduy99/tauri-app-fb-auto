import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Trash } from "lucide-react";
import { useCommentResults } from "../hooks/useCommentResults";
import type { CommentCampaign } from "../types";
import CommentResultsTable from "./CommentResultsTable";

interface Props {
  campaign: CommentCampaign | null;
  onClose: () => void;
}

export default function CommentResultsDialog({ campaign, onClose }: Props) {
  const { runs, activeTab, setSelectedRun, openUrl, deleteRun } =
    useCommentResults(campaign);

  return (
    <Dialog open={!!campaign} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Kết quả: {campaign?.name}</DialogTitle>
          <DialogDescription>
            {campaign?.successCount}/{campaign?.attemptCount} comment thành công
            qua {campaign?.totalRuns} đợt.
          </DialogDescription>
        </DialogHeader>

        {runs.length === 0 ? (
          <div className="flex h-24 items-center justify-center rounded-lg border text-sm text-muted-foreground">
            Chưa có kết quả
          </div>
        ) : (
          <Tabs
            value={activeTab}
            onValueChange={(val) => setSelectedRun(String(val))}
          >
            <TabsList className="max-w-full overflow-x-auto h-9!">
              {runs.map((g) => (
                <div key={g.runNo} className="inline-flex items-center">
                  <TabsTrigger value={String(g.runNo)}>
                    <span>Đợt #{g.runNo}</span>
                    <span className="text-xs text-muted-foreground">
                      ({g.successCount}/{g.items.length})
                    </span>
                    <button
                      type="button"
                      aria-label={`Xoá Đợt #${g.runNo}`}
                      title={`Xoá Đợt #${g.runNo}`}
                      onClick={() => void deleteRun(g.runNo)}
                      className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                    >
                      <Trash className="size-3.5" />
                    </button>
                  </TabsTrigger>
                </div>
              ))}
            </TabsList>

            {runs.map((g) => (
              <TabsContent key={g.runNo} value={String(g.runNo)}>
                <CommentResultsTable items={g.items} onOpen={openUrl} />
              </TabsContent>
            ))}
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
