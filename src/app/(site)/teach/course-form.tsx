"use client";

import { useActionState, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormMessage, SubmitButton, type FormState } from "@/components/form";
import { CourseCover, COVERS, type LessonKind } from "@/components/path-rail";
import { CATEGORIES, LEVELS, LEVEL_LABEL } from "@/lib/validation";
import { cn } from "@/lib/utils";

type Initial = { title: string; subtitle: string; description: string; category: string; level: string; coverHue: number };

const selectClass = "h-10 w-full rounded-lg border border-input bg-input/30 px-3 text-sm";

export function CourseForm({
  action: serverAction,
  initial,
  kinds,
  submitLabel,
}: {
  action: (prev: FormState | undefined, fd: FormData) => Promise<FormState>;
  initial?: Initial;
  kinds: LessonKind[];
  submitLabel: string;
}) {
  const [state, action] = useActionState(serverAction, undefined);
  const v = { ...initial, ...state?.values };
  const [hue, setHue] = useState(initial?.coverHue ?? 0);
  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormMessage state={state} />
      <Field label="Title" name="title" error={state?.errors?.title}>
        <Input name="title" defaultValue={v.title} maxLength={100} className="h-10" />
      </Field>
      <Field label="One-line summary" name="subtitle" error={state?.errors?.subtitle} hint="Shown on course cards and at the top of the course page.">
        <Input name="subtitle" defaultValue={v.subtitle} maxLength={160} className="h-10" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Topic" name="category" error={state?.errors?.category}>
          <select name="category" defaultValue={v.category ?? ""} className={selectClass}>
            <option value="" disabled>
              Choose a topic
            </option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Level" name="level" error={state?.errors?.level}>
          <select name="level" defaultValue={v.level ?? "BEGINNER"} className={selectClass}>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="About this course" name="description" error={state?.errors?.description} hint="Optional. Supports ## headings, lists, **bold**, *italic*, `code` and links.">
        <Textarea name="description" rows={7} defaultValue={v.description} maxLength={6000} />
      </Field>
      <fieldset>
        <legend className="text-sm font-medium">Cover colour</legend>
        <p className="mt-0.5 text-xs text-muted-foreground">The cover draws your lessons, in order, as stops along a path.</p>
        <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
          {COVERS.map((c, i) => (
            <label key={c.name} className={cn("cursor-pointer overflow-hidden rounded-lg border-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring", hue === i ? "border-rose" : "border-transparent")}>
              <input type="radio" name="coverHue" value={i} checked={hue === i} onChange={() => setHue(i)} className="sr-only" />
              <CourseCover hue={i} kinds={kinds.length ? kinds : ["VIDEO", "TEXT", "QUIZ"]} />
              <span className="block bg-card px-2 py-1 text-center text-xs">{c.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <SubmitButton pendingLabel="Saving" className="justify-self-start">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
