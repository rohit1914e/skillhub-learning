"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { updateLessonAction, updateQuizSettingsAction } from "../../../../actions";

export function LessonSettingsForm({
  courseId,
  lessonId,
  type,
  initial,
}: {
  courseId: string;
  lessonId: string;
  type: "VIDEO" | "TEXT" | "QUIZ";
  initial: { title: string; body: string; isRequired: boolean };
}) {
  const [state, action] = useActionState(updateLessonAction.bind(null, courseId, lessonId), undefined);
  return (
    <form action={action} className="mt-4 grid gap-5" noValidate>
      <FormMessage state={state} />
      <Field label="Lesson title" name="title" error={state?.errors?.title}>
        <Input name="title" defaultValue={state?.values?.title ?? initial.title} maxLength={120} className="h-10" />
      </Field>
      <Field
        label={type === "TEXT" ? "Reading text" : type === "QUIZ" ? "Instructions (optional)" : "Notes under the video (optional)"}
        name="body"
        error={state?.errors?.body}
        hint="Supports ## headings, - lists, 1. numbered lists, **bold**, *italic*, `code`, ``` code blocks and [links](https://example.com)."
      >
        <Textarea name="body" rows={type === "TEXT" ? 16 : 5} defaultValue={state?.values?.body ?? initial.body} maxLength={40000} className="font-mono text-sm" />
      </Field>
      {type === "QUIZ" ? (
        <p className="text-sm text-muted-foreground">Quizzes are always required: students must pass them to earn the certificate.</p>
      ) : (
        <label className="flex items-start gap-3">
          <input type="checkbox" name="isRequired" defaultChecked={initial.isRequired} className="mt-1 size-4 accent-[var(--rose)]" />
          <span>
            <span className="block font-medium">Required for completion</span>
            <span className="block text-sm text-muted-foreground">Optional lessons stay on the path but don&apos;t count towards progress or the certificate.</span>
          </span>
        </label>
      )}
      <SubmitButton pendingLabel="Saving" className="justify-self-start">
        Save lesson
      </SubmitButton>
    </form>
  );
}

export function QuizSettingsForm({ courseId, lessonId, initial }: { courseId: string; lessonId: string; initial: { passPercent: string; maxAttempts: string } }) {
  const [state, action] = useActionState(updateQuizSettingsAction.bind(null, courseId, lessonId), undefined);
  const v = { ...initial, ...state?.values };
  return (
    <form action={action} className="mt-4 grid gap-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end" noValidate>
      <div className="sm:col-span-3">
        <FormMessage state={state} />
      </div>
      <Field label="Pass mark (%)" name="passPercent" error={state?.errors?.passPercent}>
        <Input name="passPercent" type="number" min={1} max={100} defaultValue={v.passPercent} className="h-10" />
      </Field>
      <Field label="Attempts allowed" name="maxAttempts" error={state?.errors?.maxAttempts} hint="Leave empty for unlimited.">
        <Input name="maxAttempts" type="number" min={1} max={50} defaultValue={v.maxAttempts} className="h-10" />
      </Field>
      <SubmitButton pendingLabel="Saving">Save passing rules</SubmitButton>
    </form>
  );
}
