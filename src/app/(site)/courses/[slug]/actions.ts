"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { enroll, LearningError } from "@/lib/learning";
import { rateLimit } from "@/lib/rate-limit";
import { fieldErrors, reviewSchema } from "@/lib/validation";
import type { FormState } from "@/components/form";

export async function enrollAction(courseId: string, slug: string): Promise<FormState> {
  const user = await requireUser(`/courses/${slug}`);
  if (!(await rateLimit(`enroll:${user.id}`, 30, 3600))) return { message: "Too many enrolments in a short time. Try again later." };
  try {
    await enroll(user.id, courseId);
  } catch (error) {
    if (error instanceof LearningError) return { message: error.message };
    throw error;
  }
  redirect(`/learn/${slug}`);
}

/** One review per student per course: saving again edits it. Only enrolled students, never the instructor. */
export async function saveReviewAction(courseId: string, _prev: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = { rating: formData.get("rating") ?? "", body: formData.get("body") ?? "" };
  const values = { rating: String(raw.rating), body: String(raw.body) };
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId } },
    select: { id: true, course: { select: { slug: true } } },
  });
  if (!enrollment) return { message: "Only students enrolled in this course can review it.", values };
  if (!(await rateLimit(`review:${user.id}`, 20, 3600))) return { message: "Too many review edits. Try again later.", values };
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  await db.review.upsert({
    where: { courseId_userId: { courseId, userId: user.id } },
    create: { courseId, userId: user.id, enrollmentId: enrollment.id, ...parsed.data },
    update: parsed.data,
  });
  revalidatePath(`/courses/${enrollment.course.slug}`);
  return { ok: true, message: "Review saved.", values };
}

export async function deleteReviewAction(courseId: string) {
  const user = await requireUser();
  const review = await db.review.findUnique({ where: { courseId_userId: { courseId, userId: user.id } }, select: { id: true, course: { select: { slug: true } } } });
  if (!review) return;
  await db.review.delete({ where: { id: review.id } });
  revalidatePath(`/courses/${review.course.slug}`);
}
