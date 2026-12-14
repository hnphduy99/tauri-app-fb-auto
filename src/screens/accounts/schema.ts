import { z } from "zod";

const PHONE_REGEX = /^(\+?84|0)\d{9}$/;

export const accountSchema = z.object({
  contact: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập SĐT hoặc Email")
    .refine(
      (v) => z.email().safeParse(v).success || PHONE_REGEX.test(v),
      "SĐT hoặc Email không hợp lệ"
    ),
  password: z
    .string()
    .min(1, "Vui lòng nhập mật khẩu")
    .min(6, "Mật khẩu tối thiểu 6 ký tự"),
});

export type AccountFormValues = z.infer<typeof accountSchema>;
