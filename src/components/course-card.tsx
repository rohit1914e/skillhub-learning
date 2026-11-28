import Link from "next/link";
import { CourseCover } from "@/components/path-rail";
import { Stars } from "@/components/stars";
import type { CatalogCourse } from "@/lib/catalog";
import { formatDuration, plural } from "@/lib/format";
import { LEVEL_LABEL } from "@/lib/validation";

export function CourseCard({ course }: { course: CatalogCourse }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-lavender/40">
      <CourseCover hue={course.coverHue} kinds={course.kinds} className="aspect-[32/15]" />
      <div className="flex flex-1 flex-col p-4">
        <p className="text-sm text-muted-foreground">
          {course.category}, {LEVEL_LABEL[course.level].toLowerCase()}
        </p>
        <h3 className="mt-1 text-lg font-semibold">
          <Link href={`/courses/${course.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {course.title}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{course.subtitle}</p>
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-sm text-muted-foreground">
          <span>{course.instructor}</span>
          {course.rating ? (
            <span className="flex items-center gap-1.5">
              <Stars value={course.rating.average} />
              <span className="tabular text-foreground">{course.rating.average.toFixed(1)}</span>
              <span className="tabular">({course.rating.count})</span>
            </span>
          ) : (
            <span>No reviews yet</span>
          )}
        </div>
        <p className="mt-1 text-sm text-muted-foreground tabular">
          {plural(course.lessonCount, "lesson")}
          {course.videoSeconds > 0 ? `, ${formatDuration(course.videoSeconds)} of video` : ""}, {plural(course.students, "student")}
        </p>
      </div>
    </article>
  );
}
