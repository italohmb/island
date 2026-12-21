import { expect, test, type Page } from "@playwright/test";

const slugs = (page: Page) =>
  page
    .locator("[data-archive] article")
    .evaluateAll((as) => as.map((a) => a.getAttribute("data-slug")));

test.describe("Blog filters and order (US2, FR-011–FR-015, FR-018)", () => {
  test("two tags show only posts with both (AND) and go to the URL", async ({ page }) => {
    await page.goto("/pt/blog");
    await page.locator('button[data-tag="dados"]').click();
    await expect(page).toHaveURL(/\/pt\/blog\?tag=dados$/);
    await page.locator('button[data-tag="engenharia"]').click();
    await expect(page).toHaveURL(/\/pt\/blog\?tag=dados&tag=engenharia$/);
    await expect(page.locator('button[data-tag="dados"]')).toHaveAttribute("aria-pressed", "true");
    expect(await slugs(page)).toEqual(["titulo-longo", "pipelines-de-dados"]);
    await expect(page.locator("[data-results]")).toHaveText("2 posts");
    await expect(page.locator("section[data-year] h2")).toHaveText(["2026 (1)", "2025 (1)"]);
  });

  test("year and month filters", async ({ page }) => {
    await page.goto("/en/blog");
    await page.locator('select[name="year"]').selectOption("2026");
    await expect(page).toHaveURL(/\?year=2026$/);
    expect(await slugs(page)).toHaveLength(4);
    await page.locator('select[name="month"]').selectOption("5");
    await expect(page).toHaveURL(/\?year=2026&month=5$/);
    expect(await slugs(page)).toEqual(["alfa-no-mesmo-dia", "beta-no-mesmo-dia"]);
    await expect(page.locator("[data-results]")).toHaveText("2 posts");
  });

  test("oldest first reverses groups and entries", async ({ page }) => {
    await page.goto("/pt/blog");
    await page.locator('select[name="order"]').selectOption("oldest");
    await expect(page).toHaveURL(/\?order=oldest$/);
    await expect(page.locator("section[data-year]").first()).toHaveAttribute("data-year", "2025");
    const all = await slugs(page);
    expect(all[0]).toBe("primeiros-passos");
    expect(all.at(-1)).toBe("titulo-longo");
  });

  test("a shared URL reproduces the result and Back restores the previous state", async ({
    page,
    context,
  }) => {
    await page.goto("/pt/blog");
    await page.locator('button[data-tag="carreira"]').click();
    await page.locator('select[name="year"]').selectOption("2026");
    await expect(page).toHaveURL(/\?tag=carreira&year=2026$/);
    const expected = await slugs(page);
    expect(expected).toEqual(["titulo-longo", "alfa-no-mesmo-dia", "beta-no-mesmo-dia"]);

    const other = await context.newPage();
    await other.goto(page.url());
    await expect.poll(() => slugs(other)).toEqual(expected);
    await other.close();

    await page.goBack();
    await expect(page).toHaveURL(/\?tag=carreira$/);
    await expect.poll(() => slugs(page)).toHaveLength(4);
    await page.goBack();
    await expect(page).toHaveURL(/\/pt\/blog$/);
    await expect.poll(() => slugs(page)).toHaveLength(8);
  });

  test("quick successive changes on a slow CPU each get their own history entry", async ({
    page,
  }) => {
    // Regression for issue #46: with a busy CPU the two changes used to land in one React commit,
    // so router.push wrote a single history entry and Back skipped the "tag only" state.
    await page.goto("/pt/blog");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 20 });
    await page.locator('button[data-tag="carreira"]').click();
    await page.locator('select[name="year"]').selectOption("2026");
    await expect(page).toHaveURL(/\?tag=carreira&year=2026$/);
    await page.goBack();
    await expect(page).toHaveURL(/\?tag=carreira$/);
    await expect.poll(() => slugs(page)).toHaveLength(4);
    await page.goBack();
    await expect(page).toHaveURL(/\/pt\/blog$/);
    await expect.poll(() => slugs(page)).toHaveLength(8);
  });

  test("empty state offers to clear the filters", async ({ page }) => {
    await page.goto("/pt/blog?tag=ideias&year=2025");
    await expect(page.locator("[data-empty-state]")).toBeVisible();
    await expect(page.locator("[data-results]")).toHaveText("0 posts");
    await page.locator("[data-empty-state] button").click();
    await expect(page).toHaveURL(/\/pt\/blog$/);
    await expect.poll(() => slugs(page)).toHaveLength(8);
  });

  test("language switch keeps the filters", async ({ page }) => {
    await page.goto("/pt/blog?tag=dados&order=oldest");
    await expect.poll(() => slugs(page)).toHaveLength(4);
    await page.locator('header a[data-locale="en"]').click();
    await expect(page).toHaveURL(/\/en\/blog\?tag=dados&order=oldest$/);
    await expect(page.locator('button[data-tag="dados"]')).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(() => slugs(page))
      .toEqual(["primeiros-passos", "pipelines-de-dados", "carreira-em-dados", "titulo-longo"]);
  });

  test("invalid parameters are ignored", async ({ page }) => {
    await page.goto("/pt/blog?tag=nao-existe&year=abc&month=3&order=x");
    await expect.poll(() => slugs(page)).toHaveLength(8);
    await expect(page.locator("section[data-year]").first()).toHaveAttribute("data-year", "2026");
  });

  test("controls work with the keyboard", async ({ page }) => {
    await page.goto("/pt/blog");
    await page.locator('button[data-tag="ideias"]').focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\?tag=ideias$/);
    await expect(page.locator("[data-results]")).toHaveText("1 post");
  });
});
