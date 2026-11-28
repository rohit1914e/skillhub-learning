import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db, pgErrorCode } from "@/lib/db";
import { newCertificateCode } from "@/lib/tokens";
import {
  creditPlayback,
  creditTime,
  isLessonRequired,
  isVideoComplete,
  summarize,
  type ProgressSummary,
} from "@/lib/progress-rules";
import { canRevealAnswers, InvalidSubmission, normalizeAnswers, scoreQuiz, type Answers } from "@/lib/quiz-rules";

type Tx = Prisma.TransactionClient;

/** An error whose message is safe and useful to show the student. */
export class LearningError extends Error {
  constructor(
    message: string,
    public status: 400 | 404 | 409 | 429 = 400,
  ) {
    super(message);
    this.name = "LearningError";
  }
}

const notFound = () => new LearningError("Lesson not found", 404);

// ---------------------------------------------------------------- access

export type LessonAccess = {
  lesson: Prisma.LessonGetPayload<{ include: { video: true; course: true } }>;
  enrollment: { id: string; completedAt: Date | null } | null;
  /** The course's own instructor, previewing. Progress isn't recorded for previews. */
  isOwner: boolean;
};

/**
 * Who may open a lesson: students enrolled in its course, and the instructor who
 * teaches it. Everyone else gets null, which every caller turns into a 404.
 */
export async function findLessonAccess(userId: string, lessonId: string): Promise<LessonAccess | null> {
  const lesson = await db.lesson.findUnique({ where: { id: lessonId }, include: { video: true, course: true } });
  if (!lesson) return null;
  const isOwner = lesson.course.instructorId === userId;
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId: lesson.courseId } },
    select: { id: true, completedAt: true },
  });
  if (!enrollment && !isOwner) return null;
  return { lesson, enrollment, isOwner };
}

async function requireEnrolledLesson(userId: string, lessonId: string) {
  const access = await findLessonAccess(userId, lessonId);
  if (!access) throw notFound();
  if (!access.enrollment) throw new LearningError("Previews don't record progress. Enrol from another account to try the student view.", 409);
  return { ...access, enrollment: access.enrollment };
}

// ---------------------------------------------------------------- enrolment

export async function enroll(userId: string, courseId: string) {
  const course = await db.course.findUnique({ where: { id: courseId }, select: { id: true, status: true, instructorId: true } });
  if (!course || course.status !== "PUBLISHED") throw new LearningError("Course not found", 404);
  if (course.instructorId === userId) throw new LearningError("You teach this course, so you can preview it instead of enrolling.", 409);
  return db.enrollment.upsert({
    where: { userId_courseId: { userId, courseId } },
    create: { userId, courseId },
    update: {},
  });
}

// ---------------------------------------------------------------- progress

async function lockProgress(tx: Tx, enrollmentId: string, lessonId: string) {
  // Lock the enrolment first: two lessons finishing at the same moment must be
  // evaluated one after the other, or each would see the other as incomplete
  // and the course would never be completed.
  await tx.$queryRaw`SELECT "id" FROM "Enrollment" WHERE "id" = ${enrollmentId} FOR UPDATE`;
  await tx.lessonProgress.upsert({
    where: { enrollmentId_lessonId: { enrollmentId, lessonId } },
    create: { enrollmentId, lessonId },
    update: {},
  });
  // Serialises heartbeats for one lesson, so two tabs can't double-credit the same seconds.
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "LessonProgress" WHERE "enrollmentId" = ${enrollmentId} AND "lessonId" = ${lessonId} FOR UPDATE`;
  return tx.lessonProgress.findUniqueOrThrow({ where: { id: rows[0].id } });
}

async function addActivity(tx: Tx, userId: string, courseId: string, seconds: number, now: Date) {
  if (seconds <= 0) return;
  const day = now.toISOString().slice(0, 10);
  await tx.$executeRaw`
    INSERT INTO "LearningActivity" ("userId", "courseId", "day", "seconds")
    VALUES (${userId}, ${courseId}, ${day}::date, ${seconds})
    ON CONFLICT ("userId", "courseId", "day") DO UPDATE SET "seconds" = "LearningActivity"."seconds" + EXCLUDED."seconds"`;
}

export type HeartbeatResult = {
  completed: boolean;
  justCompleted: boolean;
  positionSeconds: number;
  watchedSegments: number;
  creditedSeconds: number;
  courseComplete: boolean;
  certificateCode: string | null;
};

/**
 * A player heartbeat. Time is credited from the server clock (the gap since the
 * previous heartbeat, capped); video segments are credited only as far as that
 * real time allows. Completing a required lesson may complete the course.
 */
export async function recordHeartbeat(
  userId: string,
  lessonId: string,
  input: { from?: number; to?: number; active: boolean },
  now: Date = new Date(),
): Promise<HeartbeatResult> {
  const { lesson, enrollment } = await requireEnrolledLesson(userId, lessonId);
  return db.$transaction(async (tx) => {
    const progress = await lockProgress(tx, enrollment.id, lesson.id);
    const elapsed = progress.lastHeartbeatAt ? (now.getTime() - progress.lastHeartbeatAt.getTime()) / 1000 : 0;
    const credited = creditTime(elapsed, input.active);

    let watched = progress.watchedSegments;
    let position = progress.positionSeconds;
    let completedAt = progress.completedAt;
    let justCompleted = false;

    if (lesson.type === "VIDEO" && lesson.video?.status === "READY" && input.from !== undefined && input.to !== undefined) {
      const credit = creditPlayback({
        durationSeconds: lesson.video.durationSeconds,
        watched,
        from: input.from,
        to: input.to,
        elapsedSeconds: input.active ? elapsed : 0,
      });
      watched = credit.watched;
      // Resume where they actually are, even when the range wasn't fully credited.
      position = Math.floor(Math.min(input.to, lesson.video.durationSeconds));
      if (!completedAt && isVideoComplete(lesson.video.durationSeconds, watched)) {
        completedAt = now;
        justCompleted = true;
      }
    }

    await tx.lessonProgress.update({
      where: { id: progress.id },
      data: {
        watchedSegments: watched,
        positionSeconds: position,
        completedAt,
        lastHeartbeatAt: now,
        timeSpentSeconds: { increment: credited },
      },
    });
    await addActivity(tx, userId, lesson.courseId, credited, now);
    await tx.enrollment.update({ where: { id: enrollment.id }, data: { lastLessonId: lesson.id, lastActiveAt: now } });

    const outcome = justCompleted ? await evaluateCompletion(tx, enrollment.id, now) : { complete: false, certificateCode: null };
    return {
      completed: completedAt !== null,
      justCompleted,
      positionSeconds: position,
      watchedSegments: watched.length,
      creditedSeconds: credited,
      courseComplete: outcome.complete,
      certificateCode: outcome.certificateCode,
    };
  });
}

/** Reading lessons are completed by the student marking them done. */
export async function completeReading(userId: string, lessonId: string, now: Date = new Date()) {
  const { lesson, enrollment } = await requireEnrolledLesson(userId, lessonId);
  if (lesson.type !== "TEXT") throw new LearningError("Only reading lessons are marked complete by hand.");
  return db.$transaction(async (tx) => {
    const progress = await lockProgress(tx, enrollment.id, lesson.id);
    if (!progress.completedAt) await tx.lessonProgress.update({ where: { id: progress.id }, data: { completedAt: now } });
    await tx.enrollment.update({ where: { id: enrollment.id }, data: { lastLessonId: lesson.id, lastActiveAt: now } });
    return evaluateCompletion(tx, enrollment.id, now);
  });
}

/**
 * Completes the course, and issues its certificate, once every required lesson
 * is complete. Safe to call any number of times and concurrently: the
 * certificate is unique per enrolment.
 */
export async function evaluateCompletion(
  tx: Tx,
  enrollmentId: string,
  now: Date = new Date(),
): Promise<{ complete: boolean; certificateCode: string | null; summary: ProgressSummary }> {
  const enrollment = await tx.enrollment.findUniqueOrThrow({
    where: { id: enrollmentId },
    include: {
      user: { select: { name: true } },
      course: { include: { instructor: { select: { name: true } }, lessons: { select: { id: true, type: true, isRequired: true } } } },
      progress: { where: { completedAt: { not: null } }, select: { lessonId: true } },
      certificate: { select: { code: true } },
    },
  });
  const summary = summarize(
    enrollment.course.lessons.map((l) => ({ id: l.id, required: isLessonRequired(l) })),
    new Set(enrollment.progress.map((p) => p.lessonId)),
  );
  if (enrollment.certificate) return { complete: true, certificateCode: enrollment.certificate.code, summary };
  if (!summary.complete) return { complete: false, certificateCode: null, summary };

  await tx.enrollment.update({ where: { id: enrollmentId }, data: { completedAt: now } });
  await tx.certificate.createMany({
    data: [
      {
        code: newCertificateCode(),
        enrollmentId,
        studentName: enrollment.user.name,
        courseTitle: enrollment.course.title,
        instructorName: enrollment.course.instructor.name,
        lessonCount: summary.required,
        issuedAt: now,
      },
    ],
    skipDuplicates: true,
  });
  const cert = await tx.certificate.findUniqueOrThrow({ where: { enrollmentId }, select: { code: true } });
  return { complete: true, certificateCode: cert.code, summary };
}

// ---------------------------------------------------------------- quizzes

/** What the browser receives for a quiz: prompts and option text only. */
export type StudentQuiz = {
  passPercent: number;
  maxAttempts: number | null;
  questions: { id: string; prompt: string; kind: "SINGLE" | "MULTIPLE"; options: { id: string; text: string }[] }[];
};

export async function getStudentQuiz(lessonId: string): Promise<StudentQuiz> {
  const lesson = await db.lesson.findUniqueOrThrow({
    where: { id: lessonId },
    select: {
      passPercent: true,
      maxAttempts: true,
      questions: {
        orderBy: { position: "asc" },
        // Deliberately no isCorrect and no explanation.
        select: { id: true, prompt: true, kind: true, options: { orderBy: { position: "asc" }, select: { id: true, text: true } } },
      },
    },
  });
  return { passPercent: lesson.passPercent ?? 70, maxAttempts: lesson.maxAttempts, questions: lesson.questions };
}

export type AttemptReview = {
  attemptNo: number;
  correct: number;
  total: number;
  percent: number;
  passed: boolean;
  submittedAt: Date;
  attemptsUsed: number;
  attemptsLeft: number | null;
  revealed: boolean;
  questions: {
    id: string;
    prompt: string;
    kind: "SINGLE" | "MULTIPLE";
    chosen: string[];
    isCorrect: boolean;
    options: { id: string; text: string; isCorrect?: boolean }[];
    explanation?: string;
  }[];
};

/**
 * The student's latest attempt, marked. Which options were right, and the
 * explanations, are included only once revealing them can't help a retry.
 */
export async function latestAttemptReview(userId: string, lessonId: string): Promise<AttemptReview | null> {
  const { lesson, enrollment } = await requireEnrolledLesson(userId, lessonId);
  const attempts = await db.quizAttempt.findMany({
    where: { enrollmentId: enrollment.id, lessonId },
    orderBy: { attemptNo: "desc" },
  });
  if (attempts.length === 0) return null;
  const latest = attempts[0];
  const passed = attempts.some((a) => a.passed);
  const revealed = canRevealAnswers({ passed, attemptsUsed: attempts.length, maxAttempts: lesson.maxAttempts });
  const questions = await db.question.findMany({
    where: { lessonId },
    orderBy: { position: "asc" },
    include: { options: { orderBy: { position: "asc" } } },
  });
  const answers = latest.answers as Answers;
  const marks = scoreQuiz(
    questions.map((q) => ({ id: q.id, kind: q.kind, options: q.options })),
    answers,
    lesson.passPercent ?? 70,
  ).perQuestion;
  return {
    attemptNo: latest.attemptNo,
    correct: latest.correct,
    total: latest.total,
    percent: latest.percent,
    passed: latest.passed,
    submittedAt: latest.submittedAt,
    attemptsUsed: attempts.length,
    attemptsLeft: lesson.maxAttempts === null ? null : Math.max(0, lesson.maxAttempts - attempts.length),
    revealed,
    questions: questions.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      kind: q.kind,
      chosen: answers[q.id] ?? [],
      isCorrect: marks[q.id] ?? false,
      options: q.options.map((o) => (revealed ? { id: o.id, text: o.text, isCorrect: o.isCorrect } : { id: o.id, text: o.text })),
      ...(revealed && q.explanation ? { explanation: q.explanation } : {}),
    })),
  };
}

export type SubmitResult = { attemptNo: number; percent: number; passed: boolean; courseComplete: boolean; certificateCode: string | null };

/**
 * Scores a quiz attempt on the server from the chosen option ids alone. The
 * enrolment row is locked so concurrent submissions are counted one at a time
 * against the attempt limit; the (enrolment, lesson, attemptNo) unique key backs it up.
 */
export async function submitQuiz(userId: string, lessonId: string, rawAnswers: Answers, now: Date = new Date()): Promise<SubmitResult> {
  const { lesson, enrollment } = await requireEnrolledLesson(userId, lessonId);
  if (lesson.type !== "QUIZ") throw notFound();
  const questions = await db.question.findMany({
    where: { lessonId },
    orderBy: { position: "asc" },
    select: { id: true, kind: true, options: { select: { id: true, isCorrect: true } } },
  });
  if (questions.length === 0) throw new LearningError("This quiz has no questions yet.", 409);

  let answers: Answers;
  try {
    answers = normalizeAnswers(questions, rawAnswers);
  } catch (error) {
    if (error instanceof InvalidSubmission) throw new LearningError(error.message);
    throw error;
  }
  const score = scoreQuiz(questions, answers, lesson.passPercent ?? 70);

  try {
    return await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Enrollment" WHERE "id" = ${enrollment.id} FOR UPDATE`;
      const previous = await tx.quizAttempt.findMany({
        where: { enrollmentId: enrollment.id, lessonId },
        select: { passed: true },
      });
      if (previous.some((a) => a.passed)) throw new LearningError("You've already passed this quiz.", 409);
      if (lesson.maxAttempts !== null && previous.length >= lesson.maxAttempts) {
        throw new LearningError("You've used every attempt for this quiz.", 409);
      }
      const attemptNo = previous.length + 1;
      await tx.quizAttempt.create({
        data: {
          enrollmentId: enrollment.id,
          lessonId,
          userId,
          attemptNo,
          correct: score.correct,
          total: score.total,
          percent: score.percent,
          passed: score.passed,
          answers,
          submittedAt: now,
        },
      });
      await tx.enrollment.update({ where: { id: enrollment.id }, data: { lastLessonId: lessonId, lastActiveAt: now } });
      let outcome: { complete: boolean; certificateCode: string | null } = { complete: false, certificateCode: null };
      if (score.passed) {
        const progress = await lockProgress(tx, enrollment.id, lessonId);
        await tx.lessonProgress.update({ where: { id: progress.id }, data: { completedAt: progress.completedAt ?? now } });
        outcome = await evaluateCompletion(tx, enrollment.id, now);
      }
      return { attemptNo, percent: score.percent, passed: score.passed, courseComplete: outcome.complete, certificateCode: outcome.certificateCode };
    });
  } catch (error) {
    if (pgErrorCode(error) === "23505" || (error as { code?: string }).code === "P2002") {
      throw new LearningError("Another submission for this quiz was just recorded. Refresh to see it.", 409);
    }
    throw error;
  }
}

// ---------------------------------------------------------------- course progress for one student

export async function courseProgress(enrollmentId: string) {
  const enrollment = await db.enrollment.findUniqueOrThrow({
    where: { id: enrollmentId },
    include: {
      course: { include: { lessons: { select: { id: true, type: true, isRequired: true } } } },
      progress: { select: { lessonId: true, completedAt: true, positionSeconds: true, timeSpentSeconds: true } },
      certificate: { select: { code: true } },
    },
  });
  const completedIds = new Set(enrollment.progress.filter((p) => p.completedAt).map((p) => p.lessonId));
  const summary = summarize(
    enrollment.course.lessons.map((l) => ({ id: l.id, required: isLessonRequired(l) })),
    completedIds,
  );
  return { summary, completedIds, progress: enrollment.progress, certificateCode: enrollment.certificate?.code ?? null };
}
