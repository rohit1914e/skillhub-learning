"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireInstructor, requireUser } from "@/lib/auth";
import { LearningError } from "@/lib/learning";
import { rateLimit } from "@/lib/rate-limit";
import * as teaching from "@/lib/teaching";
import {
  courseSchema,
  fieldErrors,
  instructorSchema,
  lessonSettingsSchema,
  questionSchema,
  quizSettingsSchema,
  titleSchema,
} from "@/lib/validation";
import type { FormState } from "@/components/form";

/** Result of a button-style action (no form fields). */
export type Done = { ok: boolean; message?: string };

async function run(fn: () => Promise<unknown>, path?: string, okMessage?: string): Promise<Done> {
  try {
    await fn();
  } catch (error) {
    if (error instanceof LearningError) return { ok: false, message: error.message };
    throw error;
  }
  if (path) revalidatePath(path);
  return { ok: true, message: okMessage };
}

async function instructor() {
  const user = await requireInstructor();
  if (!(await rateLimit(`teach:${user.id}`, 600, 600))) throw new LearningError("Too many changes in a short time. Wait a few minutes.", 429);
  return user;
}

// ---------------------------------------------------------------- profile

export async function becomeInstructorAction(_prev: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await requireUser("/teach/start");
  const raw = { headline: String(formData.get("headline") ?? ""), bio: String(formData.get("bio") ?? "") };
  const parsed = instructorSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: raw };
  await teaching.becomeInstructor(user.id, parsed.data);
  redirect("/teach");
}

// ---------------------------------------------------------------- courses

function courseFields(formData: FormData) {
  return {
    title: String(formData.get("title") ?? ""),
    subtitle: String(formData.get("subtitle") ?? ""),
    description: String(formData.get("description") ?? ""),
    category: String(formData.get("category") ?? ""),
    level: String(formData.get("level") ?? ""),
    coverHue: String(formData.get("coverHue") ?? "0"),
  };
}

export async function createCourseAction(_prev: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await instructor();
  const raw = courseFields(formData);
  const parsed = courseSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: raw };
  let id: string;
  try {
    id = (await teaching.createCourse(user.id, parsed.data)).id;
  } catch (error) {
    if (error instanceof LearningError) return { message: error.message, values: raw };
    throw error;
  }
  redirect(`/teach/courses/${id}`);
}

export async function updateCourseAction(courseId: string, _prev: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await instructor();
  const raw = courseFields(formData);
  const parsed = courseSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: raw };
  const res = await run(() => teaching.updateCourse(user.id, courseId, parsed.data), `/teach/courses/${courseId}`);
  return res.ok ? { ok: true, message: "Course details saved.", values: raw } : { message: res.message, values: raw };
}

export async function setPublishedAction(courseId: string, publish: boolean): Promise<Done> {
  const user = await instructor();
  return run(() => teaching.setPublished(user.id, courseId, publish), `/teach/courses/${courseId}`, publish ? "Published. The course is in the catalog." : "Unpublished. It's no longer in the catalog.");
}

export async function deleteCourseAction(courseId: string): Promise<Done> {
  const user = await instructor();
  const res = await run(() => teaching.deleteCourse(user.id, courseId));
  if (res.ok) redirect("/teach");
  return res;
}

// ---------------------------------------------------------------- curriculum

export async function addSectionAction(courseId: string, title: string): Promise<Done> {
  const user = await instructor();
  const t = titleSchema.safeParse(title);
  if (!t.success) return { ok: false, message: t.error.issues[0].message };
  return run(() => teaching.addSection(user.id, courseId, t.data), `/teach/courses/${courseId}`);
}

export async function renameSectionAction(courseId: string, sectionId: string, title: string): Promise<Done> {
  const user = await instructor();
  const t = titleSchema.safeParse(title);
  if (!t.success) return { ok: false, message: t.error.issues[0].message };
  return run(() => teaching.renameSection(user.id, sectionId, t.data), `/teach/courses/${courseId}`, "Section renamed.");
}

export async function deleteSectionAction(courseId: string, sectionId: string): Promise<Done> {
  const user = await instructor();
  return run(() => teaching.deleteSection(user.id, sectionId), `/teach/courses/${courseId}`, "Section deleted.");
}

export async function moveSectionAction(courseId: string, sectionId: string, direction: "up" | "down"): Promise<Done> {
  const user = await instructor();
  return run(() => teaching.moveSection(user.id, sectionId, direction === "up" ? "up" : "down"), `/teach/courses/${courseId}`);
}

export async function addLessonAction(courseId: string, sectionId: string, title: string, type: string): Promise<Done & { lessonId?: string }> {
  const user = await instructor();
  const t = titleSchema.safeParse(title);
  if (!t.success) return { ok: false, message: t.error.issues[0].message };
  if (type !== "VIDEO" && type !== "TEXT" && type !== "QUIZ") return { ok: false, message: "Choose a lesson type." };
  let lessonId: string | undefined;
  const res = await run(async () => {
    lessonId = (await teaching.addLesson(user.id, sectionId, t.data, type)).id;
  }, `/teach/courses/${courseId}`);
  return { ...res, lessonId };
}

export async function moveLessonAction(courseId: string, lessonId: string, direction: "up" | "down"): Promise<Done> {
  const user = await instructor();
  return run(() => teaching.moveLesson(user.id, lessonId, direction === "up" ? "up" : "down"), `/teach/courses/${courseId}`);
}

export async function deleteLessonAction(courseId: string, lessonId: string): Promise<Done> {
  const user = await instructor();
  return run(() => teaching.deleteLesson(user.id, lessonId), `/teach/courses/${courseId}`, "Lesson deleted.");
}

// ---------------------------------------------------------------- lessons and questions

export async function updateLessonAction(courseId: string, lessonId: string, _prev: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await instructor();
  const raw = { title: String(formData.get("title") ?? ""), body: String(formData.get("body") ?? ""), isRequired: formData.get("isRequired") === "on" };
  const parsed = lessonSettingsSchema.safeParse(raw);
  const values = { title: raw.title, body: raw.body };
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const res = await run(() => teaching.updateLesson(user.id, lessonId, parsed.data), `/teach/courses/${courseId}/lessons/${lessonId}`);
  return res.ok ? { ok: true, message: "Lesson saved.", values } : { message: res.message, values };
}

export async function updateQuizSettingsAction(courseId: string, lessonId: string, _prev: FormState | undefined, formData: FormData): Promise<FormState> {
  const user = await instructor();
  const raw = { passPercent: String(formData.get("passPercent") ?? ""), maxAttempts: String(formData.get("maxAttempts") ?? "") };
  const parsed = quizSettingsSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: raw };
  const res = await run(() => teaching.updateQuizSettings(user.id, lessonId, parsed.data), `/teach/courses/${courseId}/lessons/${lessonId}`);
  return res.ok ? { ok: true, message: "Quiz settings saved.", values: raw } : { message: res.message, values: raw };
}

export type QuestionDraft = { prompt: string; kind: "SINGLE" | "MULTIPLE"; explanation: string; options: { text: string; isCorrect: boolean }[] };

export async function saveQuestionAction(
  courseId: string,
  lessonId: string,
  questionId: string | null,
  draft: QuestionDraft,
): Promise<Done & { errors?: Record<string, string> }> {
  const user = await instructor();
  const parsed = questionSchema.safeParse(draft);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: parsed.error.issues[0]?.message };
  return run(
    () => (questionId ? teaching.updateQuestion(user.id, questionId, parsed.data) : teaching.addQuestion(user.id, lessonId, parsed.data)),
    `/teach/courses/${courseId}/lessons/${lessonId}`,
    questionId ? "Question updated." : "Question added.",
  );
}

export async function deleteQuestionAction(courseId: string, lessonId: string, questionId: string): Promise<Done> {
  const user = await instructor();
  return run(() => teaching.deleteQuestion(user.id, questionId), `/teach/courses/${courseId}/lessons/${lessonId}`, "Question deleted.");
}

export async function moveQuestionAction(courseId: string, lessonId: string, questionId: string, direction: "up" | "down"): Promise<Done> {
  const user = await instructor();
  return run(() => teaching.moveQuestion(user.id, questionId, direction === "up" ? "up" : "down"), `/teach/courses/${courseId}/lessons/${lessonId}`);
}
