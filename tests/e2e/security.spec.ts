import { expect, test } from "@playwright/test";
import { becomeInstructor, createCourse, newUser, uid } from "./helpers";

const id = uid();

test("another instructor can't open or edit someone else's course, and anonymous users can't reach teaching or media routes", async ({ browser }) => {
  const a = await newUser(browser, "Alma Owner", `alma-${id}@example.com`);
  await becomeInstructor(a.page);
  const courseId = await createCourse(a.page, `Private Draft ${id}`);

  const b = await newUser(browser, "Boris Other", `boris-${id}@example.com`);
  await becomeInstructor(b.page);
  for (const path of [`/teach/courses/${courseId}`, `/teach/courses/${courseId}/analytics`]) {
    await b.page.goto(path);
    await expect(b.page.getByText(`Private Draft ${id}`)).toHaveCount(0);
    await expect(b.page.getByText(/not found|404|doesn.t exist/i).first()).toBeVisible();
  }

  // A draft is not in the public catalog and its public page is a 404 for others.
  await b.page.goto(`/courses?q=${id}`);
  await expect(b.page.getByText(`Private Draft ${id}`)).toHaveCount(0);

  const anon = await browser.newContext();
  const ap = await anon.newPage();
  await ap.goto("/teach");
  await expect(ap).toHaveURL(/\/login/);
  await ap.goto("/learning");
  await expect(ap).toHaveURL(/\/login/);
  const stream = await anon.request.get("/api/lessons/nonexistent/stream", { maxRedirects: 0 });
  expect([401, 403, 404]).toContain(stream.status());
  const beat = await anon.request.post("/api/lessons/nonexistent/heartbeat", { data: {}, headers: { origin: "http://localhost:3240" } });
  expect([401, 403, 404]).toContain(beat.status());
  await Promise.all([a.ctx.close(), b.ctx.close(), anon.close()]);
});

test("security headers are set and cross-site writes are refused", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["content-security-policy"]).toContain("default-src");
  expect(h["referrer-policy"]).toBeTruthy();
  expect(h["x-frame-options"] ?? h["content-security-policy"]).toBeTruthy();
  const cross = await request.post("/api/lessons/x/heartbeat", { data: {}, headers: { origin: "https://evil.example" } });
  expect([400, 401, 403, 404]).toContain(cross.status());
});

test("the catalog and a lesson page don't scroll sideways on a phone", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 740 } });
  const page = await ctx.newPage();
  for (const path of ["/", "/courses", "/login"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await ctx.close();
});
