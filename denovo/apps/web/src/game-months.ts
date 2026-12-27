import { gameConfig } from '@denovo/config';
import { formatMonth } from '@denovo/ui/format';

const [firstYear = 0, firstMonth = 1] = gameConfig.startDate.split('-').map(Number);
/** A month of the game by its number: 0 is the month a new game starts in. */
export function monthOfGame(month: number): string {
  const index = firstYear * 12 + firstMonth - 1 + month;
  return formatMonth({ year: Math.floor(index / 12), month: (index % 12) + 1 });
}
