import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? "http://localhost:3140";
  return {
    rules: [{ userAgent: "*", allow: ["/", "/courses"], disallow: ["/learn", "/learning", "/teach", "/settings", "/api", "/certificates"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
