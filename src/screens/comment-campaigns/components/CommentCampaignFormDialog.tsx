import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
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
import { pagesApi } from "@/lib/pages-api";
import type { AccountPage } from "@/screens/accounts/types";
import { useCommentFormOptions } from "../hooks/useCommentFormOptions";
import {
  commentCampaignSchema,
  parsePostUrls,
  type CommentCampaignFormValues,
} from "../schema";
import type { CommentCampaign, CommentCampaignInput } from "../types";
import CommentItemEditor from "./CommentItemEditor";
import PostTargetSelector from "./PostTargetSelector";

interface Props {
  open: boolean;
  campaign?: CommentCampaign | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: CommentCampaignInput) => Promise<boolean>;
}

const EMPTY: CommentCampaignFormValues = {
  name: "",
  accountId: 0,
  pageId: 0,
  comments: [{ text: "", imagePath: null }],
  delayCommentSec: 1,
  delayPostSec: 2,
  sourceMode: "existing",
  selectedUrls: [],
  manualText: "",
};

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

export default function CommentCampaignFormDialog({
  open,
  campaign,
  onOpenChange,
  onSubmit,
}: Props) {
  const { accounts, postedPosts } = useCommentFormOptions(open);
  const [pages, setPages] = useState<AccountPage[]>([]);
  const isEdit = !!campaign;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CommentCampaignFormValues>({
    resolver: zodResolver(commentCampaignSchema),
    defaultValues: EMPTY,
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "comments",
  });

  useEffect(() => {
    if (!open) return;
    if (!campaign) {
      reset(EMPTY);
      return;
    }
    const existingSet = new Set(postedPosts.map((p) => p.postUrl));
    const selectedUrls = campaign.postUrls.filter((u) => existingSet.has(u));
    const manualUrls = campaign.postUrls.filter((u) => !existingSet.has(u));
    const sourceMode =
      selectedUrls.length > 0 && manualUrls.length > 0
        ? "both"
        : manualUrls.length > 0
          ? "manual"
          : "existing";

    reset({
      name: campaign.name,
      accountId: campaign.accountId,
      pageId: campaign.pageId ?? 0,
      comments:
        campaign.comments.length > 0
          ? campaign.comments
          : [{ text: "", imagePath: null }],
      delayCommentSec: campaign.delayCommentSec,
      delayPostSec: campaign.delayPostSec,
      sourceMode,
      selectedUrls,
      manualText: manualUrls.join("\n"),
    });
  }, [open, campaign, postedPosts, reset]);

  const selectedAccountId = watch("accountId");

  useEffect(() => {
    if (open && campaign && accounts.length > 0) {
      setValue("accountId", campaign.accountId);
    }
  }, [open, campaign, accounts.length, setValue]);

  useEffect(() => {
    if (!open || !selectedAccountId) {
      setPages([]);
      return;
    }
    let cancelled = false;
    void pagesApi
      .list(selectedAccountId)
      .then((list) => {
        if (cancelled) return;
        setPages(list);
        const currentPageId = watch("pageId");
        if (currentPageId && !list.some((p) => p.id === currentPageId)) {
          setValue("pageId", 0);
        } else if (
          campaign &&
          campaign.accountId === selectedAccountId &&
          campaign.pageId &&
          list.some((p) => p.id === campaign.pageId)
        ) {
          setValue("pageId", campaign.pageId);
        }
      })
      .catch(() => !cancelled && setPages([]));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedAccountId]);

  const sourceMode = watch("sourceMode");
  const selectedUrls = watch("selectedUrls");
  const manualText = watch("manualText");

  const submit = handleSubmit(async (v) => {
    const existing = v.sourceMode === "manual" ? [] : v.selectedUrls;
    const manual =
      v.sourceMode === "existing" ? [] : parsePostUrls(v.manualText);
    const postUrls = [...new Set([...existing, ...manual])];

    const ok = await onSubmit({
      name: v.name.trim(),
      accountId: v.accountId,
      pageId: v.pageId > 0 ? v.pageId : null,
      comments: v.comments.map((c) => ({
        text: c.text.trim(),
        imagePath: c.imagePath,
      })),
      postUrls,
      delayCommentSec: v.delayCommentSec,
      delayPostSec: v.delayPostSec,
    });
    if (ok) onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>
              {isEdit ? "Sửa chiến dịch comment" : "Tạo chiến dịch mới"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Thiết lập tài khoản, nội dung bình luận và danh sách bài viết.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="cc-name" className="font-medium">
              Tên chiến dịch <span className="text-red-500">*</span>
            </Label>
            <Input
              id="cc-name"
              placeholder="Tên chiến dịch comment"
              aria-invalid={!!errors.name}
              autoFocus
              {...register("name")}
            />
            <FieldError message={errors.name?.message} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="cc-account" className="font-medium">
              Tài khoản <span className="text-red-500">*</span>
            </Label>
            <NativeSelect
              id="cc-account"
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
            <Label htmlFor="cc-page" className="font-medium">
              Comment với vai trò
            </Label>
            <NativeSelect
              id="cc-page"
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
            <div className="flex items-center justify-between">
              <Label className="font-medium">
                Nội dung comment <span className="text-red-500">*</span>
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => append({ text: "", imagePath: null })}
              >
                <Plus /> Thêm comment
              </Button>
            </div>
            <div className="grid gap-2.5">
              {fields.map((f, index) => (
                <Controller
                  key={f.id}
                  control={control}
                  name={`comments.${index}`}
                  render={({ field }) => (
                    <CommentItemEditor
                      index={index}
                      value={field.value}
                      canRemove={fields.length > 1}
                      error={errors.comments?.[index]?.message}
                      onChange={field.onChange}
                      onRemove={() => remove(index)}
                    />
                  )}
                />
              ))}
            </div>
            <FieldError message={errors.comments?.message} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="cc-delay-comment" className="font-medium">
                Delay giữa các comment (giây)
              </Label>
              <Input
                id="cc-delay-comment"
                type="number"
                min={0}
                aria-invalid={!!errors.delayCommentSec}
                {...register("delayCommentSec", { valueAsNumber: true })}
              />
              <FieldError message={errors.delayCommentSec?.message} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cc-delay-post" className="font-medium">
                Delay giữa các bài đăng (giây)
              </Label>
              <Input
                id="cc-delay-post"
                type="number"
                min={0}
                aria-invalid={!!errors.delayPostSec}
                {...register("delayPostSec", { valueAsNumber: true })}
              />
              <FieldError message={errors.delayPostSec?.message} />
            </div>
          </div>

          <PostTargetSelector
            mode={sourceMode}
            onModeChange={(m) => setValue("sourceMode", m, { shouldValidate: true })}
            postedPosts={postedPosts}
            selectedUrls={selectedUrls}
            onSelectedChange={(urls) =>
              setValue("selectedUrls", urls, { shouldValidate: true })
            }
            manualText={manualText}
            onManualTextChange={(t) =>
              setValue("manualText", t, { shouldValidate: true })
            }
            selectedError={errors.selectedUrls?.message}
            manualError={errors.manualText?.message}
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
