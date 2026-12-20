import { describe, expect, it } from "vitest";
import {
  checkJsonPreservation,
  checkPostPreservation,
} from "../../src/lib/translation/preserve.ts";

const data = { date: "2026-12-01", tags: ["a", "b"], published: true };
const PT = `Texto com \`npm run dev\` e um [link](https://example.com/a).

![Diagrama](/blog/x/d.png)

\`\`\`ts
const answer = 42;
\`\`\`

<Callout type="info" title="Atenção" level={2}>Cuidado</Callout>
`;
const EN = `Text with \`npm run dev\` and a [link](https://example.com/a).

![Diagram](/blog/x/d.png)

\`\`\`ts
const answer = 42;
\`\`\`

<Callout type="info" title="Heads up" level={2}>Careful</Callout>
`;
const post = (body: string, d: Record<string, unknown> = data) => ({ data: d, body });

describe("post preservation (data-model.md Preservation profile)", () => {
  it("accepts translated prose, alt text and title attributes", () => {
    expect(checkPostPreservation(post(PT), post(EN))).toEqual([]);
  });

  it("rejects a changed code block", () => {
    const problems = checkPostPreservation(post(PT), post(EN.replace("= 42", "= 43")));
    expect(problems[0]).toMatch(/^code #1 differs/);
  });

  it("rejects a changed code language", () => {
    expect(checkPostPreservation(post(PT), post(EN.replace("```ts", "```js")))[0]).toMatch(/^code/);
  });

  it("rejects translated inline code", () => {
    expect(
      checkPostPreservation(post(PT), post(EN.replace("`npm run dev`", "`npm run develop`")))[0],
    ).toMatch(/^inline code/);
  });

  it("rejects changed link and image URLs", () => {
    expect(
      checkPostPreservation(post(PT), post(EN.replace("example.com/a", "example.com/b")))[0],
    ).toMatch(/^URL/);
    expect(
      checkPostPreservation(post(PT), post(EN.replace("/blog/x/d.png", "/blog/x/e.png")))[0],
    ).toMatch(/^URL/);
  });

  it("rejects changed JSX names and non-text attributes", () => {
    expect(
      checkPostPreservation(post(PT), post(EN.replace('type="info"', 'type="warning"')))[0],
    ).toMatch(/^JSX/);
    expect(checkPostPreservation(post(PT), post(EN.replaceAll("Callout", "Aside")))[0]).toMatch(
      /^JSX/,
    );
    expect(checkPostPreservation(post(PT), post(EN.replace("level={2}", "level={3}")))[0]).toMatch(
      /^JSX/,
    );
  });

  it("rejects a dropped code block", () => {
    const problems = checkPostPreservation(post(PT), post(EN.replace(/```ts[\s\S]*?```/, "")));
    expect(problems).toContain("code: PT has 1, EN has 0");
  });

  it("rejects changed fixed frontmatter fields, ignoring tag order", () => {
    expect(checkPostPreservation(post(PT), post(EN, { ...data, tags: ["b", "a"] }))).toEqual([]);
    const problems = checkPostPreservation(
      post(PT),
      post(EN, { ...data, date: "2026-12-02", published: false, audioUrl: "/a.mp3" }),
    );
    expect(problems).toEqual([
      'frontmatter "date" must be the same as in PT',
      'frontmatter "published" must be the same as in PT',
      'frontmatter "audioUrl" must be the same as in PT',
    ]);
  });
});

describe("JSON preservation (data-model.md Preservation profile)", () => {
  const pt = {
    nav: { home: "Início", count: 3, on: true },
    links: [{ url: "https://x.dev", label: "Site", email: "contato@italohmb.dev" }],
    start: "2020-02",
  };
  const en = {
    nav: { home: "Home", count: 3, on: true },
    links: [{ url: "https://x.dev", label: "Website", email: "contato@italohmb.dev" }],
    start: "2020-02",
  };

  it("accepts translated text values", () => {
    expect(checkJsonPreservation(pt, en)).toEqual([]);
  });

  it("rejects different keys, key order and array lengths", () => {
    expect(checkJsonPreservation(pt, { ...en, extra: "x" })[0]).toMatch(
      /^\(root\): keys must match/,
    );
    expect(checkJsonPreservation(pt, { links: en.links, nav: en.nav, start: en.start })[0]).toMatch(
      /keys must match/,
    );
    expect(checkJsonPreservation(pt, { ...en, links: [] })).toEqual([
      "links: PT has 1 items, EN has 0",
    ]);
  });

  it("rejects changed non-string values", () => {
    expect(checkJsonPreservation(pt, { ...en, nav: { ...en.nav, count: 4 } })).toEqual([
      "nav.count: must stay 3",
    ]);
  });

  it("rejects changed URLs, emails and dates", () => {
    const broken = structuredClone(en);
    broken.links[0]!.url = "https://y.dev";
    broken.links[0]!.email = "outro@italohmb.dev";
    broken.start = "2020-03";
    expect(checkJsonPreservation(pt, broken)).toHaveLength(3);
  });
});
