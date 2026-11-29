"use client";

import { useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { deleteCourseAction, setPublishedAction } from "../../actions";

export function PublishPanel({ courseId, published, problems, slug, canDelete }: { courseId: string; published: boolean; problems: string[]; slug: string; canDelete: boolean }) {
  const [pending, start] = useTransition();
  const toggle = () =>
    start(async () => {
      const res = await setPublishedAction(courseId, !published);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">{published ? "Published" : "Draft"}</h2>
      {published ? (
        <p className="mt-1 text-sm text-muted-foreground">
          Listed in the catalog at{" "}
          <Link href={`/courses/${slug}`} className="text-rose hover:underline">
            /courses/{slug}
          </Link>
          . Unpublishing hides it from the catalog; enrolled students keep access.
        </p>
      ) : problems.length ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Before you can publish:</p>
          <ul className="mt-2 grid list-disc gap-1 pl-5 text-sm" aria-label="What's missing">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">Everything is in place. Publishing adds the course to the catalog.</p>
      )}
      <Button className="mt-4 w-full" size="lg" variant={published ? "outline" : "default"} disabled={pending || (!published && problems.length > 0)} onClick={toggle}>
        {pending ? "Saving" : published ? "Unpublish" : "Publish course"}
      </Button>
      {canDelete && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" className="mt-2 w-full text-coral hover:text-coral">
              Delete course
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogTitle>Delete this course?</AlertDialogTitle>
            <AlertDialogDescription>Its sections, lessons, quizzes and uploaded videos are deleted permanently.</AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction
                onClick={() =>
                  start(async () => {
                    const res = await deleteCourseAction(courseId);
                    if (res && !res.ok) toast.error(res.message);
                  })
                }
              >
                Delete course
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
