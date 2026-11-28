/**
 * Pure completion rules, shared by the server and unit tests. Nothing here
 * trusts the client's idea of time: elapsed time is always measured on the server.
 */

/** Videos are tracked in 5-second segments. */
export const SEGMENT_SECONDS = 5;
/** Share of a video's segments a student must actually play. */
export const VIDEO_COMPLETE_RATIO = 0.9;
/** Fastest playback speed the player offers; reported progress beyond it is not credited. */
export const MAX_PLAYBACK_RATE = 2;
/** Most time a single heartbeat can credit, so a tab left open overnight isn't "studying". */
export const MAX_HEARTBEAT_CREDIT = 30;

export function segmentCount(durationSeconds: number): number {
  return Math.max(1, Math.ceil(durationSeconds / SEGMENT_SECONDS));
}

export function segmentsNeeded(durationSeconds: number): number {
  return Math.ceil(segmentCount(durationSeconds) * VIDEO_COMPLETE_RATIO);
}

export type PlaybackCredit = {
  watched: number[];
  /** Segments newly credited by this report. */
  added: number;
  /** End of the range that was credited (used as the resume position). */
  creditedTo: number;
};

/**
 * Credits the segments a reported playback range covers. A segment counts once
 * the played range passes its midpoint. The range is capped by how much real
 * time passed since the previous heartbeat (times the fastest playback rate),
 * so a forged "I watched 0 to 600" report can't complete a video.
 */
export function creditPlayback(input: {
  durationSeconds: number;
  watched: readonly number[];
  from: number;
  to: number;
  elapsedSeconds: number;
}): PlaybackCredit {
  const duration = Math.max(0, input.durationSeconds);
  const from = clamp(input.from, 0, duration);
  const reportedTo = clamp(input.to, from, duration);
  const allowed = Math.max(0, input.elapsedSeconds) * MAX_PLAYBACK_RATE + 1;
  const to = Math.min(reportedTo, from + allowed);

  const set = new Set(input.watched);
  const before = set.size;
  const total = segmentCount(duration);
  for (let i = Math.floor(from / SEGMENT_SECONDS); i < total; i++) {
    const start = i * SEGMENT_SECONDS;
    const end = Math.min(duration, start + SEGMENT_SECONDS);
    const mid = (start + end) / 2;
    if (mid > to) break;
    if (mid >= from) set.add(i);
  }
  // A video shorter than one segment, played to the end.
  if (duration > 0 && to >= duration) set.add(total - 1);
  const watched = [...set].sort((a, b) => a - b);
  return { watched, added: watched.length - before, creditedTo: to };
}

export function isVideoComplete(durationSeconds: number, watched: readonly number[]): boolean {
  return new Set(watched).size >= segmentsNeeded(durationSeconds);
}

/** Seconds of study a heartbeat credits: the server-measured gap, capped. */
export function creditTime(elapsedSeconds: number, active: boolean): number {
  if (!active || !Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return 0;
  return Math.min(Math.round(elapsedSeconds), MAX_HEARTBEAT_CREDIT);
}

export type ProgressSummary = { required: number; completed: number; percent: number; complete: boolean };

/** Course completion: every required lesson complete (quizzes are always required, and complete only when passed). */
export function summarize(lessons: readonly { id: string; required: boolean }[], completedIds: ReadonlySet<string>): ProgressSummary {
  const required = lessons.filter((l) => l.required);
  const completed = required.filter((l) => completedIds.has(l.id)).length;
  const percent = required.length === 0 ? 0 : Math.floor((completed / required.length) * 100);
  return { required: required.length, completed, percent, complete: required.length > 0 && completed === required.length };
}

export function isLessonRequired(lesson: { type: string; isRequired: boolean }): boolean {
  return lesson.type === "QUIZ" || lesson.isRequired;
}

function clamp(v: number, min: number, max: number) {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}
