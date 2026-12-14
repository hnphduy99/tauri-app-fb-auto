import type { CommentCampaign } from "../types";
import CommentCampaignCard, { type CommentCampaignActions } from "./CommentCampaignCard";

interface Props extends CommentCampaignActions {
  campaigns: CommentCampaign[];
}

export default function CommentCampaignList({ campaigns, ...actions }: Props) {
  if (campaigns.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center text-muted-foreground">
        Chưa có chiến dịch comment nào
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      {campaigns.map((c) => (
        <CommentCampaignCard key={c.id} campaign={c} {...actions} />
      ))}
    </div>
  );
}
