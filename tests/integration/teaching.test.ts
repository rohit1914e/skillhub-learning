import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { presignStream, statObject } from "@/lib/storage";
import {
  addLesson,
  addQuestion,
  addSection,
  completeVideoUpload,
  createCourse,
  deleteCourse,
  moveLesson,
  publishProblems,
  requestVideoUpload,
  setPublished,
  updateCourse,
  updateLesson,
} from "@/lib/teaching";
import { enroll } from "@/lib/learning";
import { instructorAnalytics, studentAnalytics } from "@/lib/analytics";
import { makeCourse, makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const courseInput = {
  title: "Practical SQL",
  subtitle: "Queries you will actually write",
  description: "",
  category: "Programming",
  level: "BEGINNER" as const,
  coverHue: 2,
};

describe("course building", () => {
  it("requires an instructor profile and gives each course a unique slug", async () => {
    const learner = await makeUser("Learner");
    await expect(createCourse(learner.id, courseInput)).rejects.toMatchObject({ status: 409 });
    const teacher = await makeUser("Teacher", true);
    const a = await createCourse(teacher.id, courseInput);
    const b = await createCourse(teacher.id, courseInput);
    expect(a.slug).toBe("practical-sql");
    expect(b.slug).toBe("practical-sql-2");
    expect(await db.section.count({ where: { courseId: a.id } })).toBe(1);
  });

  it("other instructors get 404 for every operation on a course they don't teach", async () => {
    const owner = await makeUser("Owner", true);
    const intruder = await makeUser("Intruder", true);
    const c = await makeCourse(owner.id);
    const ops = [
      () => updateCourse(intruder.id, c.course.id, courseInput),
      () => setPublished(intruder.id, c.course.id, false),
      () => addSection(intruder.id, c.course.id, "Mine now"),
      () => addLesson(intruder.id, c.section.id, "Mine now", "TEXT"),
      () => updateLesson(intruder.id, c.reading.id, { title: "x", body: "x", isRequired: true }),
      () => moveLesson(intruder.id, c.reading.id, "up"),
      () => addQuestion(intruder.id, c.quiz.id, { prompt: "?", kind: "SINGLE", explanation: "", options: [] }),
      () => requestVideoUpload(intruder.id, c.video.id, { contentType: "video/webm", sizeBytes: 10, durationSeconds: 5 }),
      () => deleteCourse(intruder.id, c.course.id),
    ];
    for (const op of ops) await expect(op()).rejects.toMatchObject({ status: 404 });
    expect((await db.course.findUniqueOrThrow({ where: { id: c.course.id } })).title).toBe("Testing course");
  });

  it("reorders lessons within and across sections", async () => {
    const teacher = await makeUser("Teacher", true);
    const course = await createCourse(teacher.id, courseInput);
    const s1 = (await db.section.findFirstOrThrow({ where: { courseId: course.id } })).id;
    const s2 = (await addSection(teacher.id, course.id, "Second")).id;
    const a = await addLesson(teacher.id, s1, "A", "TEXT");
    const b = await addLesson(teacher.id, s1, "B", "TEXT");
    const c = await addLesson(teacher.id, s2, "C", "TEXT");
    const order = async () =>
      (await db.lesson.findMany({ where: { courseId: course.id }, include: { section: true }, orderBy: [{ section: { position: "asc" } }, { position: "asc" }] })).map(
        (l) => `${l.section.title}:${l.title}`,
      );
    await moveLesson(teacher.id, b.id, "up");
    expect(await order()).toEqual(["Getting started:B", "Getting started:A", "Second:C"]);
    await moveLesson(teacher.id, a.id, "down"); // crosses into the next section, at the top
    expect(await order()).toEqual(["Getting started:B", "Second:A", "Second:C"]);
    await moveLesson(teacher.id, a.id, "up"); // and back, at the bottom
    expect(await order()).toEqual(["Getting started:B", "Getting started:A", "Second:C"]);
    await moveLesson(teacher.id, b.id, "up"); // already first: no change
    expect(await order()).toEqual(["Getting started:B", "Getting started:A", "Second:C"]);
    void c;
  });

  it("won't publish an incomplete course, and only published courses can be joined", async () => {
    const teacher = await makeUser("Teacher", true);
    const course = await createCourse(teacher.id, courseInput);
    const section = await db.section.findFirstOrThrow({ where: { courseId: course.id } });
    expect(await publishProblems(course.id)).toContain("Add at least one lesson.");
    const video = await addLesson(teacher.id, section.id, "Intro video", "VIDEO");
    const quiz = await addLesson(teacher.id, section.id, "Check", "QUIZ");
    const problems = await publishProblems(course.id);
    expect(problems).toEqual(expect.arrayContaining(['"Intro video" needs a video.', '"Check" needs at least one question.']));
    await expect(setPublished(teacher.id, course.id, true)).rejects.toMatchObject({ status: 409 });

    await db.videoAsset.create({ data: { lessonId: video.id, objectKey: "k", contentType: "video/webm", sizeBytes: 1, durationSeconds: 5, status: "READY" } });
    await addQuestion(teacher.id, quiz.id, { prompt: "2+2?", kind: "SINGLE", explanation: "", options: [{ text: "4", isCorrect: true }, { text: "5", isCorrect: false }] });
    const live = await setPublished(teacher.id, course.id, true);
    expect(live.status).toBe("PUBLISHED");
    const student = await makeUser();
    await enroll(student.id, course.id);
    await setPublished(teacher.id, course.id, false);
    const another = await makeUser();
    await expect(enroll(another.id, course.id)).rejects.toMatchObject({ status: 404 });
    // Students already enrolled keep their place.
    expect(await db.enrollment.count({ where: { courseId: course.id } })).toBe(1);
    await expect(deleteCourse(teacher.id, course.id)).rejects.toMatchObject({ status: 409 });
  });
});

describe("video uploads to object storage", () => {
  it("uploads through a presigned PUT bound to the declared size, then streams with a presigned GET", async () => {
    const teacher = await makeUser("Teacher", true);
    const c = await makeCourse(teacher.id);
    const bytes = new Uint8Array(4096).fill(42);
    const { uploadUrl, key } = await requestVideoUpload(teacher.id, c.video.id, { contentType: "video/webm", sizeBytes: bytes.length, durationSeconds: 12.4 });
    expect(key).toContain(`courses/${c.course.id}/lessons/${c.video.id}/`);

    // A different size than declared is refused by storage itself (the signature covers Content-Length).
    const wrong = await fetch(uploadUrl, { method: "PUT", body: new Uint8Array(10), headers: { "content-type": "video/webm" } });
    expect(wrong.ok).toBe(false);
    // A different content type too.
    const wrongType = await fetch(uploadUrl, { method: "PUT", body: bytes, headers: { "content-type": "text/html" } });
    expect(wrongType.ok).toBe(false);

    const put = await fetch(uploadUrl, { method: "PUT", body: bytes, headers: { "content-type": "video/webm" } });
    expect(put.status).toBe(200);
    const asset = await completeVideoUpload(teacher.id, c.video.id, key);
    expect(asset).toMatchObject({ status: "READY", objectKey: key, sizeBytes: 4096, durationSeconds: 12 });
    expect(await statObject(key)).toMatchObject({ size: 4096 });

    const url = await presignStream(key, "video/webm");
    const ranged = await fetch(url, { headers: { Range: "bytes=0-99" } });
    expect(ranged.status).toBe(206);
    expect((await ranged.arrayBuffer()).byteLength).toBe(100);
    // Without the signature, the private bucket refuses.
    expect((await fetch(url.split("?")[0])).status).toBe(403);
  });

  it("refuses to complete an upload that never arrived or doesn't match", async () => {
    const teacher = await makeUser("Teacher", true);
    const c = await makeCourse(teacher.id);
    const { key } = await requestVideoUpload(teacher.id, c.video.id, { contentType: "video/webm", sizeBytes: 100, durationSeconds: 5 });
    await expect(completeVideoUpload(teacher.id, c.video.id, key)).rejects.toThrow(/didn't reach storage/);
    await expect(completeVideoUpload(teacher.id, c.video.id, "courses/other/key.webm")).rejects.toThrow(/expired/);
    // The existing video stays in place.
    expect((await db.videoAsset.findUniqueOrThrow({ where: { lessonId: c.video.id } })).status).toBe("READY");
  });
});

describe("analytics", () => {
  it("are computed from enrolments, progress, attempts and reviews", async () => {
    const teacher = await makeUser("Teacher", true);
    const c = await makeCourse(teacher.id);
    const [s1, s2, s3] = [await makeUser(), await makeUser(), await makeUser()];
    for (const s of [s1, s2, s3]) await enroll(s.id, c.course.id);
    const { submitQuiz, completeReading } = await import("@/lib/learning");
    await completeReading(s1.id, c.reading.id);
    await submitQuiz(s1.id, c.quiz.id, c.wrong);
    await submitQuiz(s1.id, c.quiz.id, c.right);
    await submitQuiz(s2.id, c.quiz.id, c.wrong);
    const e1 = await db.enrollment.findFirstOrThrow({ where: { userId: s1.id } });
    await db.review.create({ data: { courseId: c.course.id, userId: s1.id, enrollmentId: e1.id, rating: 4, body: "Clear and well paced." } });

    const a = await instructorAnalytics(teacher.id, c.course.id);
    expect(a.funnel).toEqual({ enrolled: 3, started: 2, halfway: 1, completed: 0 });
    expect(a.quizzes[0]).toMatchObject({ students: 2, passed: 1, passRate: 50, attempts: 3, avgFirstScore: 0 });
    expect(a.reviews).toMatchObject({ count: 1, average: 4 });
    expect(a.weekly.at(-1)?.enrollments).toBe(3);
    expect(a.lessons.find((l) => l.id === c.reading.id)?.completions).toBe(1);

    const mine = await studentAnalytics(s1.id);
    expect(mine.courses[0]).toMatchObject({ completedRequired: 2, requiredCount: 3, percent: 66 });
    expect(mine.courses[0].quizBest[0]).toMatchObject({ best: 100, passed: true });

    // Another instructor sees none of it.
    const other = await makeUser("Other", true);
    expect((await instructorAnalytics(other.id, c.course.id)).funnel.enrolled).toBe(0);
  });
});

describe("rate limiting", () => {
  it("allows the limit within a window and refuses the next request", async () => {
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await rateLimit("test:key", 5, 60));
    expect(results).toEqual([true, true, true, true, true, false]);
    expect(await rateLimit("test:other", 5, 60)).toBe(true);
  });
});
