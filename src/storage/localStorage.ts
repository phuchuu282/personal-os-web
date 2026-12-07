import {
  type Data,
  emptyData,
  parseData,
  serializeData,
  StorageError,
} from "./format";

export const DATA_KEY = "personal-os:data";

type Backend = Pick<globalThis.Storage, "getItem" | "setItem">;

export type LocalStorage = ReturnType<typeof createLocalStorage>;

/** The copy of the data on this device. The app always works on this one. */
export function createLocalStorage(backend: Backend = window.localStorage) {
  function read(): Data {
    const raw = backend.getItem(DATA_KEY);
    return raw === null ? emptyData() : parseData(raw, "trên máy này");
  }

  return {
    read,

    /**
     * Read, change and write in one go, with nothing able to come in between.
     * Returning the same object means "no change".
     */
    update(change: (current: Data) => Data): Data {
      // Always start from what is stored: another tab may have saved since we loaded.
      const current = read();
      const next = change(current);
      if (next === current) return current;
      try {
        backend.setItem(DATA_KEY, serializeData(next));
      } catch {
        throw new StorageError(
          "Trình duyệt không cho lưu thêm dữ liệu (có thể đã đầy).",
        );
      }
      return next;
    },

    /** Called when another tab changed the data. Returns an unsubscribe function. */
    subscribe(onChange: () => void): () => void {
      const listener = (event: StorageEvent) => {
        // key is null when the whole localStorage was cleared
        if (event.key === DATA_KEY || event.key === null) onChange();
      };
      window.addEventListener("storage", listener);
      return () => window.removeEventListener("storage", listener);
    },
  };
}
