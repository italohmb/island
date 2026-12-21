import { expect, test } from "@playwright/test";

// Issue #14: a 404 on /favicon.ico logged a console error and cost 4 points in
// Lighthouse Best Practices ("errors-in-console") on every page.
test.describe("favicon and console errors (#14)", () => {
  test("/favicon.ico is served", async ({ request }) => {
    const res = await request.get("/favicon.ico");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toMatch(/image\//);
  });

  for (const path of [
    "/pt",
    "/en",
    "/pt/about",
    "/en/about",
    "/pt/blog",
    "/en/blog",
    "/pt/blog/codigo-e-imagem",
    "/en/blog/codigo-e-imagem",
  ]) {
    test(`${path} declares an icon and logs no console errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });
      page.on("response", (res) => {
        if (res.status() >= 400) errors.push(`${res.status()} ${res.url()}`);
      });
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(page.locator('link[rel="icon"]').first()).toBeAttached();
      expect(errors).toEqual([]);
    });
  }
});
