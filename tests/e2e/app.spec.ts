import { expect, test, type Page } from "@playwright/test";

const shot = (page: Page, name: string) => page.screenshot({ path: `docs/screenshots/${name}.png` });

async function waitForMap(page: Page) {
  await expect(page.locator(".maplibregl-canvas").first()).toBeVisible();
  await expect(page.getByText(/in view/).first()).toBeVisible();
  await page.waitForTimeout(2500); // let tiles render for screenshots
}

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
}

test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString().slice(-7);
const user = { username: `e2e_${stamp}`, displayName: "E2E Tester", email: `e2e_${stamp}@test.local`, password: "password123" };
let memoryUrl = "";

test("map loads with public demo stories (light theme)", async ({ page }) => {
  await setTheme(page, "light");
  await page.goto("/");
  await waitForMap(page);
  await expect(page.getByRole("navigation", { name: "Map controls" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Map controls" }).getByText(/\d+ stories · \d+ storytellers in view/)).toBeVisible();
  await shot(page, "01-map-light");
});

test("map in dark theme", async ({ page }) => {
  await setTheme(page, "dark");
  await page.goto("/");
  await waitForMap(page);
  await expect(page.locator("html")).toHaveClass(/dark/);
  await shot(page, "02-map-dark");
});

test("random story opens the story panel with reactions", async ({ page }) => {
  await setTheme(page, "light");
  await page.goto("/");
  await waitForMap(page);
  await page.getByRole("button", { name: "Random story" }).first().click();
  const panel = page.getByRole("complementary").filter({ has: page.getByRole("heading", { name: "Story", exact: true }) });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("list", { name: "Reactions" })).toBeVisible();
  await page.waitForTimeout(7000); // the map flies to the story; let the tiles load for the screenshot
  await shot(page, "03-story-panel");
});

test("accessible list view and story page are server-rendered with metadata", async ({ page }) => {
  await page.goto("/explore");
  await expect(page.getByRole("heading", { level: 1, name: /Stories from around the world/ })).toBeVisible();
  await expect(page.getByRole("article").first()).toBeVisible();
  await shot(page, "04-explore-list");
  await page.goto("/explore?q=pigeons");
  await page.getByRole("link", { name: "A proposal interrupted by pigeons" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "A proposal interrupted by pigeons");
  await page.waitForTimeout(4000);
  await shot(page, "05-story-page");
});

test("register, create a private memory, then publish it", async ({ page }) => {
  await setTheme(page, "light");
  await page.goto("/register");
  await page.getByLabel("Your name").fill(user.displayName);
  await page.getByLabel("Username").fill(user.username);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await shot(page, "06-register");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("/");
  await waitForMap(page);
  await expect(page.getByRole("link", { name: /Your profile/ }).first()).toBeVisible();

  await page.getByRole("button", { name: "Add a memory" }).first().click();
  const form = page.getByRole("complementary").filter({ has: page.getByRole("heading", { name: "New memory" }) });
  await expect(form).toBeVisible();
  await form.getByLabel("Title").fill("E2E: picnic by the river");
  await form.getByLabel("Your story").fill("We forgot the bread but had three kinds of cheese. Nobody complained.");
  await form.getByLabel("When did it happen?").fill("2023-07-15");
  await form.getByText("Friendship").click();
  await form.getByLabel("Place name or address").fill("Riverside park");
  await form.locator('input[type="file"]').setInputFiles("tests/e2e/fixtures/sunset-with-gps.jpg");
  await form.getByLabel("Description of photo 1 (alt text)").fill("Sunset over the river");
  await page.waitForTimeout(800);
  await shot(page, "07-create-form");
  await form.getByRole("button", { name: "Save memory" }).click();

  const story = page.getByRole("complementary").filter({ has: page.getByRole("heading", { name: "Story", exact: true }) });
  await expect(story.getByRole("heading", { name: "E2E: picnic by the river" })).toBeVisible();
  await expect(story.getByText("Private", { exact: true })).toBeVisible();
  await expect(story.getByRole("img", { name: "Sunset over the river" })).toBeVisible();
  // Private memories switch the map to "My memories".
  await expect(page.getByRole("radio", { name: "My memories" }).first()).toHaveAttribute("aria-checked", "true");

  await story.getByRole("button", { name: "Publish" }).click();
  await expect(story.getByText("Public", { exact: true })).toBeVisible();
  memoryUrl = (await story.getByRole("link", { name: "E2E: picnic by the river" }).getAttribute("href"))!;
  expect(memoryUrl).toMatch(/^\/memories\//);
});

test("another user reacts to and saves the new public memory; private stays hidden", async ({ page, request }) => {
  expect(memoryUrl).not.toBe("");
  await page.goto("/login");
  await page.getByLabel("Email").fill("demo@terramory.local");
  await page.getByLabel("Password").fill("demo-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
  await page.goto(memoryUrl);
  const touching = page.getByRole("button", { name: /^Touching: 0/ });
  await touching.click();
  await expect(page.getByRole("button", { name: /^Touching: 1 \(your reaction/ })).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, "08-story-page-reacted");

  // An anonymous API client must not see private memories at all.
  const res = await request.get("/api/memories?mode=explore&pageSize=50&q=Saying%20goodbye");
  const body = await res.json();
  expect(body.items.find((m: { title: string }) => m.title === "Saying goodbye to Max")).toBeUndefined();
});

test("a slow reaction response does not undo a later Save (state race)", async ({ page }) => {
  expect(memoryUrl).not.toBe("");
  await signIn(page, user.email, user.password);
  await page.goto(memoryUrl);
  // Hold the reaction response back so that "Save" finishes first.
  await page.route("**/api/memories/*/reaction", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.getByRole("button", { name: /^Funny: 0/ }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Funny: 1 \(your reaction/ })).toBeVisible();
  await page.waitForTimeout(2500); // the delayed reaction response has arrived by now
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await page.unroute("**/api/memories/*/reaction");
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

test("clicking the map drops a pin and opens the memory form there", async ({ page }) => {
  await setTheme(page, "light");
  await signIn(page, user.email, user.password);
  await waitForMap(page);
  await page.mouse.click(900, 620); // somewhere over Africa at world zoom, away from markers
  await expect(page.getByText("Something happened here?")).toBeVisible();
  await page.getByRole("button", { name: "Write a memory" }).click();
  const form = page.getByRole("complementary").filter({ has: page.getByRole("heading", { name: "New memory" }) });
  await expect(form.getByText(/° [NS], .*° [EW]/)).toBeVisible();
  await form.getByRole("button", { name: "Cancel" }).click();
  await expect(form).toBeHidden();
});

test("the author can edit and delete the memory", async ({ page }) => {
  expect(memoryUrl).not.toBe("");
  await signIn(page, user.email, user.password);
  await page.goto(`${memoryUrl}/edit`);
  await expect(page.getByRole("heading", { level: 1, name: "Edit memory" })).toBeVisible();
  await page.getByLabel("Title").fill("E2E: picnic by the river (edited)");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.waitForURL(memoryUrl);
  await expect(page.getByRole("heading", { level: 1, name: "E2E: picnic by the river (edited)" })).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await page.waitForURL("/me");
  const res = await page.request.get(`/api${memoryUrl}`);
  expect(res.status()).toBe(404);
});

test("another user cannot open the edit page of someone else's memory", async ({ page }) => {
  await signIn(page, "mira@terramory.local", "demo-password-123");
  await page.goto("/explore?q=tram");
  const link = page.getByRole("link", { name: "The night the tram stopped in the snow" });
  const href = await link.getAttribute("href");
  const res = await page.goto(`${href}/edit`);
  expect(res?.status()).toBe(404);
});

test("profile shows statistics and timeline", async ({ page }) => {
  await signIn(page, "demo@terramory.local", "demo-password-123");
  await page.goto("/me");
  await expect(page.getByRole("heading", { level: 1, name: "Demo Traveller" })).toBeVisible();
  await expect(page.getByText("Countries")).toBeVisible();
  await shot(page, "09-profile-timeline");
  await page.getByRole("link", { name: "Statistics" }).click();
  await expect(page.getByText("Memories by category")).toBeVisible();
  await shot(page, "10-profile-stats");
});

test("mobile layout uses a bottom sheet", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  await page.goto("/");
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "docs/screenshots/11-mobile-map.png" });
  await page.getByRole("button", { name: "Random story" }).click();
  await expect(page.getByRole("heading", { name: "Story", exact: true })).toBeVisible();
  await page.waitForTimeout(5000);
  await page.screenshot({ path: "docs/screenshots/12-mobile-story-sheet.png" });
  await ctx.close();
});
