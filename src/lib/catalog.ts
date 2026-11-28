import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { ratingsFor } from "@/lib/analytics";
import type { LessonKind } from "@/components/path-rail";

export type CatalogCourse = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: string;
  level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
  coverHue: number;
  instructor: string;
  kinds: LessonKind[];
  lessonCount: number;
  videoSeconds: number;
  students: number;
  rating: { average: number; count: number } | null;
};

const lessonOrder = [{ section: { position: "asc" as const } }, { position: "asc" as const }];

export async function catalog(opts: { q?: string; category?: string; level?: string; sort?: string; take?: number } = {}): Promise<CatalogCourse[]> {
  const where: Prisma.CourseWhereInput = { status: "PUBLISHED" };
  if (opts.q) {
    where.OR = [
      { title: { contains: opts.q, mode: "insensitive" } },
      { subtitle: { contains: opts.q, mode: "insensitive" } },
      { instructor: { name: { contains: opts.q, mode: "insensitive" } } },
    ];
  }
  if (opts.category) where.category = opts.category;
  if (opts.level && ["BEGINNER", "INTERMEDIATE", "ADVANCED"].includes(opts.level)) where.level = opts.level as CatalogCourse["level"];

  const rows = await db.course.findMany({
    where,
    orderBy: { publishedAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      subtitle: true,
      category: true,
      level: true,
      coverHue: true,
      instructor: { select: { name: true } },
      lessons: { orderBy: lessonOrder, select: { type: true, video: { select: { durationSeconds: true, status: true } } } },
      _count: { select: { enrollments: true } },
    },
  });
  const ratings = await ratingsFor(rows.map((r) => r.id));
  const courses = rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    subtitle: r.subtitle,
    category: r.category,
    level: r.level,
    coverHue: r.coverHue,
    instructor: r.instructor.name,
    kinds: r.lessons.map((l) => l.type),
    lessonCount: r.lessons.length,
    videoSeconds: r.lessons.reduce((s, l) => s + (l.video?.status === "READY" ? l.video.durationSeconds : 0), 0),
    students: r._count.enrollments,
    rating: ratings.get(r.id) ?? null,
  }));
  if (opts.sort === "popular") courses.sort((a, b) => b.students - a.students);
  if (opts.sort === "rating") courses.sort((a, b) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0));
  return opts.take ? courses.slice(0, opts.take) : courses;
}

/** A course with its curriculum, for the course page and the player. */
export async function courseWithCurriculum(where: Prisma.CourseWhereUniqueInput) {
  return db.course.findUnique({
    where,
    include: {
      instructor: { select: { id: true, name: true, headline: true, bio: true } },
      sections: {
        orderBy: { position: "asc" },
        include: {
          lessons: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              type: true,
              isRequired: true,
              passPercent: true,
              video: { select: { durationSeconds: true, status: true } },
              _count: { select: { questions: true } },
            },
          },
        },
      },
    },
  });
}

export type CurriculumCourse = NonNullable<Awaited<ReturnType<typeof courseWithCurriculum>>>;

export function lessonMeta(l: CurriculumCourse["sections"][number]["lessons"][number]): string {
  if (l.type === "VIDEO") return l.video?.status === "READY" ? `${Math.max(1, Math.round(l.video.durationSeconds / 60))} min video` : "Video";
  if (l.type === "QUIZ") return `${l._count.questions} ${l._count.questions === 1 ? "question" : "questions"}, pass at ${l.passPercent ?? 70}%`;
  return "Reading";
}

export function flatLessons(course: CurriculumCourse) {
  return course.sections.flatMap((s) => s.lessons);
}
