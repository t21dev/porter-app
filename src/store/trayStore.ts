import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import { t } from '@/lib/i18n';
import { useLanguageStore } from '@/store/languageStore';

const KEY = 'porter-close-to-tray';

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Tell the Rust side, which hides the window on close and shows the tray icon.
 * The tray menu's labels go along, since Rust has no translations of its own.
 */
function apply(on: boolean) {
  invoke('set_close_to_tray', { on, show: t('Show Porter'), quit: t('Quit') }).catch(() => undefined);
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

/** Send the saved value to Rust at launch, and the menu labels again on every language change. */
export function syncCloseToTray() {
  apply(useTrayStore.getState().closeToTray);
  useLanguageStore.subscribe((state, prev) => {
    if (state.language !== prev.language) apply(useTrayStore.getState().closeToTray);
  });
}
