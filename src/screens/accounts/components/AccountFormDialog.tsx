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
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { accountSchema, type AccountFormValues } from "../schema";
import type { FbAccount } from "../types";

interface Props {
  open: boolean;
  /** When set, the dialog edits this account instead of creating a new one. */
  account?: FbAccount | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: AccountFormValues) => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

export default function AccountFormDialog({
  open,
  account,
  onOpenChange,
  onSubmit,
}: Props) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AccountFormValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: { contact: "", password: "" },
  });

  const isEdit = !!account;

  useEffect(() => {
    if (open) {
      reset({
        contact: account?.contact ?? "",
        password: account?.password ?? "",
      });
    }
  }, [open, account, reset]);

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const submit = handleSubmit((values) => {
    onSubmit(values);
    handleOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>
              {isEdit ? "Sửa tài khoản Facebook" : "Thêm tài khoản Facebook"}
            </DialogTitle>
            <DialogDescription>
              {isEdit
                ? "Đổi thông tin đăng nhập sẽ xoá cookie cũ, bạn cần kiểm tra lại tài khoản."
                : "Nhập thông tin đăng nhập. Tên và FB ID sẽ tự cập nhật sau khi kiểm tra."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="account-contact" className="font-medium">
              SĐT/Email <span className="text-red-500">*</span>
            </Label>
            <Input
              id="account-contact"
              autoComplete="username"
              placeholder="0901234567 hoặc email@example.com"
              aria-invalid={!!errors.contact}
              autoFocus
              {...register("contact")}
            />
            <FieldError message={errors.contact?.message} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="account-password" className="font-medium">
              Mật khẩu <span className="text-red-500">*</span>
            </Label>
            <Input
              id="account-password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              aria-invalid={!!errors.password}
              {...register("password")}
            />
            <FieldError message={errors.password?.message} />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
            >
              Huỷ
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isEdit ? "Lưu thay đổi" : "Thêm tài khoản"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
