import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { studentAnalytics } from "@/lib/analytics";
import { CourseCover } from "@/components/path-rail";
import { TimeBars } from "@/components/charts/bar-chart";
import { SERIES_COLORS } from "@/components/charts/colors";
import { Button } from "@/components/ui/button";
import { formatDate, formatDuration, plural } from "@/lib/format";

export const metadata: Metadata = { title: "My learning" };

export default async function LearningPage() {
  const user = await requireUser("/learning");
  const data = await studentAnalytics(user.id);
  const inProgress = data.courses.filter((c) => !c.completedAt);
  const done = data.courses.filter((c) => c.completedAt);
  const fortnight = data.days.reduce((s, d) => s + d.minutes, 0);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-semibold">My learning</h1>
      {data.courses.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-border p-10 text-center">
          <p className="font-heading text-xl font-semibold">You haven&apos;t enrolled in a course yet</p>
          <p className="mt-2 text-muted-foreground">Find one in the catalog. Enrolling is free, and your progress is saved as you go.</p>
          <Button asChild className="mt-5" size="lg">
            <Link href="/courses">Browse the catalog</Link>
          </Button>
        </div>
      ) : (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Courses", String(data.courses.length)],
              ["Certificates", String(data.certificates)],
              ["Total study time", formatDuration(data.totalSeconds)],
              ["Last 14 days", formatDuration(fortnight * 60)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-border bg-card px-4 py-3">
                <dt className="text-sm text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 font-heading text-2xl font-semibold tabular">{v}</dd>
              </div>
            ))}
          </dl>

          <section className="mt-6 rounded-xl border border-border bg-card p-5" aria-labelledby="activity">
            <h2 id="activity" className="text-lg font-semibold">
              Study time, last 14 days
            </h2>
            <p className="text-sm text-muted-foreground">Minutes per day (UTC), timed by the server while a video plays or a reading is on screen.</p>
            <div className="mt-4">
              <TimeBars
                data={data.days}
                series={[{ key: "minutes", label: "Minutes", color: SERIES_COLORS.blue }]}
                caption="Minutes of study per day for the last 14 days"
                emptyText="No study time in the last two weeks. Open a lesson to start the clock."
                unit=" min"
                height={180}
              />
            </div>
          </section>

          <CourseList title="In progress" courses={inProgress} empty="Nothing in progress. Every course you enrolled in is complete." />
          {done.length > 0 && <CourseList title="Completed" courses={done} />}
        </>
      )}
    </main>
  );
}

type Row = Awaited<ReturnType<typeof studentAnalytics>>["courses"][number];

function CourseList({ title, courses, empty }: { title: string; courses: Row[]; empty?: string }) {
  return (
    <section className="mt-10" aria-label={title}>
      <h2 className="text-2xl font-semibold">{title}</h2>
      {courses.length === 0 ? (
        <p className="mt-3 text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-4 grid gap-4">
          {courses.map((c) => (
            <li key={c.enrollmentId} className="grid overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-[14rem_1fr]">
              <CourseCover hue={c.course.coverHue} kinds={c.course.lessons.map((l) => l.type)} className="h-full max-h-40 sm:max-h-none" />
              <div className="grid gap-3 p-5">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="mr-auto min-w-0">
                    <h3 className="text-lg font-semibold">
                      <Link href={`/courses/${c.course.slug}`} className="hover:underline">
                        {c.course.title}
                      </Link>
                    </h3>
                    <p className="text-sm text-muted-foreground">{c.course.instructor.name}</p>
                  </div>
                  {c.certificate ? (
                    <Button asChild variant="secondary">
                      <Link href={`/certificates/${c.certificate.code}`}>View certificate</Link>
                    </Button>
                  ) : (
                    <Button asChild>
                      <Link href={`/learn/${c.course.slug}`}>{c.lastActiveAt ? "Continue" : "Start"}</Link>
                    </Button>
                  )}
                </div>
                <div>
                  <div className="flex justify-between text-sm">
                    <span>
                      {c.completedRequired} of {plural(c.requiredCount, "required lesson")}
                    </span>
                    <span className="tabular">{c.percent}%</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`Progress in ${c.course.title}`} aria-valuenow={c.percent} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full rounded-full bg-sage" style={{ width: `${c.percent}%` }} />
                  </div>
                </div>
                <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  <div>
                    <dt className="inline text-muted-foreground">Time spent: </dt>
                    <dd className="inline tabular">{formatDuration(c.seconds)}</dd>
                  </div>
                  <div>
                    <dt className="inline text-muted-foreground">{c.completedAt ? "Completed: " : "Last active: "}</dt>
                    <dd className="inline">{c.completedAt ? formatDate(c.completedAt) : c.lastActiveAt ? formatDate(c.lastActiveAt) : "Not started"}</dd>
                  </div>
                  {c.quizBest.map((q) => (
                    <div key={q.title}>
                      <dt className="inline text-muted-foreground">{q.title}: </dt>
                      <dd className="inline tabular">{q.best === null ? "Not attempted" : `best ${q.best}%${q.passed ? ", passed" : ""}`}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
