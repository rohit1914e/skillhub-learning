import { db } from "@/lib/db";

export const TABLES = `"Note","LearningActivity","Review","Certificate","QuizAttempt","LessonProgress","Enrollment","Option","Question","VideoAsset","Lesson","Section","Course","Session","User","RateLimit"`;

export async function resetDb() {
  await db.$executeRawUnsafe(`TRUNCATE ${TABLES} CASCADE`);
}

let n = 0;
export async function makeUser(name = "Student", instructor = false) {
  n++;
  return db.user.create({
    data: {
      name: `${name} ${n}`,
      email: `${name.toLowerCase().replace(/\W/g, "")}${n}-${Date.now()}@example.com`,
      passwordHash: "x",
      instructorSince: instructor ? new Date() : null,
    },
  });
}

/**
 * A published course: a 30-second video, a reading, an optional reading and a
 * two-question quiz (pass mark 50%, two attempts).
 */
export async function makeCourse(instructorId: string, opts: { published?: boolean } = {}) {
  const course = await db.course.create({
    data: {
      instructorId,
      slug: `course-${Math.random().toString(36).slice(2, 9)}`,
      title: "Testing course",
      subtitle: "A course used by the test suite",
      description: "",
      category: "Programming",
      status: opts.published === false ? "DRAFT" : "PUBLISHED",
      publishedAt: opts.published === false ? null : new Date(),
    },
  });
  const section = await db.section.create({ data: { courseId: course.id, title: "Basics", position: 0 } });
  const video = await db.lesson.create({
    data: { courseId: course.id, sectionId: section.id, title: "Watch", type: "VIDEO", position: 0 },
  });
  await db.videoAsset.create({
    data: { lessonId: video.id, objectKey: `test/${video.id}.webm`, contentType: "video/webm", sizeBytes: 10, durationSeconds: 30, status: "READY" },
  });
  const reading = await db.lesson.create({
    data: { courseId: course.id, sectionId: section.id, title: "Read", type: "TEXT", position: 1, body: "A reading lesson with enough words." },
  });
  const optional = await db.lesson.create({
    data: { courseId: course.id, sectionId: section.id, title: "Extra", type: "TEXT", position: 2, body: "Optional further reading here.", isRequired: false },
  });
  const quiz = await db.lesson.create({
    data: { courseId: course.id, sectionId: section.id, title: "Check", type: "QUIZ", position: 3, passPercent: 50, maxAttempts: 2 },
  });
  const q1 = await db.question.create({
    data: {
      lessonId: quiz.id,
      prompt: "Pick B",
      kind: "SINGLE",
      position: 0,
      explanation: "SECRET-EXPLANATION-1",
      options: { create: [{ text: "A", position: 0 }, { text: "B", isCorrect: true, position: 1 }] },
    },
    include: { options: true },
  });
  const q2 = await db.question.create({
    data: {
      lessonId: quiz.id,
      prompt: "Pick C and D",
      kind: "MULTIPLE",
      position: 1,
      options: { create: [{ text: "C", isCorrect: true, position: 0 }, { text: "D", isCorrect: true, position: 1 }, { text: "E", position: 2 }] },
    },
    include: { options: true },
  });
  const opt = (q: typeof q1, ...texts: string[]) => q.options.filter((o) => texts.includes(o.text)).map((o) => o.id);
  return {
    course,
    section,
    video,
    reading,
    optional,
    quiz,
    right: { [q1.id]: opt(q1, "B"), [q2.id]: opt(q2, "C", "D") },
    wrong: { [q1.id]: opt(q1, "A"), [q2.id]: opt(q2, "E") },
    half: { [q1.id]: opt(q1, "B"), [q2.id]: opt(q2, "C") },
  };
}

/** Plays a whole video through heartbeats spaced by real (simulated) server time. */
export async function watchWholeVideo(
  recordHeartbeat: typeof import("@/lib/learning").recordHeartbeat,
  userId: string,
  lessonId: string,
  duration = 30,
) {
  let t = Date.now();
  await recordHeartbeat(userId, lessonId, { from: 0, to: 0, active: true }, new Date(t));
  let last;
  for (let pos = 0; pos < duration; pos += 10) {
    t += 10_000;
    last = await recordHeartbeat(userId, lessonId, { from: pos, to: Math.min(duration, pos + 10), active: true }, new Date(t));
  }
  return last!;
}
