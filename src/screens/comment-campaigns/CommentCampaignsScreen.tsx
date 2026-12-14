import { useCallback, useState } from "react";
import { Plus } from "lucide-react";
import HeaderTitle from "@/components/HeaderTitle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ScheduleDialog from "@/screens/campaigns/components/ScheduleDialog";
import CommentCampaignFormDialog from "./components/CommentCampaignFormDialog";
import CommentCampaignList from "./components/CommentCampaignList";
import CommentResultsDialog from "./components/CommentResultsDialog";
import { useCommentCampaigns } from "./hooks/useCommentCampaigns";
import type { CommentCampaign, CommentCampaignInput } from "./types";

export default function CommentCampaignsScreen() {
  const { campaigns, loading, save, remove, schedule, run, pause, resume, stop } =
    useCommentCampaigns();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CommentCampaign | null>(null);
  const [scheduling, setScheduling] = useState<CommentCampaign | null>(null);
  const [viewingId, setViewingId] = useState<number | null>(null);

  const viewing = campaigns.find((c) => c.id === viewingId) ?? null;

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const handleEdit = useCallback((c: CommentCampaign) => {
    setEditing(c);
    setFormOpen(true);
  }, []);
  const handleResults = useCallback((c: CommentCampaign) => {
    setViewingId(c.id);
  }, []);
  const handleSubmit = useCallback(
    (input: CommentCampaignInput) => save(input, editing?.id),
    [save, editing],
  );

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <HeaderTitle title={"Chiến dịch comment"} />
        <Button onClick={openAdd}>
          <Plus size={16} />
          Tạo chiến dịch
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <CommentCampaignList
          campaigns={campaigns}
          onRun={run}
          onPause={pause}
          onResume={resume}
          onStop={stop}
          onSchedule={setScheduling}
          onResults={handleResults}
          onEdit={handleEdit}
          onDelete={remove}
        />
      )}

      <CommentCampaignFormDialog
        open={formOpen}
        campaign={editing}
        onOpenChange={setFormOpen}
        onSubmit={handleSubmit}
      />
      <ScheduleDialog
        campaign={scheduling}
        onClose={() => setScheduling(null)}
        onSubmit={schedule}
      />
      <CommentResultsDialog
        campaign={viewing}
        onClose={() => setViewingId(null)}
      />
    </div>
  );
}
