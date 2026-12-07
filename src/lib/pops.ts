import { useEffect, useRef } from "react";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

/** How to close each small window that is open, the newest last. */
const open = createStore<{ all: (() => void)[] }>(() => ({ all: [] }));

/** Closes the newest one; returns whether there was one. */
export function closePop(): boolean {
  const last = open.getState().all.at(-1);
  last?.();
  return !!last;
}
export const usePopOpen = () => useStore(open, (s) => s.all.length > 0);

/** Lets Escape and the back button close it, before anything below it. */
export function usePop(close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    const own = () => latest.current();
    open.setState((s) => ({ all: [...s.all, own] }));
    return () =>
      open.setState((s) => ({ all: s.all.filter((x) => x !== own) }));
  }, []);
}
