import { expect, test } from "@playwright/test";
import { blockStorage, recordThemeClasses, themeLog } from "./helpers.ts";

test.describe("theme (FR-008 – FR-012, SC-003)", () => {
  for (const scheme of ["dark", "light"] as const) {
    for (const url of ["/pt", "/en/about", "/pt/unknown"]) {
      test(`OS ${scheme}, nothing saved: ${url} is ${scheme} from first paint`, async ({
        browser,
      }) => {
        const context = await browser.newContext({ colorScheme: scheme });
        const page = await context.newPage();
        await recordThemeClasses(page);
        await page.goto(url);
        const log = await themeLog(page);
        expect(log[0]).toBe(scheme);
        expect(new Set(log)).toEqual(new Set([scheme]));
        await context.close();
      });
    }
  }

  test("/ (JS on) shows the OS theme before redirecting", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "dark" });
    const page = await context.newPage();
    // A 204 answer cancels the redirect navigation, so "/" stays in the tab for inspection.
    // The intercepted request is the explicit signal that the head script ran (issue #28).
    const redirect = new Promise<void>((resolve) =>
      page.route(/\/(pt|en)$/, (route) => {
        resolve();
        return route.fulfill({ status: 204 });
      }),
    );
    await page.goto("/", { waitUntil: "commit" });
    await redirect;
    // Parsing may stop once the redirect starts (before the theme script in <body> runs), so
    // assert the applied tokens: the dark class or the prefers-color-scheme fallback.
    // Poll with evaluate, not waitForFunction: its default requestAnimationFrame polling stalls
    // while "/" is hidden mid-redirect and never paints (issue #28).
    await expect
      .poll(() =>
        page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(),
        ),
      )
      .not.toBe("");
    const state = await page.evaluate(() => ({
      path: location.pathname,
      bg: getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(),
    }));
    expect(state).toEqual({ path: "/", bg: "#0c0c0e" });
    await context.close();
  });

  test("toggle switches, persists across reload and pages, wins over the OS", async ({
    browser,
  }) => {
    const context = await browser.newContext({ colorScheme: "light" });
    const page = await context.newPage();
    await recordThemeClasses(page);
    await page.goto("/pt");
    await expect(page.locator("html")).toHaveClass(/light/);
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("island:theme"))).toBe("dark");

    await page.reload();
    expect(new Set(await themeLog(page))).toEqual(new Set(["dark"]));

    await page.goto("/pt/about");
    expect(new Set(await themeLog(page))).toEqual(new Set(["dark"]));
    await context.close();
  });

  test("follows a live OS change while nothing is saved", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "light" });
    const page = await context.newPage();
    await page.goto("/pt");
    await expect(page.locator("html")).toHaveClass(/light/);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveClass(/dark/);
    await context.close();
  });

  test("ignores OS changes once a choice is saved", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "light" });
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem("island:theme", "light"));
    await page.goto("/pt");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForTimeout(200);
    await expect(page.locator("html")).toHaveClass(/light/);
    await context.close();
  });

  test("storage blocked: follows the OS on every load", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "dark" });
    await blockStorage(context);
    const page = await context.newPage();
    await page.goto("/pt");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveClass(/light/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await context.close();
  });

  test("JavaScript off: dark OS gives dark colors", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "dark", javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/pt");
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe("rgb(12, 12, 14)");
    await context.close();
  });

  for (const [locale, toDark] of [
    ["pt", "Mudar para o tema escuro"],
    ["en", "Switch to dark theme"],
  ] as const) {
    test(`button states its action and works by keyboard (${locale})`, async ({ browser }) => {
      const context = await browser.newContext({ colorScheme: "light" });
      const page = await context.newPage();
      await page.goto(`/${locale}`);
      const button = page.getByRole("button", { name: toDark });
      await expect(button).toBeVisible();
      await button.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("html")).toHaveClass(/dark/);
      await context.close();
    });
  }
});
