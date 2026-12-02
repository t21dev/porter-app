import { create } from 'zustand';
import { downloadUpdate, getAutoInstall, saveAutoInstall } from '@/lib/updates';

/**
 * Installing an update: `downloading` while the release's file comes down and
 * is checked, `ready` once it waits for Porter to exit (Restart now, or the
 * next time Porter closes), `failed` with the reason.
 */
export type InstallPhase = 'idle' | 'downloading' | 'ready' | 'failed';

interface UpdateState {
  /** Download and install new versions without asking. On by default. */
  autoInstall: boolean;
  setAutoInstall: (on: boolean) => void;
  phase: InstallPhase;
  /** The version downloading or ready. */
  version: string | null;
  error: string | null;
  install: (version: string) => Promise<void>;
}

export const useUpdateStore = create<UpdateState>((set, get) => ({
  autoInstall: getAutoInstall(),
  setAutoInstall: (on) => {
    saveAutoInstall(on);
    set({ autoInstall: on });
  },
  phase: 'idle',
  version: null,
  error: null,
  install: async (version) => {
    const { phase, version: current } = get();
    if ((phase === 'downloading' || phase === 'ready') && current === version) return;
    set({ phase: 'downloading', version, error: null });
    try {
      await downloadUpdate(version);
      set({ phase: 'ready' });
    } catch (error) {
      set({ phase: 'failed', error: error instanceof Error ? error.message : String(error) });
    }
  },
}));
