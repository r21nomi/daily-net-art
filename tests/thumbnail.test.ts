import { beforeEach, describe, expect, it, vi } from "vitest";
import { isForeignKeyViolation } from "@/db/errors";
import { getDailyWork, schedulePick } from "@/db/picks";
import { deleteCapture, getThumbnail, getThumbnailInfo, listCaptureTargets, saveThumbnail } from "@/db/thumbnails";
import type { Db } from "@/db/types";
import { createWork, deleteWork, getWork, listAllWorks, updateWork } from "@/db/works";
import { addDays, START_DATE } from "@/lib/dates";
import { detectImageType, fitWithin, MAX_THUMBNAIL_BYTES, readThumbnailUpload } from "@/lib/thumbnail/image";
import { captureThumbnail, describeError, hasStaleCapture, needsCapture } from "@/lib/thumbnail/refresh";
import { isCapturableUrl, isPublicAddress } from "@/lib/thumbnail/target";
import { thumbnailUrl } from "@/lib/work-view";
import { createTestDb, workInput } from "./db";

const bytes = (...head: number[]) => new Uint8Array([...head, ...new Array<number>(16).fill(0)]);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0);
const GIF = bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
const WEBP = bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

const file = (data: Uint8Array, type = "image/png") => new File([Buffer.from(data)], "a.png", { type });

describe("image files", () => {
  it("recognises the four formats by content, not by name", () => {
    expect([PNG, JPEG, GIF, WEBP].map(detectImageType)).toEqual(["image/png", "image/jpeg", "image/gif", "image/webp"]);
    expect([SVG, new Uint8Array(), bytes(0x52, 0x49, 0x46, 0x46)].map(detectImageType)).toEqual([null, null, null]);
  });

  it("accepts an uploaded image", async () => {
    const result = await readThumbnailUpload(file(JPEG));
    expect(result).toEqual({ ok: true, data: JPEG, contentType: "image/jpeg" });
  });

  it("refuses a missing, empty, oversized or disguised file", async () => {
    const tooBig = new Uint8Array(MAX_THUMBNAIL_BYTES + 1);
    tooBig.set(PNG);
    const results = await Promise.all([null, "text", file(new Uint8Array()), file(tooBig), file(SVG)].map(readThumbnailUpload));
    expect(results.every((r) => !r.ok && r.message.length > 0)).toBe(true);
    expect(new Set(results.map((r) => !r.ok && r.message)).size).toBe(3);
  });

  it("shrinks large images without stretching small ones", () => {
    expect(fitWithin({ width: 3200, height: 2000 }, 1600)).toEqual({ width: 1600, height: 1000 });
    expect(fitWithin({ width: 1000, height: 4000 }, 1600)).toEqual({ width: 400, height: 1600 });
    expect(fitWithin({ width: 800, height: 500 }, 1600)).toEqual({ width: 800, height: 500 });
  });
});

describe("capture targets", () => {
  it("allows public web pages", () => {
    expect(["https://example.com/a?b=1", "http://sub.example.org:8080/", "https://8.8.8.8/"].every(isCapturableUrl)).toBe(true);
  });

  it("refuses other schemes and anything on a private network", () => {
    const refused = [
      "", "not a url", "ftp://example.com", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,x",
      "http://localhost:3000", "http://localhost.", "http://localhost..", "http://LOCALHOST", "http://intranet", "http://app.localhost", "http://printer.local", "http://db.internal",
      "http://127.0.0.1", "http://2130706433", "http://0.0.0.0", "http://10.1.2.3", "http://172.16.0.1", "http://172.31.255.255",
      "http://192.168.1.1", "http://169.254.169.254/latest/meta-data", "http://100.64.0.1", "http://198.18.0.1", "http://224.0.0.1",
      "http://[::1]", "http://[::]", "http://[fd00::1]", "http://[fe80::1]", "http://[::ffff:127.0.0.1]", "http://[::ffff:10.0.0.1]", "http://[2002:7f00:1::]",
    ];
    expect(refused.filter(isCapturableUrl)).toEqual([]);
    expect(isCapturableUrl("http://172.32.0.1")).toBe(true);
  });

  it("tells public addresses from everything else", () => {
    expect(["8.8.8.8", "172.32.0.1", "2606:4700::1111"].every(isPublicAddress)).toBe(true);
    const refused = [
      "127.0.0.1", "10.0.0.1", "192.168.0.1", "169.254.169.254", "198.18.0.1", "192.0.0.192", "224.0.0.1", "255.255.255.255",
      "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "2002:7f00:1::", "2001:0:7f00:1::", "example.com", "",
    ];
    expect(refused.filter(isPublicAddress)).toEqual([]);
  });
});

describe("thumbnail url", () => {
  it("changes whenever the image changes, and is absent without one", () => {
    expect(thumbnailUrl({ id: 3, thumbnailAt: null })).toBeNull();
    expect(thumbnailUrl({ id: 3, thumbnailAt: new Date(1234) })).toBe("/thumb/3?v=1234");
  });
});

describe("thumbnails", () => {
  let db: Db;
  let id: number;
  beforeEach(async () => {
    db = await createTestDb();
    id = await createWork(db, workInput());
  });

  const capture = { data: JPEG, contentType: "image/jpeg", origin: "capture" } as const;
  const upload = { data: PNG, contentType: "image/png", origin: "upload" } as const;

  it("starts without one", async () => {
    expect(await getThumbnail(db, id)).toBeNull();
    expect(await getWork(db, id)).toMatchObject({ thumbnailAt: null, thumbnailOrigin: null });
  });

  it("stores an image and tells the work about it", async () => {
    expect(await saveThumbnail(db, id, capture)).toBe("saved");
    const stored = await getThumbnail(db, id);
    expect(stored?.contentType).toBe("image/jpeg");
    expect(Array.from(stored?.data ?? [])).toEqual(Array.from(JPEG));
    const work = await getWork(db, id);
    expect(work?.thumbnailOrigin).toBe("capture");
    expect(work?.thumbnailAt).toBeInstanceOf(Date);
    expect((await listAllWorks(db))[0]?.thumbnailOrigin).toBe("capture");
    await getDailyWork(db, START_DATE);
    expect((await getDailyWork(db, START_DATE))?.work.thumbnailOrigin).toBe("capture");
  });

  it("replaces the image on a second save", async () => {
    await saveThumbnail(db, id, capture);
    expect(await saveThumbnail(db, id, upload)).toBe("saved");
    expect(await getThumbnail(db, id)).toMatchObject({ contentType: "image/png" });
    expect((await getWork(db, id))?.thumbnailOrigin).toBe("upload");
  });

  it("keeps an uploaded image unless told to replace it", async () => {
    await saveThumbnail(db, id, upload);
    expect(await saveThumbnail(db, id, capture, { replaceUpload: false })).toBe("kept");
    expect((await getWork(db, id))?.thumbnailOrigin).toBe("upload");
    expect(await saveThumbnail(db, id, capture, { replaceUpload: true })).toBe("saved");
    expect((await getWork(db, id))?.thumbnailOrigin).toBe("capture");
  });

  it("goes away with its work, and is refused for a missing work", async () => {
    await saveThumbnail(db, id, capture);
    await deleteWork(db, id, START_DATE);
    expect(await getThumbnail(db, id)).toBeNull();
    expect(await saveThumbnail(db, id, capture)).toBe("missing");
    expect(isForeignKeyViolation(new Error("other"))).toBe(false);
    expect(isForeignKeyViolation(new Error("wrapped", { cause: Object.assign(new Error("fk"), { code: "23503" }) }))).toBe(true);
  });

  it("shows visitors the image of a published work, and of a hidden one only if it had its day", async () => {
    const tomorrow = addDays(START_DATE, 1);
    expect(await getThumbnailInfo(db, id, START_DATE)).toBeNull();
    await saveThumbnail(db, id, capture);
    const info = await getThumbnailInfo(db, id, START_DATE);
    expect(info).toMatchObject({ visible: true });
    expect(info?.updatedAt).toEqual((await getWork(db, id))?.thumbnailAt);

    await schedulePick(db, tomorrow, id);
    await updateWork(db, id, workInput({ published: false }), addDays(tomorrow, 1));
    expect(await getThumbnailInfo(db, id, START_DATE)).toMatchObject({ visible: false });
    expect(await getThumbnailInfo(db, id, tomorrow)).toMatchObject({ visible: true });

    const draft = await createWork(db, workInput({ url: "https://example.com/draft", published: false }));
    await saveThumbnail(db, draft, upload);
    expect(await getThumbnailInfo(db, draft, tomorrow)).toMatchObject({ visible: false });
  });

  it("removes a capture but never an uploaded image", async () => {
    await saveThumbnail(db, id, capture);
    await deleteCapture(db, id);
    expect(await getThumbnail(db, id)).toBeNull();
    await saveThumbnail(db, id, upload);
    await deleteCapture(db, id);
    expect(await getThumbnail(db, id)).not.toBeNull();
  });

  it("lists the works that still need a capture", async () => {
    const captured = await createWork(db, workInput({ url: "https://example.com/b" }));
    const uploaded = await createWork(db, workInput({ url: "https://example.com/c" }));
    await saveThumbnail(db, captured, capture);
    await saveThumbnail(db, uploaded, upload);
    expect(await listCaptureTargets(db, { retake: false })).toEqual([{ id, url: "https://example.com/a", title: "A" }]);
    expect((await listCaptureTargets(db, { retake: true })).map((w) => w.id)).toEqual([id, captured]);
  });

  describe("capturing", () => {
    const shoot = () => vi.fn(async () => JPEG);

    it("captures the work's url and stores the result", async () => {
      const capturePage = shoot();
      expect(await captureThumbnail(db, id, capturePage, { replaceUpload: false })).toBe("saved");
      expect(capturePage).toHaveBeenCalledExactlyOnceWith("https://example.com/a");
      expect(await getThumbnail(db, id)).toMatchObject({ contentType: "image/jpeg" });
      expect((await getWork(db, id))?.thumbnailOrigin).toBe("capture");
    });

    it("does nothing for a missing work", async () => {
      const capturePage = shoot();
      expect(await captureThumbnail(db, id + 1, capturePage, { replaceUpload: true })).toBe("missing");
      expect(capturePage).not.toHaveBeenCalled();
    });

    it("leaves an uploaded image alone unless asked to replace it", async () => {
      await saveThumbnail(db, id, upload);
      const capturePage = shoot();
      expect(await captureThumbnail(db, id, capturePage, { replaceUpload: false })).toBe("kept");
      expect(capturePage).not.toHaveBeenCalled();
      expect(await captureThumbnail(db, id, capturePage, { replaceUpload: true })).toBe("saved");
      expect((await getWork(db, id))?.thumbnailOrigin).toBe("capture");
    });

    it("keeps the old image when the capture fails", async () => {
      await saveThumbnail(db, id, capture);
      const failing = vi.fn(async () => { throw new Error("timeout"); });
      await expect(captureThumbnail(db, id, failing, { replaceUpload: true })).rejects.toThrow("timeout");
      expect(await getThumbnail(db, id)).not.toBeNull();
    });

    it("drops a capture when the work's url changed, or the work went away, while it was taken", async () => {
      const moving = vi.fn(async () => {
        await updateWork(db, id, workInput({ url: "https://example.com/moved" }), START_DATE);
        return JPEG;
      });
      expect(await captureThumbnail(db, id, moving, { replaceUpload: true })).toBe("kept");
      expect(await getThumbnail(db, id)).toBeNull();
      const vanishing = vi.fn(async () => {
        await deleteWork(db, id, START_DATE);
        return JPEG;
      });
      expect(await captureThumbnail(db, id, vanishing, { replaceUpload: true })).toBe("missing");
    });

    it("refuses a capture that is not an image", async () => {
      const broken = vi.fn(async () => SVG);
      await expect(captureThumbnail(db, id, broken, { replaceUpload: true })).rejects.toThrow();
      expect(await getThumbnail(db, id)).toBeNull();
    });
  });

  it("captures new works, works without an image, and captured works whose url changed", () => {
    const url = "https://example.com/a";
    expect(needsCapture(null, url)).toBe(true);
    expect(needsCapture({ url, thumbnailOrigin: null }, url)).toBe(true);
    expect(needsCapture({ url, thumbnailOrigin: "capture" }, url)).toBe(false);
    expect(needsCapture({ url, thumbnailOrigin: "capture" }, "https://example.com/moved")).toBe(true);
    expect(needsCapture({ url, thumbnailOrigin: "upload" }, "https://example.com/moved")).toBe(false);
  });

  it("knows when a capture shows a page the work no longer points to", () => {
    const url = "https://example.com/a";
    expect(hasStaleCapture({ url, thumbnailOrigin: "capture" }, "https://example.com/moved")).toBe(true);
    expect(hasStaleCapture({ url, thumbnailOrigin: "capture" }, url)).toBe(false);
    expect(hasStaleCapture({ url, thumbnailOrigin: "upload" }, "https://example.com/moved")).toBe(false);
    expect(hasStaleCapture(null, url)).toBe(false);
  });

  it("keeps log lines short", () => {
    expect(describeError(new Error("x".repeat(5000)))).toHaveLength(500);
    expect(describeError("plain")).toBe("plain");
  });
});
