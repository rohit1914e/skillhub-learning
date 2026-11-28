import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { hashToken, newToken } from "@/lib/tokens";

export const SESSION_COOKIE = "skillhub_session";
const SESSION_DAYS = 30;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

// Compared against when the email is unknown, so a missing account takes as long
// to reject as a wrong password (no user enumeration through timing).
let dummyHash: Promise<string> | null = null;
export async function verifyPassword(password: string, hash: string | null): Promise<boolean> {
  dummyHash ??= bcrypt.hash(newToken(), 12);
  const ok = await bcrypt.compare(password, hash ?? (await dummyHash));
  return hash !== null && ok;
}

export async function createSession(userId: string): Promise<void> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

export type CurrentUser = { id: string; email: string; name: string; isInstructor: boolean };

/** The signed-in user, or null. Memoised for the duration of one request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { expiresAt: true, user: { select: { id: true, email: true, name: true, instructorSince: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  const { instructorSince, ...user } = session.user;
  return { ...user, isInstructor: instructorSince !== null };
});

export async function requireUser(next?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}

/** Instructor pages. Learners who haven't opened an instructor profile are sent to set one up. */
export async function requireInstructor(next = "/teach"): Promise<CurrentUser> {
  const user = await requireUser(next);
  if (!user.isInstructor) redirect("/teach/start");
  return user;
}

/**
 * A course the current user teaches. Any other course, including one that exists
 * but belongs to someone else, is a 404, so course ids can't be probed.
 */
export const requireOwnCourse = cache(async (courseId: string) => {
  const user = await requireInstructor(`/teach/courses/${courseId}`);
  const course = await db.course.findFirst({ where: { id: courseId, instructorId: user.id } });
  if (!course) notFound();
  return { user, course };
});

/** Only accepts same-site relative paths, so ?next= can't redirect off-site. */
export function safeNext(next: unknown, fallback = "/learning"): string {
  if (typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
