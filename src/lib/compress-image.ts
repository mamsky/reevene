const MAX_DIMENSION = 1600;
const QUALITY = 0.82;
const SKIP_UNDER_BYTES = 300 * 1024;

/**
 * Shrinks a raster image in the browser before it is uploaded, so a phone photo
 * does not hit the 5 MB server cap or spend its bytes on the wire. The server
 * still re-encodes and sanitises the result; this is purely a transport saving.
 * Any failure returns the original file rather than blocking the upload.
 */
export async function compressImageFile(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") return file;
  if (file.size <= SKIP_UNDER_BYTES) return file;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/webp", QUALITY);
    });
    if (!blob || blob.size >= file.size) return file;

    const name = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${name}.webp`, { type: "image/webp" });
  } catch {
    return file;
  }
}

/** Replaces a file input's selection with its compressed versions, in place. */
export async function compressFileInput(input: HTMLInputElement): Promise<void> {
  if (!input.files || input.files.length === 0) return;
  const files = await Promise.all(Array.from(input.files).map(compressImageFile));
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  input.files = transfer.files;
}
