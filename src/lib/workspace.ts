import { createStore } from "zustand/vanilla";
import {
  type Data,
  type Profile,
  type Stored,
  type StoredMoney,
  StorageError,
} from "../storage/format";
import type { LocalStorage } from "../storage/localStorage";
import { type Move, ordersAfterMove } from "./board";
import type { Item } from "./data";
import type { Money } from "./money";

export interface State {
  items: Item[];
  money: Money[];
  name: string;
  light: boolean;
  /** Why the data on this device could not be read. Nothing is overwritten then. */
  failed: string | null;
}

/** Takes a deletion back, to the place everything had. */
export interface Restore {
  action: "restore";
  ids: string[];
  /** What the deletion left without a project: its id, and that of the project. */
  links: [item: string, project: string][];
}

export type Change =
  | { action: "save"; item: Item }
  /** What belonged to a deleted project stays, without one. */
  | { action: "delete"; ids: string[] }
  | Restore
  | { action: "profile"; profile: Pick<Profile, "name" | "light"> }
  /** Adds the items that are missing here, and leaves all others alone. */
  | { action: "import"; items: Item[]; money?: Money[] }
  | { action: "undo-import"; ids: string[] }
  | { action: "save-money"; record: Money }
  | Move;

const alive = (i: Stored | StoredMoney) => i.deletedAt === null;
/** The id settles equal orders, so that every device shows the same sequence. */
const byOrder = (a: Stored, b: Stored) =>
  a.order - b.order || (a.id < b.id ? -1 : 1);

/**
 * The time for an edit. Always later than the edit it replaces, even when that one came
 * from a device whose clock runs ahead; otherwise the older one would win.
 */
const editTime = (previous?: { updatedAt: string }) =>
  new Date(
    Math.max(Date.now(), previous ? Date.parse(previous.updatedAt) + 1 : 0),
  ).toISOString();

function edited(i: Stored, changes: Partial<Stored>): Stored {
  return { ...i, ...changes, updatedAt: editTime(i) };
}
function deleted<T extends Stored | StoredMoney>(i: T): T {
  const now = editTime(i);
  return { ...i, updatedAt: now, deletedAt: now };
}

/** What the app shows: sorted, without deleted items and links to them. */
export function visibleItems(data: Data): Item[] {
  const live = data.items.filter(alive).sort(byOrder),
    projects = new Set(
      live.filter((i) => i.kind === "project").map((i) => i.id),
    );
  return live.map(({ order: _o, updatedAt: _u, deletedAt: _d, ...i }) => ({
    ...i,
    project: projects.has(i.project) ? i.project : "",
    // Not there in what earlier versions saved.
    group: i.group ?? "",
  }));
}

export const visibleMoney = (data: Data): Money[] =>
  data.money
    .filter(alive)
    .map(({ updatedAt: _u, deletedAt: _d, ...m }) => m as Money);

/** What takes back the deletion of these, seen from before it. */
export function undoDelete(items: Item[], ids: string[]): Restore {
  return {
    action: "restore",
    ids,
    links: items
      .filter((i) => !ids.includes(i.id) && ids.includes(i.project))
      .map((i) => [i.id, i.project]),
  };
}

/** Returns the same object when there is nothing to change. */
export function applyChange(data: Data, change: Change): Data {
  const stored = new Map(data.items.map((i) => [i.id, i]));
  let last = data.items.reduce((max, i) => Math.max(max, i.order), 0);
  const put = (changes: Stored[]): Data => {
    if (!changes.length) return data;
    for (const i of changes) stored.set(i.id, i);
    return { ...data, items: [...stored.values()] };
  };
  const added = (i: Item): Stored => ({
    ...i,
    order: ++last,
    updatedAt: editTime(stored.get(i.id)),
    deletedAt: null,
  });

  const money = new Map(data.money.map((m) => [m.id, m]));
  const putMoney = (to: Data, changes: StoredMoney[]): Data => {
    if (!changes.length) return to;
    for (const m of changes) money.set(m.id, m);
    return { ...to, money: [...money.values()] };
  };
  const tracked = (m: Money): StoredMoney => ({
    ...m,
    updatedAt: editTime(money.get(m.id)),
    deletedAt: null,
  });
  const missing = (own: Stored | StoredMoney | undefined) =>
    !own || !alive(own);

  switch (change.action) {
    case "save": {
      const own = stored.get(change.item.id);
      // Saving something that another device deleted meanwhile brings it back.
      return put([
        own && alive(own) ? edited(own, change.item) : added(change.item),
      ]);
    }
    case "delete": {
      const ids = new Set(change.ids),
        live = data.items.filter(alive);
      return put([
        ...live.filter((i) => ids.has(i.id)).map(deleted),
        ...live
          .filter((i) => !ids.has(i.id) && ids.has(i.project))
          .map((i) => edited(i, { project: "" })),
      ]);
    }
    case "restore": {
      const ids = new Set(change.ids),
        links = new Map(change.links);
      return put([
        ...data.items
          .filter((i) => ids.has(i.id) && !alive(i))
          .map((i) => edited(i, { deletedAt: null })),
        // Unless it was put into another project in the meantime.
        ...data.items
          .filter((i) => links.has(i.id) && alive(i) && !i.project)
          .map((i) => edited(i, { project: links.get(i.id) })),
      ]);
    }
    case "move": {
      const live = data.items.filter(alive).sort(byOrder),
        orders = ordersAfterMove(live, change);
      if (!orders) return data;
      return put(
        live
          .filter((i) => orders.has(i.id))
          .map((i) =>
            edited(i, {
              order: orders.get(i.id),
              ...(i.id === change.id && { status: change.status }),
            }),
          ),
      );
    }
    case "profile":
      return {
        ...data,
        profile: { ...change.profile, updatedAt: editTime(data.profile) },
      };
    case "import":
      return putMoney(
        put(change.items.filter((i) => missing(stored.get(i.id))).map(added)),
        (change.money ?? [])
          .filter((m) => missing(money.get(m.id)))
          .map(tracked),
      );
    case "undo-import":
      return putMoney(
        put(
          change.ids
            .map((id) => stored.get(id))
            .filter((i) => i !== undefined)
            .filter(alive)
            .map(deleted),
        ),
        data.money
          .filter((m) => alive(m) && change.ids.includes(m.id))
          .map(deleted),
      );
    case "save-money":
      return putMoney(data, [tracked(change.record)]);
  }
}

/**
 * Holds what is on screen. Every change is saved on this device at once, so nothing has
 * to wait for a network, and quick changes in a row all count.
 */
export function createWorkspace(local: LocalStorage, onSaved = () => {}) {
  const store = createStore<State>()(() => ({
    items: [],
    money: [],
    name: "",
    light: false,
    failed: null,
  }));

  function show(data: Data) {
    const { name, light } = data.profile;
    store.setState({
      items: visibleItems(data),
      money: visibleMoney(data),
      name,
      light,
      failed: null,
    });
  }

  return {
    ...store,

    load() {
      try {
        show(local.read());
      } catch (e) {
        store.setState({
          failed:
            e instanceof StorageError
              ? e.message
              : "Trình duyệt không cho đọc dữ liệu đã lưu.",
        });
      }
    },

    /** Returns what went wrong in words for the user, or null when it is saved. */
    commit(change: Change): string | null {
      try {
        let changed = false;
        show(
          local.update((data) => {
            const next = applyChange(data, change);
            changed = next !== data;
            return next;
          }),
        );
        if (changed) onSaved();
        return null;
      } catch (e) {
        return (
          "Chưa lưu được. " +
          (e instanceof StorageError ? e.message : "Hãy thử lại.")
        );
      }
    },
  };
}
