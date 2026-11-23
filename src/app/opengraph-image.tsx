import { ImageResponse } from "next/og";

import { getSiteSettings } from "@/lib/settings";

export const alt = "Katalog produk";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Satori (the renderer behind `ImageResponse`) only ships one bundled font and
 * cannot fetch a remote one at request time without adding a network dependency
 * to every share preview. Solid background plus system-ish sans keeps the route
 * self-contained and fast.
 */
export default async function OpengraphImage() {
  const settings = await getSiteSettings();
  const brand = settings.brandName || "Reevene";
  const tagline = settings.tagline || "Katalog produk, pesan lewat WhatsApp.";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "flex-start",
          padding: "80px",
          backgroundColor: "#0a0a0a",
          color: "#ffffff",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 96,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            lineHeight: 1.05,
          }}
        >
          {brand}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 28,
            fontSize: 38,
            fontWeight: 400,
            color: "#d4d4d4",
            lineHeight: 1.3,
            maxWidth: 900,
          }}
        >
          {tagline}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 56,
            height: 8,
            width: 220,
            backgroundColor: "#10b981",
          }}
        />
      </div>
    ),
    size,
  );
}
