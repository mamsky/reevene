import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";

const written = vi.hoisted(() => new Map<string, Buffer>());

vi.mock("@/lib/media", () => ({
  writeMedia: vi.fn(async (key: string, buffer: Buffer) => {
    written.set(key, Buffer.from(buffer));
  }),
  deleteMedia: vi.fn(async (key: string) => {
    written.delete(key);
  }),
}));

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
