import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { applyLanguage, LANGUAGES, SYSTEM } from '@/lib/i18n';

interface LanguageStore {
  /** `system` (follow the computer) or a language code. */
  language: string;
  setLanguage: (language: string) => void;
}

export const useLanguageStore = create<LanguageStore>()(
  persist(
    (set) => ({
      language: SYSTEM,
      setLanguage: (language) => {
        applyLanguage(language);
        set({ language });
      },
    }),
    {
      name: 'porter-language',
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        // A language whose file was removed goes back to following the system.
        if (state.language !== SYSTEM && !LANGUAGES.some((l) => l.code === state.language)) {
          state.language = SYSTEM;
        }
        applyLanguage(state.language);
      },
    }
  )
);

// Before the first render, so the window never paints in the wrong language.
applyLanguage(useLanguageStore.getState().language);
