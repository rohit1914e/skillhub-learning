import type { Metadata } from "next";
import Link from "next/link";
import { requireOwnCourse } from "@/lib/auth";
import { instructorAnalytics } from "@/lib/analytics";
import { AnalyticsView } from "@/components/analytics-view";

export const metadata: Metadata = { title: "Course analytics" };

export default async function CourseAnalyticsPage({ params }: PageProps<"/teach/courses/[id]/analytics">) {
  const { id } = await params;
  const { user, course } = await requireOwnCourse(id);
  const data = await instructorAnalytics(user.id, course.id);
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <p className="text-sm text-muted-foreground">
        <Link href="/teach" className="hover:underline">
          Teach
        </Link>{" "}
        /{" "}
        <Link href={`/teach/courses/${course.id}`} className="hover:underline">
          {course.title}
        </Link>
      </p>
      <h1 className="mt-2 text-4xl font-semibold">Analytics</h1>
      <p className="mt-1 text-muted-foreground">{course.title}. Every figure is computed from enrolments, progress, quiz attempts and reviews when the page loads.</p>
      <div className="mt-8">
        <AnalyticsView data={data} single />
      </div>
    </main>
  );
}
