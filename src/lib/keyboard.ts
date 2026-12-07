import { useSyncExternalStore } from "react";

/** How much of the window the keyboard of a phone covers from below. */
function covered() {
  const v = window.visualViewport;
  return v ? Math.max(0, Math.round(innerHeight - v.height - v.offsetTop)) : 0;
}
export const useKeyboard = () =>
  useSyncExternalStore((changed) => {
    const v = window.visualViewport;
    v?.addEventListener("resize", changed);
    v?.addEventListener("scroll", changed);
    return () => {
      v?.removeEventListener("resize", changed);
      v?.removeEventListener("scroll", changed);
    };
  }, covered);
