import { describe, expect, it } from "vitest";
import { creditPlayback, creditTime, isVideoComplete, segmentCount, segmentsNeeded, summarize } from "@/lib/progress-rules";

describe("video segment credit", () => {
  it("credits the segments a played range covers", () => {
    const r = creditPlayback({ durationSeconds: 60, watched: [], from: 0, to: 10, elapsedSeconds: 10 });
    expect(r.watched).toEqual([0, 1]);
    expect(r.added).toBe(2);
  });

  it("caps a report at twice the real time that passed", () => {
    // Claims 0 -> 60 s after only 5 s of wall-clock time: at most 11 s are credited.
    const r = creditPlayback({ durationSeconds: 60, watched: [], from: 0, to: 60, elapsedSeconds: 5 });
    expect(r.creditedTo).toBe(11);
    expect(r.watched).toEqual([0, 1]);
    expect(isVideoComplete(60, r.watched)).toBe(false);
  });

  it("credits nothing on the first heartbeat, when no time has been measured", () => {
    const r = creditPlayback({ durationSeconds: 60, watched: [], from: 30, to: 60, elapsedSeconds: 0 });
    expect(r.watched).toEqual([]);
  });

  it("does not double count re-watched segments and clamps past the end", () => {
    const a = creditPlayback({ durationSeconds: 12, watched: [0], from: 0, to: 99, elapsedSeconds: 30 });
    expect(a.watched).toEqual([0, 1, 2]);
    expect(a.added).toBe(2);
    expect(isVideoComplete(12, a.watched)).toBe(true);
  });

  it("needs 90% of segments", () => {
    expect(segmentCount(100)).toBe(20);
    expect(segmentsNeeded(100)).toBe(18);
    expect(isVideoComplete(100, Array.from({ length: 17 }, (_, i) => i))).toBe(false);
    expect(isVideoComplete(100, Array.from({ length: 18 }, (_, i) => i))).toBe(true);
  });

  it("ignores garbage numbers", () => {
    const r = creditPlayback({ durationSeconds: 30, watched: [], from: Number.NaN, to: -5, elapsedSeconds: 10 });
    expect(r.watched).toEqual([]);
  });
});

describe("study time credit", () => {
  it("credits the measured gap, capped at 30 s, only while active", () => {
    expect(creditTime(12.4, true)).toBe(12);
    expect(creditTime(3600, true)).toBe(30);
    expect(creditTime(12, false)).toBe(0);
    expect(creditTime(-4, true)).toBe(0);
  });
});

describe("course completion", () => {
  const lessons = [
    { id: "a", required: true },
    { id: "b", required: true },
    { id: "c", required: false },
  ];
  it("is complete only when every required lesson is", () => {
    expect(summarize(lessons, new Set(["a", "c"]))).toMatchObject({ completed: 1, required: 2, percent: 50, complete: false });
    expect(summarize(lessons, new Set(["a", "b"]))).toMatchObject({ percent: 100, complete: true });
  });
  it("a course with no required lessons can never be complete", () => {
    expect(summarize([{ id: "x", required: false }], new Set(["x"])).complete).toBe(false);
  });
});
