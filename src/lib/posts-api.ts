import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { PostsPage } from "@/screens/posts/types";

export interface ListPostsParams {
  search?: string;
  campaignId?: number;
  offset: number;
  limit: number;
}

export const postsApi = {
  list: (params: ListPostsParams) => invoke<PostsPage>("list_posts", { ...params }),
  remove: (id: number) => invoke<void>("delete_post", { id }),
  /** Resolves to the number of posts actually queued (0 when nothing to check). */
  check: (id: number) => invoke<number>("check_post", { id }),
  checkAll: (campaignId?: number) =>
    invoke<number>("check_all_pending", { campaignId: campaignId ?? null }),
  listChecking: () => invoke<number[]>("list_checking_posts"),
  onUpdated: (cb: () => void): Promise<UnlistenFn> =>
    listen("posts:updated", () => cb()),
  onChecking: (cb: (ids: number[]) => void): Promise<UnlistenFn> =>
    listen<number[]>("posts:checking", (e) => cb(e.payload)),
};
