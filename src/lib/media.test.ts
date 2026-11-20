import path from "node:path";

import { describe, expect, it } from "vitest";

import { deleteMedia, isValidMediaKey, mediaUrl, resolveMediaPath } from "@/lib/media";

const VALID_KEY = "ab/123e4567-e89b-42d3-a456-426614174000.webp";
const VALID_SMALL_KEY = "ab/123e4567-e89b-42d3-a456-426614174000-sm.webp";

describe("isValidMediaKey", () => {
  it("accepts a large and a small variant key", () => {
    expect(isValidMediaKey(VALID_KEY)).toBe(true);
    expect(isValidMediaKey(VALID_SMALL_KEY)).toBe(true);
  });

  it("rejects traversal, absolute paths, backslashes and NUL bytes", () => {
    expect(isValidMediaKey("ab/../../etc/passwd")).toBe(false);
    expect(isValidMediaKey("/etc/passwd")).toBe(false);
    expect(isValidMediaKey("ab\\123e4567-e89b-42d3-a456-426614174000.webp")).toBe(false);
    expect(isValidMediaKey("ab/123e4567-e89b-42d3-a456-426614174000.webp\0")).toBe(false);
  });

  it("rejects non-webp and wrongly sharded keys", () => {
    expect(isValidMediaKey("ab/123e4567-e89b-42d3-a456-426614174000.png")).toBe(false);
    expect(isValidMediaKey("abc/123e4567-e89b-42d3-a456-426614174000.webp")).toBe(false);
    expect(isValidMediaKey("ab/xyz.webp")).toBe(false);
  });
});

describe("resolveMediaPath", () => {
  it("throws on traversal", () => {
    expect(() => resolveMediaPath("ab/../../etc/passwd")).toThrow(/Invalid media key/);
  });

  it("throws on a key that is not a uuid", () => {
    expect(() => resolveMediaPath("ab/xyz.webp")).toThrow(/Invalid media key/);
  });

  it("resolves a valid key beneath MEDIA_ROOT", () => {
    const resolved = resolveMediaPath(VALID_KEY);
    expect(resolved.endsWith(VALID_KEY.replace("/", path.sep))).toBe(true);
    expect(resolved).not.toContain("..");
  });
});

describe("mediaUrl", () => {
  it("maps a key to a public path", () => {
    expect(mediaUrl(VALID_KEY)).toBe(`/media/${VALID_KEY}`);
  });
});

describe("deleteMedia", () => {
  it("ignores a key that was never written", async () => {
    await expect(deleteMedia("zz/00000000-0000-4000-8000-000000000000.webp")).resolves.toBeUndefined();
  });
});
