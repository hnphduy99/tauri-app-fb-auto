import { useCallback, useEffect, useMemo, useState } from "react";
import { ask } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import { campaignsApi } from "@/lib/campaigns-api";
import { commentCampaignsApi } from "@/lib/comment-campaigns-api";
import type { CommentCampaign, CommentResult, CommentRunGroup } from "../types";

function groupByRun(results: CommentResult[]): CommentRunGroup[] {
  const map = new Map<number, CommentRunGroup>();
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

export function useCommentResults(campaign: CommentCampaign | null) {
  const [results, setResults] = useState<CommentResult[]>([]);
  const [selectedRun, setSelectedRun] = useState<string>("");
  const id = campaign?.id;
  const accountId = campaign?.accountId;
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
    void commentCampaignsApi.results(id).then((r) => !cancelled && setResults(r));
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

  const openUrl = useCallback(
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
        await commentCampaignsApi.deleteRun(id, runNo);
        setResults((prev) => prev.filter((r) => r.runNo !== runNo));
        toast.success(`Đã xoá Đợt #${runNo}`);
      } catch (e) {
        toast.error(String(e));
      }
    },
    [id],
  );

  return { runs, activeTab, setSelectedRun, openUrl, deleteRun };
}
