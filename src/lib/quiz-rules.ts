/** Pure quiz scoring. Runs only on the server; the client never sees which options are correct. */

export type QuizKey = {
  id: string;
  kind: "SINGLE" | "MULTIPLE";
  options: { id: string; isCorrect: boolean }[];
}[];

export type Answers = Record<string, string[]>;

export class InvalidSubmission extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidSubmission";
  }
}

/**
 * Checks a submission against the quiz's own questions: every question answered,
 * only that question's options, one choice for single-choice questions.
 * Returns the cleaned answers (deduplicated, unknown question ids dropped).
 */
export function normalizeAnswers(key: QuizKey, answers: Answers): Answers {
  const out: Answers = {};
  for (const q of key) {
    const chosen = [...new Set(answers[q.id] ?? [])];
    if (chosen.length === 0) throw new InvalidSubmission("Answer every question before submitting.");
    const valid = new Set(q.options.map((o) => o.id));
    if (chosen.some((id) => !valid.has(id))) throw new InvalidSubmission("An answer doesn't belong to its question.");
    if (q.kind === "SINGLE" && chosen.length > 1) throw new InvalidSubmission("Choose one answer for single-choice questions.");
    out[q.id] = chosen.sort();
  }
  return out;
}

export type QuizScore = {
  correct: number;
  total: number;
  percent: number;
  passed: boolean;
  perQuestion: Record<string, boolean>;
};

/** All-or-nothing per question: a multiple-choice answer must pick exactly the correct set. */
export function scoreQuiz(key: QuizKey, answers: Answers, passPercent: number): QuizScore {
  const perQuestion: Record<string, boolean> = {};
  let correct = 0;
  for (const q of key) {
    const right = new Set(q.options.filter((o) => o.isCorrect).map((o) => o.id));
    const chosen = new Set(answers[q.id] ?? []);
    const ok = right.size === chosen.size && [...right].every((id) => chosen.has(id));
    perQuestion[q.id] = ok;
    if (ok) correct++;
  }
  const total = key.length;
  const percent = total === 0 ? 0 : Math.round((correct / total) * 100);
  return { correct, total, percent, passed: total > 0 && percent >= passPercent, perQuestion };
}

/**
 * Correct answers are shown only once they can no longer help: after a pass, or
 * when the student has used every attempt.
 */
export function canRevealAnswers(state: { passed: boolean; attemptsUsed: number; maxAttempts: number | null }): boolean {
  return state.passed || (state.maxAttempts !== null && state.attemptsUsed >= state.maxAttempts);
}
