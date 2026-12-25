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
| `securitization.test.ts`, "reconstructs annual contribution…": -806,111,513, -806,111,514, -826,511,514 are now -788,877,664, -788,877,664, -809,277,665. The invented coupon stays 9.35%, which now crosses once, at 25,946,741,360, where it crossed three times. I had moved that input to 9.30% to keep three crossings; since the early review it is back, and 9.30% stands beside it as a case of its own, so both reversals are still held | A pool's late loans lose what they missed |

**Not changed by me:** `securitization.test.ts`, "posts actual sale…" already fails on the base (a supplier fails in its seed). With suppliers off it passed; it would now read proceeds 11,475,715 (was 11,474,116), gain -492,328 (-494,012), 1340 603,993 (603,908), 7185 492,328 (494,012). Please set it with the rest.

## Checks
- The four pinned games: same hashes, same ledger closes, as on the base (`steps.mts`, golden and economy).
- Tests of the six desks, on the tree as it is: the same 49 failures as the base in 12 files, with the same figures, but for the two tests above. With suppliers switched off, the base passes all 180 of nine files and this passes them but for the securitization tests named above.
- Random play (`desks.mts`): asset-based, fund, warehouse, banks, 16 months each, own reckoning of every borrower: 0 bad.
- Deliberate errors: `errors.json`, 33. See the note at the end of this part.
- Types and eslint clean.
- `--securitization-example` and any example with a late borrower at these desks will move.
- The error run was finished after this part was first handed in: 31 of 33 caught; two got through ("warehouse: paid twice", "bank: a failed one keeps its claim"), were given a stronger test, and are caught.

## Corrections after the early review (9440a9f: passed; three additions, tests only)
| Asked | Done |
|---|---|
| A month held after a loan stopped accruing | A test and an error at each of the three desks: asset-based, fund, bank-to-bank |
| The other bank's own reckoning of what it missed (`reciprocal.ts`) | A cent more and a cent less in its closing record are refused; an error |
| The study's invented coupon | 9.35% put back, 9.30% added beside it (the table above) |

**For the log, from the reviewer:** a servicer's advance on late loans covers its own fee too, so its record shows a little more collected than a borrower pays; and the holders of pools the bank services are in effect paid by the advance and again on catching up, though no book holds them.

# Part 2. Totals, rate reports, places, guards and the 42 lines

| Row | What was built | Where | Test |
|---|---|---|---|
| Totals (inventory 29, 30, 43; items 67, 68, 73) | **One list of the loans that stand in no cohort and at no desk with positions:** the bank's own leases, and loans behind a securitization kept on its books, with what of them is late, their allowance, provision, losses and recoveries. Credit quality (and so Concentrations), Workouts, Loans kept one by one, the lending rule's late share, Home's charge-offs, the late-loan alert and the closes' credit detail read it | `businesses/held-apart.ts` | `group-totals.test.ts`: a bank with leases, car loans and leases behind trusts, and loans to other banks, 18 months, every figure against the ledger and the registers; the allowance's roll from the month before |
| | **Examiners' classified loans and the insurance assessment's nonperforming loans** hold the late loans of the four desks (`pastDueByProduct`, where capital had added them itself). What leases and kept pools should lose, and the insurer's rate for each kind of loan, count them too | `bank/capital.ts`, `supervision.ts`, `assessments.ts` | the same, and `community-totals.test.ts` |
| Rate gap and value (39, item 56 first part) | A leasing company's leases and a community corporation's loans and deposits are in the gap report, the year's interest, economic value, the board's limits, the rule that answers to them and the examiners' reading. No other company the bank may own earns a rate; a test asks that of every such line | `businesses/owned-rates.ts` | `owned-company-rates.test.ts`: every payment by hand, to a cent, with rates as they are and two points up |
| Pacific places (31, item 78) | **No fault found.** A group with an insurer, an agency, a title company and an office there plays the same game, to the last figure, in each of the five as in a state that forecloses as its home does | tests only | `pacific-places.test.ts`; `probes/pacific.mts`: a bank of Guam on the supplied data with an office in all five, 16 months, 0 bad |
| Guards (42, item 37 second part) | Six, each beside the same order without the fault: two for swaps, a discharged swap desk, a processor's renewal (runoff, held settlement), failure odds, two for report lines. The seventh, Treasury's row under zero, went with repair 4 | tests only | `untested-guards.test.ts` |
| Seized insurer (38, item 42) | Kept. Two groups alike but for a storm's size: in every month between, their common equity differs by exactly what one company lacks more than the other; the bank's capital is the same; after both hand-overs nothing differs | test only | `seized-insurer-group.test.ts` |
| 42 lines (B7; 11 to 15, 17, 19; items 55, 80, 87) | Each line's home at the other banks, with the reason, and which of the player's 60 lines it is; every filed fee column in one home; every book named | a table in the test | `industry-catalog.test.ts` |

**The 42 lines and the industry session.** Its branch now has a table of its own in `industry/businesses.json`, by line and family. Mine is not a second source: it adds the player's lines and the loan books, and compares itself with that table once both are in the tree. I compared the two today (3587d7b7): the same family for all 42.

## Defaults taken, with the other course
7. A kept pool's late loans count as 30 days late and not as nonperforming, as the bank's statements have read them. *Other:* as nonperforming, as capital weighs them (150%). The pool does not say how long each has been late.
8. What leases and kept pools are expected to lose is read off their allowance, as for the desks' lines.
9. The lending rule's late share counts leases and kept pools: a game with either may tighten or loosen in another month.
10. The bank may not hedge its companies' loans: what there is to hedge stays the bank's own. The tax outlook and the valuation do not look through, since they have the companies' earnings already.
11. A loan in one of the five territories forecloses as the bank's home does. *Other:* five rows in `states.json`, from a source of law.

## Older test changed
`community-totals.test.ts`: the examiners' and the insurance figures now hold the four desks' late loans; the test said itself that these lines would change.

## Not changed, for the coordinator
- **Compliance costs** (`complianceDrivers`) count household loans without home loans behind a securitization kept on the books. It is a cost and no total, so I left it.
- Items 50, 70 and 83 (altered saves of tax fields and of closed places) go to Phase 12, as the brief says.

# For the landing
- **Shared files**, small edits: `capital.ts`, `rate-positions.ts` (two blocks moved into functions), `history.ts`, `equipment.ts`, `policy.ts`, `supervision.ts`, `assessments.ts`, `credit-views.ts`, `workouts.ts`, `material-views.ts`, `views.ts`, `month/bank.ts`, `month/credit.ts`, `month/treasury.ts`, `rate-risk-views.ts`, `hedge-views.ts`, `config/src/servicing.ts`. No figure of config moved.
- **Games without any of this are the same**: the four pinned games, three counties (60 months), home construction (36) and a bank with a community corporation (40) give the base's hash and every ledger close. The pinned hashes that fail on the base fail here with the same new hash.
- **Tests run** (not the whole suite): some 75 files near the change, beside the base. The same failures with the same figures as the base, all in your list, but for the tests named here. With suppliers off, ten desk files pass whole, `abl` included, but for "posts actual sale…".
- **Random play:** `desks.mts`, two or three seeds of most desks for 16 to 20 months, 0 bad. `play.txt` has 15 longer lines for GitHub.
- **Deliberate errors:** `errors.json`, 77 with the early review's four. Each of the first 73 was caught here in at least one run. The whole list is being run again; its result is added here when it ends.
- Types clean in every package; eslint clean on `sim/src`, `config/src` and every test file named here.
- **Speed**, three runs each, turn about, three invented counties after 36 months: a month 14.5 to 16.0 ms on the base and 15.3 to 16.5 here; a forecast of 24 months, fastest, 83.4 to 85.5 against 84.1 to 85.0; the save the same size. No desk or company of this unit is at work in that game.
- **Records.** STATUS: close 42, 55, 56 (first part), 67, 68, 73, 78, 80, 87, and 37's second part; move 50, 70, 83 to Phase 12; `SAVE_VERSION`. Log: the two tables, the late fund's file, defaults 1 to 11. OWNER_DECISIONS: "Handle as recommended" as the owner's, defaults 1 to 11 as taken. README: nothing. CLAUDE.md could say: whatever adds up the bank's loans reads `heldApart` too; a new line a company of the bank may run joins `owned-rates.ts` or its test's list.

## Open points
None that waits on the owner.
