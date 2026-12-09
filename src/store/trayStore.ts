import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';

const KEY = 'porter-close-to-tray';

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
}

/** Tell the Rust side, which hides the window on close and shows the tray icon. */
function apply(on: boolean) {
  invoke('set_close_to_tray', { on }).catch(() => undefined);
}

interface TrayState {
  /** Closing the window hides Porter to the system tray instead of quitting. Off by default. */
  closeToTray: boolean;
  setCloseToTray: (value: boolean) => void;
}

export const useTrayStore = create<TrayState>((set) => ({
  closeToTray: read(),
  setCloseToTray: (value) => {
    try {
      localStorage.setItem(KEY, String(value));
    } catch {
      /* storage blocked: keep it for this session */
    }
    apply(value);
    set({ closeToTray: value });
  },
}));

/** Send the saved value to Rust at launch. */
export function syncCloseToTray() {
  apply(useTrayStore.getState().closeToTray);
}
