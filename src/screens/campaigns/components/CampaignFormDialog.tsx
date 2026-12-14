import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { groupsApi } from "@/lib/groups-api";
import { pagesApi } from "@/lib/pages-api";
import type { AccountPage } from "@/screens/accounts/types";
import type { AccountGroup } from "@/screens/groups/types";
import { useCampaignOptions } from "../hooks/useCampaignOptions";
import { campaignSchema, parseGroups, type CampaignFormValues } from "../schema";
import type { Campaign, CampaignInput } from "../types";
import GroupTargetSelector from "./GroupTargetSelector";

interface Props {
  open: boolean;
  /** When set, the dialog edits this campaign instead of creating a new one. */
  campaign?: Campaign | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: CampaignInput) => Promise<boolean>;
}

const EMPTY: CampaignFormValues = {
  name: "",
  accountId: 0,
  pageId: 0,
  contentId: 0,
  groupSourceMode: "manual",
  selectedGroupUrls: [],
  groupsText: "",
};

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

export default function CampaignFormDialog({
  open,
  campaign,
  onOpenChange,
  onSubmit,
}: Props) {
  const { accounts, contents } = useCampaignOptions(open);
  const [pages, setPages] = useState<AccountPage[]>([]);
  const [accountGroups, setAccountGroups] = useState<AccountGroup[]>([]);
  const [syncingGroups, setSyncingGroups] = useState(false);
  const isEdit = !!campaign;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CampaignFormValues>({
    resolver: zodResolver(campaignSchema),
    defaultValues: EMPTY,
  });

  const selectedAccountId = watch("accountId");
  const groupSourceMode = watch("groupSourceMode");
  const selectedGroupUrls = watch("selectedGroupUrls");
  const groupsText = watch("groupsText");

  useEffect(() => {
    if (!open) return;
    if (!campaign) {
      reset(EMPTY);
      return;
    }
    reset({
      name: campaign.name,
      accountId: campaign.accountId,
      pageId: campaign.pageId ?? 0,
      contentId: campaign.contentId,
      groupSourceMode: "manual",
      selectedGroupUrls: [],
      groupsText: campaign.groupUrls.join("\n"),
    });
  }, [open, campaign, reset]);

  // Select options load asynchronously; re-apply the chosen ids once they arrive.
  useEffect(() => {
    if (open && campaign && accounts.length && contents.length) {
      setValue("accountId", campaign.accountId);
      setValue("contentId", campaign.contentId);
    }
  }, [open, campaign, accounts.length, contents.length, setValue]);

  useEffect(() => {
    if (!open || !selectedAccountId) {
      setPages([]);
      setAccountGroups([]);
      if (open && !selectedAccountId) {
        setValue("pageId", 0);
        setValue("selectedGroupUrls", []);
      }
      return;
    }
    let cancelled = false;
    void Promise.all([
      pagesApi.list(selectedAccountId).catch(() => []),
      groupsApi.list(selectedAccountId).catch(() => []),
    ]).then(([pageList, groupList]) => {
      if (cancelled) return;
      setPages(pageList);
      setAccountGroups(groupList);

      const currentPageId = watch("pageId");
      if (currentPageId && !pageList.some((p) => p.id === currentPageId)) {
        setValue("pageId", 0);
      } else if (
        campaign &&
        campaign.accountId === selectedAccountId &&
        campaign.pageId &&
        pageList.some((p) => p.id === campaign.pageId)
      ) {
        setValue("pageId", campaign.pageId);
      }

      const known = new Set(groupList.map((g) => g.url));
      if (campaign && campaign.accountId === selectedAccountId && groupList.length > 0) {
        const matched = campaign.groupUrls.filter((u) => known.has(u));
        const manual = campaign.groupUrls.filter((u) => !known.has(u));
        if (matched.length > 0) {
          setValue("selectedGroupUrls", matched);
          setValue("groupsText", manual.join("\n"));
          setValue("groupSourceMode", manual.length > 0 ? "both" : "account");
        }
      } else {
        const currentSelected = watch("selectedGroupUrls");
        const validSelected = currentSelected.filter((u) => known.has(u));
        if (validSelected.length !== currentSelected.length) {
          setValue("selectedGroupUrls", validSelected);
        }
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedAccountId]);

  const handleSyncGroups = async () => {
    if (!selectedAccountId || syncingGroups) return;
    setSyncingGroups(true);
    try {
      const res = await groupsApi.sync(selectedAccountId);
      setAccountGroups(res.groups);
      toast.success(
        res.totalJoined !== null
          ? `Đã đồng bộ ${res.fetchedCount}/${res.totalJoined} nhóm`
          : `Đã đồng bộ ${res.fetchedCount} nhóm`,
      );
    } catch (e) {
      toast.error(String(e));
    } finally {
      setSyncingGroups(false);
    }
  };

  const submit = handleSubmit(async (v) => {
    const fromAccount =
      v.groupSourceMode === "manual" ? [] : v.selectedGroupUrls;
    const fromManual =
      v.groupSourceMode === "account" ? [] : parseGroups(v.groupsText);
    const groupUrls = [...new Set([...fromAccount, ...fromManual])];

    const ok = await onSubmit({
      name: v.name.trim(),
      accountId: v.accountId,
      pageId: v.pageId > 0 ? v.pageId : null,
      contentId: v.contentId,
      groupUrls,
    });
    if (ok) onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>
              {isEdit ? "Sửa chiến dịch" : "Tạo chiến dịch đăng"}
            </DialogTitle>
            <DialogDescription>
              Chiến dịch sẽ đăng nội dung đã chọn lên từng nhóm bằng tài khoản
              đã chọn.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="campaign-name" className="font-medium">
              Tên chiến dịch <span className="text-red-500">*</span>
            </Label>
            <Input
              id="campaign-name"
              placeholder="Nhập tên chiến dịch"
              aria-invalid={!!errors.name}
              autoFocus
              {...register("name")}
            />
            <FieldError message={errors.name?.message} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="campaign-account" className="font-medium">
              Tài khoản đăng <span className="text-red-500">*</span>
            </Label>
            <NativeSelect
              id="campaign-account"
              aria-invalid={!!errors.accountId}
              {...register("accountId", { valueAsNumber: true })}
            >
              <option value={0}>-- Chọn tài khoản --</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name ? `${a.name} (${a.contact})` : a.contact}
                </option>
              ))}
            </NativeSelect>
            <FieldError message={errors.accountId?.message} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="campaign-page" className="font-medium">
              Đăng với vai trò
            </Label>
            <NativeSelect
              id="campaign-page"
              disabled={!selectedAccountId}
              {...register("pageId", { valueAsNumber: true })}
            >
              <option value={0}>Tài khoản cá nhân</option>
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  Fanpage: {p.name}
                </option>
              ))}
            </NativeSelect>
            {selectedAccountId > 0 && pages.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Chưa có Fanpage nào. Vào màn Tài khoản → nút Fanpage để đồng bộ.
              </p>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="campaign-content" className="font-medium">
              Nội dung đăng <span className="text-red-500">*</span>
            </Label>
            <NativeSelect
              id="campaign-content"
              aria-invalid={!!errors.contentId}
              {...register("contentId", { valueAsNumber: true })}
            >
              <option value={0}>-- Chọn nội dung --</option>
              {contents.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </NativeSelect>
            <FieldError message={errors.contentId?.message} />
          </div>

          <GroupTargetSelector
            mode={groupSourceMode}
            onModeChange={(m) =>
              setValue("groupSourceMode", m, { shouldValidate: true })
            }
            accountSelected={selectedAccountId > 0}
            groups={accountGroups}
            syncing={syncingGroups}
            onSync={() => void handleSyncGroups()}
            selectedUrls={selectedGroupUrls}
            onSelectedChange={(urls) =>
              setValue("selectedGroupUrls", urls, { shouldValidate: true })
            }
            manualText={groupsText}
            onManualTextChange={(t) =>
              setValue("groupsText", t, { shouldValidate: true })
            }
            selectedError={errors.selectedGroupUrls?.message}
            manualError={errors.groupsText?.message}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Huỷ
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isEdit ? "Lưu thay đổi" : "Tạo chiến dịch"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
