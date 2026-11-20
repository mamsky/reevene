import "server-only";

import crypto from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";

import { deleteMedia, writeMedia } from "@/lib/media";

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_MAX_DIMENSION = 6000;
const LARGE_WIDTH = 1600;
const SMALL_WIDTH = 640;
const LARGE_QUALITY = 82;
const SMALL_QUALITY = 80;

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

export type UploadErrorCode = "TOO_LARGE" | "BAD_TYPE" | "TOO_LARGE_DIMENSIONS";

export class UploadError extends Error {
  readonly code: UploadErrorCode;

  constructor(code: UploadErrorCode, message: string) {
    super(message);
    this.name = "UploadError";
    this.code = code;
  }
}

export type ProcessedImage = {
  keyLarge: string;
  keySmall: string;
  width: number;
  height: number;
};

export type ProcessUploadOptions = {
  maxBytes?: number;
  maxDimension?: number;
};

/**
 * Validates an upload by magic bytes only, then re-encodes it to two WebP
 * variants. Re-encoding is the sanitisation step: the original bytes are never
 * persisted, so appended payloads and EXIF metadata cannot survive.
 */
export async function processUpload(
  file: File,
  opts: ProcessUploadOptions = {},
): Promise<ProcessedImage> {
  const maxBytes = Math.min(opts.maxBytes ?? DEFAULT_MAX_BYTES, DEFAULT_MAX_BYTES);
  const maxDimension = Math.min(opts.maxDimension ?? DEFAULT_MAX_DIMENSION, DEFAULT_MAX_DIMENSION);

  if (file.size > maxBytes) {
    throw new UploadError("TOO_LARGE", `Berkas melebihi batas ${maxBytes} byte.`);
  }

  const buf = Buffer.from(await file.arrayBuffer());

  // Sniff the container from the bytes themselves. `file.type` and the filename
  // are attacker-controlled and must never influence this decision.
  const sniffed = await fileTypeFromBuffer(buf);
  if (!sniffed || !ALLOWED_MIME.has(sniffed.mime)) {
    throw new UploadError("BAD_TYPE", "Format berkas tidak didukung. Gunakan JPEG, PNG, atau WebP.");
  }

  const meta = await sharp(buf).metadata();
  const sourceWidth = meta.width ?? 0;
  const sourceHeight = meta.height ?? 0;
  if (!sourceWidth || !sourceHeight) {
    throw new UploadError("TOO_LARGE_DIMENSIONS", "Dimensi gambar tidak dapat dibaca.");
  }
  if (sourceWidth > maxDimension || sourceHeight > maxDimension) {
    throw new UploadError(
      "TOO_LARGE_DIMENSIONS",
      `Dimensi gambar melebihi ${maxDimension} piksel.`,
    );
  }

  const base = crypto.randomUUID();
  const shard = base.slice(0, 2);
  const keyLarge = `${shard}/${base}.webp`;
  const keySmall = `${shard}/${base}-sm.webp`;

  const written: string[] = [];
  try {
    const large = await sharp(buf)
      .rotate()
      .resize({ width: LARGE_WIDTH, withoutEnlargement: true })
      .webp({ quality: LARGE_QUALITY })
      .toBuffer();
    await writeMedia(keyLarge, large);
    written.push(keyLarge);

    const small = await sharp(buf)
      .rotate()
      .resize({ width: SMALL_WIDTH, withoutEnlargement: true })
      .webp({ quality: SMALL_QUALITY })
      .toBuffer();
    await writeMedia(keySmall, small);
    written.push(keySmall);

    const stored = await sharp(large).metadata();
    return {
      keyLarge,
      keySmall,
      width: stored.width ?? sourceWidth,
      height: stored.height ?? sourceHeight,
    };
  } catch (error) {
    await Promise.all(written.map((key) => deleteMedia(key)));
    throw error;
  }
}
