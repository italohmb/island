// npm run cv:pdf [-- --stale] — prints /{locale}/about to public/cv-{locale}.pdf with Playwright
// and records the input hashes. `--stale` prints only the out-of-date locales (Spec 003 R9), so an
// unchanged PDF keeps its bytes. Run locally only; never in CI or on Vercel (Principle I).
import { spawn, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { PRODUCTION_URL } from "../src/config/site.ts";
import ptMessages from "../messages/pt.json" with { type: "json" };
import enMessages from "../messages/en.json" with { type: "json" };
import { CV_LOCALES, HASH_FILE, computeCvHashes, pdfPath, staleLocales } from "./lib/cv-hash.ts";

const PORT = 3200;
const root = process.cwd();
const env = { ...process.env, NEXT_PUBLIC_SITE_URL: PRODUCTION_URL };
const titles = { pt: ptMessages.cv.pdfTitle, en: enMessages.cv.pdfTitle };

const locales = process.argv.includes("--stale") ? staleLocales(root) : [...CV_LOCALES];
if (locales.length === 0) {
  console.log("CV PDFs are up to date; nothing to print.");
  process.exit(0);
}

const build = spawnSync("npm", ["run", "build"], { stdio: "inherit", env });
if (build.status !== 0) process.exit(build.status ?? 1);

const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
  env,
  stdio: "ignore",
  detached: true,
});

async function waitForServer(url: string) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`server did not start at ${url}`);
}

try {
  await waitForServer(`http://localhost:${PORT}/pt/about`);
  const browser = await chromium.launch();
  const context = await browser.newContext({ colorScheme: "light" });
  for (const locale of locales) {
    const page = await context.newPage();
    await page.goto(`http://localhost:${PORT}/${locale}/about`, { waitUntil: "networkidle" });
    await page.emulateMedia({ media: "print" });
    await page.evaluate((title) => {
      document.title = title;
    }, titles[locale]);
    await page.pdf({
      path: join(root, pdfPath(locale)),
      format: "A4",
      preferCSSPageSize: true,
      printBackground: false,
      tagged: true,
      outline: false,
    });
    console.log(`wrote ${pdfPath(locale)}`);
    await page.close();
  }
  await browser.close();
  writeFileSync(join(root, HASH_FILE), `${JSON.stringify(computeCvHashes(root), null, 2)}\n`);
  console.log(`wrote ${HASH_FILE}`);
} finally {
  if (server.pid) process.kill(-server.pid);
}
