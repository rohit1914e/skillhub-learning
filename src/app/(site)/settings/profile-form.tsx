"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { saveProfileAction } from "./actions";

export function ProfileForm({ initial, instructor }: { initial: { name: string; headline: string; bio: string }; instructor: boolean }) {
  const [state, action] = useActionState(saveProfileAction, undefined);
  const v = { ...initial, ...state?.values };
  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormMessage state={state} />
      <Field label="Name" name="name" error={state?.errors?.name} hint="Printed on certificates you earn from now on.">
        <Input name="name" defaultValue={v.name} maxLength={80} className="h-10" />
      </Field>
      {instructor && (
        <>
          <Field label="Instructor headline" name="headline" error={state?.errors?.headline}>
            <Input name="headline" defaultValue={v.headline} maxLength={120} className="h-10" />
          </Field>
          <Field label="About you" name="bio" error={state?.errors?.bio}>
            <Textarea name="bio" rows={4} defaultValue={v.bio} maxLength={1500} />
          </Field>
        </>
      )}
      <SubmitButton pendingLabel="Saving" className="justify-self-start">
        Save profile
      </SubmitButton>
    </form>
  );
}
