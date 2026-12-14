import { expect, it } from 'vitest';
import { lastRecessionYearAtExit } from '../bin/failures';

it('counts only two aftermath years after a recession ending in June (6.12.5)', () => {
  // Operating years begin in July. Exit in July means the final affected close was in June.
  expect(lastRecessionYearAtExit(4, 0)).toBe(3);
  expect(lastRecessionYearAtExit(4, 1)).toBe(4);
  expect(lastRecessionYearAtExit(4, 11)).toBe(4);
});
