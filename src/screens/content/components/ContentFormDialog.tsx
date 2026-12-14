import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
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
import { Textarea } from "@/components/ui/textarea";
import { contentSchema, type ContentFormValues } from "../schema";
import type { PostContent } from "../types";
import ImagePicker from "./ImagePicker";

interface Props {
  open: boolean;
  /** When set, the dialog edits this content instead of creating a new one. */
  content?: PostContent | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: ContentFormValues) => Promise<boolean>;
}

const EMPTY: ContentFormValues = { title: "", body: "", imagePaths: [] };

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

export default function ContentFormDialog({
  open,
  content,
  onOpenChange,
  onSubmit,
}: Props) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContentFormValues>({
    resolver: zodResolver(contentSchema),
    defaultValues: EMPTY,
  });
  const isEdit = !!content;

  useEffect(() => {
    if (open) {
      reset(
        content
          ? {
              title: content.title,
              body: content.body,
              imagePaths: content.imagePaths,
            }
          : EMPTY,
      );
    }
  }, [open, content, reset]);

  const submit = handleSubmit(async (values) => {
    if (await onSubmit(values)) onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Sửa nội dung" : "Tạo nội dung"}</DialogTitle>
            <DialogDescription>
              Nội dung này dùng để đăng bài lên Facebook.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="content-title" className="font-medium">
              Tiêu đề <span className="text-red-500">*</span>
            </Label>
            <Input
              id="content-title"
              placeholder="Tiêu đề bài viết"
              aria-invalid={!!errors.title}
              autoFocus
              {...register("title")}
            />
            <FieldError message={errors.title?.message} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="content-body" className="font-medium">
              Nội dung bài viết <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="content-body"
              rows={7}
              placeholder="Nhập nội dung bài viết..."
              aria-invalid={!!errors.body}
              {...register("body")}
            />
            <FieldError message={errors.body?.message} />
          </div>

          <div className="grid gap-2">
            <Label className="font-medium">Hình ảnh</Label>
            <Controller
              control={control}
              name="imagePaths"
              render={({ field }) => (
                <ImagePicker value={field.value} onChange={field.onChange} />
              )}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Huỷ
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isEdit ? "Lưu thay đổi" : "Tạo nội dung"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
