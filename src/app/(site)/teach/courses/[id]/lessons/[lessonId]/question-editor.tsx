"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteQuestionAction, moveQuestionAction, saveQuestionAction, type QuestionDraft } from "../../../../actions";
import { cn } from "@/lib/utils";

type Question = QuestionDraft & { id: string };

const blank = (): QuestionDraft => ({
  prompt: "",
  kind: "SINGLE",
  explanation: "",
  options: [
    { text: "", isCorrect: true },
    { text: "", isCorrect: false },
  ],
});

export function QuestionEditor({ courseId, lessonId, questions }: { courseId: string; lessonId: string; questions: Question[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(questions.length ? null : "new");
  const [pending, start] = useTransition();

  return (
    <div className="mt-4 grid gap-4">
      {questions.map((q, i) =>
        editing === q.id ? (
          <QuestionForm key={q.id} courseId={courseId} lessonId={lessonId} questionId={q.id} initial={q} onClose={() => setEditing(null)} />
        ) : (
          <article key={q.id} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted-foreground">
                  Question {i + 1}, {q.kind === "SINGLE" ? "single choice" : "multiple choice"}
                </p>
                <p className="mt-1 font-semibold whitespace-pre-line">{q.prompt}</p>
              </div>
              <div className="flex">
                <Button variant="ghost" size="icon-sm" aria-label={`Move question ${i + 1} up`} disabled={pending || i === 0} onClick={() => start(async () => void (await moveQuestionAction(courseId, lessonId, q.id, "up")))}>
                  <ArrowUp aria-hidden="true" />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={`Move question ${i + 1} down`} disabled={pending || i === questions.length - 1} onClick={() => start(async () => void (await moveQuestionAction(courseId, lessonId, q.id, "down")))}>
                  <ArrowDown aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete question ${i + 1}`}
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm("Delete this question?"))
                      start(async () => {
                        const res = await deleteQuestionAction(courseId, lessonId, q.id);
                        if (res.ok) toast.success(res.message);
                        else toast.error(res.message);
                      });
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            </div>
            <ul className="mt-3 grid gap-1 text-[0.95rem]">
              {q.options.map((o, j) => (
                <li key={j} className={cn("rounded-md px-3 py-1.5", o.isCorrect ? "bg-sage/10" : "text-muted-foreground")}>
                  {o.isCorrect && <span className="mr-2 text-xs text-sage">Correct</span>}
                  {o.text}
                </li>
              ))}
            </ul>
            {q.explanation && <p className="mt-3 border-l-2 border-lavender/60 pl-3 text-sm text-muted-foreground">{q.explanation}</p>}
            <Button variant="outline" size="sm" className="mt-4" onClick={() => setEditing(q.id)}>
              Edit question
            </Button>
          </article>
        ),
      )}
      {editing === "new" ? (
        <QuestionForm courseId={courseId} lessonId={lessonId} questionId={null} initial={blank()} onClose={() => setEditing(null)} />
      ) : (
        <Button variant="secondary" size="lg" className="justify-self-start" onClick={() => setEditing("new")}>
          <Plus aria-hidden="true" /> Add question
        </Button>
      )}
    </div>
  );
}

function QuestionForm({
  courseId,
  lessonId,
  questionId,
  initial,
  onClose,
}: {
  courseId: string;
  lessonId: string;
  questionId: string | null;
  initial: QuestionDraft;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<QuestionDraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const name = `correct-${questionId ?? "new"}`;

  const setOption = (i: number, patch: Partial<QuestionDraft["options"][number]>) =>
    setDraft((d) => ({
      ...d,
      options: d.options.map((o, j) => {
        if (d.kind === "SINGLE" && patch.isCorrect) return j === i ? { ...o, ...patch } : { ...o, isCorrect: false };
        return j === i ? { ...o, ...patch } : o;
      }),
    }));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveQuestionAction(courseId, lessonId, questionId, draft);
      if (!res.ok) {
        setErrors(res.errors ?? {});
        toast.error(res.message ?? "Check the question.");
        return;
      }
      toast.success(res.message);
      onClose();
    });
  };

  const optionError = Object.entries(errors).find(([k]) => k.startsWith("options"))?.[1];

  return (
    <form onSubmit={save} className="grid gap-4 rounded-xl border border-rose/40 bg-card p-5" noValidate aria-label={questionId ? "Edit question" : "New question"}>
      <label className="grid gap-1.5">
        <span className="text-sm font-medium">Question</span>
        <Textarea value={draft.prompt} onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} rows={2} maxLength={1000} aria-invalid={Boolean(errors.prompt)} />
        {errors.prompt && <span className="text-sm text-coral">{errors.prompt}</span>}
      </label>
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-1.5 text-sm font-medium">Answer type</legend>
        {(["SINGLE", "MULTIPLE"] as const).map((k) => (
          <label key={k} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={`kind-${questionId ?? "new"}`}
              checked={draft.kind === k}
              onChange={() =>
                setDraft((d) => {
                  if (k === "SINGLE") {
                    const first = d.options.findIndex((o) => o.isCorrect);
                    return { ...d, kind: k, options: d.options.map((o, j) => ({ ...o, isCorrect: j === (first < 0 ? 0 : first) })) };
                  }
                  return { ...d, kind: k };
                })
              }
              className="accent-[var(--rose)]"
            />
            {k === "SINGLE" ? "One correct answer" : "Several correct answers"}
          </label>
        ))}
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-medium">Options, with the correct {draft.kind === "SINGLE" ? "one" : "ones"} marked</legend>
        {draft.options.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              type={draft.kind === "SINGLE" ? "radio" : "checkbox"}
              name={name}
              checked={o.isCorrect}
              onChange={(e) => setOption(i, { isCorrect: e.target.checked })}
              aria-label={`Option ${i + 1} is correct`}
              className="size-4 accent-[var(--sage)]"
            />
            <Input value={o.text} onChange={(e) => setOption(i, { text: e.target.value })} aria-label={`Option ${i + 1}`} maxLength={300} className="h-9" />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove option ${i + 1}`}
              disabled={draft.options.length <= 2}
              onClick={() => setDraft((d) => ({ ...d, options: d.options.filter((_, j) => j !== i) }))}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
        ))}
        {optionError && <span className="text-sm text-coral">{optionError}</span>}
        {draft.options.length < 8 && (
          <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => setDraft((d) => ({ ...d, options: [...d.options, { text: "", isCorrect: false }] }))}>
            <Plus aria-hidden="true" /> Add option
          </Button>
        )}
      </fieldset>
      <label className="grid gap-1.5">
        <span className="text-sm font-medium">Explanation (optional)</span>
        <Textarea value={draft.explanation} onChange={(e) => setDraft({ ...draft, explanation: e.target.value })} rows={2} maxLength={2000} />
        <span className="text-xs text-muted-foreground">Shown to students after they pass or use every attempt.</span>
      </label>
      <div className="flex gap-2">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving" : questionId ? "Save question" : "Add question"}
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
