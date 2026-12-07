import type { Item } from "./data";

const KEY = "personal-os:draft";

export interface Draft {
  item: Item;
  /** What it was when the form opened. */
  original: Item;
}

export const changedFields = (a: Item, b: Item) =>
  (Object.keys(a) as (keyof Item)[]).filter((k) => a[k] !== b[k]);

/** Phones close apps in the background without asking, so keep what is being written. */
export function storeDraft(draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(KEY, JSON.stringify(draft));
    else localStorage.removeItem(KEY);
  } catch {
    // It is only a safety net; saving itself reports a full storage.
  }
}

export function loadDraft(): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return draft?.item?.kind && draft.original ? draft : null;
  } catch {
    return null;
  }
}
