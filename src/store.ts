import { useStore } from "zustand";
import { createWorkspace, type State } from "./lib/workspace";
import { createLocalStorage } from "./storage/localStorage";
import { createSync, type SyncState } from "./storage/sync";

const local = createLocalStorage();

export const sync = createSync({ local });
export const workspace = createWorkspace(local, sync.localChanged);

export const readData = local.read;

export const useWorkspace = <T>(selector: (state: State) => T) =>
  useStore(workspace, selector);
export const useSync = <T>(selector: (state: SyncState) => T) =>
  useStore(sync.state, selector);

/** Whether changes stay on this device until someone does something about it. */
export const useSyncTrouble = () =>
  useSync((s) => ["idle", "retrying", "stopped"].includes(s.phase));

/** Load once at startup and follow changes made in other tabs and on other devices. */
export function startData() {
  workspace.load();
  local.subscribe(workspace.load);
  sync.onRemoteChange(workspace.load);
  sync.start();
}
