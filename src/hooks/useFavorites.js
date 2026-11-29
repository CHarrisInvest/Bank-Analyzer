import { useState, useCallback } from 'react';

const FAVORITES_KEY = 'banksift_favorites';

/**
 * Custom hook for managing favorite bank tickers in localStorage.
 * Returns [favorites, toggleFavorite, isFavorite] where:
 * - favorites: Set of ticker strings
 * - toggleFavorite: function(ticker) to add/remove
 * - isFavorite: function(ticker) to check
 */
export function useFavorites() {
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_KEY);
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  const toggleFavorite = useCallback((ticker) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(ticker)) {
        next.delete(ticker);
      } else {
        next.add(ticker);
      }
      localStorage.setItem(FAVORITES_KEY, JSON.stringify([...next]));
      return next;
    });
  }, []);

  const isFavorite = useCallback((ticker) => {
    return favorites.has(ticker);
  }, [favorites]);

  return [favorites, toggleFavorite, isFavorite];
}

/**
 * Carry watchlist entries over a ticker change: a saved ticker that a bank
 * used to have (banks.json's formerTickers), and that no bank has now,
 * becomes that bank's current ticker. Run once the bank list has loaded.
 */
export function migrateFavorites(banks) {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
    if (!saved.length) return;
    const current = new Set(banks.map((b) => b.ticker));
    const renamed = new Map();
    for (const b of banks) for (const t of b.formerTickers || []) renamed.set(t, b.ticker);
    const next = [...new Set(saved.map((t) => (!current.has(t) && renamed.has(t) ? renamed.get(t) : t)))];
    if (next.join() !== saved.join()) localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: nothing to carry over
  }
}
