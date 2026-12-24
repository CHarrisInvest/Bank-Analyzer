import { businessSteps } from './business';
import { tradingSteps } from './trading';
import { valuationSteps } from './valuation';
import { governanceSteps } from './governance';
/**
 * The month loop's steps: the tick phases of 03_time_and_turn_loop.md §2 wired to the bank's
 * books, an area to a file. Within a phase the areas run in the order listed here, which is part
 * of the game's result: the books are opened before the month's loans are made on them.
 */
import { PHASES } from '../../core/tick';
import { organizationSteps, standingSteps } from './organization';
import { bankSteps } from './bank';
import { creditSteps } from './credit';
import { customerSteps } from './customers';
import { decideSteps } from './decide';
import { economySteps } from './economy';
import { failureSteps } from './failures';
import { incidentSteps } from './incidents';
import { lendingSteps } from './lending';
import { marketingCloseSteps, marketingSteps } from './marketing';
import { operationSteps } from './operations';
import { marketSteps } from './markets';
import type { EngineParts, MonthSteps, MonthWork } from './parts';
import { regulationSteps } from './regulation';
import { runSteps } from './runs';
import { technologySteps } from './technology';
import { treasurySteps } from './treasury';

// Treasury opens its books before the month's loans are made: an advance repaid or taken changes what the bank can lend.
// Runs come after treasury in the phase the month's deposits are planned in: a run takes its share of them once everything else that moves them is in the plan; and after the bank's own area where the month is reported, when its summary is written.
// The regulatory calendar comes last: it reads the books as the last month left them, and changes nothing another area reads this month.
// Failures alone have steps in the phase of mergers and acquisitions: the other banks are closed once their month is done, before the fund's quarter is recorded.
// Operations come after: the staff are set once the markets are sized and before they are cleared, and paid after the bank's other costs.
// Customers come last: they are counted once the month is reported and the bank's place in its counties read back.
// Marketing is spent before the markets are sized and cleared, the other banks setting their budgets once they have decided the rest; it closes after the customers are counted.
// Technology opens its month as soon as decisions are locked: what goes live this month is in force before the markets are sized and the staff set.
// The standing of a financial holding company is read after the regulatory calendar has reported: a finding past due may have raised an action that bars its activities.
// Operational losses come after operations: they read the month's staff, and are posted with the month's costs before its tax.
const AREAS = [decideSteps, technologySteps, economySteps, marketingSteps, marketSteps, bankSteps, organizationSteps, treasurySteps, runSteps, lendingSteps, creditSteps, failureSteps, regulationSteps, standingSteps, operationSteps, incidentSteps, customerSteps, marketingCloseSteps, tradingSteps, governanceSteps, valuationSteps, businessSteps];

export function monthSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const steps: MonthSteps = {};
  const areas = AREAS.map((area) => area(parts, work));
  for (const phase of PHASES) {
    const found = areas.flatMap((area) => area[phase] ?? []);
    if (found.length > 0) steps[phase] = found;
  }
  return steps;
}
