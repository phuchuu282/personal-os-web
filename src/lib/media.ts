import { useSyncExternalStore } from "react";

/** The same two widths as in globals.css. */
export const PHONE = "(max-width: 850px)",
  WIDE = "(min-width: 1150px)";

export const useMedia = (query: string) =>
  useSyncExternalStore(
    (changed) => {
      const list = matchMedia(query);
      list.addEventListener("change", changed);
      return () => list.removeEventListener("change", changed);
    },
    () => matchMedia(query).matches,
  );
