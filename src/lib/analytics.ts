import "server-only";
import { db } from "@/lib/db";
import { isLessonRequired } from "@/lib/progress-rules";

/** Every number on the dashboards comes from these queries; nothing is stored pre-aggregated except daily study time. */

const DAY = 86_400_000;

function utcDay(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Monday 00:00 UTC of the week containing d. */
function weekStart(d: Date) {
  const day = utcDay(d);
  const dow = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - dow * DAY);
}

export type WeekPoint = { week: string; label: string; enrollments: number; completions: number };

export function bucketByWeek(enrolled: Date[], completed: Date[], weeks: number, now = new Date()): WeekPoint[] {
  const first = weekStart(new Date(now.getTime() - (weeks - 1) * 7 * DAY));
  const points: WeekPoint[] = Array.from({ length: weeks }, (_, i) => {
    const start = new Date(first.getTime() + i * 7 * DAY);
    return {
      week: start.toISOString().slice(0, 10),
      label: start.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      enrollments: 0,
      completions: 0,
    };
  });
  const index = (d: Date) => Math.floor((weekStart(d).getTime() - first.getTime()) / (7 * DAY));
  for (const d of enrolled) {
    const i = index(d);
    if (i >= 0 && i < weeks) points[i].enrollments++;
  }
  for (const d of completed) {
    const i = index(d);
    if (i >= 0 && i < weeks) points[i].completions++;
  }
  return points;
}

export type Funnel = { enrolled: number; started: number; halfway: number; completed: number };

export type QuizStat = {
  lessonId: string;
  title: string;
  passPercent: number;
  students: number;
  passed: number;
  passRate: number | null;
  attempts: number;
  avgFirstScore: number | null;
};

export type ReviewSummary = {
  count: number;
  average: number | null;
  distribution: { stars: number; count: number }[];
  recent: { id: string; rating: number; body: string; author: string; createdAt: Date; courseTitle: string }[];
};

/** Analytics for one instructor, across all their courses or a single one. */
export async function instructorAnalytics(instructorId: string, courseId?: string, now = new Date()) {
  const courseWhere = { instructorId, ...(courseId ? { id: courseId } : {}) };
  const courses = await db.course.findMany({
    where: courseWhere,
    select: {
      id: true,
      title: true,
      status: true,
      lessons: { select: { id: true, type: true, isRequired: true, title: true, passPercent: true, position: true, section: { select: { position: true } } } },
    },
  });
  const courseIds = courses.map((c) => c.id);
  const requiredByCourse = new Map(courses.map((c) => [c.id, new Set(c.lessons.filter(isLessonRequired).map((l) => l.id))]));

  const enrollments = await db.enrollment.findMany({
    where: { courseId: { in: courseIds } },
    select: {
      id: true,
      courseId: true,
      enrolledAt: true,
      completedAt: true,
      lastActiveAt: true,
      progress: { select: { lessonId: true, completedAt: true, timeSpentSeconds: true } },
    },
  });

  // Funnel: enrolled -> opened a lesson -> half the required lessons -> completed.
  const funnel: Funnel = { enrolled: enrollments.length, started: 0, halfway: 0, completed: 0 };
  let studySeconds = 0;
  const lessonCompletions = new Map<string, number>();
  for (const e of enrollments) {
    const required = requiredByCourse.get(e.courseId)!;
    const done = e.progress.filter((p) => p.completedAt && required.has(p.lessonId)).length;
    // Started: did anything at all (opened a lesson, attempted a quiz).
    if (e.lastActiveAt || e.progress.length > 0) funnel.started++;
    if (e.completedAt || (required.size > 0 && done / required.size >= 0.5)) funnel.halfway++;
    if (e.completedAt) funnel.completed++;
    for (const p of e.progress) {
      studySeconds += p.timeSpentSeconds;
      if (p.completedAt) lessonCompletions.set(p.lessonId, (lessonCompletions.get(p.lessonId) ?? 0) + 1);
    }
  }

  const weekly = bucketByWeek(
    enrollments.map((e) => e.enrolledAt),
    enrollments.filter((e) => e.completedAt).map((e) => e.completedAt!),
    12,
    now,
  );

  // Quiz pass rates, counted per student: of those who tried, how many passed.
  const quizLessons = courses.flatMap((c) => c.lessons.filter((l) => l.type === "QUIZ").map((l) => ({ ...l, courseTitle: c.title })));
  const attempts = await db.quizAttempt.findMany({
    where: { lessonId: { in: quizLessons.map((l) => l.id) } },
    select: { lessonId: true, enrollmentId: true, attemptNo: true, percent: true, passed: true },
  });
  const quizzes: QuizStat[] = quizLessons
    .sort((a, b) => a.section.position - b.section.position || a.position - b.position)
    .map((l) => {
      const mine = attempts.filter((a) => a.lessonId === l.id);
      const students = new Set(mine.map((a) => a.enrollmentId));
      const passed = new Set(mine.filter((a) => a.passed).map((a) => a.enrollmentId));
      const firsts = mine.filter((a) => a.attemptNo === 1);
      return {
        lessonId: l.id,
        title: courseId ? l.title : `${l.title} (${l.courseTitle})`,
        passPercent: l.passPercent ?? 70,
        students: students.size,
        passed: passed.size,
        passRate: students.size ? Math.round((passed.size / students.size) * 100) : null,
        attempts: mine.length,
        avgFirstScore: firsts.length ? Math.round(firsts.reduce((s, a) => s + a.percent, 0) / firsts.length) : null,
      };
    });

  const reviews = await reviewSummary(courseIds);

  const lessons = courseId
    ? courses[0]?.lessons
        .slice()
        .sort((a, b) => a.section.position - b.section.position || a.position - b.position)
        .map((l) => ({ id: l.id, title: l.title, type: l.type, required: isLessonRequired(l), completions: lessonCompletions.get(l.id) ?? 0 })) ?? []
    : [];

  const perCourse = courses.map((c) => {
    const es = enrollments.filter((e) => e.courseId === c.id);
    return {
      id: c.id,
      title: c.title,
      status: c.status,
      enrolled: es.length,
      completed: es.filter((e) => e.completedAt).length,
      newThisWeek: es.filter((e) => e.enrolledAt >= weekStart(now)).length,
    };
  });

  return { funnel, weekly, quizzes, reviews, lessons, perCourse, studyHours: Math.round(studySeconds / 360) / 10 };
}

export async function reviewSummary(courseIds: string[]): Promise<ReviewSummary> {
  const [agg, groups, recent] = await Promise.all([
    db.review.aggregate({ where: { courseId: { in: courseIds } }, _avg: { rating: true }, _count: true }),
    db.review.groupBy({ by: ["rating"], where: { courseId: { in: courseIds } }, _count: true }),
    db.review.findMany({
      where: { courseId: { in: courseIds } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, rating: true, body: true, createdAt: true, user: { select: { name: true } }, course: { select: { title: true } } },
    }),
  ]);
  return {
    count: agg._count,
    average: agg._avg.rating === null ? null : Math.round(agg._avg.rating * 10) / 10,
    distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: groups.find((g) => g.rating === stars)?._count ?? 0 })),
    recent: recent.map((r) => ({ id: r.id, rating: r.rating, body: r.body, createdAt: r.createdAt, author: r.user.name, courseTitle: r.course.title })),
  };
}

/** Average rating and count for many courses at once (catalog cards). */
export async function ratingsFor(courseIds: string[]) {
  const rows = await db.review.groupBy({ by: ["courseId"], where: { courseId: { in: courseIds } }, _avg: { rating: true }, _count: true });
  return new Map(rows.map((r) => [r.courseId, { average: Math.round((r._avg.rating ?? 0) * 10) / 10, count: r._count }]));
}

/** A student's own analytics: progress and study time per course, and the last two weeks of activity. */
export async function studentAnalytics(userId: string, now = new Date()) {
  const enrollments = await db.enrollment.findMany({
    where: { userId },
    orderBy: [{ lastActiveAt: { sort: "desc", nulls: "last" } }, { enrolledAt: "desc" }],
    include: {
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          coverHue: true,
          instructor: { select: { name: true } },
          lessons: { select: { id: true, type: true, isRequired: true, title: true } },
        },
      },
      progress: { select: { lessonId: true, completedAt: true } },
      certificate: { select: { code: true, issuedAt: true } },
      attempts: { select: { lessonId: true, percent: true, passed: true } },
    },
  });
  const activity = await db.learningActivity.findMany({
    where: { userId, day: { gte: new Date(utcDay(now).getTime() - 13 * DAY) } },
    select: { courseId: true, day: true, seconds: true },
  });
  const totals = await db.learningActivity.groupBy({ by: ["courseId"], where: { userId }, _sum: { seconds: true } });
  const totalByCourse = new Map(totals.map((t) => [t.courseId, t._sum.seconds ?? 0]));

  const courses = enrollments.map((e) => {
    const required = e.course.lessons.filter(isLessonRequired);
    const done = new Set(e.progress.filter((p) => p.completedAt).map((p) => p.lessonId));
    const completedRequired = required.filter((l) => done.has(l.id)).length;
    const quizBest = e.course.lessons
      .filter((l) => l.type === "QUIZ")
      .map((l) => {
        const mine = e.attempts.filter((a) => a.lessonId === l.id);
        return { title: l.title, best: mine.length ? Math.max(...mine.map((a) => a.percent)) : null, passed: mine.some((a) => a.passed) };
      });
    return {
      enrollmentId: e.id,
      course: e.course,
      percent: required.length ? Math.floor((completedRequired / required.length) * 100) : 0,
      completedRequired,
      requiredCount: required.length,
      seconds: totalByCourse.get(e.course.id) ?? 0,
      lastActiveAt: e.lastActiveAt,
      lastLessonId: e.lastLessonId,
      enrolledAt: e.enrolledAt,
      completedAt: e.completedAt,
      certificate: e.certificate,
      quizBest,
    };
  });

  const days = Array.from({ length: 14 }, (_, i) => {
    const day = new Date(utcDay(now).getTime() - (13 - i) * DAY);
    const key = day.toISOString().slice(0, 10);
    const rows = activity.filter((a) => a.day.toISOString().slice(0, 10) === key);
    return {
      day: key,
      label: day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" }),
      minutes: Math.round(rows.reduce((s, r) => s + r.seconds, 0) / 6) / 10,
    };
  });

  return {
    courses,
    days,
    totalSeconds: [...totalByCourse.values()].reduce((s, v) => s + v, 0),
    certificates: courses.filter((c) => c.certificate).length,
  };
}
