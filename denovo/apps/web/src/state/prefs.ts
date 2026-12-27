import { DEFAULT_DENSITY, DEFAULT_THEME, DENSITIES, THEMES, type Density, type ThemeName } from '@denovo/ui';
import { create } from 'zustand';

const KEY = 'de-novo.display';

interface Display {
  readonly theme: ThemeName;
  readonly density: Density;
  /** Whether playing several months stops where a business comes to need the player's answer. Off until it is chosen. */
  readonly answerStop: boolean;
}

function stored(): Display {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Display>;
    return {
      theme: THEMES.includes(raw.theme as ThemeName) ? (raw.theme as ThemeName) : DEFAULT_THEME,
      density: DENSITIES.includes(raw.density as Density) ? (raw.density as Density) : DEFAULT_DENSITY,
      answerStop: raw.answerStop === true,
    };
  } catch {
    return { theme: DEFAULT_THEME, density: DEFAULT_DENSITY, answerStop: false };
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
  setAnswerStop(answerStop: boolean): void;
}

/** Display settings and how several months are played, kept in the browser and never in a save. */
export const usePrefs = create<PrefsStore>((set, get) => ({
  ...stored(),
  setTheme(theme) {
    set({ theme });
    keep({ theme, density: get().density, answerStop: get().answerStop });
  },
  setDensity(density) {
    set({ density });
    keep({ theme: get().theme, density, answerStop: get().answerStop });
  },
  setAnswerStop(answerStop) {
    set({ answerStop });
    keep({ theme: get().theme, density: get().density, answerStop });
  },
}));
