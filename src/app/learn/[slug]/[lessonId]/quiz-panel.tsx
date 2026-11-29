"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { submitQuizAction } from "@/app/learn/actions";
import type { AttemptReview, StudentQuiz } from "@/lib/learning";
import { cn } from "@/lib/utils";

export function QuizPanel({
  lessonId,
  quiz,
  review,
  canSubmit,
}: {
  lessonId: string;
  quiz: StudentQuiz;
  review: AttemptReview | null;
  canSubmit: boolean;
}) {
  const [retrying, setRetrying] = useState(false);
  const attemptsLeft = review?.attemptsLeft ?? quiz.maxAttempts;
  const rules = `Pass mark ${quiz.passPercent}%. ${
    quiz.maxAttempts === null ? "Unlimited attempts." : `${quiz.maxAttempts} ${quiz.maxAttempts === 1 ? "attempt" : "attempts"} in total.`
  } Multiple-choice questions need every correct option and nothing else.`;

  if (quiz.questions.length === 0) {
    return <p className="rounded-lg border border-dashed border-border p-8 text-center text-muted-foreground">This quiz has no questions yet.</p>;
  }
  if (review && !retrying) {
    return (
      <AttemptResult
        review={review}
        passPercent={quiz.passPercent}
        onRetry={!review.passed && (attemptsLeft === null || attemptsLeft > 0) ? () => setRetrying(true) : undefined}
      />
    );
  }
  return (
    <div>
      <p className="mb-6 text-muted-foreground">{rules}</p>
      <QuizForm lessonId={lessonId} quiz={quiz} canSubmit={canSubmit} attemptsLeft={attemptsLeft} onDone={() => setRetrying(false)} />
    </div>
  );
}

function QuizForm({
  lessonId,
  quiz,
  canSubmit,
  attemptsLeft,
  onDone,
}: {
  lessonId: string;
  quiz: StudentQuiz;
  canSubmit: boolean;
  attemptsLeft: number | null;
  onDone: () => void;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [missing, setMissing] = useState<string[]>([]);
  const [pending, start] = useTransition();

  const choose = (qid: string, oid: string, multiple: boolean, checked: boolean) =>
    setAnswers((a) => {
      const current = a[qid] ?? [];
      const next = multiple ? (checked ? [...current, oid] : current.filter((x) => x !== oid)) : [oid];
      return { ...a, [qid]: next };
    });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const blank = quiz.questions.filter((q) => !(answers[q.id]?.length)).map((q) => q.id);
    setMissing(blank);
    if (blank.length) {
      document.getElementById(`q-${blank[0]}`)?.focus();
      return;
    }
    start(async () => {
      const res = await submitQuizAction(lessonId, answers);
      if (!res.ok) return void toast.error(res.message ?? "The quiz couldn't be submitted.");
      if (res.certificateCode) {
        toast.success(`Passed with ${res.percent}%. Course complete, and your certificate is ready.`, {
          action: { label: "View", onClick: () => router.push(`/certificates/${res.certificateCode}`) },
        });
      } else if (res.passed) toast.success(`Passed with ${res.percent}%.`);
      else toast.message(`You scored ${res.percent}%. That's below the pass mark.`);
      onDone();
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-6">
      {quiz.questions.map((q, i) => {
        const multiple = q.kind === "MULTIPLE";
        const isMissing = missing.includes(q.id);
        return (
          <fieldset
            key={q.id}
            id={`q-${q.id}`}
            tabIndex={-1}
            className={cn("rounded-xl border bg-card p-5", isMissing ? "border-coral/60" : "border-border")}
            aria-describedby={isMissing ? `q-${q.id}-err` : undefined}
          >
            <legend className="sr-only">
              Question {i + 1} of {quiz.questions.length}
            </legend>
            <p className="text-sm text-muted-foreground">
              Question {i + 1} of {quiz.questions.length}, {multiple ? "choose all that apply" : "choose one"}
            </p>
            <p className="mt-1 text-lg font-semibold whitespace-pre-line">{q.prompt}</p>
            <div className="mt-4 grid gap-2">
              {q.options.map((o) => {
                const checked = answers[q.id]?.includes(o.id) ?? false;
                return (
                  <label
                    key={o.id}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
                      checked ? "border-rose/60 bg-rose/10" : "border-border hover:bg-secondary/60",
                    )}
                  >
                    <input
                      type={multiple ? "checkbox" : "radio"}
                      name={q.id}
                      value={o.id}
                      checked={checked}
                      onChange={(e) => choose(q.id, o.id, multiple, e.target.checked)}
                      className="mt-1 size-4 accent-[var(--rose)]"
                    />
                    <span>{o.text}</span>
                  </label>
                );
              })}
            </div>
            {isMissing && (
              <p id={`q-${q.id}-err`} className="mt-2 text-sm text-coral">
                Answer this question before submitting.
              </p>
            )}
          </fieldset>
        );
      })}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" className="h-11 px-6 text-base" disabled={!canSubmit || pending}>
          {pending ? "Marking" : "Submit answers"}
        </Button>
        <span className="text-sm text-muted-foreground">
          {canSubmit
            ? attemptsLeft === null
              ? "Answers are marked on the server when you submit."
              : `${attemptsLeft} ${attemptsLeft === 1 ? "attempt" : "attempts"} left. Answers are marked on the server when you submit.`
            : "Students submit here; previews can't."}
        </span>
      </div>
    </form>
  );
}

function AttemptResult({ review, passPercent, onRetry }: { review: AttemptReview; passPercent: number; onRetry?: () => void }) {
  return (
    <div className="grid gap-6">
      <div className={cn("rounded-xl border p-5", review.passed ? "border-sage/40 bg-sage/10" : "border-coral/40 bg-coral/10")} role="status">
        <p className="font-heading text-2xl font-semibold">
          {review.passed ? "Passed" : "Not passed yet"} with <span className="tabular">{review.percent}%</span>
        </p>
        <p className="mt-1 text-muted-foreground">
          {review.correct} of {review.total} correct on attempt {review.attemptNo}. The pass mark is {passPercent}%.
          {review.attemptsLeft !== null && !review.passed && ` ${review.attemptsLeft} ${review.attemptsLeft === 1 ? "attempt" : "attempts"} left.`}
        </p>
        {!review.revealed && (
          <p className="mt-2 text-sm text-muted-foreground">Correct answers are shown once you pass or run out of attempts.</p>
        )}
        {onRetry && (
          <Button className="mt-4" size="lg" onClick={onRetry}>
            Try again
          </Button>
        )}
        {!review.passed && !onRetry && (
          <p className="mt-3 text-sm">
            You&apos;ve used every attempt. This quiz is required for the certificate; ask the instructor if you need another try.{" "}
            <Link href="/learning" className="text-rose hover:underline">
              Back to my learning
            </Link>
          </p>
        )}
      </div>
      <ol className="grid gap-4">
        {review.questions.map((q, i) => (
          <li key={q.id} className="rounded-xl border border-border bg-card p-5">
            <p className="flex items-center gap-2 text-sm">
              {q.isCorrect ? (
                <span className="flex items-center gap-1 text-sage">
                  <Check className="size-4" aria-hidden="true" /> Correct
                </span>
              ) : (
                <span className="flex items-center gap-1 text-coral">
                  <X className="size-4" aria-hidden="true" /> Incorrect
                </span>
              )}
              <span className="text-muted-foreground">Question {i + 1}</span>
            </p>
            <p className="mt-1 font-semibold whitespace-pre-line">{q.prompt}</p>
            <ul className="mt-3 grid gap-1.5">
              {q.options.map((o) => {
                const chosen = q.chosen.includes(o.id);
                return (
                  <li
                    key={o.id}
                    className={cn(
                      "flex items-start gap-2 rounded-md px-3 py-2 text-[0.95rem]",
                      o.isCorrect ? "bg-sage/10 text-foreground" : chosen ? "bg-secondary" : "text-muted-foreground",
                    )}
                  >
                    <span className="w-24 shrink-0 text-xs leading-6 text-muted-foreground">
                      {chosen ? "Your answer" : ""}
                      {o.isCorrect ? (chosen ? ", correct" : "Correct answer") : ""}
                    </span>
                    <span>{o.text}</span>
                  </li>
                );
              })}
            </ul>
            {q.explanation && <p className="mt-3 border-l-2 border-lavender/60 pl-3 text-sm text-muted-foreground">{q.explanation}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
