import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireInstructor } from "@/lib/auth";
import { instructorAnalytics } from "@/lib/analytics";
import { AnalyticsView } from "@/components/analytics-view";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";

export const metadata: Metadata = { title: "Instructor dashboard" };

export default async function TeachPage() {
  const user = await requireInstructor("/teach");
  const data = await instructorAnalytics(user.id);
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold">Instructor dashboard</h1>
          <p className="mt-1 text-muted-foreground">Across all {plural(data.perCourse.length, "course")} you teach.</p>
        </div>
        <Button asChild size="lg">
          <Link href="/teach/courses/new">
            <Plus aria-hidden="true" /> New course
          </Link>
        </Button>
      </div>

      <section aria-labelledby="courses-heading" className="mt-8">
        <h2 id="courses-heading" className="sr-only">
          Your courses
        </h2>
        {data.perCourse.length ? (
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Course</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Students</th>
                  <th className="px-4 py-2.5 text-right font-medium">New this week</th>
                  <th className="px-4 py-2.5 text-right font-medium">Completed</th>
                  <th className="px-4 py-2.5">
                    <span className="sr-only">Links</span>
                  </th>
                </tr>
              </thead>
              <tbody className="tabular">
                {data.perCourse.map((c) => (
                  <tr key={c.id} className="border-t border-border/60">
                    <td className="px-4 py-2.5">
                      <Link href={`/teach/courses/${c.id}`} className="font-medium hover:underline">
                        {c.title}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={c.status === "PUBLISHED" ? "text-sage" : "text-amber"}>{c.status === "PUBLISHED" ? "Published" : "Draft"}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right">{c.enrolled}</td>
                    <td className="px-4 py-2.5 text-right">{c.newThisWeek}</td>
                    <td className="px-4 py-2.5 text-right">{c.completed}</td>
                    <td className="px-4 py-2.5 text-right">
                      <Link href={`/teach/courses/${c.id}/analytics`} className="text-rose hover:underline">
                        Analytics<span className="sr-only"> for {c.title}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border p-10 text-center">
            <p className="font-heading text-xl font-semibold">You haven&apos;t created a course yet</p>
            <p className="mt-2 text-muted-foreground">Create one, add a few lessons, and publish it when it&apos;s ready.</p>
            <Button asChild className="mt-5" size="lg">
              <Link href="/teach/courses/new">Create your first course</Link>
            </Button>
          </div>
        )}
      </section>

      {data.perCourse.length > 0 && (
        <div className="mt-8">
          <AnalyticsView data={data} single={false} />
        </div>
      )}
    </main>
  );
}
