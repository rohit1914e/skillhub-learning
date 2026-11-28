import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Videos are uploaded to and streamed from S3-compatible storage through presigned
// URLs, so the browser talks to that one origin directly. Nothing else is allowed.
// Headers are computed at build time: set S3_PUBLIC_ENDPOINT or S3_ENDPOINT before `next build`.
const storageOrigin = (() => {
  const raw = process.env.S3_PUBLIC_ENDPOINT || process.env.S3_ENDPOINT;
  if (!raw) return "";
  try {
    const url = new URL(raw);
    // Virtual-hosted-style buckets live on a subdomain of the endpoint.
    return process.env.S3_FORCE_PATH_STYLE === "false" ? `${url.protocol}//*.${url.host}` : url.origin;
  } catch {
    return "";
  }
})();

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `media-src 'self' blob: ${storageOrigin}`.trim(),
  `connect-src 'self' ${storageOrigin}${isDev ? " ws:" : ""}`.trim(),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Every page is per-user and per-request (sessions, enrolment, progress), so
  // Cache Components and partial prefetching are intentionally not enabled.
  poweredByHeader: false,
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
        ],
      },
    ];
  },
};

export default nextConfig;
