import type { Item } from "../lib/data";
import type { Money } from "../lib/money";

/** Why something could not be read or saved, in words for the user. */
export class StorageError extends Error {}

interface Tracked {
  updatedAt: string;
  /**
   * Set when the item is deleted. It stays in storage, so that another device learns
   * about the deletion instead of sending the item back.
   */
  deletedAt: string | null;
}
export interface Stored extends Item, Tracked {
  order: number;
}
export type StoredMoney = Money & Tracked;

export interface Profile {
  name: string;
  light: boolean;
  updatedAt: string;
}

export interface Data {
  items: Stored[];
  money: StoredMoney[];
  profile: Profile;
}

/** Raise this when a change to the data would confuse an older version of the app. */
const VERSION = 2;

export const emptyData = (): Data => ({
  items: [],
  money: [],
  // The oldest possible edit: any other device knows better.
  profile: { name: "", light: false, updatedAt: new Date(0).toISOString() },
});

/** `place` says where the text came from, for messages to the user. */
export function parseData(raw: string, place: string): Data {
  let parsed: (Partial<Data> & { app?: string; version?: number }) | null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new StorageError(`Dữ liệu ${place} bị hỏng nên không đọc được.`);
  }
  if (parsed?.app === "personal-os" && Number(parsed.version) > VERSION)
    throw new StorageError(
      `Dữ liệu ${place} thuộc phiên bản app mới hơn. Hãy đóng hẳn app rồi mở lại để cập nhật.`,
    );
  if (
    parsed?.app !== "personal-os" ||
    // Version 1 had no money.
    ![1, VERSION].includes(Number(parsed.version)) ||
    !Array.isArray(parsed.items) ||
    (parsed.version === VERSION && !Array.isArray(parsed.money)) ||
    !parsed.profile
  )
    throw new StorageError(`Dữ liệu ${place} không đúng định dạng của app.`);
  return {
    items: parsed.items,
    money: parsed.money ?? [],
    profile: parsed.profile,
  };
}

export function serializeData(data: Data, indent?: number): string {
  return JSON.stringify(
    { app: "personal-os", version: VERSION, ...data },
    null,
    indent,
  );
}
