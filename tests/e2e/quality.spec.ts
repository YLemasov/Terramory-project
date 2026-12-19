import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

/**
 * Quality gates that are easy to break unnoticed:
 *  - automated WCAG 2.1 A/AA checks (axe-core) on every page, in both themes;
 *  - no horizontal scrolling at phone, tablet and desktop widths.
 * Needs the seeded demo data (`npm run setup`).
 */

const VIEWPORTS = [
  { name: "phone", width: 360, height: 740, isMobile: true },
  { name: "tablet", width: 768, height: 1024, isMobile: true },
  { name: "desktop", width: 1440, height: 900, isMobile: false },
] as const;

async function storyPath(page: Page) {
  await page.goto("/explore");
  const href = await page.locator('main a[href^="/memories/"]').first().getAttribute("href");
  expect(href).toBeTruthy();
  return href!;
}

type StorageState = Exclude<BrowserContextOptions["storageState"], string | undefined>;
let signedIn: StorageState | undefined;

/** Signs in once per run and reuses the session cookie (sign-in is rate limited). */
test.beforeAll(async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill("demo@terramory.local");
  await page.getByLabel("Password").fill("demo-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  signedIn = await ctx.storageState();
  await ctx.close();
});

async function axe(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    // The WebGL map canvas is covered by the list view and /explore; MapLibre's own controls are tested.
    .exclude(".maplibregl-canvas")
    .analyze();
  return result.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help} — ${v.nodes
        .slice(0, 3)
        .map((n) => `${n.html.slice(0, 160)} [${(n.any[0]?.message ?? n.failureSummary ?? "").split("\n")[0].slice(0, 160)}]`)
        .join(" | ")}`,
  );
}

async function noHorizontalScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  return scroll <= client + 1;
}

async function newPage(browser: Browser, vp: (typeof VIEWPORTS)[number], theme: "light" | "dark", auth = false) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    isMobile: vp.isMobile,
    hasTouch: vp.isMobile,
    storageState: auth ? signedIn : undefined,
  });
  await ctx.addInitScript((t) => localStorage.setItem("theme", t), theme);
  return { ctx, page: await ctx.newPage() };
}

const PUBLIC_PAGES = ["/", "/explore", "/about", "/login", "/register", "STORY", "/does-not-exist"];
const PRIVATE_PAGES = ["/me", "/me?tab=private", "/me?tab=stats", "/me?tab=settings", "STORY_EDIT"];

for (const theme of ["light", "dark"] as const) {
  test(`accessibility (axe, WCAG 2.1 AA) — ${theme} theme`, async ({ browser }) => {
    const { ctx, page } = await newPage(browser, VIEWPORTS[2], theme);
    const story = await storyPath(page);
    const problems: string[] = [];
    for (const p of PUBLIC_PAGES) {
      const url = p === "STORY" ? story : p;
      await page.goto(url);
      if (url === "/") await expect(page.getByText(/in view/).first()).toBeVisible();
      for (const v of await axe(page)) problems.push(`${url}: ${v}`);
    }
    await ctx.close();

    const signed = await newPage(browser, VIEWPORTS[2], theme, true);
    const mine = await signed.page.request.get("/api/memories?mode=mine&pageSize=1").then((r) => r.json());
    for (const p of PRIVATE_PAGES) {
      const url = p === "STORY_EDIT" ? `/memories/${mine.items[0].id}/edit` : p;
      await signed.page.goto(url);
      for (const v of await axe(signed.page)) problems.push(`${url}: ${v}`);
    }
    // Map with an open story panel and the create form.
    const page2 = signed.page;
    await page2.goto("/");
    // Several random stories, because categories, photos and reactions differ between them.
    for (let i = 0; i < 5; i++) {
      await page2.getByRole("button", { name: "Random story" }).first().click();
      await expect(page2.getByRole("heading", { name: "Story", exact: true })).toBeVisible();
      await page2.waitForTimeout(600);
      for (const v of await axe(page2)) problems.push(`/ (story panel): ${v}`);
    }
    await page2.getByRole("button", { name: /add a memory/i }).first().click();
    await expect(page2.getByLabel("Title")).toBeVisible();
    for (const v of await axe(page2)) problems.push(`/ (create form): ${v}`);
    await signed.ctx.close();
    expect(problems, problems.join("\n")).toEqual([]);
  });
}

test("no horizontal scrolling on phone, tablet and desktop", async ({ browser }) => {
  const overflow: string[] = [];
  for (const vp of VIEWPORTS) {
    const { ctx, page } = await newPage(browser, vp, "light");
    const story = await storyPath(page);
    for (const p of PUBLIC_PAGES) {
      const url = p === "STORY" ? story : p;
      await page.goto(url);
      if (!(await noHorizontalScroll(page))) overflow.push(`${vp.name} ${url}`);
    }
    await ctx.close();
    const signed = await newPage(browser, vp, "light", true);
    for (const p of ["/me", "/me?tab=stats", "/me?tab=timeline", "/?mode=mine"]) {
      await signed.page.goto(p);
      if (!(await noHorizontalScroll(signed.page))) overflow.push(`${vp.name} ${p}`);
    }
    await signed.ctx.close();
  }
  expect(overflow, overflow.join("\n")).toEqual([]);
});
