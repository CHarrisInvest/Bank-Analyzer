import { DEFAULT_DENSITY, DEFAULT_THEME, DENSITIES, THEMES, type Density, type ThemeName } from '@denovo/ui';
import { create } from 'zustand';

const KEY = 'de-novo.display';

interface Display {
  readonly theme: ThemeName;
  readonly density: Density;
}

function stored(): Display {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Display>;
    return {
      theme: THEMES.includes(raw.theme as ThemeName) ? (raw.theme as ThemeName) : DEFAULT_THEME,
      density: DENSITIES.includes(raw.density as Density) ? (raw.density as Density) : DEFAULT_DENSITY,
    };
  } catch {
    return { theme: DEFAULT_THEME, density: DEFAULT_DENSITY };
  }
}

function keep(display: Display): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(display));
  } catch {
    // Private browsing: the choice lasts for this visit only.
  }
}

interface PrefsStore extends Display {
  setTheme(theme: ThemeName): void;
  setDensity(density: Density): void;
}

/** Display settings, kept in the browser. */
export const usePrefs = create<PrefsStore>((set, get) => ({
  ...stored(),
  setTheme(theme) {
    set({ theme });
    keep({ theme, density: get().density });
  },
  setDensity(density) {
    set({ density });
    keep({ theme: get().theme, density });
  },
}));
