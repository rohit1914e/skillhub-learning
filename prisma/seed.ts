/**
 * Demo data: two fictional instructors, three published courses (plus a draft), and eight students at
 * different stages, some with certificates and reviews. Everything is invented. It runs through the
 * real services: instructors build courses, upload a real sample video to object storage, students
 * enrol, watch, read and take quizzes, and certificates are issued by the same completion rules the
 * app uses. The S3-compatible server must be running:
 *   npm run s3:dev   (in another terminal)   then   npm run db:seed
 */
import "dotenv/config";
import fs from "node:fs";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import {
  addLesson,
  addQuestion,
  addSection,
  becomeInstructor,
  completeVideoUpload,
  createCourse,
  requestVideoUpload,
  setPublished,
  updateLesson,
  updateQuizSettings,
} from "../src/lib/teaching";
import { completeReading, enroll, recordHeartbeat, submitQuiz } from "../src/lib/learning";
import type { LessonType } from "../src/generated/prisma/enums";

const PASSWORD = process.env.DEMO_PASSWORD ?? "skillhub-demo-2026";
const INSTRUCTORS = [
  { email: "anita@skillhub.dev", name: "Dr. Anita Krishnan", headline: "Data scientist and teacher", bio: "Ten years of turning messy spreadsheets into decisions. I teach by working through real datasets." },
  { email: "karthik@skillhub.dev", name: "Karthik Raman", headline: "Product designer", bio: "Designer at a Chennai fintech. I teach interface design through small, finished projects." },
];
const STUDENTS = ["Meera Iyer", "Arjun Menon", "Lena Fischer", "Tomás Ruiz", "Divya Nair", "Joel Thomas", "Farah Khan", "Rohan Das"].map((name, i) => ({
  name,
  email: `${name.split(" ")[0].toLowerCase().replace(/[^a-z]/g, "")}@example.com`,
  i,
}));
const DEMO_STUDENT = "meera@example.com";

type LessonSpec =
  | { type: "VIDEO"; title: string }
  | { type: "TEXT"; title: string; body: string }
  | { type: "QUIZ"; title: string; questions: { prompt: string; kind: "SINGLE" | "MULTIPLE"; explanation: string; options: [string, boolean][] }[] };
type CourseSpec = { instructor: number; title: string; subtitle: string; description: string; category: string; level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED"; hue: number; publish: boolean; sections: { title: string; lessons: LessonSpec[] }[] };

const COURSES: CourseSpec[] = [
  {
    instructor: 0,
    title: "Data Analysis with Python",
    subtitle: "From a messy CSV to a chart you can defend",
    description: "Load real data, clean it, ask questions of it and present what you find. You will finish with a small analysis you can show a hiring manager.",
    category: "Data",
    level: "BEGINNER",
    hue: 150,
    publish: true,
    sections: [
      {
        title: "Getting your data in",
        lessons: [
          { type: "VIDEO", title: "What analysis is, and is not" },
          { type: "TEXT", title: "Reading a CSV safely", body: "A CSV is plain text with commas between values. Before you load one, open it in a text editor and look at the first ten lines.\n\nCheck three things: what separates the columns, whether the first row is a header, and how missing values are written. Most loading bugs come from one of these three." },
          {
            type: "QUIZ",
            title: "Check your understanding: loading data",
            questions: [
              { prompt: "What should you check before loading a CSV?", kind: "MULTIPLE", explanation: "The separator, the header row and the way missing values are written cause most loading bugs.", options: [["The column separator", true], ["Whether the first row is a header", true], ["The colour of the file icon", false], ["How missing values are written", true]] },
              { prompt: "A column is full of the text 'N/A'. What is the safest first step?", kind: "SINGLE", explanation: "Tell the loader that 'N/A' means missing, so the column keeps its numeric type.", options: [["Delete the column", false], ["Tell the loader 'N/A' means missing", true], ["Replace every value with zero", false]] },
            ],
          },
        ],
      },
      {
        title: "Asking questions of data",
        lessons: [
          { type: "VIDEO", title: "Grouping and summarising" },
          { type: "TEXT", title: "Averages can hide the story", body: "The mean is easy to compute and easy to misread. One very large value can drag it far from what is typical.\n\nWhen a column has outliers, report the median as well, and look at the distribution before you trust either." },
          {
            type: "QUIZ",
            title: "Final quiz: summaries",
            questions: [
              { prompt: "Which summary is least affected by one extreme value?", kind: "SINGLE", explanation: "The median depends on the middle of the sorted values, so a single extreme value barely moves it.", options: [["Mean", false], ["Median", true], ["Sum", false]] },
              { prompt: "You report only a mean. What is the main risk?", kind: "SINGLE", explanation: "Outliers can make the mean unrepresentative, and a lone number hides that.", options: [["It is always wrong", false], ["Outliers can make it misleading", true], ["It cannot be charted", false]] },
            ],
          },
        ],
      },
    ],
  },
  {
    instructor: 1,
    title: "Interface Design Fundamentals",
    subtitle: "Make screens people understand at a glance",
    description: "Hierarchy, spacing, type and colour, taught through redesigning one real screen from start to finish.",
    category: "Design",
    level: "BEGINNER",
    hue: 30,
    publish: true,
    sections: [
      {
        title: "Seeing hierarchy",
        lessons: [
          { type: "VIDEO", title: "Squint test: what do you see first?" },
          { type: "TEXT", title: "Size, weight and space", body: "Hierarchy is the order in which the eye reads a screen. You control it with three tools: size, weight and space.\n\nChange only one at a time, and squint at the result. The thing you notice first should be the thing that matters most." },
          {
            type: "QUIZ",
            title: "Hierarchy quiz",
            questions: [
              { prompt: "Which are tools for creating visual hierarchy?", kind: "MULTIPLE", explanation: "Size, weight and space all change what the eye reads first.", options: [["Size", true], ["Weight", true], ["Space", true], ["More fonts", false]] },
              { prompt: "What is the squint test for?", kind: "SINGLE", explanation: "Blurring the screen shows what stands out when details disappear.", options: [["Checking spelling", false], ["Seeing what stands out first", true], ["Testing load speed", false]] },
            ],
          },
        ],
      },
    ],
  },
  {
    instructor: 0,
    title: "SQL for Everyday Questions",
    subtitle: "Answer business questions straight from a database",
    description: "Select, filter, join and aggregate, using a small shop database you can follow along with.",
    category: "Data",
    level: "INTERMEDIATE",
    hue: 210,
    publish: true,
    sections: [
      {
        title: "Your first queries",
        lessons: [
          { type: "VIDEO", title: "SELECT, FROM and WHERE" },
          { type: "TEXT", title: "Joins in one picture", body: "A join lines up rows from two tables using a shared column. An inner join keeps only rows that match on both sides; a left join keeps every row from the left table and fills the gaps with nothing." },
          {
            type: "QUIZ",
            title: "Joins quiz",
            questions: [{ prompt: "Which join keeps every row from the left table?", kind: "SINGLE", explanation: "A left join keeps all left rows, matching where it can.", options: [["Inner join", false], ["Left join", true], ["Cross join", false]] }],
          },
        ],
      },
    ],
  },
  {
    instructor: 1,
    title: "Design Systems in Practice (draft)",
    subtitle: "Components that stay consistent as teams grow",
    description: "Work in progress: how to build and maintain a small design system.",
    category: "Design",
    level: "ADVANCED",
    hue: 280,
    publish: false,
    sections: [{ title: "Foundations", lessons: [{ type: "TEXT", title: "Why systems exist", body: "Outline coming soon." }] }],
  },
];

const video = fs.readFileSync("tests/fixtures/sample.webm");
const VIDEO_SECONDS = 12;

async function buildCourse(spec: CourseSpec, instructorId: string) {
  const course = await createCourse(instructorId, { title: spec.title, subtitle: spec.subtitle, description: spec.description, category: spec.category, level: spec.level, coverHue: spec.hue });
  const firstSection = await db.section.findFirstOrThrow({ where: { courseId: course.id } });
  for (const [si, s] of spec.sections.entries()) {
    const sectionId = si === 0 ? firstSection.id : (await addSection(instructorId, course.id, s.title)).id;
    if (si === 0) await db.section.update({ where: { id: sectionId }, data: { title: s.title } });
    for (const l of s.lessons) {
      const lesson = await addLesson(instructorId, sectionId, l.title, l.type as LessonType);
      if (l.type === "TEXT") await updateLesson(instructorId, lesson.id, { title: l.title, body: l.body, isRequired: true });
      if (l.type === "QUIZ") {
        await updateQuizSettings(instructorId, lesson.id, { passPercent: 60, maxAttempts: null });
        for (const q of l.questions) await addQuestion(instructorId, lesson.id, { prompt: q.prompt, kind: q.kind, explanation: q.explanation, options: q.options.map(([text, isCorrect]) => ({ text, isCorrect })) });
      }
      if (l.type === "VIDEO") {
        const { uploadUrl, key } = await requestVideoUpload(instructorId, lesson.id, { contentType: "video/webm", sizeBytes: video.length, durationSeconds: VIDEO_SECONDS });
        const res = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": "video/webm" }, body: new Uint8Array(video) });
        if (!res.ok) throw new Error(`storage refused the video: ${res.status}`);
        await completeVideoUpload(instructorId, lesson.id, key);
      }
    }
  }
  if (spec.publish) await setPublished(instructorId, course.id, true);
  return course;
}

/** Plays through a lesson the way the player does: heartbeats spaced by real (synthetic) time. */
async function study(userId: string, lessonId: string, type: string, start: Date) {
  let t = start.getTime();
  if (type === "VIDEO") {
    await recordHeartbeat(userId, lessonId, { from: 0, to: 0, active: true }, new Date(t));
    for (let pos = 0; pos < VIDEO_SECONDS; pos += 5) {
      t += 5_000;
      await recordHeartbeat(userId, lessonId, { from: pos, to: Math.min(VIDEO_SECONDS, pos + 5), active: true }, new Date(t));
    }
  } else if (type === "TEXT") {
    await recordHeartbeat(userId, lessonId, { active: true }, new Date(t));
    t += 20_000;
    await recordHeartbeat(userId, lessonId, { active: true }, new Date(t));
    await completeReading(userId, lessonId, new Date(t + 1000));
  } else {
    const questions = await db.question.findMany({ where: { lessonId }, include: { options: true } });
    const answers = Object.fromEntries(questions.map((q) => [q.id, q.options.filter((o) => o.isCorrect).map((o) => o.id)]));
    await submitQuiz(userId, lessonId, answers, new Date(t));
  }
}

async function main() {
  const emails = [...INSTRUCTORS, ...STUDENTS].map((u) => u.email);
  await db.user.deleteMany({ where: { email: { in: emails } } });
  const passwordHash = await bcrypt.hash(PASSWORD, 12);

  const instructors = [];
  for (const i of INSTRUCTORS) {
    const u = await db.user.create({ data: { email: i.email, name: i.name, passwordHash } });
    await becomeInstructor(u.id, { headline: i.headline, bio: i.bio });
    instructors.push(u);
  }
  const students = [];
  for (const s of STUDENTS) students.push(await db.user.create({ data: { email: s.email, name: s.name, passwordHash } }));

  const courses = [];
  for (const spec of COURSES) courses.push(await buildCourse(spec, instructors[spec.instructor].id));

  // Students at different stages. progress = how many lessons (in order) they finish: -1 = all.
  const plan: [number, number, number][] = [
    [0, 0, -1], [0, 1, -1], [0, 2, 4], [0, 3, 2], [0, 4, 1], [0, 5, 0],
    [1, 0, -1], [1, 1, 3], [1, 6, 1], [1, 7, -1],
    [2, 0, 2], [2, 3, -1], [2, 6, 1], [2, 7, 0],
  ];
  const day = 86_400_000;
  for (const [ci, si, finish] of plan) {
    const published = COURSES[ci].publish;
    if (!published) continue;
    const student = students[si];
    const enrollment = await enroll(student.id, courses[ci].id);
    const lessons = await db.lesson.findMany({ where: { courseId: courses[ci].id }, orderBy: [{ section: { position: "asc" } }, { position: "asc" }] });
    const count = finish === -1 ? lessons.length : Math.min(finish, lessons.length);
    const startedAt = Date.now() - (6 * day + si * 5 * day);
    for (const [li, lesson] of lessons.slice(0, count).entries()) await study(student.id, lesson.id, lesson.type, new Date(startedAt + li * day / 2));
    await db.$executeRaw`UPDATE "Enrollment" SET "enrolledAt" = ${new Date(startedAt - day)} WHERE id = ${enrollment.id}`;
  }

  // Reviews only from students who finished, written in their own words.
  const reviews: [number, number, number, string][] = [
    [0, 0, 5, "Clear and practical. The median lesson changed how I read every average now."],
    [0, 1, 4, "Good pacing and honest about the traps. I wanted one more dataset to practise on."],
    [1, 0, 5, "The squint test is the best habit I took from any design course."],
    [1, 7, 4, "Short, finished projects. Exactly what I needed to get started."],
    [2, 3, 5, "Joins finally make sense. The picture in the reading lesson did it."],
  ];
  for (const [ci, si, rating, body] of reviews) {
    const e = await db.enrollment.findUnique({ where: { userId_courseId: { userId: students[si].id, courseId: courses[ci].id } } });
    if (e?.completedAt) await db.review.create({ data: { courseId: courses[ci].id, userId: students[si].id, enrollmentId: e.id, rating, body } });
  }

  // Spread completion times so the instructor charts have a shape. (Demo data only.)
  await db.$executeRaw`UPDATE "Enrollment" SET "completedAt" = "enrolledAt" + interval '4 days' WHERE "completedAt" IS NOT NULL`;
  await db.$executeRaw`UPDATE "Certificate" c SET "issuedAt" = e."completedAt" FROM "Enrollment" e WHERE e.id = c."enrollmentId" AND e."completedAt" IS NOT NULL`;

  const certs = await db.certificate.findMany({ take: 1, include: { enrollment: { include: { user: true, course: true } } } });
  console.log(`Seeded ${courses.length} courses. Sign in as ${DEMO_STUDENT} (student), ${INSTRUCTORS[0].email} or ${INSTRUCTORS[1].email} (instructors) with password ${PASSWORD}`);
  if (certs[0]) console.log(`Sample certificate: ${process.env.APP_URL ?? "http://localhost:3140"}/certificates/${certs[0].code}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
