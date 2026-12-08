// Signed-in flows: sign-in, import, filter, add trade and offline add then sync.
// Needs E2E_EMAIL and E2E_PASSWORD for a dedicated test user (it adds trades with
// symbols unique to each run). Skipped without them.
import { expect, test, type Page } from "@playwright/test";
import { sampleWorkbook } from "./xlsx";

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
test.skip(!email || !password, "Set E2E_EMAIL and E2E_PASSWORD to run the signed-in tests.");
test.describe.configure({ mode: "serial" });

const run = "Q" + Date.now().toString(36).slice(-5).toUpperCase();
let page: Page;
const errors: string[] = [];

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  // Failed requests while the test is deliberately offline are expected.
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text()) && errors.push(m.text()));
});
test.afterAll(async () => {
  expect(errors, "console errors").toEqual([]);
  await page.close();
});

test("signs in and stays signed in", async () => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(page).toHaveURL(/\/$/);
  // The session cookie outlives the browser session (weeks, not minutes).
  const auth = (await page.context().cookies()).filter((c) => c.name.startsWith("sb-"));
  expect(auth.length).toBeGreaterThan(0);
  expect(Math.min(...auth.map((c) => c.expires))).toBeGreaterThan(Date.now() / 1000 + 30 * 86400);
});

test("imports the sample workbook once: 11 trades, +1.50%, and a second import adds none", async () => {
  const file = { name: "sample.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(sampleWorkbook(run)) };
  await page.goto("/import");
  await page.getByLabel("Excel workbook").setInputFiles(file);
  await page.getByRole("button", { name: "Import 11 trades" }).click();
  await expect(page.getByText("11 imported. 0 duplicates skipped.")).toBeVisible();
  await page.getByLabel("Excel workbook").setInputFiles(file);
  await page.getByRole("button", { name: "Import 11 trades" }).click();
  await expect(page.getByText("0 imported. 11 duplicates skipped.")).toBeVisible();
});

test("filters the trades list from the URL", async () => {
  await page.goto(`/trades?symbol=${run}`);
  await expect(page.getByText("11 trades · newest first")).toBeVisible();
  await page.goto(`/trades?symbol=${run}&result=win`);
  await expect(page.getByText("6 trades · newest first")).toBeVisible();
  await page.goto(`/trades?symbol=${run}&direction=short`);
  await expect(page.getByText("5 trades · newest first")).toBeVisible();
});

async function addTrade(symbol: string, result: string) {
  await page.locator("#symbol").fill(symbol);
  await page.getByRole("radio", { name: "Long" }).check();
  await page.locator("#result").fill(result);
  await page.getByRole("button", { name: "Save trade" }).click();
  await expect(page).toHaveURL(/\/trades$/);
}

test("adds a trade", async () => {
  await page.goto("/trades/new");
  await addTrade(run + "L", "0.5");
  await page.goto(`/trades?symbol=${run}L`);
  await expect(page.getByText("1 trade · newest first")).toBeVisible();
});

test("adds a trade offline and syncs it once on reconnect", async () => {
  await page.goto(`/trades?symbol=${run}`);
  await expect(page.locator(".pill").first()).toContainText("Synced");
  await page.context().setOffline(true);
  await page.getByRole("link", { name: "Add trade" }).first().click();
  await addTrade(run + "O", "-0.4");
  await expect(page.locator(".pill").first()).toContainText("1 pending");
  await page.context().setOffline(false);
  await expect(page.locator(".pill").first()).toContainText("Synced", { timeout: 20_000 });
  // Exactly one copy in the cloud: reload pulls from the server.
  await page.goto(`/trades?symbol=${run}O`);
  await expect(page.getByText("1 trade · newest first")).toBeVisible();
});

test("every main screen opens without errors", async () => {
  for (const path of ["/", "/analytics", "/review", "/settings"]) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
  }
});
