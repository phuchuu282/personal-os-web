import { useEffect, useRef, useState } from "react";
import { fold } from "./vi";

const slug = (page: string) => fold(page).replaceAll(" ", "-");

/** The current page lives in the address, so that it survives a reload and "back" works. */
export function usePage(pages: string[]) {
  const read = () =>
      pages.find((p) => "#" + slug(p) === location.hash) ?? pages[0],
    [page, set] = useState(read);
  useEffect(() => {
    const follow = () => set(read());
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  });
  return [
    page,
    (next: string) => {
      if (next === page) return;
      // Coming from a menu or dialog, the page takes its place in the history.
      const how = history.state?.layer ? "replaceState" : "pushState";
      history[how](null, "", "#" + slug(next));
      set(next);
    },
  ] as const;
}

/** True while the history steps back because the app itself closed something. */
let stepping = false;

/**
 * Lets the back button of a phone close what is open on top of the page instead of
 * leaving it. `close` returns false when something stays open.
 */
export function useLayer(open: boolean, close: () => boolean) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const push = () => history.pushState({ layer: true }, "");
    const back = () => {
      if (!stepping && !latest.current()) push();
    };
    push();
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      if (!history.state?.layer) return;
      stepping = true;
      window.addEventListener(
        "popstate",
        () => setTimeout(() => (stepping = false)),
        {
          once: true,
        },
      );
      history.back();
    };
  }, [open]);
}
