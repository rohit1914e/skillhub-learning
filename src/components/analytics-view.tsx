import { TimeBars } from "@/components/charts/bar-chart";
import { SERIES_COLORS } from "@/components/charts/colors";
import { MeterList } from "@/components/charts/meter-list";
import { Stars } from "@/components/stars";
import { LessonGlyph } from "@/components/path-rail";
import type { instructorAnalytics } from "@/lib/analytics";
import { formatDate, plural } from "@/lib/format";

type Data = Awaited<ReturnType<typeof instructorAnalytics>>;

function Panel({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-border bg-card p-5 ${className ?? ""}`} aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Instructor analytics, all computed from the database on each request. */
export function AnalyticsView({ data, single }: { data: Data; single: boolean }) {
  const { funnel, weekly, quizzes, reviews, lessons } = data;
  const pct = (n: number) => (funnel.enrolled ? `${Math.round((n / funnel.enrolled) * 100)}%` : "0%");
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-2">
        {[
          ["Students", funnel.enrolled.toString()],
          ["Completed", `${funnel.completed} (${pct(funnel.completed)})`],
          ["Study time", `${data.studyHours} h`],
          ["Average rating", reviews.average === null ? "No reviews" : `${reviews.average.toFixed(1)} of 5`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-border bg-card px-4 py-3">
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd className="mt-0.5 font-heading text-2xl font-semibold tabular">{v}</dd>
          </div>
        ))}
      </dl>

      <Panel title="Enrolments and completions by week" className="lg:col-span-2">
        <TimeBars
          data={weekly}
          series={[
            { key: "enrollments", label: "Enrolments", color: SERIES_COLORS.blue },
            { key: "completions", label: "Completions", color: SERIES_COLORS.green },
          ]}
          caption="Enrolments and course completions per week, last 12 weeks"
          emptyText="No enrolments in the last 12 weeks. They appear here as students join."
        />
      </Panel>

      <Panel title="Completion funnel">
        <MeterList
          label="Students at each stage"
          max={funnel.enrolled}
          rows={[
            { key: "enrolled", label: "Enrolled", value: funnel.enrolled, note: "100%" },
            { key: "started", label: "Started a lesson or quiz", value: funnel.started, note: pct(funnel.started) },
            { key: "halfway", label: "Halfway through", value: funnel.halfway, note: pct(funnel.halfway) },
            { key: "completed", label: "Completed, certificate issued", value: funnel.completed, note: pct(funnel.completed) },
          ]}
        />
      </Panel>

      <Panel title="Quiz pass rates">
        {quizzes.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[26rem] text-sm">
              <caption className="sr-only">Students who passed each quiz, of those who attempted it</caption>
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-1.5 font-medium">Quiz</th>
                  <th className="py-1.5 pl-4 text-right font-medium">Tried</th>
                  <th className="py-1.5 pl-4 text-right font-medium">Passed</th>
                  <th className="py-1.5 pl-4 text-right font-medium">First try</th>
                  <th className="py-1.5 pl-4 text-right font-medium">Attempts</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {quizzes.map((q) => (
                  <tr key={q.lessonId} className="border-t border-border/60">
                    <td className="py-2 pr-2">
                      <span className="flex items-center gap-2">
                        <LessonGlyph kind="QUIZ" size={14} /> {q.title}
                      </span>
                      <span className="text-xs text-muted-foreground">Pass mark {q.passPercent}%</span>
                    </td>
                    <td className="py-2 pl-4 text-right whitespace-nowrap">{q.students}</td>
                    <td className="py-2 pl-4 text-right whitespace-nowrap">{q.passRate === null ? "None yet" : `${q.passed} (${q.passRate}%)`}</td>
                    <td className="py-2 pl-4 text-right whitespace-nowrap">{q.avgFirstScore === null ? "None yet" : `${q.avgFirstScore}% avg`}</td>
                    <td className="py-2 pl-4 text-right whitespace-nowrap">{q.attempts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No quizzes yet. Pass rates appear here once a course has a quiz.</p>
        )}
      </Panel>

      {single && (
        <Panel title="Where students stop" className="lg:col-span-2">
          {lessons.length ? (
            <MeterList
              label="Students who completed each lesson, in course order"
              max={funnel.enrolled}
              color={SERIES_COLORS.blue}
              rows={lessons.map((l, i) => ({
                key: l.id,
                label: (
                  <span className="flex items-center gap-2">
                    <LessonGlyph kind={l.type} optional={!l.required} size={14} />
                    <span>
                      {i + 1}. {l.title}
                    </span>
                  </span>
                ),
                value: l.completions,
                note: funnel.enrolled ? `${Math.round((l.completions / funnel.enrolled) * 100)}%` : undefined,
              }))}
            />
          ) : (
            <p className="text-sm text-muted-foreground">No lessons yet.</p>
          )}
        </Panel>
      )}

      <Panel title="Reviews" className="lg:col-span-2">
        {reviews.count ? (
          <div className="grid gap-6 md:grid-cols-[14rem_1fr]">
            <div>
              <p className="font-heading text-4xl font-semibold tabular">{reviews.average?.toFixed(1)}</p>
              <Stars value={reviews.average ?? 0} size={16} />
              <p className="mt-1 text-sm text-muted-foreground">{plural(reviews.count, "review")}</p>
              <div className="mt-4">
                <MeterList
                  label="Reviews by star rating"
                  color="#d9a441"
                  max={reviews.count}
                  rows={reviews.distribution.map((d) => ({ key: String(d.stars), label: plural(d.stars, "star"), value: d.count }))}
                />
              </div>
            </div>
            <ul className="grid content-start gap-4">
              {reviews.recent.map((r) => (
                <li key={r.id} className="border-b border-border pb-4 last:border-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="font-semibold">{r.author}</span>
                    <Stars value={r.rating} />
                    <span className="text-muted-foreground">
                      {formatDate(r.createdAt)}
                      {single ? "" : `, ${r.courseTitle}`}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-3 text-muted-foreground">{r.body}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No reviews yet. Enrolled students can review from the course page.</p>
        )}
      </Panel>
    </div>
  );
}
