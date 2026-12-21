"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { startTransition, useMemo, useOptimistic } from "react";
import type { Locale } from "../../i18n/locales.ts";
import {
  applyFilters,
  availableMonths,
  DEFAULT_FILTERS,
  availableYears,
  groupArchive,
  hasFilters,
  parseFilters,
  toQuery,
  type FilterState,
  type IndexEntry,
} from "../../lib/blog/archive.ts";
import { monthName } from "../../lib/blog/format.ts";
import { ArchiveList } from "./ArchiveList.tsx";
import type { EntryLabels } from "./PostEntry.tsx";

export type FilterLabels = {
  label: string;
  tags: string;
  year: string;
  anyYear: string;
  month: string;
  anyMonth: string;
  order: string;
  newest: string;
  oldest: string;
  clear: string;
  resultsOne: string;
  resultsOther: string;
  empty: string;
};

/**
 * Filters and order read from the URL in the browser (FR-011–FR-018, research R2). Every change pushes a history
 * entry so Back/Forward restore earlier states; the page itself stays static.
 */
export function BlogFilters({
  index,
  tags,
  locale,
  labels,
  entryLabels,
}: {
  index: IndexEntry[];
  tags: { id: string; label: string }[];
  locale: Locale;
  labels: FilterLabels;
  entryLabels: EntryLabels;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const known = useMemo(() => new Set(tags.map((t) => t.id)), [tags]);
  const fromUrl = parseFilters(searchParams, known);
  // Quick successive changes build on the latest choice, not on a URL that has not updated yet.
  const [state, setOptimistic] = useOptimistic(fromUrl);
  const filtered = applyFilters(index, state);
  const years = groupArchive(filtered, state.order);
  const yearOptions = availableYears(index);
  const monthOptions = availableMonths(index, state.year);

  // Native pushState adds one history entry per change right away, and Next.js syncs
  // useSearchParams with it. router.push only writes history when its transition commits, so
  // quick successive changes collapsed into a single entry and Back skipped states (issue #46).
  const go = (next: FilterState) =>
    startTransition(() => {
      setOptimistic(next);
      window.history.pushState(null, "", `${pathname}${toQuery(next)}`);
    });
  const toggleTag = (id: string) =>
    go({
      ...state,
      tags: state.tags.includes(id) ? state.tags.filter((t) => t !== id) : [...state.tags, id],
    });
  const count = filtered.length;
  const results = (count === 1 ? labels.resultsOne : labels.resultsOther).replace(
    "{count}",
    String(count),
  );

  return (
    <>
      <form
        aria-label={labels.label}
        className="mt-6 space-y-4 text-sm"
        onSubmit={(e) => e.preventDefault()}
        data-filters
      >
        <fieldset>
          <legend className="text-muted">{labels.tags}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {tags.map((t) => {
              const on = state.tags.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  data-tag={t.id}
                  onClick={() => toggleTag(t.id)}
                  className={`rounded-full border px-3 py-1 ${
                    on ? "border-fg bg-fg text-bg" : "border-border text-fg hover:border-fg"
                  }`}
                >
                  #{t.label}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-muted">{labels.year}</span>
            <select
              name="year"
              value={state.year ?? ""}
              onChange={(e) =>
                go({ ...state, year: e.target.value ? Number(e.target.value) : null, month: null })
              }
              className="rounded border border-border bg-bg px-2 py-1 text-fg"
            >
              <option value="">{labels.anyYear}</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted">{labels.month}</span>
            <select
              name="month"
              value={state.month ?? ""}
              disabled={state.year === null}
              onChange={(e) =>
                go({ ...state, month: e.target.value ? Number(e.target.value) : null })
              }
              className="rounded border border-border bg-bg px-2 py-1 text-fg disabled:opacity-60"
            >
              <option value="">{labels.anyMonth}</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {monthName(m, locale)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted">{labels.order}</span>
            <select
              name="order"
              value={state.order}
              onChange={(e) =>
                go({ ...state, order: e.target.value === "oldest" ? "oldest" : "newest" })
              }
              className="rounded border border-border bg-bg px-2 py-1 text-fg"
            >
              <option value="newest">{labels.newest}</option>
              <option value="oldest">{labels.oldest}</option>
            </select>
          </label>
          {hasFilters(state) && (
            <button
              type="button"
              onClick={() => go(DEFAULT_FILTERS)}
              className="rounded border border-border px-3 py-1 text-fg hover:border-fg"
              data-clear-filters
            >
              {labels.clear}
            </button>
          )}
        </div>
      </form>
      <p role="status" className="mt-4 text-sm text-muted" data-results>
        {results}
      </p>
      {count === 0 ? (
        <div data-empty-state className="mt-6">
          <p>{labels.empty}</p>
          <button
            type="button"
            onClick={() => go(DEFAULT_FILTERS)}
            className="mt-3 rounded border border-border px-3 py-1 text-sm text-fg hover:border-fg"
          >
            {labels.clear}
          </button>
        </div>
      ) : (
        <ArchiveList years={years} locale={locale} labels={entryLabels} />
      )}
    </>
  );
}
