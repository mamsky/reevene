import { readMedia, isValidMediaKey } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = new Response("Not Found", { status: 404 });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
): Promise<Response> {
  const { key: segments } = await params;
  const key = segments.join("/");

  if (!isValidMediaKey(key)) {
    return NOT_FOUND;
  }

  let buffer: Buffer;
  try {
    buffer = await readMedia(key);
  } catch {
    return NOT_FOUND;
  }

  return new Response(new Blob([new Uint8Array(buffer)], { type: "image/webp" }), {
    status: 200,
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(buffer.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
}
