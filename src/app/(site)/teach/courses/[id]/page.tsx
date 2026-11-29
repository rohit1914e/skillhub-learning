import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, Eye } from "lucide-react";
import { db } from "@/lib/db";
import { requireOwnCourse } from "@/lib/auth";
import { publishProblems } from "@/lib/teaching";
import { Button } from "@/components/ui/button";
import { CourseForm } from "../../course-form";
import { updateCourseAction } from "../../actions";
import { CurriculumEditor } from "./curriculum-editor";
import { PublishPanel } from "./publish-panel";
import { plural } from "@/lib/format";

export const metadata: Metadata = { title: "Edit course" };

export default async function CourseBuilderPage({ params }: PageProps<"/teach/courses/[id]">) {
  const { id } = await params;
  const { course } = await requireOwnCourse(id);
  const [sections, problems, enrolled] = await Promise.all([
    db.section.findMany({
      where: { courseId: course.id },
      orderBy: { position: "asc" },
      include: {
        lessons: {
          orderBy: { position: "asc" },
          select: { id: true, title: true, type: true, isRequired: true, video: { select: { status: true, durationSeconds: true } }, _count: { select: { questions: true } } },
        },
      },
    }),
    publishProblems(course.id),
    db.enrollment.count({ where: { courseId: course.id } }),
  ]);
  const kinds = sections.flatMap((s) => s.lessons.map((l) => l.type));
  const firstLesson = sections.flatMap((s) => s.lessons)[0];

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <p className="text-sm text-muted-foreground">
        <Link href="/teach" className="hover:underline">
          Teach
        </Link>{" "}
        / {course.title}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl font-semibold sm:text-4xl">{course.title}</h1>
        <Button asChild variant="outline">
          <Link href={`/teach/courses/${course.id}/analytics`}>
            <BarChart3 aria-hidden="true" /> Analytics
          </Link>
        </Button>
        {firstLesson && (
          <Button asChild variant="outline">
            <Link href={`/learn/${course.slug}/${firstLesson.id}`}>
              <Eye aria-hidden="true" /> Preview
            </Link>
          </Button>
        )}
      </div>
      <p className="mt-1 text-muted-foreground">
        {course.status === "PUBLISHED" ? "Published" : "Draft"}, {plural(enrolled, "student")} enrolled
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="curriculum-heading" className="min-w-0">
          <h2 id="curriculum-heading" className="text-2xl font-semibold">
            Curriculum
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Students follow lessons in this order. Use the arrows to reorder; a lesson at the edge of a section moves into the next one.</p>
          <div className="mt-5">
            <CurriculumEditor
              courseId={course.id}
              sections={sections.map((s) => ({
                id: s.id,
                title: s.title,
                lessons: s.lessons.map((l) => ({
                  id: l.id,
                  title: l.title,
                  type: l.type,
                  required: l.type === "QUIZ" || l.isRequired,
                  status:
                    l.type === "VIDEO"
                      ? l.video?.status === "READY"
                        ? `${Math.max(1, Math.round(l.video.durationSeconds / 60))} min video`
                        : "No video yet"
                      : l.type === "QUIZ"
                        ? plural(l._count.questions, "question")
                        : "Reading",
                })),
              }))}
            />
          </div>
        </section>
        <aside className="grid content-start gap-6">
          <PublishPanel courseId={course.id} published={course.status === "PUBLISHED"} problems={problems} slug={course.slug} canDelete={enrolled === 0} />
        </aside>
      </div>

      <section aria-labelledby="details-heading" className="mt-12 max-w-3xl">
        <h2 id="details-heading" className="text-2xl font-semibold">
          Course details
        </h2>
        <div className="mt-4 rounded-xl border border-border bg-card p-6">
          <CourseForm
            action={updateCourseAction.bind(null, course.id)}
            initial={{ title: course.title, subtitle: course.subtitle, description: course.description, category: course.category, level: course.level, coverHue: course.coverHue }}
            kinds={kinds}
            submitLabel="Save details"
          />
        </div>
      </section>
    </main>
  );
}
