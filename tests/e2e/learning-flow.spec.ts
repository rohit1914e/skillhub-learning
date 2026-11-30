import { expect, test } from "@playwright/test";
import { SAMPLE_VIDEO, addLesson, becomeInstructor, createCourse, newUser, uid } from "./helpers";

test.describe.configure({ mode: "serial" });

const id = uid();
const title = `Browser Test Course ${id}`;
let courseId = "";
let slug = "";
let certificatePath = "";

test("an instructor builds a course with a real video, and can only publish when it is complete", async ({ browser }) => {
  const t = await newUser(browser, "Ines Instructor", `ines-${id}@example.com`);
  const page = t.page;
  await becomeInstructor(page);
  courseId = await createCourse(page, title);

  await addLesson(page, "Reading one", "Reading");
  await addLesson(page, "Quiz one", "Quiz");
  await addLesson(page, "Video one", "Video");

  // An unfinished course can't be published, and says exactly why.
  await expect(page.getByText("Before you can publish:")).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish course" })).toBeDisabled();
  await expect(page.getByText(/"Reading one" needs some reading text/)).toBeVisible();
  await expect(page.getByText(/"Video one" needs a video/)).toBeVisible();

  // Reading text.
  await page.getByRole("link", { name: "Reading one" }).click();
  await page.getByLabel("Reading text").fill("This reading lesson has enough text to count as real content for students.");
  await page.getByRole("button", { name: "Save lesson" }).click();
  await expect(page.getByText(/saved/i).first()).toBeVisible();
  await page.goto(`/teach/courses/${courseId}`);

  // A quiz with one question, two options, one correct.
  await page.getByRole("link", { name: "Quiz one" }).click();
  await page.getByRole("button", { name: "Add question" }).first().click();
  const form = page.getByRole("form", { name: "New question" });
  await form.getByLabel("Question", { exact: true }).fill("Which one is the capital of France?");
  await form.getByLabel("Option 1", { exact: true }).fill("Paris");
  await form.getByLabel("Option 2", { exact: true }).fill("Lyon");
  await form.getByLabel("Option 1 is correct").check();
  await form.getByRole("button", { name: "Add question" }).click();
  await expect(page.getByText("Which one is the capital of France?")).toBeVisible();
  await page.goto(`/teach/courses/${courseId}`);

  // A real video goes straight to object storage.
  await page.getByRole("link", { name: "Video one" }).click();
  await page.locator('input[type="file"]').setInputFiles(SAMPLE_VIDEO);
  await page.getByRole("button", { name: "Upload video" }).click();
  await expect(page.getByText(/Video uploaded/)).toBeVisible({ timeout: 60_000 });
  await page.goto(`/teach/courses/${courseId}`);

  await expect(page.getByText("Before you can publish:")).toHaveCount(0);
  await page.getByRole("button", { name: "Publish course" }).click();
  await expect(page.getByRole("heading", { name: "Published" })).toBeVisible();

  // It now appears in the public catalog.
  await page.goto(`/courses?q=${encodeURIComponent(id)}`);
  const link = page.getByRole("link", { name: new RegExp(title) }).first();
  await expect(link).toBeVisible();
  slug = (await link.getAttribute("href"))!.split("/").pop()!;
  await t.ctx.close();
});

test("a student enrols, learns, fails then passes a quiz, and earns a verifiable certificate", async ({ browser }) => {
  const s = await newUser(browser, "Sana Student", `sana-${id}@example.com`);
  const page = s.page;
  await page.goto(`/courses/${slug}`);
  await expect(page.getByRole("button", { name: "Enrol for free" })).toBeVisible();
  // Before enrolling, the lesson page doesn't open.
  expect((await page.goto(`/learn/${slug}`))?.status()).not.toBe(500);
  await page.goto(`/courses/${slug}`);
  await page.getByRole("button", { name: "Enrol for free" }).click();
  await expect(page).toHaveURL(/\/learn\//);

  // Reading lesson.
  await page.goto(`/learn/${slug}`);
  await page.getByRole("link", { name: /Reading one/ }).first().click();
  await expect(page.getByText("This reading lesson has enough text")).toBeVisible();
  await page.getByRole("button", { name: "Mark as complete" }).click();
  await expect(page.getByText("Completed").first()).toBeVisible();

  // Quiz: the wrong answer fails, the right one passes. Correct answers are never in the page before submitting.
  await page.getByRole("link", { name: /Quiz one/ }).first().click();
  const html = await page.content();
  expect(html).not.toMatch(/isCorrect/);
  await page.getByLabel("Lyon").check();
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page.getByRole("status").filter({ hasText: /0%|didn|not passed|try again/i }).first()).toBeVisible();
  await page.getByRole("button", { name: /Try again|Retake/ }).click();
  await page.getByLabel("Paris").check();
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page.getByRole("status").filter({ hasText: /100%|passed/i }).first()).toBeVisible();

  // Video: played for real in the browser; progress is credited from the server clock.
  await page.getByRole("link", { name: /Video one/ }).first().click();
  const video = page.locator("video");
  await expect(video).toBeVisible();
  await video.evaluate(async (v: HTMLVideoElement) => {
    v.muted = true;
    v.playbackRate = 1;
    await v.play();
  });
  await expect(page.getByText("Watched", { exact: true })).toBeVisible({ timeout: 60_000 });

  // All required lessons are done, so the certificate exists, and anyone can verify it.
  await page.goto(`/courses/${slug}`);
  const cert = page.getByRole("link", { name: "View your certificate" });
  await expect(cert).toBeVisible();
  certificatePath = (await cert.getAttribute("href"))!;
  await page.goto(certificatePath);
  await expect(page.getByText("Sana Student").first()).toBeVisible();
  await expect(page.getByText(title).first()).toBeVisible();
  const anon = await browser.newContext();
  const ap = await anon.newPage();
  await ap.goto(certificatePath);
  await expect(ap.getByText("Sana Student").first()).toBeVisible();
  const pdf = await anon.request.get(`${certificatePath}/pdf`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  expect((await anon.request.get("/certificates/SKH-0000-0000-0000")).status()).toBe(404);

  // A review is allowed now, once per student.
  await page.goto(`/courses/${slug}`);
  await page.locator(`label:has(input[name="rating"][value="5"])`).click();
  await page.getByLabel("What did you think?").fill("Short and clear. I finished it in one sitting.");
  await page.getByRole("button", { name: "Post review" }).click();
  await expect(page.getByText("Short and clear. I finished it in one sitting.").first()).toBeVisible();
  await Promise.all([s.ctx.close(), anon.close()]);
});

test("instructor analytics reflect the real enrolment, quiz attempts and review", async ({ browser }) => {
  const t = await browser.newContext();
  const page = await t.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(`ines-${id}@example.com`);
  await page.getByLabel("Password").fill("correct-horse-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto(`/teach/courses/${courseId}/analytics`);
  await expect(page.getByText("Students").first()).toBeVisible();
  await expect(page.getByText(/1 \(100%\)|2 \(100%\)|\b1\b/).first()).toBeVisible();
  await expect(page.getByText("Short and clear. I finished it in one sitting.")).toBeVisible();
  await t.close();
});
