/** Monthly, in dollars. One JSON line per book for each scenario. */
import { matchedCredit } from '../test/credit-experiment';
for (const seed of ['H5-A', 'H5-B']) for (const path of ['flat', 'mild', 'severe', 'prolonged'] as const)
  for (const level of [1, 3, 5]) for (const principal of [1e6, 1e9])
    for (const row of matchedCredit(seed, path, level, principal)) console.log(JSON.stringify(row));
