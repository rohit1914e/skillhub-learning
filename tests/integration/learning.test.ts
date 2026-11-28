import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  completeReading,
  enroll,
  findLessonAccess,
  getStudentQuiz,
  latestAttemptReview,
  LearningError,
  recordHeartbeat,
  submitQuiz,
} from "@/lib/learning";
import { makeCourse, makeUser, resetDb, watchWholeVideo } from "./helpers";

beforeEach(resetDb);

async function setup() {
  const teacher = await makeUser("Teacher", true);
  const student = await makeUser("Student");
  const c = await makeCourse(teacher.id);
  await enroll(student.id, c.course.id);
  return { teacher, student, ...c };
}

describe("enrolment and access", () => {
  it("only enrolled students and the instructor can open lessons", async () => {
    const { teacher, student, video, course } = await setup();
    const outsider = await makeUser("Outsider");
    expect(await findLessonAccess(outsider.id, video.id)).toBeNull();
    expect((await findLessonAccess(student.id, video.id))?.enrollment).not.toBeNull();
    const preview = await findLessonAccess(teacher.id, video.id);
    expect(preview?.isOwner).toBe(true);
    expect(preview?.enrollment).toBeNull();
    // Enrolling twice is idempotent.
    await enroll(student.id, course.id);
    expect(await db.enrollment.count({ where: { courseId: course.id } })).toBe(1);
  });

  it("can't enrol in a draft or in your own course", async () => {
    const teacher = await makeUser("Teacher", true);
    const draft = await makeCourse(teacher.id, { published: false });
    const student = await makeUser();
    await expect(enroll(student.id, draft.course.id)).rejects.toMatchObject({ status: 404 });
    const live = await makeCourse(teacher.id);
    await expect(enroll(teacher.id, live.course.id)).rejects.toMatchObject({ status: 409 });
  });

  it("outsiders can't record progress or submit quizzes", async () => {
    const { video, quiz, right } = await setup();
    const outsider = await makeUser("Outsider");
    await expect(recordHeartbeat(outsider.id, video.id, { from: 0, to: 5, active: true })).rejects.toMatchObject({ status: 404 });
    await expect(submitQuiz(outsider.id, quiz.id, right)).rejects.toMatchObject({ status: 404 });
    await expect(completeReading(outsider.id, video.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("quiz security", () => {
  it("the student view of a quiz carries no answers or explanations", async () => {
    const { quiz } = await setup();
    const view = await getStudentQuiz(quiz.id);
    const json = JSON.stringify(view);
    expect(json).not.toContain("isCorrect");
    expect(json).not.toContain("SECRET-EXPLANATION-1");
    expect(view.questions).toHaveLength(2);
  });

  it("scores on the server from option ids alone; extra fields are ignored", async () => {
    const { student, quiz, wrong } = await setup();
    const forged = { ...wrong, score: ["100"], passed: ["true"] } as Record<string, string[]>;
    const result = await submitQuiz(student.id, quiz.id, forged);
    expect(result).toMatchObject({ percent: 0, passed: false, attemptNo: 1 });
    const stored = await db.quizAttempt.findFirstOrThrow({ where: { lessonId: quiz.id } });
    expect(Object.keys(stored.answers as object)).not.toContain("score");
  });

  it("hides correct answers after a failed attempt while attempts remain, then reveals them", async () => {
    const { student, quiz, wrong } = await setup();
    await submitQuiz(student.id, quiz.id, wrong);
    const first = await latestAttemptReview(student.id, quiz.id);
    expect(first?.revealed).toBe(false);
    expect(JSON.stringify(first)).not.toContain("isCorrect\":true");
    expect(JSON.stringify(first)).not.toContain("SECRET-EXPLANATION-1");
    expect(first?.questions.every((q) => q.isCorrect === false)).toBe(true);

    await submitQuiz(student.id, quiz.id, wrong);
    const last = await latestAttemptReview(student.id, quiz.id);
    expect(last?.revealed).toBe(true);
    expect(last?.attemptsLeft).toBe(0);
    expect(JSON.stringify(last)).toContain("SECRET-EXPLANATION-1");
  });

  it("enforces the attempt limit, even for simultaneous submissions", async () => {
    const { student, quiz, wrong } = await setup();
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => submitQuiz(student.id, quiz.id, wrong)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    for (const r of results.filter((r) => r.status === "rejected")) {
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(LearningError);
    }
    expect(await db.quizAttempt.count({ where: { lessonId: quiz.id } })).toBe(2);
    await expect(submitQuiz(student.id, quiz.id, wrong)).rejects.toThrow(/every attempt/);
  });

  it("a passed quiz can't be retaken and marks the lesson complete", async () => {
    const { student, quiz, half } = await setup();
    const r = await submitQuiz(student.id, quiz.id, half);
    expect(r).toMatchObject({ percent: 50, passed: true });
    await expect(submitQuiz(student.id, quiz.id, half)).rejects.toThrow(/already passed/);
    const progress = await db.lessonProgress.findFirstOrThrow({ where: { lessonId: quiz.id } });
    expect(progress.completedAt).not.toBeNull();
  });

  it("rejects incomplete submissions and options that belong to another question", async () => {
    const { student, quiz, right } = await setup();
    const [q1, q2] = Object.keys(right);
    await expect(submitQuiz(student.id, quiz.id, { [q1]: right[q1] })).rejects.toThrow(/every question/);
    await expect(submitQuiz(student.id, quiz.id, { [q1]: right[q2], [q2]: right[q2] })).rejects.toThrow(/belong/);
    expect(await db.quizAttempt.count()).toBe(0);
  });
});

describe("progress and certificates", () => {
  it("a forged heartbeat can't complete a video", async () => {
    const { student, video } = await setup();
    const t = Date.now();
    await recordHeartbeat(student.id, video.id, { from: 0, to: 0, active: true }, new Date(t));
    const r = await recordHeartbeat(student.id, video.id, { from: 0, to: 30, active: true }, new Date(t + 2000));
    expect(r.completed).toBe(false);
    expect(r.watchedSegments).toBeLessThan(2);
    // Resume position still follows the player.
    expect(r.positionSeconds).toBe(30);
  });

  it("credits study time from the server clock, capped per heartbeat", async () => {
    const { student, reading, course } = await setup();
    const t = Date.now();
    await recordHeartbeat(student.id, reading.id, { active: true }, new Date(t));
    await recordHeartbeat(student.id, reading.id, { active: true }, new Date(t + 15_000));
    await recordHeartbeat(student.id, reading.id, { active: true }, new Date(t + 15_000 + 3_600_000)); // tab left open
    await recordHeartbeat(student.id, reading.id, { active: false }, new Date(t + 3_700_000));
    const p = await db.lessonProgress.findFirstOrThrow({ where: { lessonId: reading.id } });
    expect(p.timeSpentSeconds).toBe(45);
    const activity = await db.learningActivity.aggregate({ where: { userId: student.id, courseId: course.id }, _sum: { seconds: true } });
    expect(activity._sum.seconds).toBe(45);
  });

  it("concurrent heartbeats don't double-credit time", async () => {
    const { student, reading } = await setup();
    const t = Date.now();
    await recordHeartbeat(student.id, reading.id, { active: true }, new Date(t));
    await Promise.all(Array.from({ length: 4 }, () => recordHeartbeat(student.id, reading.id, { active: true }, new Date(t + 20_000))));
    const p = await db.lessonProgress.findFirstOrThrow({ where: { lessonId: reading.id } });
    expect(p.timeSpentSeconds).toBe(20);
  });

  it("issues no certificate until every required lesson is done and the quiz is passed", async () => {
    const { student, video, reading, quiz, wrong, right, course } = await setup();
    const enrollment = await db.enrollment.findFirstOrThrow({ where: { userId: student.id, courseId: course.id } });

    const v = await watchWholeVideo(recordHeartbeat, student.id, video.id);
    expect(v.completed).toBe(true);
    expect(v.certificateCode).toBeNull();

    expect((await completeReading(student.id, reading.id)).complete).toBe(false);
    // A failed quiz isn't enough. (The optional lesson is never needed.)
    expect((await submitQuiz(student.id, quiz.id, wrong)).certificateCode).toBeNull();
    expect(await db.certificate.count()).toBe(0);
    expect((await db.enrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).completedAt).toBeNull();

    const passed = await submitQuiz(student.id, quiz.id, right);
    expect(passed.courseComplete).toBe(true);
    expect(passed.certificateCode).toMatch(/^SKH-/);
    const cert = await db.certificate.findUniqueOrThrow({ where: { enrollmentId: enrollment.id } });
    expect(cert).toMatchObject({ studentName: student.name, courseTitle: "Testing course", lessonCount: 3 });
    expect((await db.enrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).completedAt).not.toBeNull();
  });

  it("issues exactly one certificate when the last lessons complete at the same time", async () => {
    const teacher = await makeUser("Teacher", true);
    // Repeated, because a race only shows up some of the time.
    for (let round = 0; round < 12; round++) {
      const student = await makeUser();
      const course = await db.course.create({
        data: { instructorId: teacher.id, slug: `race-${round}-${Date.now()}`, title: "Readings", subtitle: "x", description: "", category: "Other", status: "PUBLISHED" },
      });
      const section = await db.section.create({ data: { courseId: course.id, title: "S", position: 0 } });
      const lessons = await Promise.all(
        [0, 1, 2, 3].map((i) =>
          db.lesson.create({ data: { courseId: course.id, sectionId: section.id, title: `R${i}`, type: "TEXT", position: i, body: "reading text here" } }),
        ),
      );
      await enroll(student.id, course.id);
      await completeReading(student.id, lessons[0].id);
      const results = await Promise.allSettled(lessons.slice(1).map((l) => completeReading(student.id, l.id)));
      expect(results.every((r) => r.status === "fulfilled")).toBe(true);
      const enrollment = await db.enrollment.findFirstOrThrow({ where: { userId: student.id }, include: { certificate: true } });
      expect(enrollment.completedAt, `round ${round}`).not.toBeNull();
      expect(enrollment.certificate, `round ${round}`).not.toBeNull();
    }
    expect(await db.certificate.count()).toBe(12);
  });

  it("instructor previews never record progress", async () => {
    const { teacher, reading } = await setup();
    await expect(completeReading(teacher.id, reading.id)).rejects.toMatchObject({ status: 409 });
    expect(await db.lessonProgress.count()).toBe(0);
  });
});
