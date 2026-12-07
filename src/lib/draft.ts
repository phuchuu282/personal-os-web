import { blank, type Item } from "./data";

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
    if (!draft?.item?.kind || !draft.original) return null;
    // It may have been written with an earlier version, where something was missing.
    const { item, original } = draft,
      whole = blank(item.kind);
    return {
      item: { ...whole, ...item },
      original: { ...whole, ...original },
    };
  } catch {
    return null;
  }
}
