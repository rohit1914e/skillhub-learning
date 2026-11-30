// README screenshots. Needs the S3 emulator, a dev server and the demo seed:
//   npm run s3:dev    npm run db:seed    npm run dev    npm run screenshots
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3140";
const OUT = "docs/screenshots";
const browser = await chromium.launch();
const shot = async (page, name, opts = {}) => {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.png`, ...opts });
  console.log("saved", name);
};
async function signIn(ctx, email) {
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("skillhub-demo-2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForFunction(() => !location.pathname.startsWith("/login"), null, { timeout: 120_000 });
  return page;
}

const student = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await signIn(student, "meera@example.com");
await page.goto(`${BASE}/courses`);
await shot(page, "catalog", { fullPage: true });
await page.getByRole("link", { name: /Data Analysis with Python/ }).first().click();
await page.waitForURL(/\/courses\//);
await shot(page, "course", { fullPage: true });
await page.goto(`${BASE}/learning`);
await shot(page, "learning", { fullPage: true });

// Certificate (found from the course page) and the player on the first video lesson.
await page.getByRole("link", { name: "Data Analysis with Python" }).first().click().catch(() => {});
await page.goto(`${BASE}/courses`);
await page.getByRole("link", { name: /Data Analysis with Python/ }).first().click();
await page.waitForURL(/\/courses\//);
const certHref = await page.getByRole("link", { name: "View your certificate" }).getAttribute("href");
await page.getByRole("link", { name: /What analysis is, and is not/ }).first().click();
await page.waitForURL(/\/learn\//);
await page.locator("video").first().waitFor({ timeout: 30_000 }).catch(() => {});
await shot(page, "player");
await page.goto(`${BASE}${certHref}`);
await shot(page, "certificate", { fullPage: true });

const teacher = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const t = await signIn(teacher, "anita@skillhub.dev");
await t.goto(`${BASE}/teach`);
await shot(t, "teach", { fullPage: true });
await t.getByRole("link", { name: /Data Analysis with Python/ }).first().click();
await t.waitForURL(/\/teach\/courses\//);
await shot(t, "builder", { fullPage: true });
await t.goto(t.url().replace(/\/?$/, "/analytics"));
await shot(t, "analytics", { fullPage: true });

const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await phone.addCookies(await student.cookies());
const m = await phone.newPage();
await m.goto(`${BASE}/courses`);
await shot(m, "mobile-catalog");
await browser.close();
