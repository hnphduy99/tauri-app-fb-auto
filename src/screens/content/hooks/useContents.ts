import { useCallback, useEffect, useState } from "react";
import { ask } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import { contentApi } from "@/lib/content-api";
import type { ContentFormValues } from "../schema";
import type { PostContent } from "../types";

const errorMessage = (e: unknown) => (typeof e === "string" ? e : String(e));

export function useContents() {
  const [contents, setContents] = useState<PostContent[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setContents(await contentApi.list());
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(
    async (values: ContentFormValues, id?: number) => {
      try {
        if (id) await contentApi.update(id, values);
        else await contentApi.create(values);
        await reload();
        toast.success(id ? "Đã cập nhật nội dung" : "Đã tạo nội dung");
        return true;
      } catch (e) {
        toast.error(errorMessage(e));
        return false;
      }
    },
    [reload],
  );

  const remove = useCallback(
    async (content: PostContent) => {
      const ok = await ask(`Xoá nội dung "${content.title}"? Ảnh đính kèm cũng sẽ bị xoá.`, {
        title: "Xác nhận xoá",
        kind: "warning",
      });
      if (!ok) return;
      try {
        await contentApi.remove(content.id);
        await reload();
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [reload],
  );

  return { contents, loading, save, remove };
}
