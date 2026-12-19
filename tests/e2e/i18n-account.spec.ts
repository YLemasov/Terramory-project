import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Interface languages (English by default, Latvian and Russian through the
 * flag menu) and the account settings (change username, change password).
 */

test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString().slice(-7);
const user = { username: `acc_${stamp}`, displayName: "Account Tester", email: `acc_${stamp}@test.local`, password: "first-password-1" };

async function chooseLanguage(page: Page, name: "English" | "Latviešu" | "Русский") {
  await page.getByRole("button", { name: /(Language|Valoda|Язык):/ }).first().click();
  await page.getByRole("button", { name }).click();
}

async function axeViolations(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).exclude(".maplibregl-canvas").analyze();
  return result.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes[0]?.html.slice(0, 160)}`);
}

test("English is the default; the flag menu switches to Latvian and Russian and remembers the choice", async ({ page }) => {
  await page.goto("/explore");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stories" })).toBeVisible();

  await chooseLanguage(page, "Latviešu");
  await expect(page.locator("html")).toHaveAttribute("lang", "lv");
  await expect(page.getByRole("navigation", { name: "Galvenā navigācija" }).getByRole("link", { name: "Stāsti" })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "lv");
  await expect(page).toHaveTitle(/Stāsti|Terramory/);

  await chooseLanguage(page, "Русский");
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await expect(page.getByRole("link", { name: "Истории" }).first()).toBeVisible();
  await page.goto("/about");
  expect(await axeViolations(page)).toEqual([]);

  // The map page has its own switcher.
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Управление картой" })).toBeVisible();
  await chooseLanguage(page, "English");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("navigation", { name: "Map controls" })).toBeVisible();
});

test("the Back button on the sign-in page returns to the previous page", async ({ page }) => {
  await page.goto("/explore");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "About" }).click();
  await page.waitForURL("/about");
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await page.waitForURL(/\/login/);
  await page.getByRole("button", { name: "Back" }).click();
  await page.waitForURL("/about");
});

test("the Back button goes to the map when the sign-in page was opened directly", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/register");
  await page.getByRole("button", { name: "Back" }).click();
  await page.waitForURL("http://localhost:3000/");
  await ctx.close();
});

test("API errors come back in the chosen language", async ({ page }) => {
  await page.context().addCookies([{ name: "terramory_locale", value: "ru", url: "http://localhost:3000" }]);
  await page.goto("/login");
  await page.getByLabel("Эл. почта").fill("nobody@test.local");
  await page.getByLabel("Пароль").fill("wrong-password");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByText("Неверная эл. почта или пароль")).toBeVisible();
});

test("change username and password in the profile settings", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Your name").fill(user.displayName);
  await page.getByLabel("Username").fill(user.username);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("/");

  await page.goto("/me?tab=settings");
  const usernameForm = page.locator("form").filter({ has: page.getByRole("heading", { name: "Username" }) });

  // A taken username is refused.
  await usernameForm.getByLabel("Username").fill("demo");
  await usernameForm.getByRole("button", { name: "Change username" }).click();
  await expect(usernameForm.getByText("This username is taken")).toBeVisible();

  const renamed = `${user.username}_x`;
  await usernameForm.getByLabel("Username").fill(renamed);
  await usernameForm.getByRole("button", { name: "Change username" }).click();
  await expect(usernameForm.getByText(`Username changed to @${renamed}`)).toBeVisible();
  await expect(page.getByText(`@${renamed}`, { exact: false }).first()).toBeVisible();

  const pw = page.locator("form").filter({ has: page.getByRole("heading", { name: "Password" }) });
  // Wrong current password.
  await pw.getByLabel("Current password").fill("not-my-password");
  await pw.getByLabel("New password", { exact: true }).fill("second-password-2");
  await pw.getByLabel("New password again").fill("second-password-2");
  await pw.getByRole("button", { name: "Change password" }).click();
  await expect(pw.getByText("The current password is wrong")).toBeVisible();
  // The two new passwords differ.
  await pw.getByLabel("Current password").fill(user.password);
  await pw.getByLabel("New password again").fill("second-password-3");
  await pw.getByRole("button", { name: "Change password" }).click();
  await expect(pw.getByText("The passwords do not match")).toBeVisible();
  // Success.
  await pw.getByLabel("New password again").fill("second-password-2");
  await pw.getByRole("button", { name: "Change password" }).click();
  await expect(pw.getByText(/Password changed/)).toBeVisible();
  await expect(pw.getByLabel("Current password")).toHaveValue("");

  // This session survives; the old password no longer works, the new one does.
  await page.reload();
  await expect(page.getByText(`@${renamed}`, { exact: false }).first()).toBeVisible();
  const ctx = await page.context().browser()!.newContext();
  const other = await ctx.newPage();
  const login = (password: string) =>
    other.request.post("http://localhost:3000/api/auth/login", {
      data: { email: user.email, password },
      headers: { Origin: "http://localhost:3000" },
    });
  expect((await login(user.password)).status()).toBe(401);
  expect((await login("second-password-2")).status()).toBe(200);
  await ctx.close();
});

test("password change signs out other sessions", async ({ browser }) => {
  const email = `acc2_${stamp}@test.local`;
  const a = await browser.newContext();
  const pa = await a.newPage();
  const reg = await pa.request.post("http://localhost:3000/api/auth/register", {
    data: { username: `acc2_${stamp}`, displayName: "Two Sessions", email, password: "first-password-1" },
    headers: { Origin: "http://localhost:3000" },
  });
  expect(reg.ok()).toBeTruthy();
  const b = await browser.newContext();
  const pb = await b.newPage();
  expect((await pb.request.post("http://localhost:3000/api/auth/login", { data: { email, password: "first-password-1" }, headers: { Origin: "http://localhost:3000" } })).ok()).toBeTruthy();
  expect((await pb.request.get("http://localhost:3000/api/me")).status()).toBe(200);

  const change = await pa.request.post("http://localhost:3000/api/me/password", {
    data: { currentPassword: "first-password-1", newPassword: "second-password-2", confirmPassword: "second-password-2" },
    headers: { Origin: "http://localhost:3000" },
  });
  expect(change.status()).toBe(200);
  expect((await pa.request.get("http://localhost:3000/api/me")).status()).toBe(200);
  expect((await pb.request.get("http://localhost:3000/api/me")).status()).toBe(401);
  await a.close();
  await b.close();
});
