/**
 * Media files live outside the app tree, under `env.MEDIA_ROOT`, because files
 * written at runtime are not part of the build output and must survive a
 * redeploy. Nothing here is served by Next's static file handling; the route
 * handler in `src/app/media/[...key]/route.ts` is the only reader.
 */
import "server-only";

import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { env } from "@/env";

/**
 * `<shard>/<uuid>.webp` or `<shard>/<uuid>-sm.webp`. Deliberately strict: the
 * key is the only untrusted input that reaches the filesystem, so anything not
 * matching this shape is rejected before any path is built.
 */
const MEDIA_KEY_PATTERN =
  /^[a-z0-9]{2}\/[a-z0-9-]{36}(?:-[a-z0-9]+)?\.webp$/;

const MEDIA_ROOT = path.resolve(env.MEDIA_ROOT);

export class MediaKeyError extends Error {
  constructor(key: string) {
    super(`Invalid media key: ${JSON.stringify(key)}`);
    this.name = "MediaKeyError";
  }
}

export function isValidMediaKey(key: string): boolean {
  return MEDIA_KEY_PATTERN.test(key);
}

/**
 * Maps a media key to an absolute path, refusing anything that could escape
 * `MEDIA_ROOT`. The regex already forbids `..`, backslashes and NUL bytes; the
 * `startsWith` check afterwards is the second line of defence so a future regex
 * change cannot silently reopen traversal.
 */
export function resolveMediaPath(key: string): string {
  if (!isValidMediaKey(key)) {
    throw new MediaKeyError(key);
  }

  const resolved = path.resolve(MEDIA_ROOT, key);
  const rootWithSeparator = MEDIA_ROOT.endsWith(path.sep)
    ? MEDIA_ROOT
    : MEDIA_ROOT + path.sep;

  if (!resolved.startsWith(rootWithSeparator)) {
    throw new MediaKeyError(key);
  }

  return resolved;
}

/**
 * Writes via a sibling temp file and a rename, so a reader never observes a
 * half-written image. The shard directory is created on demand.
 */
export async function writeMedia(key: string, buffer: Buffer): Promise<void> {
  const target = resolveMediaPath(key);
  const directory = path.dirname(target);
  await mkdir(directory, { recursive: true });

  const temporary = `${target}.tmp`;
  await writeFile(temporary, buffer);
  await rename(temporary, target);
}

export async function readMedia(key: string): Promise<Buffer> {
  return readFile(resolveMediaPath(key));
}

/** Deleting a key that is already gone is not an error. */
export async function deleteMedia(key: string): Promise<void> {
  try {
    await rm(resolveMediaPath(key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return;
    }
    throw error;
  }
}

export function mediaUrl(key: string): string {
  return `/media/${key}`;
}
