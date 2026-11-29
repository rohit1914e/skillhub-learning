"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { addNoteAction, deleteNoteAction } from "@/app/learn/actions";
import { formatClock, formatShortDate } from "@/lib/format";

type Note = { id: string; body: string; positionSeconds: number | null; createdAt: string };

/** Private notes for this lesson. On a video, a note can be pinned to the moment it's about. */
export function NotesPanel({ lessonId, isVideo, notes }: { lessonId: string; isVideo: boolean; notes: Note[] }) {
  const [state, action] = useActionState(addNoteAction.bind(null, lessonId), undefined);
  const [pin, setPin] = useState(true);
  const [deleting, startDelete] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  return (
    <section aria-labelledby="notes" className="mt-12">
      <h2 id="notes" className="text-xl font-semibold">
        Your notes
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Only you can see these.</p>
      <form
        ref={form}
        action={(fd) => {
          const v = document.querySelector<HTMLVideoElement>("video[data-lesson-player]");
          fd.set("positionSeconds", isVideo && pin && v ? String(Math.floor(v.currentTime)) : "");
          action(fd);
          form.current?.reset();
        }}
        className="mt-4 grid gap-3"
      >
        <FormMessage state={state?.ok ? undefined : state} />
        <Field label="New note" name="body" error={state?.errors?.body}>
          <Textarea name="body" rows={3} maxLength={2000} placeholder="Something worth remembering" />
        </Field>
        <div className="flex flex-wrap items-center gap-4">
          <SubmitButton pendingLabel="Saving" variant="secondary">
            Save note
          </SubmitButton>
          {isVideo && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} className="size-4 accent-[var(--rose)]" />
              Pin to the current video time
            </label>
          )}
        </div>
      </form>
      {notes.length > 0 ? (
        <ul className="mt-6 grid gap-3">
          {notes.map((n) => (
            <li key={n.id} className="flex gap-3 rounded-lg border border-border bg-card p-3">
              {n.positionSeconds !== null && (
                <button
                  type="button"
                  className="h-fit rounded-md bg-sky/15 px-2 py-0.5 text-sm text-sky tabular hover:bg-sky/25"
                  onClick={() => window.dispatchEvent(new CustomEvent("skillhub:seek", { detail: n.positionSeconds }))}
                  aria-label={`Jump to ${formatClock(n.positionSeconds)}`}
                >
                  {formatClock(n.positionSeconds)}
                </button>
              )}
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-line">{n.body}</p>
                <p className="mt-1 text-xs text-muted-foreground">{formatShortDate(n.createdAt)}</p>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Delete note"
                disabled={deleting}
                onClick={() => startDelete(() => deleteNoteAction(n.id))}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">No notes on this lesson yet.</p>
      )}
    </section>
  );
}
