import { useSyncExternalStore } from "react";

/**
 * "Open this file" from anywhere. One viewer is mounted at the root and reads
 * this small store, so a row inside a dialog or side panel can open a file
 * without carrying viewer state around.
 */
export interface ViewerFile {
  id: string;
  fileName: string;
}

export interface ViewerState {
  files: ViewerFile[];
  index: number;
  /** Set where the file may be removed from here. */
  onDelete?: (file: ViewerFile) => void;
}

let state: ViewerState | null = null;
const listeners = new Set<() => void>();

function set(next: ViewerState | null) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Pass the other files of the same list to get previous / next arrows. */
export function openDocument(id: string, fileName: string, siblings?: ViewerFile[], options?: Pick<ViewerState, "onDelete">) {
  const files = siblings?.some((f) => f.id === id) ? siblings : [{ id, fileName }];
  set({ files, index: files.findIndex((f) => f.id === id), ...options });
}

export function showViewerFile(index: number) {
  if (state) set({ ...state, index: (index + state.files.length) % state.files.length });
}

export const closeDocumentViewer = () => set(null);

/** Dialogs underneath use this so a click or Esc in the viewer doesn't close them too. */
export const isDocumentViewerOpen = () => state !== null;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useViewerState() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => null,
  );
}
