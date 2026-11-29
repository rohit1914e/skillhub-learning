import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { courseWithCurriculum, flatLessons } from "@/lib/catalog";
import { isLessonRequired } from "@/lib/progress-rules";

/** Resume: the last lesson opened, else the first required lesson not yet done. */
export default async function ResumePage({ params }: PageProps<"/learn/[slug]">) {
  const { slug } = await params;
  const user = await requireUser(`/learn/${slug}`);
  const course = await courseWithCurriculum({ slug });
  if (!course) notFound();
  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId: course.id } },
    include: { progress: { where: { completedAt: { not: null } }, select: { lessonId: true } } },
  });
  if (!enrollment && course.instructorId !== user.id) redirect(`/courses/${slug}`);
  const lessons = flatLessons(course);
  if (lessons.length === 0) redirect(`/courses/${slug}`);
  const done = new Set(enrollment?.progress.map((p) => p.lessonId) ?? []);
  const last = lessons.find((l) => l.id === enrollment?.lastLessonId);
  const target = last && !done.has(last.id) ? last : (lessons.find((l) => isLessonRequired(l) && !done.has(l.id)) ?? last ?? lessons[0]);
  redirect(`/learn/${slug}/${target.id}`);
}
