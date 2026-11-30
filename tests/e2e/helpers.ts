import { expect, type Browser, type Page } from "@playwright/test";
import path from "node:path";

export const uid = () => Math.random().toString(36).slice(2, 8);
export const PASSWORD = "correct-horse-1";
export const SAMPLE_VIDEO = path.resolve("tests/fixtures/sample.webm");

export async function register(page: Page, name: string, email: string) {
  await page.goto("/register");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).not.toHaveURL(/\/register/);
}

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

export async function newUser(browser: Browser, name: string, email: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await register(page, name, email);
  return { ctx, page };
}

export async function becomeInstructor(page: Page) {
  await page.goto("/teach/start");
  await page.getByLabel("Headline").fill("Teaching things I know well");
  await page.getByRole("button", { name: "Create instructor profile" }).click();
  await expect(page).toHaveURL(/\/teach$/);
}

export async function createCourse(page: Page, title: string) {
  await page.goto("/teach/courses/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("One-line summary").fill("A short course built in the browser test");
  await page.getByLabel("Topic").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Create course" }).click();
  await expect(page).toHaveURL(/\/teach\/courses\/(?!new)[a-z0-9]+$/);
  return page.url().split("/").pop()!;
}

export async function addLesson(page: Page, title: string, type: "Video" | "Reading" | "Quiz") {
  await page.getByPlaceholder("New lesson title").first().fill(title);
  await page.getByLabel("Lesson type").first().selectOption({ label: type });
  await page.getByRole("button", { name: "Add lesson" }).first().click();
  // The app opens the new lesson's editor; return to the course outline afterwards.
  await expect(page).toHaveURL(/\/teach\/courses\/[a-z0-9]+\/lessons\/[a-z0-9]+$/);
  await page.goto(new URL(page.url()).pathname.replace(/\/lessons\/[a-z0-9]+$/, ""));
  await expect(page.getByRole("link", { name: title })).toBeVisible();
}
