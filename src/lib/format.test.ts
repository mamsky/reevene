import { describe, expect, it } from "vitest";
import { formatDateId, formatRupiah } from "@/lib/format";

describe("formatRupiah", () => {
  it("formats zero", () => {
    expect(formatRupiah(0)).toBe("Rp 0");
  });

  it("formats a small amount without separators", () => {
    expect(formatRupiah(1500)).toBe("Rp 1.500");
  });

  it("formats millions with dot separators", () => {
    expect(formatRupiah(1234567)).toBe("Rp 1.234.567");
  });

  it("formats one billion", () => {
    expect(formatRupiah(1_000_000_000)).toBe("Rp 1.000.000.000");
  });

  it("uses a regular space, not a non-breaking space", () => {
    expect(formatRupiah(1000)).not.toContain("\u00a0");
  });

  it("rejects negative amounts", () => {
    expect(() => formatRupiah(-1)).toThrow(RangeError);
  });

  it("rejects non-finite amounts", () => {
    expect(() => formatRupiah(Number.NaN)).toThrow(RangeError);
    expect(() => formatRupiah(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("formatDateId", () => {
  it("formats a date in Indonesian long form", () => {
    expect(formatDateId(new Date("2026-03-09T10:00:00Z"))).toBe("9 Maret 2026");
  });

  it("rejects an invalid date", () => {
    expect(() => formatDateId(new Date("nope"))).toThrow(RangeError);
  });
});
