# Unit D. Funding rules: 2.3, 2.4, 2.5

Files: `packages/sim/src/bank/liquidity.ts`, `game/policy.ts`, `agents/funding-policy.ts`, `game/lending-room.ts`, `game/month/loans.ts` where it asks the same. Hand in as `handoff/unit-d.md`. It is committed as stage 3, alone.

**The one difference from the common sheet:** the owner allows the standard game to move (9.R.2). So: three commits, one for each finding, in this order, and after each a table of what moved against the commit before: hashes of the pinned games, profit in the quarter to month 36, and the ten-year net income, assets, lending, borrowing and liquid assets, traced to the cause. Do not set the pins again, and do not tune anything to bring a figure back. The calibrations are the coordinator's.

**2.3 A longer survival requirement can erase a near-term shortfall.** `survivalShortfall` compares all outflows to the last day with all sources. Take the largest cumulative shortfall at any day up to the target, against what can be had by that day, by the same reckoning as `survivalDays`: the two must agree on whether the bank lasts. Tests: $1M at 30 days and at 90; a property: a longer target never asks for less; zero exactly when `survivalDays` reaches the target; the figures of today's test, which stand.

**2.4 Two sources spend one wholesale allowance.** `advanceRoom` and `certificateRoom` are each cut to the whole room. One allowance, spent in turn by certificates for survival, then the two term steps in either order of the waterfall; each source's own limit as well. Lots round down within it. Test: `kit/review-probes/funding-mechanics.ts` (25.91% becomes 25% at most), by property over both orders and lots.

**2.5 Undrawn funding is taken as protection for the liquidity floor.** `lendingWithinLimits` adds what is borrowed to what the floor leaves. With `x` lent out of cash and `y` out of borrowing, liquid assets are L − x and total assets A + y: L − x must stay at or over the floor of A + y. Say in which order the bank spends cash and borrowing, and why, since it decides the most that can be lent. The wholesale cap holds as before. The present test ($5M) and its comment hold the old rule as right: change them with the reason. Check `syndication-funding.test.ts` and the two other callers. Test: the ratio after the draw at or over the floor, by property, with the wholesale cap binding and not.

**Speed.** The forecast has little room (163 ms at the last strict chain; a stage allows 225). Nothing here should add work to a month: time a forecast against your base, turn about.
