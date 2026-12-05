import { Provider as TooltipProvider } from '@radix-ui/react-tooltip';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { DEFAULT_DENSITY, DEFAULT_THEME, type Density, type ThemeName } from '../tokens/tokens';

interface UiSettings {
  readonly theme: ThemeName;
  readonly density: Density;
}

const UiContext = createContext<UiSettings>({ theme: DEFAULT_THEME, density: DEFAULT_DENSITY });

export interface UiProviderProps {
  readonly theme?: ThemeName;
  readonly density?: Density;
  readonly children: ReactNode;
}

/**
 * Sets the theme and density for the page. The attributes go on the document element so that
 * menus and dialogs, which render outside the app's root, are themed too.
 */
export function UiProvider({ theme = DEFAULT_THEME, density = DEFAULT_DENSITY, children }: UiProviderProps) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.density = density;
  }, [theme, density]);
  const value = useMemo(() => ({ theme, density }), [theme, density]);
  return (
    <UiContext.Provider value={value}>
      <TooltipProvider delayDuration={350} skipDelayDuration={200}>
        {children}
      </TooltipProvider>
    </UiContext.Provider>
  );
}

/** The current theme and density, for components that need them in code (canvas charts, row heights). */
export function useUi(): UiSettings {
  return useContext(UiContext);
}
