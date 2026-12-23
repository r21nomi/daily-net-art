import { chromium, type Browser } from "playwright-core";
import { startGuardProxy } from "./guard-proxy";
import type { Capture } from "./refresh";
import { isCapturableUrl } from "./target";

/** 16:10, the shape of the card on the site. */
const VIEWPORT = { width: 1280, height: 800 };
/** Until the server answers. A page that is slow to finish is waited for separately, and captured anyway. */
const NAVIGATION_TIMEOUT_MS = 20_000;
const LOAD_TIMEOUT_MS = 15_000;
/** Lets intro animations and canvases draw their first frames. */
const SETTLE_MS = 3_000;
const SCREENSHOT_TIMEOUT_MS = 15_000;
const JPEG_QUALITY = 80;

/** No sound, and no WebRTC traffic that would go around the guard proxy. */
const ARGS = ["--mute-audio", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"];
/** Defaults of the serverless build that would let a captured page read other sites' responses. */
const UNSAFE_SERVERLESS_ARGS = ["--disable-web-security", "--allow-running-insecure-content"];
const SECRET_NAME = /SECRET|PASSWORD|TOKEN|KEY|DATABASE|POSTGRES|^PG/i;

/** The browser opens pages we do not control, so it is not handed the database URL, the admin password and the like. */
function environmentWithoutSecrets(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined && !SECRET_NAME.test(entry[0])),
  );
}

/** Vercel has no browser installed, so a serverless build of Chromium is unpacked there. Elsewhere, Google Chrome is used. */
async function launch(proxyServer: string): Promise<Browser> {
  const proxy = { server: proxyServer };
  if (process.env.VERCEL) {
    const { default: serverless } = await import("@sparticuz/chromium");
    // Unpacks the browser and sets the library paths it needs, so the environment is read after it.
    const executablePath = await serverless.executablePath();
    const args = [...serverless.args.filter((arg) => !UNSAFE_SERVERLESS_ARGS.includes(arg)), ...ARGS];
    return chromium.launch({ args, executablePath, proxy, env: environmentWithoutSecrets() });
  }
  return chromium.launch({ channel: "chrome", args: ARGS, proxy, chromiumSandbox: true, env: environmentWithoutSecrets() });
}

async function shoot(browser: Browser, url: string): Promise<Uint8Array> {
  if (!isCapturableUrl(url)) throw new Error(`Refusing to capture a non-public address: ${url}`);
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, acceptDownloads: false });
  try {
    const page = await context.newPage();
    page.on("dialog", (dialog) => {
      dialog.dismiss().catch((error: unknown) => console.warn("Could not dismiss a dialog", error));
    });
    await page.goto(url, { waitUntil: "commit", timeout: NAVIGATION_TIMEOUT_MS });
    // A page that never finishes loading (streams, endless requests) is still worth a picture.
    await page.waitForLoadState("load", { timeout: LOAD_TIMEOUT_MS }).catch(() => undefined);
    await page.waitForTimeout(SETTLE_MS);
    return await page.screenshot({ type: "jpeg", quality: JPEG_QUALITY, timeout: SCREENSHOT_TIMEOUT_MS });
  } finally {
    await context.close();
  }
}

/** Opens one browser, behind the guard proxy, for a batch of captures and closes both afterwards. */
export async function withCapture<T>(run: (capture: Capture) => Promise<T>): Promise<T> {
  const guard = await startGuardProxy();
  try {
    const browser = await launch(guard.server);
    try {
      return await run((url) => shoot(browser, url));
    } finally {
      await browser.close();
    }
  } finally {
    await guard.close();
  }
}

/** A single capture with its own browser. */
export const capturePage: Capture = (url) => withCapture((capture) => capture(url));
