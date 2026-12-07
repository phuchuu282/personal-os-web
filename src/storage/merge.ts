import type { Data } from "./format";

interface Versioned {
  updatedAt: string;
}

/** The same text for the same content, whatever order the fields are in. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner) =>
    inner && typeof inner === "object" && !Array.isArray(inner)
      ? Object.fromEntries(
          Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : inner,
  );
}

/** > 0 when `a` should win, < 0 when `b` should, 0 when they are the same. */
function compare(a: Versioned, b: Versioned): number {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? 1 : -1;
  const [textA, textB] = [canonical(a), canonical(b)];
  // Same moment, different content: any rule will do, as long as every device
  // picks the same winner.
  return textA === textB ? 0 : textA > textB ? 1 : -1;
}

export interface MergeResult {
  data: Data;
  /** `mine` lacked something that the result has. */
  mineBehind: boolean;
  /** `theirs` lacked something that the result has. */
  theirsBehind: boolean;
}

/**
 * Combine two copies of the data, item by item; the latest edit of each item wins.
 * Deletions are edits too (see deletedAt), so nothing comes back by accident.
 */
export function mergeData(mine: Data, theirs: Data): MergeResult {
  let mineBehind = false;
  let theirsBehind = false;

  function pick<T extends Versioned>(own: T | undefined, other: T): T {
    const order = own ? compare(own, other) : -1;
    if (order < 0) mineBehind = true;
    if (order > 0) theirsBehind = true;
    return own && order >= 0 ? own : other;
  }

  function combine<T extends Versioned & { id: string }>(
    own: T[],
    others: T[],
  ): T[] {
    const items = new Map(own.map((item) => [item.id, item]));
    const known = new Set(others.map((item) => item.id));
    if (own.some((item) => !known.has(item.id))) theirsBehind = true;
    for (const item of others)
      items.set(item.id, pick(items.get(item.id), item));
    return [...items.values()];
  }

  return {
    data: {
      items: combine(mine.items, theirs.items),
      money: combine(mine.money, theirs.money),
      profile: pick(mine.profile, theirs.profile),
    },
    mineBehind,
    theirsBehind,
  };
}
