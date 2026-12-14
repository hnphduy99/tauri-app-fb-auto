import type { Campaign } from "../types";
import CampaignCard, { type CampaignActions } from "./CampaignCard";

interface Props extends CampaignActions {
  campaigns: Campaign[];
}

export default function CampaignList({ campaigns, ...actions }: Props) {
  if (campaigns.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-muted-foreground">
        Chưa có chiến dịch nào
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      {campaigns.map((c) => (
        <CampaignCard key={c.id} campaign={c} {...actions} />
      ))}
    </div>
  );
}
