import { campaignsApi } from "@/lib/campaigns-api";
import { ask } from "@tauri-apps/plugin-dialog";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { Campaign, CampaignResult, RunGroup } from "../types";

function groupByRun(results: CampaignResult[]): RunGroup[] {
  const map = new Map<number, RunGroup>();
  for (const r of results) {
    let group = map.get(r.runNo);
    if (!group) {
      group = { runNo: r.runNo, items: [], successCount: 0 };
      map.set(r.runNo, group);
    }
    group.items.push(r);
    if (r.success) group.successCount += 1;
  }
  return Array.from(map.values()).sort((a, b) => b.runNo - a.runNo);
}

export function useCampaignResults(campaign: Campaign | null) {
  const [results, setResults] = useState<CampaignResult[]>([]);
  const [selectedRun, setSelectedRun] = useState<string>("");
  const id = campaign?.id;
  const accountId = campaign?.accountId;
  // Refetch while open whenever the runner reports progress.
  const progress = campaign
    ? `${campaign.attemptCount}-${campaign.status}`
    : "";

  useEffect(() => {
    setSelectedRun("");
  }, [id]);

  useEffect(() => {
    if (id === undefined) {
      setResults([]);
      return;
    }
    let cancelled = false;
    void campaignsApi.results(id).then((r) => !cancelled && setResults(r));
    return () => {
      cancelled = true;
    };
  }, [id, progress]);

  const runs = useMemo(() => groupByRun(results), [results]);

  const activeTab = useMemo(() => {
    if (runs.length === 0) return "";
    if (selectedRun && runs.some((g) => String(g.runNo) === selectedRun)) {
      return selectedRun;
    }
    return String(runs[0].runNo);
  }, [runs, selectedRun]);

  const openPost = useCallback(
    async (url: string) => {
      if (accountId === undefined) return;
      try {
        await campaignsApi.openAsAccount(accountId, url);
      } catch (e) {
        toast.error(String(e));
      }
    },
    [accountId],
  );

  const deleteRun = useCallback(
    async (runNo: number) => {
      if (id === undefined) return;
      const confirmed = await ask(`Xoá kết quả Đợt #${runNo}?`, {
        title: "Xác nhận xoá",
        kind: "warning",
      });
      if (!confirmed) return;
      try {
        await campaignsApi.deleteRun(id, runNo);
        setResults((prev) => prev.filter((r) => r.runNo !== runNo));
        toast.success(`Đã xoá Đợt #${runNo}`);
      } catch (e) {
        toast.error(String(e));
      }
    },
    [id],
  );

  return { runs, activeTab, setSelectedRun, openPost, deleteRun };
}
