# Stage 34 inventory: everything that lands in it

Read on 25 December 2026; every line number is of commit 06e7a26c (Stage 32 was being laid into the tree meanwhile). "Item N" is an open item of `docs/spec/STATUS.md` (lines 719–823). Paths are under `denovo/packages/sim/src/` unless they say otherwise. (I) marks what I infer; nobody has run it. Stages 32 and 33 are not final: rows marked † are read again when they are committed.

Kind: **decided** (the owner has ordered it), **fault**, **test** (missing), **recon** (reconciliation or rule to choose), **record**. Size: S under an hour, M a few hours, L a unit of its own.

## A. Decided by the owner, first
| # | Source | What | Kind | Closed by | Size | Files |
|---|---|---|---|---|---|---|
| 1 | owner-answer-reserve; s33 u2-handoff, e1 §3 | A loan one payment behind carries no reserve: `chargeOffOdds` gives it 0 (`credit/delinquency.ts` 368) and the lifetime pass takes it out of what pays (`credit/allowance.ts` 173–191) | decided | It is reserved like a paying one, by hand on three kinds of loan; the player's titles too, which use the same pass (`industry/matched-credit.ts` 635) | S | allowance, delinquency, `test/credit.test.ts` 601–616 |
| 2 | owner-answer-catch-up-interest; e1 B2; 24 lines 3232–3241 | A cure pays 1, 2 or 3 months whatever time was missed (`delinquency.ts` 184, 253, 270; `bank/material.ts` 591, 600, 632), about 53% in one test | decided | Interest missed = interest paid at the cure, by pool, named loan and title | L | those, `kernels/loan-kernels.ts`, `businesses/led-settlement.ts` 112, `industry/followed-parts.ts` 84, `retained-parts.ts` 185, `led-loans.ts` 264 |
| 3 | Item 82 | A home construction loan kept one by one is recorded at its whole size while a twelfth is lent (`bank/material.ts` 352–500 against `bank/loan-book.ts` 438–447). With checks on, the bank stops in month 5 or 7 | decided | Record follows what is drawn; closing to last draw, default included, checks on, saved and loaded; what the wrong record did to losses and limits, measured | M | material, loan-book, `credit/draws.ts`, `game/material-views.ts` |
| 4 | Item 66, 9.30.50, owner-answer-s30-point5; closes the part of 9.28.40 | What an owned company owes, and its allowance, come off the bank's risk-weighted assets (`bank/capital.ts` 369). The load check has a bound for it (`businesses/profit.ts` 995–1004, 1230–1242) | decided | Added back, to the cent, on merchant, leasing, securitization, swaps, community development; check plain again | M | capital, `corporate/capital.ts` 86–101, profit, `test/owned-company-bills.test.ts` |

## B. Row 34 itself: the other banks' businesses
| # | Source | What | Kind | Closed by | Size | Files |
|---|---|---|---|---|---|---|
| 5 | Row 34; 9.P1e; 14 §2.2 | Every bank's fee income is one filed share of its assets (`industry/month.ts` 778–780). Six separate filed columns are shipped and summed (`config/data/industry/books.json` 94–101) | recon | Five families seeded from their own column and moved by their own volume; the sixth, "other", stays as filed | L | new `industry/businesses.ts`, config, month, state |
| 6 | Row 34; 14 §4.3 | Annual entry and exit by kind of bank. No archetype exists in code (search: none) | recon | Rule by size, pool and strategy; frozen; tested | M | same |
| 7 | Row 34; 14 §§4.1–4.2 | Quarterly capacity, monthly competition, staffing, payouts, failure and the buyer | recon | By hand on invented banks; a failed bank's lines go to its buyer once | M | same, `costs.ts`, `resolution.ts` |
| 8 | Row 34 | Replays and inactive games unchanged | test | Off = base to the last bit; both backtests byte for byte | S | tests |
| 9 | Item 4; STATUS 654; phase_75_stage_10 595–629; phase_8_acceptance 455–475 | Five banks earn 82.94% and 83.032% of their group's fees in year 20 | recon | FAILURES-4 to year 20 before and after, by volume, cost and residual, both old figures shown | M | diagnostics |
| 10 | 9.4.2; 24 line 10890 | Wealth fees are replaced by volume only while the player has a wealth desk; what is left is unmatched | recon | Joined into family "trust" of row 5, one replacement, not two | M | `businesses/demand.ts` 203–251, `clearing.ts` 404–407 |
| 11 | 9.10.3, 9.22.16, 9.23.16; README 3365, 5174 | Card, BaaS, prepaid, HSA and merchant income is inside "other" and cannot be told apart | record | A stated reason for no policy; the residual shown | S | records |
| 12 | 9.18.3, 9.19.5, 9.21.2; README 3365, 4534 | Correspondent, warehouse and fund lending of the other banks stand in their loan books at filed terms | record | Table of line against book: owned once, nothing added | S | records, one test |
| 13 | Item 55, 9.30 log | The other banks hold no community investments | record | Reason for none: no filed column | S | records |
| 14 | Item 80 | The other banks have no title company | record | Same | S | records |
| 15 | s32 checklist E4, b1-handoff 42, 98 † | No bank of the game is a processor's client | record | Reason for none now: no filed evidence of who buys what. To Phase 12, or 10 with named deals | S | records |
| 16 | Item 27; 9.27.22 | The loan market's volume, prices and gains were never set beside filings; low-rate homes sell about 9% under face | recon | Table: volume, price and gain by kind beside the filed column; the price rule itself is Phase 12's | M | `bin/`, records |
| 17 | 4.9.7 | The other banks buy and sell loans | record | Closed by Stage 27 (item 1). Mark the row | S | records |
| 18 | Row 34; s33 G5, M8 † | Combined shocks and exits over long games, the other banks included | test | One 20-year run with every shock; every invariant | M | tests, coordinator's run |
| 19 | s33 M8 † | A storm does no damage to the other banks' collateral or offices, nor a supplier's failure to them | record | Size worked out once and logged; Phase 12 | S | records |
| 20 | Row 34; items 6, 8, 26 | Long-run resource use; W13; the four Phase 8 corrections stay green | record | Month, forecast, save at 10 and 20 years | S | coordinator |

## C. Faults of the player's group
| # | Source | What | Kind | Closed by | Size | Files |
|---|---|---|---|---|---|---|
| 21 | Item 37, first part | A trust mandate that runs out before a spent consent is renewed stops the game: `businesses/validation.ts` 132 tests the arranger against the earliest date alone, where swaps and syndications take the later of it and the consent | fault | Same test for trusts; and a renewal in a save is by the same trustee to a later date | S | validation |
| 22 | Items 64 and 76; s32 m-handoff §5 last point | An advance past the collateral, or a batch over the parent's purse, is signed and refused at settlement (`settle.ts` 388–431) | fault | Judged at the signature for all lines, month's own bills off; played at the limit and a cent over | M | settle, `game/loop.ts` |
| 23 | Item 71 | Two orders accepted then refused, room shown wrong for a month, three rules with no test | fault | Refusal at the signature, right room, a test each | M | `community.ts`, settle |
| 24 | Item 63 | A policy's order stands for the month in which staffing is taken by hand | fault | One rule for all six lines, a test each | M | the six desks' lock |
| 25 | Item 62 | The treasury's rule buys bonds with cash the bank has promised for draws | fault | The rule keeps back what falls due; default style, played | M | `game/month/treasury.ts` 206, `bank/investing.ts` |
| 26 | Items 48 and 59, first half | Income tax that waits for cash: three kinds of company have the rule, others do not and could end below nothing | fault | Each kind played through a tax payment with its cash spent; the rule for any that fails. Whether one does is not known | M | `bank/tax.ts`, tests |
| 27 | Item 69 | A suspended securitization office with a bill was refused its owner's money. Seen, not traced | fault | Traced, played: suspended, brought money, restarted | M | settle 60–72, securitization |
| 28 | s32 m-handoff §5; s32 p2 draft † | A restart asks the parent for an opening already paid (dealer, insurer) | fault | One rule for all lines, as Stage 32 has it | S | `governance/consent.ts` 58–102 |
| 29 | Item 67 | Examiners' and insurance figures leave out late loans of four desks (`game/supervision.ts` 99, `game/assessments.ts` 122) | fault | Added; `community-totals.test.ts` moves | S | supervision, assessments |
| 30 | Item 68 | Leases, and loans behind a securitization kept on the books, are in Home's total alone | fault | In every total, against the ledger | S | `game/credit-views.ts`, `workouts.ts` |
| 31 | Item 78 | Whether other lines misread five Pacific territories | test | Each line that reads a state, at work there; supplied data once | S | tests |
| 32 | s33 e1 findings 3, 7 † | A named loan's odds follow its cohort's collateral; a shut office improves convenience | record | Only if Stage 33 logs them in place of mending | S | `credit/losses.ts` 120, `satisfaction.ts` 377 |
| 33 | s33 e1 finding 5 † | Two records of where loans are: named loans by offices, the pool by market | record | Logged; Phase 12 | S | records |

## D. Rules for all companies of the group
| # | Source | What | Kind | Closed by | Size | Files |
|---|---|---|---|---|---|---|
| 34 | Items 32, 39, 52, 61, 75; 9.17.9, 9.28.39, 9.29.47, 9.30.42, 9.31.16, 9.32.27 † | Common costs weigh a desk of the bank and one dealer, and no other company | recon | One rule for all. Their studies already print "would carry", so the figures exist | M | `profit.ts` 943–965 (`allocate`), `bin/*-study.ts` |
| 35 | Item 65 | Half a point is charged on holdings that cannot be repaid early | recon | 0.15 only where a loan can be repaid; 0.35 for time stays | S | profit, `config/data/businesses/profit.json` 6 |
| 36 | Item 31; 9.28.28 | Money stays in a wound-down company on most lines | recon | Goes home on every line; a test each | M | settle 79–89 (`homeward`) |
| 37 | Item 49 | That money may wait while the bank is undercapitalized | recon | Rule kept; the ceiling says why | S | `selectors.ts` |
| 38 | Item 42 | The group carries a seized insurer's whole deficit until hand-over | recon | Kept, as the owner kept it for now; test of the months between | S | tests |
| 39 | Item 56, first half | What an owned corporation lent is not in the bank's rate gap or economic value | recon | Looked through, as its weights are, for every company the bank owns | M | `bank/rate-positions.ts` |
| 40 | Item 72 | A company far too large for its bank may never be cured | recon | Board's rule kept; said at launch and in the view | S | selectors |
| 41 | Item 16; 9.26 | A desk with no producer yet leaves without a fee | test | Exit before the first hire, swaps and syndications, and a row | S | tests |
| 42 | Item 37, second part | Seven guards that are right and untested | test | A test each, shown to fail without its rule | S | tests |
| 43 | Item 73 | The totals' test has no loan to another bank | test | One added | S | `community-totals.test.ts` |
| 44 | Item 59, second half | The 10% line with one affiliate was never reached by play | record | Tested by other lines; reason written | S | records |

## E. Names Stage 34, better placed elsewhere
| # | Source | What | Kind | Where, and why it is honest | Size |
|---|---|---|---|---|---|
| 45 | Item 10 | Led credits on the supplied data | record | 36. The item allows "one of those records", and 36 plays a game with a desk anyway | S |
| 46 | Items 50, 70, 83; s32 p1 finding 4 † | Tax fields, a December claim and a closed title company's places load when a save is altered by hand | fault | Phase 12, with items 28, 34, 40, 53, 77. No game writes them; no player has a save before the beta. If kept: M | M |
| 47 | Item 56, second half; s32 p1 findings 2, 7 † | A table that does not add up; a closed line's last month shown in every forecast month | fault | 35, which owns the table and reads those rows | S |
| 48 | Study figures in 32, 39, 52, 75 | Whether the bands are changed | record | 36 reads them beside a game, Phase 12 changes them. 34 settles only the charge (34) | S |
| 49 | Row 5's residual | "Other" income (43.7% of the opening $1–3B group's fees, my sum of the shipped seeds) keeps growing with assets | record | Phase 12: P75.10.5 and 9.P1e leave fitting there and forbid guessing. 34 shows its size | S |

Not for 34 though they sit near it: items 38, 51, 74 are the owner's source checks; 54 is Stage 33's; 9, 15, 21, 23, 45, 60 are 36's; 13, 25, 44, 46, 57, 79 are 35's; 14 is Phase 10's.

## Seen in the shipped seeds (one read, no game)
Columns, $ million a year: service charges 36,062 (4,132 banks), trust 51,609 (875; 412 with balances), brokerage and insurance 20,108 (1,837), mortgage banking 14,731 (2,252), trading 71,042 (111), other 162,989 (4,186). So row 5 needs no raw data.
The five banks of item 9 hold 26.13% of their group's fees at the opening, not 83%. Of their $2,999M, 66% is in columns a volume can move and 34% is "other". By far the largest at year 20, bank 4152, has $604.8M of its $609.5M in mortgage banking, pays no dividend and files no servicing asset: its income compounds because it is a share of assets fed by its own profits. Script: `s34/seeds.mjs`.
