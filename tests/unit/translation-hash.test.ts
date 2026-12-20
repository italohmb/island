import { describe, expect, it } from "vitest";
import { readPostSource } from "../../src/lib/blog/source.ts";
import { jsonSourceHash, sourceHash } from "../../src/lib/translation/hash.ts";

describe("jsonSourceHash (data-model.md Source hash, research R2)", () => {
  it("ignores key order and formatting", () => {
    const a = { b: { y: "2", x: "1" }, a: ["p", "q"] };
    const b = JSON.parse('{"a":["p","q"],   "b":{"x":"1","y":"2"}}');
    expect(jsonSourceHash(a)).toBe(jsonSourceHash(b));
    expect(jsonSourceHash(a)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("normalizes CRLF inside strings", () => {
    expect(jsonSourceHash({ t: "a\r\nb" })).toBe(jsonSourceHash({ t: "a\nb" }));
  });

  it("changes when a string or a non-string value changes", () => {
    const base = { t: "a", n: 1, f: false };
    expect(jsonSourceHash({ ...base, t: "b" })).not.toBe(jsonSourceHash(base));
    expect(jsonSourceHash({ ...base, n: 2 })).not.toBe(jsonSourceHash(base));
    expect(jsonSourceHash({ ...base, f: true })).not.toBe(jsonSourceHash(base));
  });

  it("keeps array order significant", () => {
    expect(jsonSourceHash({ a: ["1", "2"] })).not.toBe(jsonSourceHash({ a: ["2", "1"] }));
  });
});

describe("post sourceHash re-export (Spec 002 definition unchanged)", () => {
  it("matches the stamped hash of the first real post", () => {
    const pt = readPostSource(process.cwd(), "content/posts", "hello-world", "pt");
    expect(pt).not.toBeNull();
    const hash = sourceHash({
      title: String(pt!.data.title),
      summary: String(pt!.data.summary),
      body: pt!.body,
    });
    expect(hash).toBe("e41d7a00a5999e37b2f8941b5028b988ff748805ff19450d939e98ef83a96622");
  });
});
