import { afterEach, describe, expect, it } from "vitest";
import { findItem, listItems } from "../../src/lib/translation/items.ts";
import { cleanupRepos, makeRepo, write } from "./helpers/temp-repo.ts";

afterEach(cleanupRepos);

describe("translation item registry (data-model.md TranslatableItem)", () => {
  it("lists one item per post folder and per localized JSON file", () => {
    const root = makeRepo();
    const items = listItems(root, { postsDir: "content/posts" });
    expect(items.map((i) => [i.id, i.kind, i.enPath, i.metaPath])).toEqual([
      ["content/about/pt.json", "json", "content/about/en.json", "content/about/en.meta.json"],
      ["content/cv/pt.json", "json", "content/cv/en.json", "content/cv/en.meta.json"],
      ["content/posts/ola-mundo/pt.mdx", "post", "content/posts/ola-mundo/en.mdx", null],
      [
        "content/profile/pt.json",
        "json",
        "content/profile/en.json",
        "content/profile/en.meta.json",
      ],
      ["messages/pt.json", "json", "messages/en.json", "messages/en.meta.json"],
    ]);
  });

  it("never lists the shared profile or the tag list", () => {
    const items = listItems(makeRepo(), { postsDir: "content/posts" });
    expect(items.some((i) => i.ptPath.includes("profile.json") || i.ptPath.includes("tags"))).toBe(
      false,
    );
  });

  it("honors the posts directory (ISLAND_POSTS_DIR)", () => {
    const root = makeRepo({ posts: false });
    write(root, "fixtures/posts/um/pt.mdx", "---\n---\n");
    const posts = listItems(root, { postsDir: "fixtures/posts" }).filter((i) => i.kind === "post");
    expect(posts.map((i) => i.id)).toEqual(["fixtures/posts/um/pt.mdx"]);
  });

  it("finds an item by its PT, EN or sidecar path", () => {
    const items = listItems(makeRepo(), { postsDir: "content/posts" });
    expect(findItem(items, "content/cv/en.json")?.id).toBe("content/cv/pt.json");
    expect(findItem(items, "./messages/en.meta.json")?.id).toBe("messages/pt.json");
    expect(findItem(items, "content/posts/ola-mundo/pt.mdx")?.kind).toBe("post");
    expect(findItem(items, "content/tags.json")).toBeUndefined();
  });
});
