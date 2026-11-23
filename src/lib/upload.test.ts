import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const written = vi.hoisted(() => new Map<string, Buffer>());

const { writeMedia, deleteMedia } = vi.hoisted(() => ({
  writeMedia: vi.fn(async (key: string, buffer: Buffer) => {
    written.set(key, Buffer.from(buffer));
  }),
  deleteMedia: vi.fn(async (key: string) => {
    written.delete(key);
  }),
}));

vi.mock("@/lib/media", () => ({ writeMedia, deleteMedia }));

const { processUpload, UploadError } = await import("@/lib/upload");

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "__fixtures__");

function fixtureBuffer(name: string): Promise<Buffer> {
  return readFile(path.join(FIXTURES, name));
}

function fileFrom(buffer: Buffer, name = "upload.bin", type = "application/octet-stream"): File {
  return new File([new Uint8Array(buffer)], name, { type });
}

function codeOf(error: unknown): string | undefined {
  return error instanceof UploadError ? error.code : undefined;
}

beforeEach(() => {
  written.clear();
  writeMedia.mockClear();
  deleteMedia.mockClear();
});

describe("processUpload", () => {
  it("accepts a real PNG and writes two webp variants", async () => {
    const result = await processUpload(fileFrom(await fixtureBuffer("sample.png"), "foto.png", "image/png"));

    expect(result.keyLarge).toMatch(/^[a-z0-9]{2}\/[a-z0-9-]{36}\.webp$/);
    expect(result.keySmall).toMatch(/^[a-z0-9]{2}\/[a-z0-9-]{36}-sm\.webp$/);
    expect(result.keySmall.startsWith(result.keyLarge.slice(0, 2))).toBe(true);
    expect(written.size).toBe(2);
    expect(result.width).toBe(900);
    expect(result.height).toBe(600);

    for (const buffer of written.values()) {
      expect(buffer.subarray(8, 12).toString("ascii")).toBe("WEBP");
    }
  });

  it("rejects a text file renamed to .png with BAD_TYPE", async () => {
    const buffer = await fixtureBuffer("not-an-image.png");
    await expect(
      processUpload(fileFrom(buffer, "screenshot.png", "image/png")),
    ).rejects.toSatisfy((error: unknown) => codeOf(error) === "BAD_TYPE");
    expect(written.size).toBe(0);
  });

  it("rejects an SVG containing a script tag with BAD_TYPE", async () => {
    const buffer = await fixtureBuffer("evil.svg");
    await expect(
      processUpload(fileFrom(buffer, "logo.svg", "image/svg+xml")),
    ).rejects.toSatisfy((error: unknown) => codeOf(error) === "BAD_TYPE");
    expect(written.size).toBe(0);
  });

  it("rejects a buffer over 5 MB with TOO_LARGE before sniffing", async () => {
    const oversized = Buffer.alloc(6 * 1024 * 1024, 0);
    await expect(processUpload(fileFrom(oversized))).rejects.toSatisfy(
      (error: unknown) => codeOf(error) === "TOO_LARGE",
    );
    expect(written.size).toBe(0);
  });

  it("rejects a 7000x10 PNG with TOO_LARGE_DIMENSIONS", async () => {
    const buffer = await fixtureBuffer("wide.png");
    await expect(
      processUpload(fileFrom(buffer, "banner.png", "image/png")),
    ).rejects.toSatisfy((error: unknown) => codeOf(error) === "TOO_LARGE_DIMENSIONS");
    expect(written.size).toBe(0);
  });

  it("ignores a spoofed file.type and filename", async () => {
    const buffer = await fixtureBuffer("sample.png");
    const result = await processUpload(fileFrom(buffer, "evil.php", "application/x-php"));
    expect(written.size).toBe(2);
    expect(result.keyLarge).toMatch(/\.webp$/);
  });

  it("never widens the caps through options", async () => {
    const oversized = Buffer.alloc(6 * 1024 * 1024, 0);
    await expect(
      processUpload(fileFrom(oversized), { maxBytes: 50 * 1024 * 1024 }),
    ).rejects.toSatisfy((error: unknown) => codeOf(error) === "TOO_LARGE");
  });

  it("accepts a real JPEG", async () => {
    const result = await processUpload(
      fileFrom(await fixtureBuffer("sample.jpg"), "foto.jpg", "image/jpeg"),
    );

    expect(result.keyLarge).toMatch(/^[a-z0-9]{2}\/[a-z0-9-]{36}\.webp$/);
    expect(written.size).toBe(2);
    expect(result.width).toBe(800);
    expect(result.height).toBe(500);
  });

  it("accepts a real WebP", async () => {
    const result = await processUpload(
      fileFrom(await fixtureBuffer("sample.webp"), "foto.webp", "image/webp"),
    );

    expect(written.size).toBe(2);
    expect(result.width).toBe(800);
  });

  it("cannot be smuggled past the allow-list even when the browser claims svg", async () => {
    const svg = await fixtureBuffer("evil.svg");
    expect(await fileTypeFromBuffer(svg)).toBeUndefined();
    await expect(
      processUpload(fileFrom(svg, "logo.svg", "image/svg+xml")),
    ).rejects.toSatisfy((error: unknown) => codeOf(error) === "BAD_TYPE");
  });

  it("rejects a real GIF, which is a genuine image the allow-list excludes", async () => {
    const buffer = await fixtureBuffer("sample.gif");
    expect((await fileTypeFromBuffer(buffer))?.mime).toBe("image/gif");
    await expect(
      processUpload(fileFrom(buffer, "animasi.gif", "image/gif")),
    ).rejects.toSatisfy((error: unknown) => codeOf(error) === "BAD_TYPE");
    expect(written.size).toBe(0);
  });

  it("accepts a JPEG/PHP polyglot but stores no PHP in the output", async () => {
    const buffer = await fixtureBuffer("polyglot.jpg");
    expect(buffer.includes(Buffer.from("<?php"))).toBe(true);

    const result = await processUpload(fileFrom(buffer, "foto.jpg", "image/jpeg"));

    expect(result.keyLarge).toMatch(/\.webp$/);
    expect(written.size).toBe(2);
    for (const stored of written.values()) {
      expect(stored.includes(Buffer.from("<?php"))).toBe(false);
      expect(stored.subarray(8, 12).toString("ascii")).toBe("WEBP");
    }
  });

  it("applies the EXIF orientation instead of copying it through", async () => {
    const buffer = await fixtureBuffer("rotated.jpg");
    const result = await processUpload(fileFrom(buffer, "miring.jpg", "image/jpeg"));

    expect(result.width).toBe(500);
    expect(result.height).toBe(800);

    const stored = await sharp([...written.values()][0]).metadata();
    expect(stored.width).toBe(500);
    expect(stored.height).toBe(800);
    expect(stored.orientation ?? 1).toBe(1);
  });

  it("leaves no orphan when the second variant cannot be written", async () => {
    writeMedia.mockImplementationOnce(async (key: string, buffer: Buffer) => {
      written.set(key, Buffer.from(buffer));
    });
    writeMedia.mockImplementationOnce(async () => {
      throw new Error("disk penuh");
    });

    await expect(
      processUpload(fileFrom(await fixtureBuffer("sample.png"), "foto.png", "image/png")),
    ).rejects.toThrow("disk penuh");

    expect(written.size).toBe(0);
    expect(deleteMedia).toHaveBeenCalledTimes(1);
  });
});

describe("upload source order", () => {
  it("sniffs magic bytes before sharp reads the image", async () => {
    const source = await readFile(
      path.join(process.cwd(), "src", "lib", "upload.ts"),
      "utf8",
    );
    const sniffAt = source.indexOf("fileTypeFromBuffer(buf)");
    const sharpAt = source.indexOf("sharp(buf).metadata()");
    expect(sniffAt).toBeGreaterThan(-1);
    expect(sharpAt).toBeGreaterThan(-1);
    expect(sniffAt).toBeLessThan(sharpAt);
  });
});
