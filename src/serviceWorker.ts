/** Makes the published app installable and usable offline. See scripts/sw.js. */
export async function startServiceWorker(): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register("./sw.js");
    // An installed app can stay open for days, so also look for updates on return.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible")
        registration.update().catch(() => {});
    });
  } catch {
    // Private windows may refuse. The app works without it, just not offline.
  }
}
