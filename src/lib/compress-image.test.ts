import { describe, expect, it } from "vitest";

import { compressImageFile } from "@/lib/compress-image";

function file(name: string, type: string, bytes: number): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

describe("compressImageFile", () => {
  it("leaves non-image files untouched", async () => {
    const pdf = file("katalog.pdf", "application/pdf", 2 * 1024 * 1024);
    await expect(compressImageFile(pdf)).resolves.toBe(pdf);
  });

  it("leaves images under the size floor untouched", async () => {
    const small = file("kecil.png", "image/png", 1024);
    await expect(compressImageFile(small)).resolves.toBe(small);
  });

  it("falls back to the original when the browser cannot decode it", async () => {
    const broken = file("rusak.jpg", "image/jpeg", 2 * 1024 * 1024);
    await expect(compressImageFile(broken)).resolves.toBe(broken);
  });
});
