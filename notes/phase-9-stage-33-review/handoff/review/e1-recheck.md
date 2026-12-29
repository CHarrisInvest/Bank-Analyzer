# Stage 33, units 1 and 2: recheck of the correction round (e1)

Candidate `side/w33c`, tree d112a4c0. I read `round-e1.diff` whole before the builder's paper. The six source files changed since w33b are the ones in it; nothing else differs. Deliberate errors were made in my own copy, `s33/e1/copy3`. Outputs: `mut3.out`, `two-w33b.out`, `two-w33c.out`, `along.out`, in `s33/e1/`.

**Verdict: PASS for units 1 and 2.** Both blocking findings are mended. One small leftover is not blocking.

## B1. Loans of which others hold a part: mended
`shocks-parts.test.ts` strikes a led credit on an office building, the same credit with a part sold on by title, a part of the bank's own loan sold by title, an SBA pool with its covered part sold, and an SBA loan kept by itself. Each goes to its end, with the holders' cents reckoned in the test. The one-in-ten share has a test of 4,000 named loans.

I ran five storm test files (parts, credit, forecast, offices, save: 37 tests, all pass) with one error at a time:

| Error | Before | Now |
|---|---|---|
| **Led path given no storm** (my first) | passed | caught, by the credit sold on by title |
| **Every struck named loan in trouble** (my second) | passed | caught, twice |
| Ordinary path given no storm | not tried | caught, 5 tests |
| Collateral not lowered by the named loan's own county | not tried | caught, twice |
| SBA pool not struck | not tried | caught |
| Loans on securities struck | passed | caught |
| Forecast drops a queued county | passed | caught |
| Journal guard taken out | new | caught |
| Convenience as it was | new | caught |
| A cure pays two months | not tried | caught |
| Holders of a title told nothing of a file's credit events | not tried | passes here; caught by `loan-parts-live` (3 tests) |

The last is no gap of this stage: the storm adds nothing to that path, and an inherited test holds it. The new title tests compare balances, not whether a fall reached the holders as a loss or as a payment.

**The two limits are fair.**
- *A part of a loan made alone on real property could not be had in the invented county market.* I met the same refusal. The led credit's titled part stands on real property, and `loan-parts-live` already takes such a part through foreclosure to the cent, without a storm.
- *The SBA storm is handed in by a mock of `bankDamage`.* That bench is in no county. Only the size of the damage is given; all that follows is the engine's.

## B2. Interest missed: mended
- The test is exact. It follows only the storm's own loans, none in trouble, for 38 months: one month's interest for each cure, and paid over missed equals the share that catches up in a month. Doubling what a cure pays makes it fail.
- The words are true: `shocks.json` says a loan pays one month's interest however long it was behind, and the handoff says plainly that C2's "missed = paid" does not hold. The share it gives (50% to 60%) agrees with my 53%.
- The rule is untouched: neither `delinquency.ts` nor `material.ts` changed. Every figure in `shocks.json` is the same; only source texts differ.
- When Stage 34 carries out the owner's decision, this test and that sentence must change with it.

## The mark on months of a given economy: right
- A month marked `given` is refused where the journal holds `operations.storms` for it.
- No good save is refused: 192 saves opened, 0 bad, over four seeds and 48 months each, with months played and months on a given economy mixed at random. Nine storm entries and ten marks stood in them at the end.
- What is left is stated fairly: a month that struck only other banks' counties, or cost the offices nothing.

## Convenience: right, with one leftover (not blocking)
- Nothing moves with no storm or a light one: the calm game and a storm of 1.5% give the same hash on w33b and w33c after twelve months.
- With every office shut, convenience now stays where it was (−0.609 against −0.621, where it had been 0).
- **Leftover.** If an office *opens* while the county's others are shut, `officesShut` is no longer true, and only the new office counts (`satisfaction.ts` 378). Convenience falls to −2.904 against −0.178 for up to two months, beside the one shock. It was so before the round too. It needs 20% or more destroyed and an opening in one of the next two months in the same county, so it is very rare. Mend: use `openWorth` whenever any of the county's offices is shut.

## Smaller points
- The SBA branch that could not be reached is gone; the office alert speaks of clearing up only where an office shut; the closed employer is out of the late share's reason.
- The drift of `cover`, the odds that follow the cohort, and the two county records are logged as defaults 9 to 11, with my figures given rightly.

## GitHub (`suite-d.log`)
Read, not repeated. One test fails, the one known and left on purpose (`insurer-catastrophe`, "leave the bank as it is"). Pairs and altered saves: 0 bad. 47 errors caught.

## Not covered
The supplied data, speed, the browser, and the rest of the stage, which its full review covers.

**PASS**
