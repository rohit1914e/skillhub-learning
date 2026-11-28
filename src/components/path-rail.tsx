import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The path: SkillHub's one signature device. A course is drawn as a line of stops,
 * one per lesson, shaped by what the lesson is: a circle for video, a square for
 * reading, a diamond for a quiz. Completed stops fill in; "you are here" is rose.
 */

export type LessonKind = "VIDEO" | "TEXT" | "QUIZ";
export type StopState = "done" | "current" | "todo";

const KIND_COLOR: Record<LessonKind, string> = { VIDEO: "var(--sky)", TEXT: "var(--lavender)", QUIZ: "var(--amber)" };
export const KIND_LABEL: Record<LessonKind, string> = { VIDEO: "Video", TEXT: "Reading", QUIZ: "Quiz" };

export function LessonGlyph({
  kind,
  state = "todo",
  optional = false,
  size = 18,
  className,
}: {
  kind: LessonKind;
  state?: StopState;
  optional?: boolean;
  size?: number;
  className?: string;
}) {
  const fill = state === "done" ? "var(--sage)" : state === "current" ? "var(--rose)" : "var(--background)";
  const stroke = state === "done" ? "var(--sage)" : state === "current" ? "var(--rose)" : KIND_COLOR[kind];
  const common = { fill, stroke, strokeWidth: 2, strokeDasharray: optional && state === "todo" ? "3 2.4" : undefined };
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className={cn("shrink-0", className)} aria-hidden="true">
      {kind === "VIDEO" && <circle cx="10" cy="10" r="7.5" {...common} />}
      {kind === "TEXT" && <rect x="3" y="3" width="14" height="14" rx="3" {...common} />}
      {kind === "QUIZ" && <rect x="4.2" y="4.2" width="11.6" height="11.6" rx="1.5" transform="rotate(45 10 10)" {...common} />}
      {state === "done" && <path d="M6.6 10.2l2.3 2.3 4.6-4.8" fill="none" stroke="#10301f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

export type RailLesson = {
  id: string;
  title: string;
  type: LessonKind;
  required: boolean;
  meta?: string;
  state: StopState;
  href?: string;
};

export type RailSection = { id: string; title: string; lessons: RailLesson[] };

/** The curriculum as a path. Used on the course page and in the player's sidebar. */
export function PathRail({ sections, compact = false, label = "Course curriculum" }: { sections: RailSection[]; compact?: boolean; label?: string }) {
  let n = 0;
  return (
    <nav aria-label={label}>
      <ol className="grid gap-5">
        {sections.map((s) => (
          <li key={s.id}>
            <p className={cn("mb-2 font-heading font-semibold", compact ? "px-3 text-sm" : "text-base")}>{s.title}</p>
            <ol>
              {s.lessons.map((l, i) => {
                n++;
                const last = i === s.lessons.length - 1;
                const body = (
                  <>
                    <span className="relative z-10 grid w-5 place-items-center pt-0.5">
                      <LessonGlyph kind={l.type} state={l.state} optional={!l.required} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block leading-snug", l.state === "current" && "font-semibold text-foreground")}>
                        <span className="sr-only">
                          Lesson {n}, {KIND_LABEL[l.type]}
                          {l.state === "done" ? ", completed" : l.state === "current" ? ", current lesson" : ""}
                          {!l.required ? ", optional" : ""}:{" "}
                        </span>
                        {l.title}
                      </span>
                      {(l.meta || !l.required) && (
                        <span className="block text-sm text-muted-foreground">
                          {[l.meta, !l.required ? "Optional" : null].filter(Boolean).join(", ")}
                        </span>
                      )}
                    </span>
                  </>
                );
                return (
                  <li key={l.id} className="relative">
                    {!last && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute top-6 bottom-0 w-0.5 rounded-full",
                          compact ? "left-[1.3rem]" : "left-[0.55rem]",
                          l.state === "done" ? "bg-sage/70" : "bg-border",
                        )}
                      />
                    )}
                    {l.href ? (
                      <Link
                        href={l.href}
                        aria-current={l.state === "current" ? "page" : undefined}
                        className={cn(
                          "relative flex gap-3 rounded-lg py-2 text-muted-foreground transition-colors hover:text-foreground",
                          compact ? "px-3 hover:bg-secondary/60" : "",
                          l.state === "current" && "bg-secondary text-foreground",
                        )}
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className={cn("relative flex gap-3 py-2 text-muted-foreground", compact && "px-3")}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Cover palettes, picked by the instructor. Each is a deep field with one ink colour. */
export const COVERS = [
  { name: "Indigo", bg: "#28306b", ink: "#9cc4ff" },
  { name: "Berry", bg: "#4d2346", ink: "#ff9fc0" },
  { name: "Forest", bg: "#1d463b", ink: "#93e3b3" },
  { name: "Ochre", bg: "#4c3a19", ink: "#f8cb7c" },
  { name: "Violet", bg: "#382a66", ink: "#c3b5ff" },
  { name: "Brick", bg: "#4d2a24", ink: "#ffab9b" },
] as const;

/**
 * A course cover drawn from the course itself: its lessons, in order, as stops
 * along a winding path. Two courses only look alike if their curricula do.
 */
export function CourseCover({ hue, kinds, className, title }: { hue: number; kinds: LessonKind[]; className?: string; title?: string }) {
  const c = COVERS[hue % COVERS.length];
  const stops = kinds.slice(0, 14);
  const count = Math.max(stops.length, 1);
  const W = 320;
  const H = 150;
  const points = stops.map((_, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    return { x: 28 + t * (W - 56), y: H / 2 + Math.sin(t * Math.PI * 2.2 + hue) * 34 };
  });
  const d = points.length
    ? points.reduce((acc, p, i) => {
        if (i === 0) return `M ${p.x} ${p.y}`;
        const prev = points[i - 1];
        const mx = (prev.x + p.x) / 2;
        return `${acc} C ${mx} ${prev.y}, ${mx} ${p.y}, ${p.x} ${p.y}`;
      }, "")
    : "";
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={cn("block h-auto w-full", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width={W} height={H} fill={c.bg} />
      {d && <path d={d} fill="none" stroke={c.ink} strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" />}
      {points.map((p, i) => {
        const k = stops[i];
        if (k === "VIDEO") return <circle key={i} cx={p.x} cy={p.y} r="7" fill={c.bg} stroke={c.ink} strokeWidth="2.5" />;
        if (k === "TEXT") return <rect key={i} x={p.x - 6.5} y={p.y - 6.5} width="13" height="13" rx="3" fill={c.bg} stroke={c.ink} strokeWidth="2.5" />;
        return <rect key={i} x={p.x - 6} y={p.y - 6} width="12" height="12" rx="1.5" transform={`rotate(45 ${p.x} ${p.y})`} fill={c.ink} />;
      })}
    </svg>
  );
}

/** A small illustrative path for marketing and auth pages. */
export function PathFigure({ className }: { className?: string }) {
  const kinds: LessonKind[] = ["VIDEO", "TEXT", "VIDEO", "QUIZ", "VIDEO", "TEXT", "QUIZ"];
  return (
    <svg viewBox="0 0 420 110" className={className} aria-hidden="true">
      <path d="M 20 70 C 80 70, 80 30, 140 30 S 200 80, 260 70 S 340 25, 400 40" fill="none" stroke="var(--border)" strokeWidth="3" />
      <path d="M 20 70 C 80 70, 80 30, 140 30 S 200 80, 260 70" fill="none" stroke="var(--sage)" strokeWidth="3" strokeLinecap="round" />
      {[
        [20, 70],
        [80, 52],
        [140, 30],
        [200, 58],
        [260, 70],
        [330, 45],
        [400, 40],
      ].map(([x, y], i) => {
        const done = i < 4;
        const current = i === 4;
        const color = done ? "var(--sage)" : current ? "var(--rose)" : "var(--muted-foreground)";
        const fill = done || current ? color : "var(--background)";
        const k = kinds[i];
        if (k === "VIDEO") return <circle key={i} cx={x} cy={y} r="9" fill={fill} stroke={color} strokeWidth="3" />;
        if (k === "TEXT") return <rect key={i} x={x - 8} y={y - 8} width="16" height="16" rx="4" fill={fill} stroke={color} strokeWidth="3" />;
        return <rect key={i} x={x - 7.5} y={y - 7.5} width="15" height="15" rx="2" transform={`rotate(45 ${x} ${y})`} fill={fill} stroke={color} strokeWidth="3" />;
      })}
    </svg>
  );
}
