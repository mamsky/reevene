import { readdir } from "node:fs/promises";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  deleteMedia,
  isValidMediaKey,
  mediaUrl,
  readMedia,
  resolveMediaPath,
  writeMedia,
} from "@/lib/media";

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

  it("rejects percent-encoded traversal, which is never decoded", () => {
    expect(isValidMediaKey("ab/%2e%2e%2f123e4567-e89b-42d3-a456-426614174000.webp")).toBe(false);
    expect(isValidMediaKey("%2e%2e/123e4567-e89b-42d3-a456-426614174000.webp")).toBe(false);
    expect(isValidMediaKey("ab/..%2f123e4567-e89b-42d3-a456-426614174000.webp")).toBe(false);
  });

  it("rejects a key with a drive letter or a UNC prefix", () => {
    expect(isValidMediaKey("C:/123e4567-e89b-42d3-a456-426614174000.webp")).toBe(false);
    expect(isValidMediaKey("//server/share/123e4567-e89b-42d3-a456-426614174000.webp")).toBe(false);
  });

  it("rejects an empty key and a bare shard", () => {
    expect(isValidMediaKey("")).toBe(false);
    expect(isValidMediaKey("ab/")).toBe(false);
    expect(isValidMediaKey("ab")).toBe(false);
  });

  it("rejects a doubled slash and a nested subdirectory", () => {
    expect(isValidMediaKey("ab//123e4567-e89b-42d3-a456-426614174000.webp")).toBe(false);
    expect(isValidMediaKey("ab/cd/123e4567-e89b-42d3-a456-426614174000.webp")).toBe(false);
  });

  it("rejects a key that only differs by traversal in the filename", () => {
    expect(isValidMediaKey("ab/..webp")).toBe(false);
    expect(isValidMediaKey("ab/.webp")).toBe(false);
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

  it("is idempotent across repeated deletes", async () => {
    const key = "zz/00000000-0000-4000-8000-000000000001.webp";
    await expect(deleteMedia(key)).resolves.toBeUndefined();
    await expect(deleteMedia(key)).resolves.toBeUndefined();
  });

  it("refuses to delete a traversing key", async () => {
    await expect(deleteMedia("ab/../../etc/passwd")).rejects.toThrow(/Invalid media key/);
  });
});

describe("writeMedia and readMedia", () => {
  it("round-trips a buffer and cleans up the temp file", async () => {
    const key = "zz/00000000-0000-4000-8000-000000000002.webp";
    const payload = Buffer.from("webp-bytes");

    await writeMedia(key, payload);
    await expect(readMedia(key)).resolves.toEqual(payload);

    const directory = path.dirname(resolveMediaPath(key));
    const entries = await readdir(directory);
    expect(entries.filter((name) => name.endsWith(".tmp"))).toEqual([]);

    await deleteMedia(key);
    await expect(readMedia(key)).rejects.toThrow();
  });

  it("refuses to write through a traversing key", async () => {
    await expect(writeMedia("ab/../../evil.webp", Buffer.from("x"))).rejects.toThrow(
      /Invalid media key/,
    );
  });
});
