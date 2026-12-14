import fs from "fs";
import https from "https";
import path from "path";
import { LaunchOptions } from "puppeteer";
import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import { accountService } from "./account.service";
import { BROWSER_ARGS, browserLauncher } from "./browser-launcher.service";
import { store } from "./store";
import { getRandomUserAgent, sendLog } from "./utils";

puppeteer.use(StealthPlugin());

export const FACEBOOK_URL = "https://www.facebook.com";

export const sleep = (ms: number) =>
  new Promise<void>((res) => setTimeout(res, ms));

export interface FbSession {
  dtsg: string;
  uid: string;
  ua: string;
  cookieHeader: string;
}

export function calcJazoest(dtsg: string): string {
  let sum = 0;
  for (let i = 0; i < dtsg.length; i++) sum += dtsg.charCodeAt(i);
  return "2" + sum;
}

export async function getFbSession(
  accountId: string,
  jobId: string,
  logPrefix = "[FB]",
): Promise<FbSession> {
  const account = accountService.getById(accountId);
  if (!account) throw new Error("Không tìm thấy account");

  const ua = getRandomUserAgent();

  const launchConfig: LaunchOptions = {
    headless: true,
    args: BROWSER_ARGS,
  };

  const detectedPath = browserLauncher.checkChromiumAvailable();
  if (detectedPath) launchConfig.executablePath = detectedPath;

  const browser = await puppeteer.launch(launchConfig);
  const pages = await browser.pages();
  const page = pages[0] || (await browser.newPage());
  await page.setUserAgent(ua);

  const cookiesPath = store.getCookiesPath(account.email);
  if (fs.existsSync(cookiesPath)) {
    try {
      const cookies = JSON.parse(fs.readFileSync(cookiesPath, "utf-8"));
      if (Array.isArray(cookies) && cookies.length > 0) {
        await page.setCookie(...cookies);
        sendLog(
          `${logPrefix} Loaded cookies cho ${account.email}`,
          "info",
          jobId,
        );
      }
    } catch {
      sendLog(`${logPrefix} Không đọc được cookies`, "warning", jobId);
    }
  }

  sendLog(`${logPrefix} Đang lấy fb_dtsg token...`, "info", jobId);
  await page.goto(FACEBOOK_URL, { waitUntil: "networkidle2", timeout: 60000 });

  let dtsg: string | null = null;
  let uid: string | null = null;

  const html: string = await page.content();
  const dtsgMatch = html.match(/"DTSGInitialData"[^}]*"token":"([^"]+)"/);
  if (dtsgMatch) dtsg = dtsgMatch[1];

  if (!dtsg) {
    try {
      dtsg = await page.evaluate(() => {
        try {
          return (window as any).require("DTSGInitialData")?.token ?? null;
        } catch {
          return null;
        }
      });
    } catch {
      /* ignore */
    }
  }

  uid = await page.evaluate(
    () => document.cookie.match(/c_user=(\d+)/)?.[1] ?? null,
  );

  if (!dtsg || !uid) {
    await browser.close();
    throw new Error(
      "Không lấy được fb_dtsg hoặc uid. Hãy đảm bảo account đã đăng nhập và cookie hợp lệ.",
    );
  }

  const rawCookies = await page.cookies();
  const cookieHeader = rawCookies.map((c) => `${c.name}=${c.value}`).join("; ");

  await browser.close();
  sendLog(`${logPrefix} ✅ Session OK — uid: ${uid}`, "success", jobId);

  return { dtsg, uid, ua, cookieHeader };
}

export async function uploadPhoto(
  session: FbSession,
  filePath: string,
  jobId: string,
  logPrefix = "[FB]",
): Promise<string | null> {
  if (!fs.existsSync(filePath)) {
    sendLog(
      `${logPrefix} File ảnh không tồn tại: ${filePath}`,
      "warning",
      jobId,
    );
    return null;
  }

  sendLog(
    `${logPrefix} Đang upload ảnh: ${path.basename(filePath)}`,
    "info",
    jobId,
  );

  return new Promise((resolve) => {
    const boundary = `----WebKitFormBoundary${Math.random().toString(36).substring(2, 18)}`;
    const fileName = path.basename(filePath);
    const fileContent = fs.readFileSync(filePath);
    const mimeType = fileName.match(/\.(png)$/i) ? "image/png" : "image/jpeg";
    const uploadId = `jsc_c_${Math.floor(Math.random() * 10)}`;
    const jazoest = calcJazoest(session.dtsg);

    const bodyBuffer = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="source"\r\n\r\n8\r\n`,
      ),
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="profile_id"\r\n\r\n${session.uid}\r\n`,
      ),
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="waterfallxapp"\r\n\r\ncomet\r\n`,
      ),
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="farr"; filename="${fileName}"\r\n` +
          `Content-Type: ${mimeType}\r\n\r\n`,
      ),
      fileContent,
      Buffer.from(`\r\n`),
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="upload_id"\r\n\r\n${uploadId}\r\n`,
      ),
      Buffer.from(`--${boundary}--\r\n`),
    ]);

    const searchParams = new URLSearchParams({
      av: session.uid,
      __user: session.uid,
      __a: "1",
      __req: "1f",
      __comet_req: "15",
      fb_dtsg: session.dtsg,
      jazoest,
      __crn: "comet.fbweb.CometGroupDiscussionRoute",
    });

    const req = https.request(
      {
        hostname: "upload.facebook.com",
        path: `/ajax/react_composer/attachments/photo/upload?${searchParams.toString()}`,
        method: "POST",
        headers: {
          accept: "*/*",
          "content-type": `multipart/form-data; boundary=${boundary}`,
          "content-length": bodyBuffer.length,
          cookie: session.cookieHeader,
          "user-agent": session.ua,
          origin: FACEBOOK_URL,
          referer: FACEBOOK_URL,
          priority: "u=1, i",
          "sec-fetch-dest": "empty",
          "sec-fetch-mode": "cors",
          "sec-fetch-site": "same-site",
        },
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          const cleanJson = data.replace("for (;;);", "");
          try {
            const resObj = JSON.parse(cleanJson);
            if (resObj.payload?.photoID) {
              const pid = resObj.payload.photoID.toString();
              sendLog(`${logPrefix} ✅ Photo ID: ${pid}`, "success", jobId);
              resolve(pid);
            } else {
              sendLog(
                `${logPrefix} Upload ảnh thất bại: ${cleanJson.substring(0, 200)}`,
                "error",
                jobId,
              );
              resolve(null);
            }
          } catch {
            sendLog(
              `${logPrefix} Lỗi parse JSON upload: ${data.substring(0, 200)}`,
              "error",
              jobId,
            );
            resolve(null);
          }
        });
      },
    );

    req.on("error", (err) => {
      sendLog(
        `${logPrefix} Lỗi kết nối upload: ${err.message}`,
        "error",
        jobId,
      );
      resolve(null);
    });
    req.write(bodyBuffer);
    req.end();
  });
}

export function fbGraphqlRequest(
  session: FbSession,
  body: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: "www.facebook.com",
        path: "/api/graphql/",
        method: "POST",
        headers: {
          accept: "*/*",
          "content-type": "application/x-www-form-urlencoded",
          "content-length": Buffer.byteLength(body),
          cookie: session.cookieHeader,
          "user-agent": session.ua,
          origin: FACEBOOK_URL,
          referer: FACEBOOK_URL,
          "x-fb-friendly-name": "useCometUFICreateCommentMutation",
          priority: "u=1, i",
          "sec-fetch-dest": "empty",
          "sec-fetch-mode": "cors",
          "sec-fetch-site": "same-origin",
        },
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve(data));
      },
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

export function hasFbError(resText: string): boolean {
  // Facebook XHR format: for(;;);{"error":1357001,...}
  if (resText.startsWith("for (;;);") || resText.startsWith("for(;;);")) {
    try {
      const json = JSON.parse(resText.replace(/^for\s*\(;;\);/, ""));
      if (typeof json?.error === "number" && json.error !== 0) return true;
    } catch {
      /* ignore */
    }
  }

  return false;
}
