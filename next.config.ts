import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: import.meta.dirname },
  // Thumbnail uploads are at most 2MB (MAX_THUMBNAIL_BYTES); the rest is room for the form encoding.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  // What the screen capture needs on Vercel but the build cannot find by following imports:
  // the packed browser, opened by path at run time, and a file Playwright reads by a computed path.
  // Only the pages that save works need them. The first `**` is there because the route is
  // matched with its group folder, "(protected)".
  outputFileTracingIncludes: {
    "/admin/**/works/**": ["./node_modules/@sparticuz/chromium/bin/*", "./node_modules/playwright-core/browsers.json"],
  },
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
};

export default nextConfig;
