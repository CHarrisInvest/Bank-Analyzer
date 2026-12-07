/**
 * The month loop's steps: the tick phases of 03_time_and_turn_loop.md §2 wired to the bank's
 * books, an area to a file. Within a phase the areas run in the order listed here, which is part
 * of the game's result: the books are opened before the month's loans are made on them.
 */
import { PHASES } from '../../core/tick';
import { bankSteps } from './bank';
import { creditSteps } from './credit';
import { decideSteps } from './decide';
import { economySteps } from './economy';
import { lendingSteps } from './lending';
import { marketSteps } from './markets';
import type { EngineParts, MonthSteps, MonthWork } from './parts';
import { treasurySteps } from './treasury';

// Treasury opens its books before the month's loans are made: an advance repaid or taken changes what the bank can lend.
const AREAS = [decideSteps, economySteps, marketSteps, bankSteps, treasurySteps, lendingSteps, creditSteps];

export function monthSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const steps: MonthSteps = {};
  const areas = AREAS.map((area) => area(parts, work));
  for (const phase of PHASES) {
    const found = areas.flatMap((area) => area[phase] ?? []);
    if (found.length > 0) steps[phase] = found;
  }
  return steps;
}
