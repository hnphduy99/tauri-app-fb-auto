import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { ContentFormValues } from "@/screens/content/schema";
import type { PostContent } from "@/screens/content/types";

export const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif"];

export const contentApi = {
  list: () => invoke<PostContent[]>("list_contents"),
  create: (input: ContentFormValues) =>
    invoke<PostContent>("create_content", { input }),
  update: (id: number, input: ContentFormValues) =>
    invoke<PostContent>("update_content", { id, input }),
  remove: (id: number) => invoke<void>("delete_content", { id }),
  pickImages: async (): Promise<string[]> => {
    const picked = await open({
      multiple: true,
      filters: [{ name: "Ảnh", extensions: IMAGE_EXTENSIONS }],
    });
    return picked ?? [];
  },
};
