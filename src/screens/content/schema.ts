import { z } from "zod";

export const contentSchema = z.object({
  title: z.string().trim().min(1, "Vui lòng nhập tiêu đề").max(200, "Tiêu đề tối đa 200 ký tự"),
  body: z.string().trim().min(1, "Vui lòng nhập nội dung bài viết"),
  imagePaths: z.array(z.string()),
});

export type ContentFormValues = z.infer<typeof contentSchema>;
