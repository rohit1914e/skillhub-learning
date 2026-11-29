import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { courseWithCurriculum, flatLessons, lessonMeta } from "@/lib/catalog";
import { findLessonAccess, getStudentQuiz, latestAttemptReview } from "@/lib/learning";
import { isLessonRequired, segmentsNeeded } from "@/lib/progress-rules";
import { PathRail, KIND_LABEL, type RailSection } from "@/components/path-rail";
import { LessonBody } from "@/components/lesson-body";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/format";
import { VideoPlayer } from "./video-player";
import { ReadingActions } from "./reading-actions";
import { QuizPanel } from "./quiz-panel";
import { NotesPanel } from "./notes-panel";
import { CurriculumDrawer } from "./curriculum-drawer";

export const metadata: Metadata = { title: "Lesson", robots: { index: false } };

export default async function LessonPage({ params }: PageProps<"/learn/[slug]/[lessonId]">) {
  const { slug, lessonId } = await params;
  const user = await requireUser(`/learn/${slug}/${lessonId}`);
  const access = await findLessonAccess(user.id, lessonId);
  // Not enrolled, not the instructor, or a lesson id from another course: all the same 404.
  if (!access || access.lesson.course.slug !== slug) notFound();
  const { lesson, enrollment, isOwner } = access;

  const course = (await courseWithCurriculum({ id: lesson.courseId }))!;
  const lessons = flatLessons(course);
  const index = lessons.findIndex((l) => l.id === lesson.id);
  const prev = lessons[index - 1];
  const next = lessons[index + 1];

  const progressRows = enrollment
    ? await db.lessonProgress.findMany({
        where: { enrollmentId: enrollment.id },
        select: { lessonId: true, completedAt: true, positionSeconds: true, watchedSegments: true },
      })
    : [];
  const done = new Set(progressRows.filter((p) => p.completedAt).map((p) => p.lessonId));
  const mine = progressRows.find((p) => p.lessonId === lesson.id);
  const required = lessons.filter(isLessonRequired);
  const percent = required.length ? Math.floor((required.filter((l) => done.has(l.id)).length / required.length) * 100) : 0;
  const certificate = enrollment ? await db.certificate.findUnique({ where: { enrollmentId: enrollment.id }, select: { code: true } }) : null;

  const sections: RailSection[] = course.sections.map((s) => ({
    id: s.id,
    title: s.title,
    lessons: s.lessons.map((l) => ({
      id: l.id,
      title: l.title,
      type: l.type,
      required: isLessonRequired(l),
      meta: lessonMeta(l),
      state: l.id === lesson.id ? "current" : done.has(l.id) ? "done" : "todo",
      href: `/learn/${slug}/${l.id}`,
    })),
  }));

  const [quiz, review, notes] = await Promise.all([
    lesson.type === "QUIZ" ? getStudentQuiz(lesson.id) : null,
    lesson.type === "QUIZ" && enrollment ? latestAttemptReview(user.id, lesson.id) : null,
    enrollment
      ? db.note.findMany({ where: { enrollmentId: enrollment.id, lessonId: lesson.id }, orderBy: [{ positionSeconds: "asc" }, { createdAt: "asc" }] })
      : [],
  ]);

  if (!enrollment && !isOwner) redirect(`/courses/${slug}`);
  const rail = <PathRail sections={sections} compact label="Lessons in this course" />;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-3 sm:px-5">
          <CurriculumDrawer>{rail}</CurriculumDrawer>
          <Brand className="hidden sm:inline-flex" href="/learning" />
          <span className="hidden h-6 w-px bg-border sm:block" aria-hidden="true" />
          <Link href={`/courses/${slug}`} className="min-w-0 truncate font-heading font-semibold hover:underline">
            {course.title}
          </Link>
          <div className="ml-auto flex items-center gap-3">
            {enrollment ? (
              certificate ? (
                <Button asChild size="sm" variant="secondary">
                  <Link href={`/certificates/${certificate.code}`}>Certificate</Link>
                </Button>
              ) : (
                <div className="hidden w-40 sm:block" title={`${percent}% of required lessons complete`}>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Progress</span>
                    <span className="tabular">{percent}%</span>
                  </div>
                  <div
                    className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label="Course progress"
                    aria-valuenow={percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className="h-full rounded-full bg-sage transition-[width]" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              )
            ) : (
              <span className="rounded-md border border-amber/40 bg-amber/10 px-2 py-0.5 text-xs text-amber">Instructor preview</span>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-80 shrink-0 overflow-y-auto border-r border-border py-5 lg:block">{rail}</aside>

        <main id="lesson" className="min-w-0 flex-1">
          <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-8">
            <p className="text-sm text-muted-foreground">
              Lesson {index + 1} of {lessons.length}, {KIND_LABEL[lesson.type].toLowerCase()}
              {isLessonRequired(lesson) ? "" : ", optional"}
              {done.has(lesson.id) && <span className="ml-2 rounded-md bg-sage/15 px-2 py-0.5 text-sage">Completed</span>}
            </p>
            <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">{lesson.title}</h1>

            {!enrollment && (
              <p className="mt-4 rounded-lg border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-amber">
                You&apos;re previewing your own course. Progress, quiz attempts and notes are recorded only for enrolled students.
              </p>
            )}

            <div className="mt-6">
              {lesson.type === "VIDEO" &&
                (lesson.video?.status === "READY" ? (
                  <>
                    <VideoPlayer
                      lessonId={lesson.id}
                      duration={lesson.video.durationSeconds}
                      resumeAt={mine?.positionSeconds ?? 0}
                      watched={mine?.watchedSegments.length ?? 0}
                      needed={segmentsNeeded(lesson.video.durationSeconds)}
                      completed={done.has(lesson.id)}
                      tracking={Boolean(enrollment)}
                    />
                    <p className="mt-3 text-sm text-muted-foreground">
                      {formatDuration(lesson.video.durationSeconds)}. Watch 90% of the video to complete this lesson; skipping ahead doesn&apos;t count.
                    </p>
                  </>
                ) : (
                  <p className="rounded-lg border border-dashed border-border p-8 text-center text-muted-foreground">This lesson&apos;s video hasn&apos;t been uploaded yet.</p>
                ))}
              {lesson.body.trim() && <LessonBody source={lesson.body} className="prose-lesson mt-6" />}
              {lesson.type === "TEXT" && <ReadingActions lessonId={lesson.id} completed={done.has(lesson.id)} tracking={Boolean(enrollment)} />}
              {lesson.type === "QUIZ" && quiz && <QuizPanel lessonId={lesson.id} quiz={quiz} review={review} canSubmit={Boolean(enrollment)} />}
            </div>

            <nav aria-label="Lesson navigation" className="mt-12 grid gap-3 border-t border-border pt-6 sm:grid-cols-2">
              {prev ? (
                <Link href={`/learn/${slug}/${prev.id}`} className="group rounded-lg border border-border p-4 hover:border-lavender/40">
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <ArrowLeft className="size-4" aria-hidden="true" /> Previous
                  </span>
                  <span className="mt-1 block font-semibold">{prev.title}</span>
                </Link>
              ) : (
                <span />
              )}
              {next ? (
                <Link href={`/learn/${slug}/${next.id}`} className="group rounded-lg border border-border p-4 text-right hover:border-lavender/40" rel="next">
                  <span className="flex items-center justify-end gap-1.5 text-sm text-muted-foreground">
                    Next <ArrowRight className="size-4" aria-hidden="true" />
                  </span>
                  <span className="mt-1 block font-semibold">{next.title}</span>
                </Link>
              ) : (
                <Link href={certificate ? `/certificates/${certificate.code}` : `/courses/${slug}`} className="rounded-lg border border-border p-4 text-right hover:border-lavender/40">
                  <span className="text-sm text-muted-foreground">End of the course</span>
                  <span className="mt-1 block font-semibold">{certificate ? "See your certificate" : "Back to the course page"}</span>
                </Link>
              )}
            </nav>

            {enrollment && (
              <NotesPanel
                lessonId={lesson.id}
                isVideo={lesson.type === "VIDEO"}
                notes={notes.map((n) => ({ id: n.id, body: n.body, positionSeconds: n.positionSeconds, createdAt: n.createdAt.toISOString() }))}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
