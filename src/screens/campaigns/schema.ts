import { z } from "zod";

const FB_GROUP_URL = /^https?:\/\/([\w-]+\.)?(facebook|fb)\.com\//i;

export const parseGroups = (text: string): string[] => [
  ...new Set(
    text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
  ),
];

export const campaignSchema = z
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
    contentId: z
      .number({ error: "Vui lòng chọn nội dung" })
      .int()
      .positive("Vui lòng chọn nội dung"),
    groupSourceMode: z.enum(["account", "manual", "both"]),
    selectedGroupUrls: z.array(z.string()),
    groupsText: z.string(),
  })
  .superRefine((val, ctx) => {
    const manual =
      val.groupSourceMode === "account" ? [] : parseGroups(val.groupsText);
    const bad = manual.findIndex((g) => !FB_GROUP_URL.test(g));
    if (bad >= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["groupsText"],
        message: `Dòng ${bad + 1} không phải link Facebook hợp lệ`,
      });
      return;
    }

    const fromAccount =
      val.groupSourceMode === "manual" ? [] : val.selectedGroupUrls;
    if (fromAccount.length + manual.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: [
          val.groupSourceMode === "manual" ? "groupsText" : "selectedGroupUrls",
        ],
        message: "Vui lòng chọn hoặc nhập ít nhất một nhóm",
      });
    }
  });

export type CampaignFormValues = z.infer<typeof campaignSchema>;
