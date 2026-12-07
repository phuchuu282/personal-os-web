import { useSyncExternalStore } from "react";

/** The same widths as in globals.css. */
export const PHONE = "(max-width: 850px)",
  /** The list of projects fits beside the page. */
  ROOMY = "(min-width: 1100px)",
  /** The details fit beside the page. */
  WIDE = "(min-width: 1240px)",
  /** Both of them do. */
  HUGE = "(min-width: 1700px)";

export const useMedia = (query: string) =>
  useSyncExternalStore(
    (changed) => {
      const list = matchMedia(query);
      list.addEventListener("change", changed);
      return () => list.removeEventListener("change", changed);
    },
    () => matchMedia(query).matches,
  );
