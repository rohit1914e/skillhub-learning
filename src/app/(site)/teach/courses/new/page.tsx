import type { Metadata } from "next";
import { requireInstructor } from "@/lib/auth";
import { CourseForm } from "../../course-form";
import { createCourseAction } from "../../actions";

export const metadata: Metadata = { title: "New course" };

export default async function NewCoursePage() {
  await requireInstructor("/teach/courses/new");
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-semibold">New course</h1>
      <p className="mt-2 text-muted-foreground">Start with the basics. You&apos;ll add sections and lessons next, and the course stays a draft until you publish it.</p>
      <div className="mt-8 rounded-xl border border-border bg-card p-6">
        <CourseForm action={createCourseAction} kinds={[]} submitLabel="Create course" />
      </div>
    </main>
  );
}
