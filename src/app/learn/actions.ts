"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { completeReading, LearningError, submitQuiz } from "@/lib/learning";
import { rateLimit } from "@/lib/rate-limit";
import { fieldErrors, noteSchema, quizSubmissionSchema } from "@/lib/validation";
import type { FormState } from "@/components/form";

type ActionResult = { ok: boolean; message?: string; certificateCode?: string | null; passed?: boolean; percent?: number };

async function lessonPath(lessonId: string) {
  const lesson = await db.lesson.findUnique({ where: { id: lessonId }, select: { course: { select: { slug: true } } } });
  return lesson ? `/learn/${lesson.course.slug}` : null;
}

export async function completeReadingAction(lessonId: string): Promise<ActionResult> {
  const user = await requireUser();
  try {
    const outcome = await completeReading(user.id, lessonId);
    const path = await lessonPath(lessonId);
    if (path) revalidatePath(path, "layout");
    return { ok: true, certificateCode: outcome.certificateCode };
  } catch (error) {
    if (error instanceof LearningError) return { ok: false, message: error.message };
    throw error;
  }
}

/** Receives only the chosen option ids; scoring happens in submitQuiz on the server. */
export async function submitQuizAction(lessonId: string, answers: Record<string, string[]>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = quizSubmissionSchema.safeParse({ answers });
  if (!parsed.success) return { ok: false, message: "That submission wasn't valid. Reload the page and try again." };
  if (!(await rateLimit(`quiz:${user.id}`, 30, 600))) return { ok: false, message: "Too many quiz submissions. Wait a few minutes." };
  try {
    const result = await submitQuiz(user.id, lessonId, parsed.data.answers);
    const path = await lessonPath(lessonId);
    if (path) revalidatePath(path, "layout");
    return { ok: true, passed: result.passed, percent: result.percent, certificateCode: result.certificateCode };
  } catch (error) {
    if (error instanceof LearningError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function addNoteAction(lessonId: string, _prev: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = { body: String(formData.get("body") ?? ""), positionSeconds: String(formData.get("positionSeconds") ?? "") };
  const parsed = noteSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: { body: raw.body } };
  const lesson = await db.lesson.findUnique({ where: { id: lessonId }, select: { courseId: true, course: { select: { slug: true } } } });
  const enrollment = lesson
    ? await db.enrollment.findUnique({ where: { userId_courseId: { userId: user.id, courseId: lesson.courseId } }, select: { id: true } })
    : null;
  if (!lesson || !enrollment) return { message: "Notes are for enrolled students." };
  if (!(await rateLimit(`note:${user.id}`, 60, 600))) return { message: "Too many notes in a short time.", values: { body: raw.body } };
  const count = await db.note.count({ where: { enrollmentId: enrollment.id } });
  if (count >= 500) return { message: "You've reached 500 notes in this course. Delete some to add more." };
  await db.note.create({ data: { userId: user.id, enrollmentId: enrollment.id, lessonId, body: parsed.data.body, positionSeconds: parsed.data.positionSeconds } });
  revalidatePath(`/learn/${lesson.course.slug}/${lessonId}`);
  return { ok: true, message: "Note saved." };
}

export async function deleteNoteAction(noteId: string) {
  const user = await requireUser();
  const note = await db.note.findFirst({ where: { id: noteId, userId: user.id }, select: { id: true, lessonId: true, lesson: { select: { course: { select: { slug: true } } } } } });
  if (!note) return;
  await db.note.delete({ where: { id: note.id } });
  revalidatePath(`/learn/${note.lesson.course.slug}/${note.lessonId}`);
}
