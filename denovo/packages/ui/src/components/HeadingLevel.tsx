import { createContext, useContext, type HTMLAttributes, type ReactNode } from 'react';

/** The levels a page's parts are headed at: the page's own name is the first. */
export type Level = 2 | 3 | 4 | 5 | 6;
const LevelContext = createContext<Level>(2);

/** The level of a heading set here: a part of the page is headed at the second, and what stands in a part, one deeper. */
export const useHeadingLevel = (): Level => useContext(LevelContext);

/** Sets what stands in it one level deeper than where it stands itself: what follows under a heading of its own. */
export function Under({ children }: { readonly children: ReactNode }) {
  const level = useHeadingLevel();
  return <LevelContext.Provider value={Math.min(6, level + 1) as Level}>{children}</LevelContext.Provider>;
}

/** Starts a window of its own: its title is at the second level, and what is in it one deeper, wherever it was opened from. */
export function InWindow({ children }: { readonly children: ReactNode }) {
  return <LevelContext.Provider value={3}>{children}</LevelContext.Provider>;
}

/** A small heading within a part of the page, at the level it stands at: its look is the same at every level. */
export function SubHeading({ children, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  const Tag = `h${useHeadingLevel()}` as const;
  return <Tag data-sub {...rest}>{children}</Tag>;
}
