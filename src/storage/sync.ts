import { createStore } from "zustand/vanilla";
import { emptyData, parseData, serializeData, StorageError } from "./format";
import { type GitHubConnection, GitHubError, openGitHub } from "./github";
import type { LocalStorage } from "./localStorage";
import { mergeData } from "./merge";

const CONNECTION_KEY = "personal-os:github";
/** Wait this long after an edit, so that a burst of edits becomes one upload. */
const UPLOAD_DELAY = 4_000;
/** While the app is on screen, look this often for changes from other devices. */
const CHECK_INTERVAL = 60_000;
const MAX_TRIES = 5;

export interface SyncState {
  /** null = not connected */
  repo: string | null;
  phase: "idle" | "pending" | "syncing" | "synced" | "retrying" | "stopped";
  /** What is wrong, when retrying or stopped. */
  message: string | null;
  lastSyncedAt: number | null;
}

interface SyncOptions {
  local: LocalStorage;
  settings?: Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;
  open?: (connection: GitHubConnection) => ReturnType<typeof openGitHub>;
}

/**
 * Keeps the local copy and the file on GitHub the same. The app always works on the
 * local copy, so it stays fast and usable without a network.
 */
export function createSync({
  local,
  settings = window.localStorage,
  open = openGitHub,
}: SyncOptions) {
  function readConnection(): GitHubConnection | null {
    try {
      return JSON.parse(settings.getItem(CONNECTION_KEY) ?? "null");
    } catch {
      return null;
    }
  }

  let connection = readConnection();
  let running: Promise<void> | null = null;
  let runAgain = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const remoteChangeListeners = new Set<() => void>();

  const state = createStore<SyncState>()(() => ({
    repo: connection?.repo ?? null,
    phase: "idle",
    message: null,
    lastSyncedAt: null,
  }));

  /** Download, merge, and upload if GitHub is missing something. */
  async function exchange(
    remote: ReturnType<typeof openGitHub>,
  ): Promise<void> {
    for (let tries = 1; ; tries++) {
      const file = await remote.read();
      const theirs = file ? parseData(file.raw, "trên GitHub") : emptyData();
      let received = false;
      let upload = file === null;
      const merged = local.update((mine) => {
        const result = mergeData(mine, theirs);
        received = result.mineBehind;
        upload ||= result.theirsBehind;
        return received ? result.data : mine;
      });
      if (received) for (const listener of remoteChangeListeners) listener();
      if (!upload) return;
      try {
        // Indented, so that the history on GitHub shows readable differences.
        return await remote.write(serializeData(merged, 1), file?.sha ?? null);
      } catch (error) {
        const conflict =
          error instanceof GitHubError && error.problem === "conflict";
        if (!conflict || tries === MAX_TRIES) throw error;
        await new Promise((resolve) =>
          setTimeout(resolve, 200 * tries * (1 + Math.random())),
        );
      }
    }
  }

  async function run(): Promise<void> {
    const current = connection;
    if (!current) return;
    state.setState({ phase: "syncing" });
    try {
      await exchange(open(current));
      if (connection !== current) return;
      state.setState({
        phase: "synced",
        message: null,
        lastSyncedAt: Date.now(),
      });
    } catch (error) {
      if (connection !== current) return;
      const temporary =
        error instanceof GitHubError &&
        ["temporary", "conflict"].includes(error.problem);
      state.setState({
        phase: temporary ? "retrying" : "stopped",
        message:
          error instanceof StorageError
            ? error.message
            : "Có lỗi không rõ khi đồng bộ.",
      });
    }
  }

  function syncNow(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    if (running) {
      // The running one may have read the data already, so go once more after it.
      runAgain = true;
      return running;
    }
    running = (async () => {
      do {
        runAgain = false;
        await run();
      } while (runAgain);
    })().finally(() => {
      running = null;
    });
    return running;
  }

  /** Syncs that nobody asked for wait until a problem only the user can fix is fixed. */
  function syncQuietly() {
    if (connection && state.getState().phase !== "stopped") void syncNow();
  }

  function setConnection(next: GitHubConnection | null) {
    connection = next;
    state.setState({
      repo: next?.repo ?? null,
      phase: next ? "synced" : "idle",
      message: null,
      lastSyncedAt: next ? Date.now() : null,
    });
  }

  return {
    state,
    syncNow,

    /** Tell the sync that something was saved on this device. */
    localChanged() {
      if (!connection || state.getState().phase === "stopped") return;
      if (running) {
        runAgain = true;
        return;
      }
      state.setState({ phase: "pending" });
      timer ??= setTimeout(syncQuietly, UPLOAD_DELAY);
    },

    onRemoteChange(listener: () => void): () => void {
      remoteChangeListeners.add(listener);
      return () => remoteChangeListeners.delete(listener);
    },

    /** Remembers the connection only after a first sync worked. */
    async connect(next: GitHubConnection): Promise<void> {
      const remote = open(next);
      await remote.check();
      await exchange(remote);
      settings.setItem(CONNECTION_KEY, JSON.stringify(next));
      setConnection(next);
    },

    /** Forgets the access token. The data stays, here and on GitHub. */
    disconnect() {
      clearTimeout(timer);
      timer = undefined;
      settings.removeItem(CONNECTION_KEY);
      setConnection(null);
    },

    /** Sync now, and whenever there is a good reason to from here on. */
    start(): () => void {
      const onVisibility = () => {
        // Coming back: fetch what other devices did. Leaving: send what is waiting.
        if (document.visibilityState === "visible" || timer !== undefined)
          syncQuietly();
      };
      const onStorage = (event: StorageEvent) => {
        if (event.key !== CONNECTION_KEY && event.key !== null) return;
        // Another tab connected or disconnected.
        setConnection(readConnection());
        syncQuietly();
      };
      const interval = setInterval(() => {
        if (document.visibilityState === "visible") syncQuietly();
      }, CHECK_INTERVAL);
      document.addEventListener("visibilitychange", onVisibility);
      window.addEventListener("online", syncQuietly);
      window.addEventListener("storage", onStorage);
      syncQuietly();
      return () => {
        clearInterval(interval);
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("online", syncQuietly);
        window.removeEventListener("storage", onStorage);
      };
    },
  };
}
