import type { NextConfig } from "next";
import { localisedRewrites } from "./src/lib/routes";

const localised = localisedRewrites();

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Admin uploads (CMR scans, invoices, logo) go through server actions; default limit is 1 MB.
  // Note: Vercel caps request bodies at ~4.5 MB regardless.
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    // 85 = full-bleed photography / zoomed parallax crops; 90 = hero stills; 70-80 = small cards. Every photo source is 2560 px wide, so 2560 is
    // the top of the ladder (the optimizer never upscales: a 3840 step would only duplicate the 2560 file).
    qualities: [70, 80, 85, 90],
    deviceSizes: [640, 828, 1080, 1440, 1920, 2560],
  },
  async redirects() {
    // EN is the default locale. Root → /en (308). Update when RO/ES go live.
    // The old Vercel address (used while the site was a demo) → the client's domain, so search engines only index one copy.
    // Only the production alias: preview deployments (axelsafe-transporting-<hash>-….vercel.app) keep working.
    const toDomain = { source: "/:path*", has: [{ type: "host" as const, value: "axelsafe-transporting.vercel.app" }], destination: "https://www.axelsafe-transporting.com/:path*", permanent: true };
    return [toDomain, { source: "/", destination: "/en", permanent: true }, ...localised.redirects];
  },
  async rewrites() {
    // localised slugs (e.g. /ro/ghiduri) → the app/ folder named after the EN slug
    // OAuth discovery for the Claude (MCP) connector: /.well-known/* → route handler (see docs/claude-integration.md)
    const wellKnown = [
      ["oauth-protected-resource", "protected-resource"],
      ["oauth-authorization-server", "authorization-server"],
      ["openid-configuration", "authorization-server"],
    ].flatMap(([file, name]) => [
      { source: `/.well-known/${file}`, destination: `/api/oauth/well-known/${name}` },
      { source: `/.well-known/${file}/:path*`, destination: `/api/oauth/well-known/${name}` },
    ]);
    return { beforeFiles: [...wellKnown, ...localised.rewrites], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // Driver page: the truck position needs geolocation. Next applies every matching rule and the LAST one wins per key (docs: headers.md), so this must stay after "/:path*".
        source: "/documente/:path*",
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" }, { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }, { key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/media/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
