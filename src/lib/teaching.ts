import "server-only";
import { db } from "@/lib/db";
import { LearningError } from "@/lib/learning";
import { deleteObject, presignUpload, statObject } from "@/lib/storage";
import { newKeyId } from "@/lib/tokens";
import { slugify } from "@/lib/validation";
import type { CourseLevel, LessonType, QuestionKind } from "@/generated/prisma/enums";

/**
 * Instructor operations. Every function takes the acting user's id and scopes
 * every lookup to courses that user teaches; anything else is a 404.
 */

const gone = () => new LearningError("Not found", 404);

async function ownCourse(userId: string, courseId: string) {
  const course = await db.course.findFirst({ where: { id: courseId, instructorId: userId } });
  if (!course) throw gone();
  return course;
}

async function ownSection(userId: string, sectionId: string) {
  const section = await db.section.findFirst({ where: { id: sectionId, course: { instructorId: userId } } });
  if (!section) throw gone();
  return section;
}

export async function ownLesson(userId: string, lessonId: string) {
  const lesson = await db.lesson.findFirst({ where: { id: lessonId, course: { instructorId: userId } }, include: { video: true } });
  if (!lesson) throw gone();
  return lesson;
}

async function ownQuestion(userId: string, questionId: string) {
  const question = await db.question.findFirst({ where: { id: questionId, lesson: { course: { instructorId: userId } } } });
  if (!question) throw gone();
  return question;
}

// ---------------------------------------------------------------- courses

type CourseInput = { title: string; subtitle: string; description: string; category: string; level: CourseLevel; coverHue: number };

async function uniqueSlug(title: string, excludeId?: string) {
  const base = slugify(title);
  for (let n = 1; n < 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const taken = await db.course.findFirst({ where: { slug, ...(excludeId ? { NOT: { id: excludeId } } : {}) }, select: { id: true } });
    if (!taken) return slug;
  }
  return `${base}-${newKeyId().slice(0, 6).toLowerCase()}`;
}

export async function createCourse(userId: string, input: CourseInput) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { instructorSince: true } });
  if (!user?.instructorSince) throw new LearningError("Set up your instructor profile first.", 409);
  return db.course.create({
    data: {
      ...input,
      instructorId: userId,
      slug: await uniqueSlug(input.title),
      sections: { create: { title: "Getting started", position: 0 } },
    },
  });
}

export async function updateCourse(userId: string, courseId: string, input: CourseInput) {
  const course = await ownCourse(userId, courseId);
  // The public URL stays stable once students may have bookmarked it.
  const slug = course.status === "DRAFT" && !course.publishedAt ? await uniqueSlug(input.title, courseId) : course.slug;
  return db.course.update({ where: { id: courseId }, data: { ...input, slug } });
}

export async function deleteCourse(userId: string, courseId: string) {
  const course = await ownCourse(userId, courseId);
  const enrolled = await db.enrollment.count({ where: { courseId } });
  if (enrolled > 0) throw new LearningError("Students are enrolled in this course, so it can be unpublished but not deleted.", 409);
  const videos = await db.videoAsset.findMany({ where: { lesson: { courseId } }, select: { objectKey: true, pendingKey: true } });
  await db.course.delete({ where: { id: course.id } });
  await Promise.allSettled(videos.flatMap((v) => [v.objectKey, v.pendingKey].filter(Boolean).map((k) => deleteObject(k!))));
}

/** Problems that keep a course from being published, in plain words. Empty means it can go live. */
export async function publishProblems(courseId: string): Promise<string[]> {
  const course = await db.course.findUniqueOrThrow({
    where: { id: courseId },
    include: {
      lessons: {
        include: { video: { select: { status: true } }, questions: { include: { options: { select: { isCorrect: true } } } } },
        orderBy: { position: "asc" },
      },
    },
  });
  const problems: string[] = [];
  if (course.lessons.length === 0) problems.push("Add at least one lesson.");
  if (!course.lessons.some((l) => l.type === "QUIZ" || l.isRequired)) problems.push("Make at least one lesson required, so the course can be completed.");
  for (const l of course.lessons) {
    if (l.type === "VIDEO" && l.video?.status !== "READY") problems.push(`"${l.title}" needs a video.`);
    if (l.type === "TEXT" && l.body.trim().length < 20) problems.push(`"${l.title}" needs some reading text.`);
    if (l.type === "QUIZ") {
      if (l.questions.length === 0) problems.push(`"${l.title}" needs at least one question.`);
      if (l.questions.some((q) => !q.options.some((o) => o.isCorrect))) problems.push(`Every question in "${l.title}" needs a correct answer.`);
    }
  }
  return problems;
}

export async function setPublished(userId: string, courseId: string, publish: boolean) {
  const course = await ownCourse(userId, courseId);
  if (publish) {
    const problems = await publishProblems(course.id);
    if (problems.length) throw new LearningError(problems.join(" "), 409);
  }
  return db.course.update({
    where: { id: course.id },
    data: publish ? { status: "PUBLISHED", publishedAt: course.publishedAt ?? new Date() } : { status: "DRAFT" },
  });
}

// ---------------------------------------------------------------- sections and lessons

export async function addSection(userId: string, courseId: string, title: string) {
  await ownCourse(userId, courseId);
  const last = await db.section.aggregate({ where: { courseId }, _max: { position: true } });
  return db.section.create({ data: { courseId, title, position: (last._max.position ?? -1) + 1 } });
}

export async function renameSection(userId: string, sectionId: string, title: string) {
  await ownSection(userId, sectionId);
  return db.section.update({ where: { id: sectionId }, data: { title } });
}

export async function deleteSection(userId: string, sectionId: string) {
  const section = await ownSection(userId, sectionId);
  const lessons = await db.lesson.count({ where: { sectionId } });
  if (lessons > 0) throw new LearningError("Move or delete this section's lessons first.", 409);
  await db.section.delete({ where: { id: section.id } });
  await renumberSections(section.courseId);
}

async function renumberSections(courseId: string) {
  const sections = await db.section.findMany({ where: { courseId }, orderBy: { position: "asc" }, select: { id: true } });
  await db.$transaction(sections.map((s, i) => db.section.update({ where: { id: s.id }, data: { position: i } })));
}

async function renumberLessons(sectionId: string) {
  const lessons = await db.lesson.findMany({ where: { sectionId }, orderBy: { position: "asc" }, select: { id: true } });
  await db.$transaction(lessons.map((l, i) => db.lesson.update({ where: { id: l.id }, data: { position: i } })));
}

export async function moveSection(userId: string, sectionId: string, direction: "up" | "down") {
  const section = await ownSection(userId, sectionId);
  const sections = await db.section.findMany({ where: { courseId: section.courseId }, orderBy: { position: "asc" }, select: { id: true } });
  const i = sections.findIndex((s) => s.id === sectionId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= sections.length) return;
  [sections[i], sections[j]] = [sections[j], sections[i]];
  await db.$transaction(sections.map((s, k) => db.section.update({ where: { id: s.id }, data: { position: k } })));
}

export async function addLesson(userId: string, sectionId: string, title: string, type: LessonType) {
  const section = await ownSection(userId, sectionId);
  const last = await db.lesson.aggregate({ where: { sectionId }, _max: { position: true } });
  return db.lesson.create({
    data: {
      courseId: section.courseId,
      sectionId,
      title,
      type,
      position: (last._max.position ?? -1) + 1,
      isRequired: true,
      ...(type === "QUIZ" ? { passPercent: 70, maxAttempts: 3 } : {}),
    },
  });
}

/**
 * Moves a lesson one place up or down. At the edge of a section it crosses into
 * the neighbouring section, so a lesson can travel anywhere in the course.
 */
export async function moveLesson(userId: string, lessonId: string, direction: "up" | "down") {
  const lesson = await ownLesson(userId, lessonId);
  const siblings = await db.lesson.findMany({ where: { sectionId: lesson.sectionId }, orderBy: { position: "asc" }, select: { id: true } });
  const i = siblings.findIndex((l) => l.id === lessonId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (j >= 0 && j < siblings.length) {
    [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
    await db.$transaction(siblings.map((l, k) => db.lesson.update({ where: { id: l.id }, data: { position: k } })));
    return;
  }
  const sections = await db.section.findMany({ where: { courseId: lesson.courseId }, orderBy: { position: "asc" }, select: { id: true } });
  const s = sections.findIndex((x) => x.id === lesson.sectionId);
  const target = sections[direction === "up" ? s - 1 : s + 1];
  if (!target) return;
  if (direction === "up") {
    const last = await db.lesson.aggregate({ where: { sectionId: target.id }, _max: { position: true } });
    await db.lesson.update({ where: { id: lessonId }, data: { sectionId: target.id, position: (last._max.position ?? -1) + 1 } });
  } else {
    await db.$transaction([
      db.lesson.updateMany({ where: { sectionId: target.id }, data: { position: { increment: 1 } } }),
      db.lesson.update({ where: { id: lessonId }, data: { sectionId: target.id, position: 0 } }),
    ]);
  }
  await renumberLessons(lesson.sectionId);
  await renumberLessons(target.id);
}

export async function updateLesson(userId: string, lessonId: string, input: { title: string; body: string; isRequired: boolean }) {
  const lesson = await ownLesson(userId, lessonId);
  return db.lesson.update({
    where: { id: lesson.id },
    data: { title: input.title, body: input.body, isRequired: lesson.type === "QUIZ" ? true : input.isRequired },
  });
}

export async function updateQuizSettings(userId: string, lessonId: string, input: { passPercent: number; maxAttempts: number | null }) {
  const lesson = await ownLesson(userId, lessonId);
  if (lesson.type !== "QUIZ") throw gone();
  return db.lesson.update({ where: { id: lesson.id }, data: input });
}

export async function deleteLesson(userId: string, lessonId: string) {
  const lesson = await ownLesson(userId, lessonId);
  await db.lesson.delete({ where: { id: lesson.id } });
  await renumberLessons(lesson.sectionId);
  const keys = [lesson.video?.objectKey, lesson.video?.pendingKey].filter((k): k is string => Boolean(k));
  await Promise.allSettled(keys.map((k) => deleteObject(k)));
}

// ---------------------------------------------------------------- questions

type QuestionInput = { prompt: string; kind: QuestionKind; explanation: string; options: { text: string; isCorrect: boolean }[] };

export async function addQuestion(userId: string, lessonId: string, input: QuestionInput) {
  const lesson = await ownLesson(userId, lessonId);
  if (lesson.type !== "QUIZ") throw gone();
  const last = await db.question.aggregate({ where: { lessonId }, _max: { position: true } });
  return db.question.create({
    data: {
      lessonId,
      prompt: input.prompt,
      kind: input.kind,
      explanation: input.explanation,
      position: (last._max.position ?? -1) + 1,
      options: { create: input.options.map((o, i) => ({ ...o, position: i })) },
    },
  });
}

export async function updateQuestion(userId: string, questionId: string, input: QuestionInput) {
  const question = await ownQuestion(userId, questionId);
  return db.$transaction([
    db.option.deleteMany({ where: { questionId } }),
    db.question.update({
      where: { id: question.id },
      data: {
        prompt: input.prompt,
        kind: input.kind,
        explanation: input.explanation,
        options: { create: input.options.map((o, i) => ({ ...o, position: i })) },
      },
    }),
  ]);
}

export async function deleteQuestion(userId: string, questionId: string) {
  const question = await ownQuestion(userId, questionId);
  await db.question.delete({ where: { id: question.id } });
  const rest = await db.question.findMany({ where: { lessonId: question.lessonId }, orderBy: { position: "asc" }, select: { id: true } });
  await db.$transaction(rest.map((q, i) => db.question.update({ where: { id: q.id }, data: { position: i } })));
}

export async function moveQuestion(userId: string, questionId: string, direction: "up" | "down") {
  const question = await ownQuestion(userId, questionId);
  const all = await db.question.findMany({ where: { lessonId: question.lessonId }, orderBy: { position: "asc" }, select: { id: true } });
  const i = all.findIndex((q) => q.id === questionId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= all.length) return;
  [all[i], all[j]] = [all[j], all[i]];
  await db.$transaction(all.map((q, k) => db.question.update({ where: { id: q.id }, data: { position: k } })));
}

// ---------------------------------------------------------------- video uploads

/**
 * Step 1 of an upload: reserve an unguessable key and return a presigned PUT
 * bound to the declared type and size. The browser sends the bytes straight to storage.
 */
export async function requestVideoUpload(
  userId: string,
  lessonId: string,
  input: { contentType: string; sizeBytes: number; durationSeconds: number },
) {
  const lesson = await ownLesson(userId, lessonId);
  if (lesson.type !== "VIDEO") throw gone();
  const ext = input.contentType === "video/webm" ? "webm" : "mp4";
  const key = `courses/${lesson.courseId}/lessons/${lesson.id}/${newKeyId()}.${ext}`;
  const duration = Math.round(input.durationSeconds);
  const previousPending = lesson.video?.pendingKey;
  await db.videoAsset.upsert({
    where: { lessonId },
    create: {
      lessonId,
      objectKey: key,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      durationSeconds: duration,
      status: "PENDING",
      pendingKey: key,
      pendingType: input.contentType,
      pendingSize: input.sizeBytes,
      pendingDuration: duration,
    },
    update: { pendingKey: key, pendingType: input.contentType, pendingSize: input.sizeBytes, pendingDuration: duration },
  });
  if (previousPending && previousPending !== lesson.video?.objectKey) await deleteObject(previousPending).catch(() => {});
  return { uploadUrl: await presignUpload(key, input.contentType, input.sizeBytes), key };
}

/** Step 2: check the object really arrived with the declared size, then make it the lesson's video. */
export async function completeVideoUpload(userId: string, lessonId: string, key: string) {
  const lesson = await ownLesson(userId, lessonId);
  const video = lesson.video;
  if (!video || video.pendingKey !== key) throw new LearningError("That upload has expired. Choose the file again.", 409);
  const stat = await statObject(key);
  if (!stat) throw new LearningError("The upload didn't reach storage. Try again.", 409);
  if (stat.size !== video.pendingSize) {
    await deleteObject(key).catch(() => {});
    throw new LearningError("The uploaded file doesn't match what was declared. Try again.", 409);
  }
  const oldKey = video.status === "READY" && video.objectKey !== key ? video.objectKey : null;
  const updated = await db.videoAsset.update({
    where: { id: video.id },
    data: {
      objectKey: key,
      contentType: video.pendingType!,
      sizeBytes: video.pendingSize!,
      durationSeconds: video.pendingDuration!,
      status: "READY",
      pendingKey: null,
      pendingType: null,
      pendingSize: null,
      pendingDuration: null,
    },
  });
  if (oldKey) await deleteObject(oldKey).catch(() => {});
  return updated;
}

// ---------------------------------------------------------------- instructor profile

export async function becomeInstructor(userId: string, input: { headline: string; bio: string }) {
  return db.user.update({
    where: { id: userId },
    data: { headline: input.headline, bio: input.bio || null, instructorSince: new Date() },
  });
}
