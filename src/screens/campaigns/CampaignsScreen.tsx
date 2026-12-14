import HeaderTitle from "@/components/HeaderTitle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import CampaignFormDialog from "./components/CampaignFormDialog";
import CampaignList from "./components/CampaignList";
import ResultsDialog from "./components/ResultsDialog";
import ScheduleDialog from "./components/ScheduleDialog";
import { useCampaigns } from "./hooks/useCampaigns";
import type { Campaign, CampaignInput } from "./types";

export default function CampaignsScreen() {
  const {
    campaigns,
    loading,
    save,
    remove,
    run,
    pause,
    resume,
    stop,
    schedule,
  } = useCampaigns();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [scheduling, setScheduling] = useState<Campaign | null>(null);
  const [viewingId, setViewingId] = useState<number | null>(null);

  // Derive from the live list so the results dialog keeps updating while open.
  const viewing = campaigns.find((c) => c.id === viewingId) ?? null;

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const handleEdit = useCallback((c: Campaign) => {
    setEditing(c);
    setFormOpen(true);
  }, []);
  const handleSchedule = useCallback((c: Campaign) => setScheduling(c), []);
  const handleResults = useCallback((c: Campaign) => setViewingId(c.id), []);
  const handleSubmit = useCallback(
    (input: CampaignInput) => save(input, editing?.id),
    [save, editing],
  );

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <HeaderTitle title={"Chiến dịch đăng"} />
        <Button onClick={openAdd}>
          <Plus size={16} />
          Tạo chiến dịch
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <CampaignList
          campaigns={campaigns}
          onRun={run}
          onPause={pause}
          onResume={resume}
          onStop={stop}
          onSchedule={handleSchedule}
          onResults={handleResults}
          onEdit={handleEdit}
          onDelete={remove}
        />
      )}

      <CampaignFormDialog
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
      <ResultsDialog campaign={viewing} onClose={() => setViewingId(null)} />
    </div>
  );
}
