"use client";

import { useActionState, useState, useTransition } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { deleteReviewAction, enrollAction, saveReviewAction } from "./actions";
import { cn } from "@/lib/utils";

export function EnrollButton({ courseId, slug }: { courseId: string; slug: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="lg"
      className="h-11 px-6 text-base"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await enrollAction(courseId, slug);
          if (res?.message) toast.error(res.message);
        })
      }
    >
      {pending ? "Enrolling" : "Enrol for free"}
    </Button>
  );
}

const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

export function ReviewForm({ courseId, initial }: { courseId: string; initial: { rating: number; body: string } | null }) {
  const [state, action] = useActionState(saveReviewAction.bind(null, courseId), undefined);
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [deleting, startDelete] = useTransition();
  return (
    <form action={action} className="grid gap-4 rounded-xl border border-border bg-card p-5" noValidate>
      <h3 className="text-lg font-semibold">{initial ? "Your review" : "Review this course"}</h3>
      <FormMessage state={state} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Rating</legend>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded-md p-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" aria-label={`${n} star${n > 1 ? "s" : ""}, ${LABELS[n]}`} />
              <Star className={cn("size-7 text-amber transition-transform", n <= rating ? "fill-current" : "opacity-40")} aria-hidden="true" />
            </label>
          ))}
          <span className="ml-2 text-sm text-muted-foreground">{LABELS[rating] || "Choose a rating"}</span>
        </div>
        {state?.errors?.rating && (
          <p className="mt-1 text-sm text-coral" role="alert">
            {state.errors.rating}
          </p>
        )}
      </fieldset>
      <Field label="What did you think?" name="body" error={state?.errors?.body}>
        <Textarea name="body" rows={4} defaultValue={state?.values?.body ?? initial?.body ?? ""} maxLength={2000} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Saving">{initial ? "Update review" : "Post review"}</SubmitButton>
        {initial && (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            disabled={deleting}
            onClick={() =>
              startDelete(async () => {
                await deleteReviewAction(courseId);
                setRating(0);
                toast.success("Review deleted.");
              })
            }
          >
            Delete review
          </Button>
        )}
      </div>
    </form>
  );
}
