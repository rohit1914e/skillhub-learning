"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LessonGlyph, KIND_LABEL, type LessonKind } from "@/components/path-rail";
import {
  addLessonAction,
  addSectionAction,
  deleteLessonAction,
  deleteSectionAction,
  moveLessonAction,
  moveSectionAction,
  renameSectionAction,
  type Done,
} from "../../actions";

type Lesson = { id: string; title: string; type: LessonKind; required: boolean; status: string };
type Section = { id: string; title: string; lessons: Lesson[] };

export function CurriculumEditor({ courseId, sections }: { courseId: string; sections: Section[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [sectionTitle, setSectionTitle] = useState("");

  const act = (fn: () => Promise<Done>, after?: (res: Done) => void) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.message ?? "That didn't work.");
      else if (res.message) toast.success(res.message);
      after?.(res);
    });

  const lessonCount = sections.reduce((n, s) => n + s.lessons.length, 0);
  let n = 0;

  return (
    <div className="grid gap-5" aria-busy={pending}>
      {sections.map((s, si) => (
        <section key={s.id} className="rounded-xl border border-border bg-card" aria-label={`Section: ${s.title}`}>
          <SectionHeader
            section={s}
            first={si === 0}
            last={si === sections.length - 1}
            pending={pending}
            onRename={(title) => act(() => renameSectionAction(courseId, s.id, title))}
            onMove={(d) => act(() => moveSectionAction(courseId, s.id, d))}
            onDelete={() => act(() => deleteSectionAction(courseId, s.id))}
          />
          {s.lessons.length ? (
            <ol className="divide-y divide-border">
              {s.lessons.map((l, li) => {
                n++;
                const atStart = si === 0 && li === 0;
                const atEnd = si === sections.length - 1 && li === s.lessons.length - 1;
                return (
                  <li key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="w-6 text-right text-sm text-muted-foreground tabular">{n}</span>
                    <LessonGlyph kind={l.type} optional={!l.required} />
                    <div className="min-w-0 flex-1">
                      <Link href={`/teach/courses/${courseId}/lessons/${l.id}`} className="block truncate font-medium hover:underline">
                        {l.title}
                      </Link>
                      <span className="text-sm text-muted-foreground">
                        {KIND_LABEL[l.type]}, {l.status}
                        {!l.required && ", optional"}
                      </span>
                    </div>
                    <div className="flex items-center">
                      <Button variant="ghost" size="icon-sm" aria-label={`Move ${l.title} up`} disabled={pending || atStart} onClick={() => act(() => moveLessonAction(courseId, l.id, "up"))}>
                        <ArrowUp aria-hidden="true" />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Move ${l.title} down`} disabled={pending || atEnd} onClick={() => act(() => moveLessonAction(courseId, l.id, "down"))}>
                        <ArrowDown aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete ${l.title}`}
                        disabled={pending}
                        onClick={() => {
                          if (window.confirm(`Delete "${l.title}"? Student progress on it is removed too.`)) act(() => deleteLessonAction(courseId, l.id));
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="px-4 py-3 text-sm text-muted-foreground">No lessons in this section yet.</p>
          )}
          <AddLesson
            sectionTitle={s.title}
            pending={pending}
            onAdd={(title, type, reset) =>
              act(
                () => addLessonAction(courseId, s.id, title, type),
                (res) => {
                  if (!res.ok) return;
                  reset();
                  const id = (res as Done & { lessonId?: string }).lessonId;
                  if (id) router.push(`/teach/courses/${courseId}/lessons/${id}`);
                },
              )
            }
          />
        </section>
      ))}

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => addSectionAction(courseId, sectionTitle), (res) => res.ok && setSectionTitle(""));
        }}
      >
        <label className="min-w-48 flex-1">
          <span className="sr-only">New section title</span>
          <Input value={sectionTitle} onChange={(e) => setSectionTitle(e.target.value)} placeholder="New section title" className="h-9" maxLength={120} />
        </label>
        <Button type="submit" variant="secondary" size="lg" disabled={pending || sectionTitle.trim().length < 2}>
          Add section
        </Button>
      </form>
      {lessonCount === 0 && <p className="text-sm text-muted-foreground">Add your first lesson to a section above. Lessons can be videos, readings or quizzes.</p>}
    </div>
  );
}

function SectionHeader({
  section,
  first,
  last,
  pending,
  onRename,
  onMove,
  onDelete,
}: {
  section: Section;
  first: boolean;
  last: boolean;
  pending: boolean;
  onRename: (title: string) => void;
  onMove: (d: "up" | "down") => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(section.title);
  return (
    <div className="flex items-center gap-2 border-b border-border px-4 py-3">
      {editing ? (
        <form
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onRename(title);
            setEditing(false);
          }}
        >
          <label className="flex-1">
            <span className="sr-only">Section title</span>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} className="h-8" autoFocus maxLength={120} />
          </label>
          <Button type="submit" size="sm">
            Save
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </form>
      ) : (
        <>
          <h3 className="flex-1 font-heading font-semibold">{section.title}</h3>
          <Button variant="ghost" size="icon-sm" aria-label={`Rename section ${section.title}`} onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Move section ${section.title} up`} disabled={pending || first} onClick={() => onMove("up")}>
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Move section ${section.title} down`} disabled={pending || last} onClick={() => onMove("down")}>
            <ArrowDown aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={`Delete section ${section.title}`} disabled={pending || section.lessons.length > 0} title={section.lessons.length ? "Move or delete its lessons first" : undefined} onClick={onDelete}>
            <Trash2 aria-hidden="true" />
          </Button>
        </>
      )}
    </div>
  );
}

function AddLesson({ sectionTitle, pending, onAdd }: { sectionTitle: string; pending: boolean; onAdd: (title: string, type: string, reset: () => void) => void }) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState("VIDEO");
  return (
    <form
      className="flex flex-wrap gap-2 border-t border-border px-4 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(title, type, () => setTitle(""));
      }}
    >
      <label className="min-w-40 flex-1">
        <span className="sr-only">New lesson title in {sectionTitle}</span>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New lesson title" className="h-9" maxLength={120} />
      </label>
      <label>
        <span className="sr-only">Lesson type</span>
        <select value={type} onChange={(e) => setType(e.target.value)} className="h-9 rounded-lg border border-input bg-input/30 px-3 text-sm">
          <option value="VIDEO">Video</option>
          <option value="TEXT">Reading</option>
          <option value="QUIZ">Quiz</option>
        </select>
      </label>
      <Button type="submit" size="lg" disabled={pending || title.trim().length < 2}>
        Add lesson
      </Button>
    </form>
  );
}
