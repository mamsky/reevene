import { describe, expect, it, vi } from "vitest";

const { readMediaMock } = vi.hoisted(() => ({
  readMediaMock: vi.fn<(key: string) => Promise<Buffer>>(),
}));

vi.mock("@/lib/media", async () => {
  const actual = await vi.importActual<typeof import("@/lib/media")>("@/lib/media");
  return { ...actual, readMedia: readMediaMock };
});

const { GET } = await import("./route");

const VALID_KEY = "ab/123e4567-e89b-42d3-a456-426614174000.webp";

function request(key: string[]): Promise<Response> {
  return GET(new Request("http://localhost/media/" + key.join("/")), {
    params: Promise.resolve({ key }),
  });
}

describe("media route handler", () => {
  it("serves a stored image with the immutable cache and hardening headers", async () => {
    const payload = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x01, 0x02, 0x03]);
    readMediaMock.mockResolvedValueOnce(payload);

    const response = await request(VALID_KEY.split("/"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-disposition")).toBe("inline");
    expect(response.headers.get("content-length")).toBe(String(payload.byteLength));
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(payload));
  });

  it("returns 404 without reading the disk when the key is not a valid media key", async () => {
    readMediaMock.mockClear();

    for (const key of ["ab/../../etc/passwd", "ab/xyz.webp", "ab/123e4567-e89b-42d3-a456-426614174000.png"]) {
      const response = await request(key.split("/"));
      expect(response.status).toBe(404);
    }

    expect(readMediaMock).not.toHaveBeenCalled();
  });

  it("returns 404 rather than 500 when the file is missing", async () => {
    readMediaMock.mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "ENOENT" }));

    const response = await request(VALID_KEY.split("/"));

    expect(response.status).toBe(404);
  });
});
