import Link from "next/link";
import { catalog } from "@/lib/catalog";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { CourseCard } from "@/components/course-card";
import { LessonGlyph, PathFigure } from "@/components/path-rail";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";

export default async function Home() {
  const [user, featured, certificates] = await Promise.all([getCurrentUser(), catalog({ sort: "popular", take: 3 }), db.certificate.count()]);
  return (
    <main>
      <section className="ruled border-b border-border">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-24">
          <div>
            <h1 className="max-w-xl text-5xl leading-[1.05] font-semibold sm:text-6xl">Courses you actually finish.</h1>
            <p className="mt-6 max-w-lg text-lg text-muted-foreground">
              Every SkillHub course is a path of short videos, readings and quizzes. Your place is saved to the second, quizzes are marked
              the moment you submit, and the last stop is a certificate anyone can verify.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-11 px-6 text-base">
                <Link href="/courses">Browse the catalog</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-6 text-base">
                <Link href={user ? "/teach" : "/register?next=%2Fteach"}>Teach a course</Link>
              </Button>
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-card/80 p-6 sm:p-8">
            <PathFigure className="h-32 w-full" />
            <ul className="mt-6 grid gap-3 text-[0.98rem]">
              <li className="flex items-start gap-3">
                <LessonGlyph kind="VIDEO" state="done" className="mt-1" />
                <span>
                  <span className="font-semibold">Video lessons</span> stream only to enrolled students and resume where you stopped.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <LessonGlyph kind="TEXT" state="done" className="mt-1" />
                <span>
                  <span className="font-semibold">Readings</span> for the parts that are better on the page, with your own notes alongside.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <LessonGlyph kind="QUIZ" state="current" className="mt-1" />
                <span>
                  <span className="font-semibold">Quizzes</span> scored on the server, with a pass mark and a fair number of attempts.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6" aria-labelledby="popular">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="popular" className="text-3xl font-semibold">
              Popular right now
            </h2>
            <p className="mt-1 text-muted-foreground">
              {certificates > 0 ? `${plural(certificates, "certificate")} earned on SkillHub so far.` : "Be the first to earn a certificate."}
            </p>
          </div>
          <Link href="/courses" className="text-rose hover:underline">
            See every course
          </Link>
        </div>
        {featured.length ? (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
        ) : (
          <p className="mt-6 rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
            No courses are published yet. Instructors publish from their Teach dashboard.
          </p>
        )}
      </section>

      <section className="border-t border-border" aria-labelledby="teach">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-[1fr_1.2fr]">
          <h2 id="teach" className="text-3xl font-semibold">
            Built for the people who teach, too
          </h2>
          <div className="grid gap-5 text-muted-foreground sm:grid-cols-2">
            <p>
              <span className="block font-semibold text-foreground">Build in sections</span>
              Add video, reading and quiz lessons, put them in order, and publish when the course is ready. Unpublish any time.
            </p>
            <p>
              <span className="block font-semibold text-foreground">See where students stop</span>
              Enrolments by week, a completion funnel, lesson by lesson drop-off and quiz pass rates, all from real activity.
            </p>
            <p>
              <span className="block font-semibold text-foreground">Upload once</span>
              Videos go straight from your browser to object storage, and students stream them through short-lived links.
            </p>
            <p>
              <span className="block font-semibold text-foreground">Hear from students</span>
              Enrolled students rate and review the course once each, and you see the summary on your dashboard.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
