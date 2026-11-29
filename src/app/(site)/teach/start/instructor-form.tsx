"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { becomeInstructorAction } from "../actions";

export function InstructorForm() {
  const [state, action] = useActionState(becomeInstructorAction, undefined);
  return (
    <form action={action} className="mt-8 grid gap-5 rounded-xl border border-border bg-card p-6" noValidate>
      <FormMessage state={state} />
      <Field label="Headline" name="headline" error={state?.errors?.headline} hint="For example: Data engineer teaching SQL and Python.">
        <Input name="headline" defaultValue={state?.values?.headline} maxLength={120} className="h-10" />
      </Field>
      <Field label="About you" name="bio" error={state?.errors?.bio} hint="Optional. A few lines about your experience.">
        <Textarea name="bio" rows={4} defaultValue={state?.values?.bio} maxLength={1500} />
      </Field>
      <SubmitButton pendingLabel="Setting up" className="justify-self-start">
        Create instructor profile
      </SubmitButton>
    </form>
  );
}
