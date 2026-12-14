import fs from "fs";
import { LaunchOptions } from "puppeteer";
import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import { v4 as uuidv4 } from "uuid";
import { accountService } from "./account.service.js";
import { BROWSER_ARGS, browserLauncher } from "./browser-launcher.service.js";
import { store } from "./store.js";
import {
  getRandomUserAgent,
  sendLog,
  sendPendingCheckUpdate,
} from "./utils.js";

puppeteer.use(StealthPlugin());

export interface Post {
  id: string;
  postUrl: string; // Link bài đăng (permalink)
  groupUrl: string; // URL group
  groupName?: string; // Tên group (nếu lấy được)
  campaignId: string; // ID chiến dịch gốc đã đăng
  campaignName: string; // Tên chiến dịch gốc
  accountId: string; // Tài khoản đã đăng
  contentSnippet: string; // Đoạn nội dung ngắn (50 ký tự đầu)
  postedAt: string; // Thời gian đăng
  createdAt: string;
}

export class PostService {
  getAll(): Post[] {
    return (store.get("posts") as Post[]) || [];
  }

  getById(id: string): Post | undefined {
    return this.getAll().find((p) => p.id === id);
  }

  add(data: Omit<Post, "id" | "createdAt" | "postedAt">): Post {
    const posts = this.getAll();
    const post: Post = {
      ...data,
      id: uuidv4(),
      postedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    posts.unshift(post); // Insert at the beginning so newest is first
    store.set("posts", posts);
    return post;
  }

  update(id: string, updates: Partial<Post>): Post | undefined {
    const posts = this.getAll();
    const index = posts.findIndex((p) => p.id === id);
    if (index === -1) return undefined;
    posts[index] = { ...posts[index], ...updates };
    store.set("posts", posts);
    return posts[index];
  }

  delete(id: string): void {
    const posts = this.getAll().filter((p) => p.id !== id);
    store.set("posts", posts);
  }

  getByCampaignId(campaignId: string): Post[] {
    return this.getAll().filter((p) => p.campaignId === campaignId);
  }

  /**
   * Check if a pending post has been approved by navigating to it with the account's cookies.
   * If Facebook redirects to a new (non-pending) URL, the post is approved.
   * Returns { approved, newUrl } — newUrl is the final URL after redirect.
   */
  async checkPendingStatus(
    postId: string,
  ): Promise<{ approved: boolean; newUrl?: string; error?: string }> {
    const post = this.getById(postId);
    if (!post) return { approved: false, error: "Post not found" };

    if (!post.postUrl.includes("pending")) {
      return { approved: true, newUrl: post.postUrl };
    }

    const account = accountService.getById(post.accountId);
    if (!account) return { approved: false, error: "Account not found" };

    sendLog(`[Pending] Đang kiểm tra bài đăng: ${post.postUrl}`, "info");

    const ua = getRandomUserAgent();
    const launchConfig: LaunchOptions = {
      headless: true,
      args: BROWSER_ARGS,
    };

    const detectedPath = browserLauncher.checkChromiumAvailable();
    if (detectedPath) launchConfig.executablePath = detectedPath;

    let browser;
    try {
      browser = await puppeteer.launch(launchConfig);
      const pages = await browser.pages();
      const page = pages[0] || (await browser.newPage());
      await page.setUserAgent(ua);

      // Load cookies
      const cookiesPath = store.getCookiesPath(account.email);
      if (fs.existsSync(cookiesPath)) {
        try {
          const cookies = JSON.parse(fs.readFileSync(cookiesPath, "utf-8"));
          if (Array.isArray(cookies) && cookies.length > 0) {
            await page.setCookie(...cookies);
          }
        } catch {
          sendLog(`Không thể đọc cookies cho ${account.email}`, "warning");
        }
      }

      // Navigate to the pending URL and wait for possible redirect
      await page.goto(post.postUrl, {
        waitUntil: "domcontentloaded",
        timeout: 15000,
      });

      // Get the final URL after any redirects
      const finalUrl = page.url();

      await browser.close();

      // If the final URL is different from the original and no longer contains "pending",
      // then the post has been approved
      const isPending = finalUrl.includes("pending");
      const isLoginPage =
        finalUrl.includes("/login") || finalUrl.includes("/checkpoint");

      if (isLoginPage) {
        sendLog(`Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại`, "error");
        return { approved: false, error: "Session expired, please re-login" };
      }

      if (!isPending && finalUrl !== post.postUrl) {
        // Post is approved — update the stored URL
        this.update(postId, { postUrl: finalUrl });
        sendLog(`Bài đăng đã được duyệt: ${finalUrl}`, "success");
        return { approved: true, newUrl: finalUrl };
      }

      sendLog(`[Pending] Bài viết vẫn đang chờ duyệt: ${post.postUrl}`, "info");
      return { approved: false };
    } catch (error: any) {
      if (browser) {
        try {
          await browser.close();
        } catch {}
      }
      sendLog(`[Pending] Lỗi khi kiểm tra: ${error.message}`, "error");
      return { approved: false, error: error.message };
    }
  }
}

export const postService = new PostService();

// ─── Pending Check Service ────────────────────────────────────────────────────
// Manages the state of pending-check jobs on the backend so the frontend can
// navigate away and return without losing progress.

export interface PendingCheckState {
  checkingIds: string[];
  isRunning: boolean;
}

class PendingCheckService {
  private checkingIds = new Set<string>();
  private isRunning = false;
  private aborted = false;

  getState(): PendingCheckState {
    return {
      checkingIds: Array.from(this.checkingIds),
      isRunning: this.isRunning,
    };
  }

  stop(): void {
    this.aborted = true;
    sendLog("[Pending] Đã dừng kiểm tra", "warning");
  }

  async checkAll(postIds: string[]): Promise<void> {
    if (this.isRunning) return; // Prevent duplicate runs

    this.isRunning = true;
    this.aborted = false;
    this.checkingIds.clear();
    sendPendingCheckUpdate(this.getState());

    let approvedCount = 0;
    let errorCount = 0;

    for (const postId of postIds) {
      if (this.aborted) break;

      this.checkingIds.add(postId);
      sendPendingCheckUpdate(this.getState());

      try {
        const result = await postService.checkPendingStatus(postId);
        if (result.approved) approvedCount++;
        else if (result.error) errorCount++;
      } catch {
        errorCount++;
      } finally {
        this.checkingIds.delete(postId);
        sendPendingCheckUpdate(this.getState());
      }
    }

    this.isRunning = false;
    sendPendingCheckUpdate(this.getState());

    // Summary log
    if (approvedCount > 0) {
      sendLog(
        `[Pending] Hoàn tất: ${approvedCount} bài đã được duyệt`,
        "success",
      );
    }
    if (errorCount > 0) {
      sendLog(`[Pending] ${errorCount} bài gặp lỗi khi kiểm tra`, "warning");
    }
    if (approvedCount === 0 && errorCount === 0 && !this.aborted) {
      sendLog("[Pending] Tất cả bài vẫn đang chờ duyệt", "info");
    }
  }
}

export const pendingCheckService = new PendingCheckService();
