import { createContext, useState, type ReactNode } from 'react';

// One selection for all dual-issuer tickets in this game. Common always
// follows the actual issuer, even when the bank is selected for debt.
export const EntityChoice = createContext<readonly [boolean, (value: boolean) => void]>([false, () => undefined]);
export function IssuerSelection({ children }: { children: ReactNode }) {
  const bank = useState(false);
  return <EntityChoice.Provider value={bank}>{children}</EntityChoice.Provider>;
}
