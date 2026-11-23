import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone keeps the production image small and makes sharp's native
  // binaries explicit, which the tracing block below depends on.
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  // Images are served from /media through the app, not Vercel's optimizer,
  // so the optimizer is dead weight in this deployment.
  images: {
    unoptimized: true,
  },
  experimental: {
    serverActions: {
      // 6 MB: a 5 MB upload plus multipart overhead exceeds the 1 MB default.
      bodySizeLimit: "6mb",
    },
  },
  // sharp loads libvips through dlopen, which the tracer cannot see, so the
  // native packages have to be forced into the standalone bundle by path.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/@img/**", "./node_modules/sharp/**"],
  },
  typedRoutes: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
