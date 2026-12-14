import { memo } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { Campaign } from "@/screens/campaigns/types";

interface Props {
  search: string;
  onSearchChange: (value: string) => void;
  campaigns: Campaign[];
  campaignId: number | undefined;
  onCampaignChange: (id: number | undefined) => void;
}

function PostsToolbar({ search, onSearchChange, campaigns, campaignId, onCampaignChange }: Props) {
  return (
    <div className="mb-4 flex gap-3">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="h-10 pl-9"
          placeholder="Tìm theo link, chiến dịch hoặc tài khoản..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
      <NativeSelect
        className="h-10 w-56"
        aria-label="Lọc theo chiến dịch"
        value={campaignId ?? ""}
        onChange={(e) => onCampaignChange(e.target.value ? Number(e.target.value) : undefined)}
      >
        <option value="">Lọc theo chiến dịch...</option>
        {campaigns.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

export default memo(PostsToolbar);
