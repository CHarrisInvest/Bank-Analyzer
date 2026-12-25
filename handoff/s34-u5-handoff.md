# Stage 34, unit U5. Handoff

Branch `claude/phase-9-stage-34-totals`. Measured from 3f4ddab. Part 1 (missed interest) is handed in first, for the early review; the rest follows below it as it is built.

# Part 1. Missed interest at the desks with books of their own (A4, as the owner extended it)

## The rule, desk by desk
As in the pool: a loan behind keeps what it would have earned each month, at that month's rate, in whole cents. It is no asset. Whoever catches up pays all of it, once, and it is income that month. A failure, a charge-off, a default or a sale of the collateral drops it.

| Desk | What it does now | Where | Test (`interest-desks.test.ts`) |
|---|---|---|---|
| Asset-based | Up to three months late as before: accrued, collected on the cure. From then: what was accrued comes off income and joins `missed`; the cure pays both | `abl.ts` | one to five months; failure |
| Fund finance | The same | `ndfi.ts` | one to five; failure; next row |
| Fund repaid by its investors at maturity while late | **An older fault, mended with it.** The file was dropped with interest still accrued, and the game stopped the next month ("Invalid subsidiary books", interest receivable apart from the ledger). It now stays open, owing nothing but interest, until it catches up or fails | `ndfi.ts`, `lines.push` | cure and charge-off |
| Bank-to-bank | The same as asset-based, by "missed" and by "nonaccrual". One back on accrual that cannot settle yet keeps `missed` off income until it pays. The other bank's own side (`reciprocal.ts`) reckons it apart | `correspondent.ts`, `reciprocal.ts` | both ways, one to five; interrupted; failed |
| Warehouse | A late parcel keeps its month (30 days, the month's SOFR and its own spread); a cure or takeout pays it | `warehouse.ts` | one to three (the fourth is a charge-off); interrupted; failed |
| Securitized pools, sold or kept on the books | The pool's late loans are one stock, so what they owe moves in proportion with cures and defaults. It is interest of the trust: servicer's fee, promised coupons, then the residual; every holder by what it holds. Values and prices expect it | `trust-pool.ts` `collections` | against late loans kept by months missed, to 3 cents a month, both kinds; in a game, saved and loaded |
| Home loans serviced for others | Each late stage keeps principal times months missed (`missed`, four whole numbers). A cure, or a payoff at maturity, brings the fee of all those months, conventional or government | `servicing-economics.ts` `collect` | from 30, 60 and 90 days, up to five months behind; default; payoff; loans serviced for a fee per file |

Every test plays to its cure month by month, reckons beside the engine, and saves, loads, projects from the packet and carries on identically each month.

## Defaults taken, with the other course
1. The servicer's fee on catching up is added to collections and to fees; what goes to investors is unchanged, since they were advanced their part each month. *Other:* take it out of the investors' remittance. The bank's money is the same.
2. The servicing right's value still assumes no fee on late loans. *Other:* expect the catch-up in the price: a new assumption, so not mine to add.
3. Loans serviced for a fee per file: the fee does not change; the investors get all the interest.
4. The month a loan is late as it opens is a month missed, the month it cures too, because that is how `collect` has always taken its fee.
5. A pool's late loans are drawn alike for cure and default, however long behind. The pool keeps no record by month.
6. A late fund whose principal is repaid keeps its file open rather than being forgiven its interest.

## Saves
New fields, each absent unless something is owed: `missed` on an asset-based file, a fund file, a warehouse parcel, a respondent bank, a pool and a servicing cohort. **`SAVE_VERSION` needs raising.** All but the last are proved on load by the replay of the desk's months. A servicing cohort is not replayed: a load holds `missed` to the least and most months each stage can have missed, which the arithmetic can never pass (rounding included). An alteration within those bounds loads, and could move that cohort's fee within them.

## Older tests changed
| Test | Rule overturned |
|---|---|
| `servicing.test.ts`, "keeps one insured principal purchase…": 3,667 is now 3,667 plus the fee on what cured | Fee on what pays alone |
| `securitization.test.ts`, "reconstructs annual contribution…": -806,111,513, -806,111,514, -826,511,514 are now -788,877,664, -788,877,664, -809,277,665. The invented coupon that shows both reversals is 9.30%, was 9.35%, which now crosses once; its three crossings are set again | A pool's late loans lose what they missed |

**Not changed by me:** `securitization.test.ts`, "posts actual sale…" already fails on the base (a supplier fails in its seed). With suppliers off it passed; it would now read proceeds 11,475,715 (was 11,474,116), gain -492,328 (-494,012), 1340 603,993 (603,908), 7185 492,328 (494,012). Please set it with the rest.

## Checks
- The four pinned games: same hashes, same ledger closes, as on the base (`steps.mts`, golden and economy).
- Tests of the six desks, on the tree as it is: the same 49 failures as the base in 12 files, with the same figures, but for the two tests above. With suppliers switched off, the base passes all 180 of nine files and this passes them but for the securitization tests named above.
- Random play (`desks.mts`): asset-based, fund, warehouse, banks, 16 months each, own reckoning of every borrower: 0 bad.
- Deliberate errors: `errors.json`, 33. See the note at the end of this part.
- Types and eslint clean.
- `--securitization-example` and any example with a late borrower at these desks will move.
- The error run, still going as this is handed in: 20 of 33 tried here, 18 caught at once, two that got through ("warehouse: paid twice", "bank: a failed one keeps its claim") each given a stronger test since. The rest and those two are being run here and the outcome is added below.
