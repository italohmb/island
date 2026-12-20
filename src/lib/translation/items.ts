// Registry of translatable items (Spec 003 data-model.md TranslatableItem, research R4):
// every post folder plus every localized JSON content file.
import { postsDir as defaultPostsDir } from "../blog/env.ts";
import { listPostFolders } from "../blog/source.ts";
import { LOCALIZED_FILES } from "../content/files.ts";

export type ItemKind = "post" | "json";

/** Identity and paths of an item (TranslatableItem.id/kind/ptPath/enPath/metaPath). */
export type ItemRef = {
  /** The PT path relative to the repo root. */
  id: string;
  kind: ItemKind;
  ptPath: string;
  enPath: string;
  /** JSON sidecar; `null` for posts, whose metadata lives in the EN frontmatter. */
  metaPath: string | null;
  /** Posts only: folder name and posts directory, for the post reader. */
  slug?: string;
  postsDir?: string;
};

export type ItemOptions = { postsDir?: string };

function dirOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i === -1 ? "" : path.slice(0, i);
}

export function metaPathFor(enPath: string): string {
  const dir = dirOf(enPath);
  return dir ? `${dir}/en.meta.json` : "en.meta.json";
}

export function listItems(root: string, options: ItemOptions = {}): ItemRef[] {
  const dir = options.postsDir ?? defaultPostsDir();
  const posts: ItemRef[] = listPostFolders(root, dir).map((slug) => ({
    id: `${dir}/${slug}/pt.mdx`,
    kind: "post",
    ptPath: `${dir}/${slug}/pt.mdx`,
    enPath: `${dir}/${slug}/en.mdx`,
    metaPath: null,
    slug,
    postsDir: dir,
  }));
  const json: ItemRef[] = LOCALIZED_FILES.map((spec) => {
    const ptPath = spec.path("pt");
    const enPath = spec.path("en");
    return { id: ptPath, kind: "json", ptPath, enPath, metaPath: metaPathFor(enPath) };
  });
  return [...posts, ...json].sort((a, b) => a.id.localeCompare(b.id));
}

/** Finds the item a PT, EN or sidecar path belongs to (`./` prefixes and backslashes allowed). */
export function findItem(items: ItemRef[], path: string): ItemRef | undefined {
  const p = path.replace(/\\/g, "/").replace(/^\.\//, "");
  return items.find((i) => i.ptPath === p || i.enPath === p || i.metaPath === p);
}
