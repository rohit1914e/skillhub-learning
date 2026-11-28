import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { courseWithCurriculum, flatLessons, lessonMeta } from "@/lib/catalog";
import { reviewSummary } from "@/lib/analytics";
import { isLessonRequired } from "@/lib/progress-rules";
import { CourseCover, PathRail, type RailSection } from "@/components/path-rail";
import { LessonBody } from "@/components/lesson-body";
import { Stars } from "@/components/stars";
import { Button } from "@/components/ui/button";
import { formatDate, formatDuration, plural } from "@/lib/format";
import { LEVEL_LABEL } from "@/lib/validation";
import { EnrollButton, ReviewForm } from "./course-client";

const load = cache(async (slug: string) => courseWithCurriculum({ slug }));

/** Drafts are visible only to their instructor and to students who enrolled before it was unpublished. */
const loadVisible = cache(async (slug: string) => {
  const course = await load(slug);
  if (!course) return null;
  const user = await getCurrentUser();
  const enrollment = user
    ? await db.enrollment.findUnique({
        where: { userId_courseId: { userId: user.id, courseId: course.id } },
        include: { progress: { where: { completedAt: { not: null } }, select: { lessonId: true } }, certificate: { select: { code: true } } },
      })
    : null;
  const isOwner = user?.id === course.instructorId;
  if (course.status !== "PUBLISHED" && !isOwner && !enrollment) return null;
  return { course, user, enrollment, isOwner };
});

export async function generateMetadata({ params }: PageProps<"/courses/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const course = await load(slug);
  if (!course || course.status !== "PUBLISHED") return { title: "Course not found", robots: { index: false } };
  return { title: course.title, description: course.subtitle, alternates: { canonical: `/courses/${course.slug}` } };
}

export default async function CoursePage({ params }: PageProps<"/courses/[slug]">) {
  const { slug } = await params;
  const visible = await loadVisible(slug);
  if (!visible) notFound();
  const { course, user, enrollment, isOwner } = visible;

  const lessons = flatLessons(course);
  const done = new Set(enrollment?.progress.map((p) => p.lessonId) ?? []);
  const required = lessons.filter(isLessonRequired);
  const percent = required.length ? Math.floor((required.filter((l) => done.has(l.id)).length / required.length) * 100) : 0;
  const nextLesson = lessons.find((l) => !done.has(l.id) && isLessonRequired(l)) ?? lessons[0];
  const videoSeconds = lessons.reduce((s, l) => s + (l.video?.status === "READY" ? l.video.durationSeconds : 0), 0);
  const quizCount = lessons.filter((l) => l.type === "QUIZ").length;
  const [reviews, students, myReview] = await Promise.all([
    reviewSummary([course.id]),
    db.enrollment.count({ where: { courseId: course.id } }),
    user && enrollment ? db.review.findUnique({ where: { courseId_userId: { courseId: course.id, userId: user.id } } }) : null,
  ]);
  const allReviews = await db.review.findMany({
    where: { courseId: course.id },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, rating: true, body: true, createdAt: true, updatedAt: true, user: { select: { name: true } } },
  });

  const canPlay = Boolean(enrollment) || isOwner;
  const sections: RailSection[] = course.sections.map((s) => ({
    id: s.id,
    title: s.title,
    lessons: s.lessons.map((l) => ({
      id: l.id,
      title: l.title,
      type: l.type,
      required: isLessonRequired(l),
      meta: lessonMeta(l),
      state: done.has(l.id) ? "done" : "todo",
      href: canPlay ? `/learn/${course.slug}/${l.id}` : undefined,
    })),
  }));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description: course.subtitle,
    provider: { "@type": "Organization", name: "SkillHub" },
    instructor: { "@type": "Person", name: course.instructor.name },
    ...(reviews.count ? { aggregateRating: { "@type": "AggregateRating", ratingValue: reviews.average, reviewCount: reviews.count } } : {}),
  };

  return (
    <main>
      {course.status === "PUBLISHED" && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      )}
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_24rem] lg:py-14">
          <div>
            {course.status !== "PUBLISHED" && (
              <p className="mb-4 inline-block rounded-md border border-amber/40 bg-amber/10 px-3 py-1 text-sm text-amber">
                {isOwner ? "Draft: only you can see this page." : "This course is no longer in the catalog. Your enrolment and progress are kept."}
              </p>
            )}
            <p className="text-muted-foreground">
              <Link href={`/courses?category=${encodeURIComponent(course.category)}`} className="hover:text-foreground hover:underline">
                {course.category}
              </Link>
              , {LEVEL_LABEL[course.level].toLowerCase()}
            </p>
            <h1 className="mt-2 text-4xl font-semibold sm:text-5xl">{course.title}</h1>
            <p className="mt-4 max-w-2xl text-lg text-muted-foreground">{course.subtitle}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <span>
                Taught by <span className="font-semibold">{course.instructor.name}</span>
              </span>
              {reviews.count > 0 ? (
                <a href="#reviews" className="flex items-center gap-2 hover:underline">
                  <Stars value={reviews.average ?? 0} />
                  <span className="tabular">
                    {reviews.average?.toFixed(1)} from {plural(reviews.count, "review")}
                  </span>
                </a>
              ) : (
                <span className="text-muted-foreground">No reviews yet</span>
              )}
              <span className="tabular text-muted-foreground">{plural(students, "student")}</span>
            </div>
          </div>
          <aside className="overflow-hidden rounded-xl border border-border bg-card">
            <CourseCover hue={course.coverHue} kinds={lessons.map((l) => l.type)} title={`Course path: ${plural(lessons.length, "lesson")}`} />
            <div className="grid gap-4 p-5">
              <dl className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <dt className="text-xs text-muted-foreground">Lessons</dt>
                  <dd className="tabular font-heading text-xl font-semibold">{lessons.length}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Video</dt>
                  <dd className="tabular font-heading text-xl font-semibold">{videoSeconds ? formatDuration(videoSeconds) : "None"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Quizzes</dt>
                  <dd className="tabular font-heading text-xl font-semibold">{quizCount}</dd>
                </div>
              </dl>
              {enrollment ? (
                <>
                  <div>
                    <div className="flex justify-between text-sm">
                      <span>Your progress</span>
                      <span className="tabular">{percent}%</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Course progress">
                      <div className="h-full rounded-full bg-sage" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                  {enrollment.certificate ? (
                    <Button asChild size="lg" className="h-11 text-base">
                      <Link href={`/certificates/${enrollment.certificate.code}`}>View your certificate</Link>
                    </Button>
                  ) : (
                    <Button asChild size="lg" className="h-11 text-base">
                      <Link href={`/learn/${course.slug}`}>{done.size ? "Continue learning" : "Start the course"}</Link>
                    </Button>
                  )}
                </>
              ) : isOwner ? (
                <div className="grid gap-2">
                  <Button asChild size="lg" className="h-11 text-base">
                    <Link href={`/learn/${course.slug}/${nextLesson?.id ?? ""}`}>Preview as a student</Link>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <Link href={`/teach/courses/${course.id}`}>Edit course</Link>
                  </Button>
                </div>
              ) : user ? (
                course.status === "PUBLISHED" && <EnrollButton courseId={course.id} slug={course.slug} />
              ) : (
                <Button asChild size="lg" className="h-11 text-base">
                  <Link href={`/login?next=${encodeURIComponent(`/courses/${course.slug}`)}`}>Sign in to enrol</Link>
                </Button>
              )}
              <p className="text-sm text-muted-foreground">
                Finish the {plural(required.length, "required lesson")} and pass every quiz to earn a certificate with a public verification page.
              </p>
            </div>
          </aside>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_24rem]">
        <div className="min-w-0">
          {course.description && (
            <section aria-labelledby="about">
              <h2 id="about" className="text-2xl font-semibold">
                About this course
              </h2>
              <LessonBody source={course.description} className="prose-lesson mt-4 text-[1.02rem]" />
            </section>
          )}

          <section aria-labelledby="reviews" className="mt-12">
            <h2 id="reviews" className="text-2xl font-semibold">
              Reviews
            </h2>
            {reviews.count > 0 ? (
              <div className="mt-5 grid gap-6 sm:grid-cols-[12rem_1fr]">
                <div>
                  <p className="tabular font-heading text-5xl font-semibold">{reviews.average?.toFixed(1)}</p>
                  <Stars value={reviews.average ?? 0} size={18} className="mt-1" />
                  <p className="mt-1 text-sm text-muted-foreground">{plural(reviews.count, "review")}</p>
                </div>
                <ul className="grid gap-1.5" aria-label="Rating distribution">
                  {reviews.distribution.map((d) => (
                    <li key={d.stars} className="grid grid-cols-[4.5rem_1fr_2rem] items-center gap-3 text-sm">
                      <span className="text-muted-foreground">{plural(d.stars, "star")}</span>
                      <span className="h-2 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-amber" style={{ width: `${(d.count / reviews.count) * 100}%` }} />
                      </span>
                      <span className="tabular text-right">{d.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-3 text-muted-foreground">No one has reviewed this course yet. Enrolled students can leave the first review.</p>
            )}

            {enrollment && !isOwner && (
              <div className="mt-8">
                <ReviewForm courseId={course.id} initial={myReview ? { rating: myReview.rating, body: myReview.body } : null} />
              </div>
            )}

            {allReviews.length > 0 && (
              <ul className="mt-8 grid gap-6">
                {allReviews.map((r) => (
                  <li key={r.id} className="border-t border-border pt-5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold">{r.user.name}</span>
                      <Stars value={r.rating} />
                      <span className="text-sm text-muted-foreground">
                        {formatDate(r.createdAt)}
                        {r.updatedAt.getTime() - r.createdAt.getTime() > 60_000 ? ", edited" : ""}
                      </span>
                    </div>
                    <p className="mt-2 max-w-[68ch] whitespace-pre-line text-muted-foreground">{r.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="grid content-start gap-10">
          <section aria-labelledby="curriculum">
            <h2 id="curriculum" className="mb-4 text-2xl font-semibold">
              The path
            </h2>
            {lessons.length ? <PathRail sections={sections} /> : <p className="text-muted-foreground">No lessons yet.</p>}
          </section>
          <section aria-labelledby="instructor" className="rounded-xl border border-border bg-card p-5">
            <h2 id="instructor" className="text-lg font-semibold">
              Your instructor
            </h2>
            <p className="mt-3 font-semibold">{course.instructor.name}</p>
            {course.instructor.headline && <p className="text-sm text-muted-foreground">{course.instructor.headline}</p>}
            {course.instructor.bio && <p className="mt-3 text-sm whitespace-pre-line text-muted-foreground">{course.instructor.bio}</p>}
          </section>
        </aside>
      </div>
    </main>
  );
}
