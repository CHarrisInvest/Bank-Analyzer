import { create } from 'zustand';

const KEY = 'de-novo.introduced';

function introduced(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

interface IntroductionStore {
  /** The page it was last told on; null outside the section. */
  readonly page: string | null;
  readonly open: boolean;
  /** The page of the section that is open, or null outside it. It is told on the first page ever opened in this browser, and folded away as the player moves on. */
  visit(page: string | null): void;
  show(): void;
  close(): void;
}

/** What the Businesses section says of itself: once unasked, kept in the browser, and again whenever it is asked for. */
export const useIntroduction = create<IntroductionStore>((set, get) => ({
  page: null,
  open: false,
  visit(page) {
    if (page === get().page) return;
    const first = page !== null && !introduced();
    set({ page, open: first });
    if (!first) return;
    try {
      localStorage.setItem(KEY, 'businesses');
    } catch {
      // Private browsing: it is told again at the next visit.
    }
  },
  show: () => set({ open: true }),
  close: () => set({ open: false }),
}));
