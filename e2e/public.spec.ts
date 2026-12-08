// Runs without an account: sign-in gate, headers, PWA manifest, offline page.
import { expect, test } from "@playwright/test";

test("signed-out pages redirect to the sign-in page", async ({ page }) => {
  for (const path of ["/", "/trades", "/trades/new", "/analytics", "/review", "/settings", "/import"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login$/);
  }
  await expect(page.getByRole("heading", { name: "Sign in to TradeMetrics" })).toBeVisible();
});

test("signed-out API calls get 401, not a page", async ({ request }) => {
  const res = await request.get("/api/sync");
  expect(res.status()).toBe(401);
  expect(await res.json()).toHaveProperty("error");
  expect((await request.post("/api/reviews", { data: {} })).status()).toBe(401);
});

test("sends the security headers", async ({ request }) => {
  const headers = (await request.get("/login")).headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});

test("the sign-in form is labelled, keyboard operable and error free", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/login");
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await page.getByLabel("Email").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeFocused();
  expect(errors).toEqual([]);
});

test("the manifest makes the app installable", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ name: "TradeMetrics", display: "standalone", start_url: "/" });
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const icon of manifest.icons) {
    const res = await request.get(icon.src);
    expect(res.status(), icon.src).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
  }
  expect(manifest.shortcuts[0]).toMatchObject({ url: "/trades/new" });
  expect((await request.get("/sw.js")).status()).toBe(200);
});

test("the offline page explains what to do", async ({ page }) => {
  await page.goto("/offline");
  await expect(page.getByRole("heading", { name: "You’re offline" })).toBeVisible();
});
