import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { catalog } from "@/lib/catalog";
import { CourseCard } from "@/components/course-card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CATEGORIES, LEVELS, LEVEL_LABEL } from "@/lib/validation";
import { plural } from "@/lib/format";

export const metadata: Metadata = {
  title: "Course catalog",
  description: "Browse published SkillHub courses by topic and level. Every course mixes video, reading and quizzes, and ends in a verifiable certificate.",
};

const SORTS = { newest: "Newest", popular: "Most students", rating: "Highest rated" } as const;

export default async function CatalogPage({ searchParams }: PageProps<"/courses">) {
  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 80) : "");
  const q = str(sp.q).trim();
  const category = (CATEGORIES as readonly string[]).includes(str(sp.category)) ? str(sp.category) : "";
  const level = (LEVELS as readonly string[]).includes(str(sp.level)) ? str(sp.level) : "";
  const sort = str(sp.sort) in SORTS ? str(sp.sort) : "newest";
  const courses = await catalog({ q, category, level, sort });
  const filtered = Boolean(q || category || level);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-semibold">Course catalog</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">Published courses from SkillHub instructors. Enrolling is free.</p>

      <form className="mt-8 grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_auto_auto_auto_auto]" role="search">
        <label className="relative">
          <span className="sr-only">Search courses</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input name="q" defaultValue={q} placeholder="Search by title or instructor" className="h-10 pl-9" />
        </label>
        <label>
          <span className="sr-only">Category</span>
          <select name="category" defaultValue={category} className="h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm">
            <option value="">All topics</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Level</span>
          <select name="level" defaultValue={level} className="h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm">
            <option value="">Any level</option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Sort by</span>
          <select name="sort" defaultValue={sort} className="h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm">
            {Object.entries(SORTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" className="h-10 px-4">
          Show courses
        </Button>
      </form>

      <div className="mt-6 flex items-center justify-between text-sm text-muted-foreground" aria-live="polite">
        <p>{plural(courses.length, "course")}</p>
        {filtered && (
          <Link href="/courses" className="text-rose hover:underline">
            Clear filters
          </Link>
        )}
      </div>

      {courses.length ? (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <CourseCard key={c.id} course={c} />
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-dashed border-border p-10 text-center">
          <p className="font-heading text-xl font-semibold">{filtered ? "No courses match those filters" : "No courses are published yet"}</p>
          <p className="mt-2 text-muted-foreground">
            {filtered ? "Try a broader search or another topic." : "Instructors publish courses from their Teach dashboard."}
          </p>
        </div>
      )}
    </main>
  );
}
