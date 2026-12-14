import { z } from "zod";

const FB_POST_URL = /^https?:\/\/([\w-]+\.)?(facebook|fb)\.com\//i;

export const parsePostUrls = (text: string): string[] => [
  ...new Set(
    text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
  ),
];

export const commentItemSchema = z
  .object({
    text: z.string(),
    imagePath: z.string().nullable(),
  })
  .refine(
    (item) => item.text.trim().length > 0 || !!item.imagePath,
    "Vui lòng nhập nội dung hoặc chọn ảnh cho comment",
  );

export const commentCampaignSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Vui lòng nhập tên chiến dịch")
      .max(200, "Tối đa 200 ký tự"),
    accountId: z
      .number({ error: "Vui lòng chọn tài khoản" })
      .int()
      .positive("Vui lòng chọn tài khoản"),
    pageId: z.number().int().min(0),
    comments: z
      .array(commentItemSchema)
      .min(1, "Cần ít nhất một nội dung comment"),
    delayCommentSec: z
      .number({ error: "Vui lòng nhập số giây" })
      .int()
      .min(0, "Không được âm"),
    delayPostSec: z
      .number({ error: "Vui lòng nhập số giây" })
      .int()
      .min(0, "Không được âm"),
    sourceMode: z.enum(["existing", "manual", "both"]),
    selectedUrls: z.array(z.string()),
    manualText: z.string(),
  })
  .superRefine((val, ctx) => {
    const manual =
      val.sourceMode === "existing" ? [] : parsePostUrls(val.manualText);
    const badIdx = manual.findIndex((u) => !FB_POST_URL.test(u));
    if (badIdx >= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["manualText"],
        message: `Dòng ${badIdx + 1} không phải link Facebook hợp lệ`,
      });
      return;
    }

    const existing = val.sourceMode === "manual" ? [] : val.selectedUrls;
    if (existing.length + manual.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: [val.sourceMode === "manual" ? "manualText" : "selectedUrls"],
        message: "Vui lòng chọn hoặc nhập ít nhất một bài đăng",
      });
    }
  });

export type CommentCampaignFormValues = z.infer<typeof commentCampaignSchema>;
