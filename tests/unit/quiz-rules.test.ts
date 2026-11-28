import { describe, expect, it } from "vitest";
import { canRevealAnswers, InvalidSubmission, normalizeAnswers, scoreQuiz, type QuizKey } from "@/lib/quiz-rules";

const key: QuizKey = [
  { id: "q1", kind: "SINGLE", options: [{ id: "a", isCorrect: false }, { id: "b", isCorrect: true }] },
  { id: "q2", kind: "MULTIPLE", options: [{ id: "c", isCorrect: true }, { id: "d", isCorrect: true }, { id: "e", isCorrect: false }] },
];

describe("quiz scoring", () => {
  it("scores all-or-nothing per question", () => {
    expect(scoreQuiz(key, { q1: ["b"], q2: ["c", "d"] }, 70)).toMatchObject({ correct: 2, percent: 100, passed: true });
    // One of two correct options is not enough.
    expect(scoreQuiz(key, { q1: ["b"], q2: ["c"] }, 70)).toMatchObject({ correct: 1, percent: 50, passed: false });
    // Picking every option is not a loophole.
    expect(scoreQuiz(key, { q1: ["b"], q2: ["c", "d", "e"] }, 50)).toMatchObject({ correct: 1, percent: 50, passed: true });
  });

  it("rejects options from another question, multiple picks on single choice, and blanks", () => {
    expect(() => normalizeAnswers(key, { q1: ["c"], q2: ["c"] })).toThrow(InvalidSubmission);
    expect(() => normalizeAnswers(key, { q1: ["a", "b"], q2: ["c"] })).toThrow(/one answer/);
    expect(() => normalizeAnswers(key, { q1: ["b"] })).toThrow(/every question/);
  });

  it("drops unknown questions and duplicate picks", () => {
    expect(normalizeAnswers(key, { q1: ["b", "b"], q2: ["d", "c"], q9: ["zz"] })).toEqual({ q1: ["b"], q2: ["c", "d"] });
  });

  it("reveals answers only after a pass or when attempts run out", () => {
    expect(canRevealAnswers({ passed: false, attemptsUsed: 1, maxAttempts: 3 })).toBe(false);
    expect(canRevealAnswers({ passed: false, attemptsUsed: 5, maxAttempts: null })).toBe(false);
    expect(canRevealAnswers({ passed: false, attemptsUsed: 3, maxAttempts: 3 })).toBe(true);
    expect(canRevealAnswers({ passed: true, attemptsUsed: 1, maxAttempts: 3 })).toBe(true);
  });
});
