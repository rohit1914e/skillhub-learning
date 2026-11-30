import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { CERTIFICATE_CODE_PATTERN } from "@/lib/tokens";

/** Public lookup by verification code. Returns null for anything that isn't a real code. */
export const findCertificate = cache(async (raw: string) => {
  const code = decodeURIComponent(raw).trim().toUpperCase();
  if (!CERTIFICATE_CODE_PATTERN.test(code)) return null;
  return db.certificate.findUnique({
    where: { code },
    include: { enrollment: { select: { userId: true, course: { select: { slug: true, status: true } } } } },
  });
});

export function certificateUrl(code: string) {
  const base = process.env.APP_URL ?? "http://localhost:3140";
  return `${base.replace(/\/$/, "")}/certificates/${code}`;
}
