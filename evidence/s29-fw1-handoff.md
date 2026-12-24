# Stage 29, whole-stage correction round 1 — handoff

Main tree `/home/user/Bank-Analyzer`. Nothing committed or staged; docs, README, the re-pins and `pins.ts` untouched. The way back is `s29/fw1/before/`.
Every repair below was taken out of a scratch copy again, and a test failed each time: 16 of 16 (`fw1/faults.json`, `faults.log`).

## The points
| Order | What changed | Test |
|---|---|---|
| 1. Claims of a solvent insurer winding down | `shortfall` (`insurer.ts`): bills **and claims** due and unpaid, or what its capital lacks. The news in a runoff no longer speaks of new policies (`tell`). The false sentence is out of `design.md` and is in no comment or guidance | New file `insurer-support.test.ts`: a storm of $50M over $1M kept, reinsurer slow, surplus $7M and more over the minimum. What is due is taken, a cent more is not, the company comes through. Without the standing not one cent, since it has its legal minimum |
| 2. The two shared-cost bases | `carried()` (`bin/insurer-disaster.ts`) measures a company of the base case's size at work. **Rule, fixed in words before it was run** (I had read w1's ranges): two teams, by hand, standard rates, no storm, beside the example's bank; the first twelve closes in a row with nine tenths of what its teams can look after in force, open in all of them. It stops the example if that is not so | `insurer-study`: every one of the twelve months at $18M of premium or more; the study at the new shares |
| 3. A company under its state that can pay everything | Engine unchanged | `insurer-support`: a storm leaves it just under the floor; last claim paid, notice once the month after, hand-over the month after that; its last months load; four altered ends are refused |
| 4. Support without the standing | It now settles when the bank is no longer well capitalized. The board (`deliberate`, `relief`), the capital test (`safe`) and **a pending request to support the bank** let exactly this order through; such a bank always has such a request, so without the third the first two did nothing. Refused under a consent order (at once, also in its first month) and under a restriction on the parent itself | `insurer-support`, to the cent for each cause: CRA, examiners' rating, formal agreement, the bank's own capital (a real loss of $22M at the bank). Consent order at the order and at the settlement; parent restricted. Every other subsidiary, an advance, a dividend and a restart stay refused |
| 5. P1 | **The engine is right.** `own.py` had no early sale of bonds. It now sells the soonest due first at the month's price, with the gain or loss in income | `year.mts .8 .015` and `.6 .01`: 1,015 checks each, 0 cents |
| 6. P4 `moved` | Proved: no more can be lost to the agency than outside agents still had after the month's ends and cancellations | `insurer-ends`: the month the last policies end |
| 6. P2 `hire`, P3 a storm's first estimate | Cannot be proved, and are out of what the probe calls bad. `hire`: a hiring freeze may put the team off, and no save keeps past freezes. The estimate: it is a draw of chance, and one cent of it is a third of a cent on the books, lost in rounding; more is refused | – |
| 7. Seven lines | One assertion each | a, e: `insurer-support`; b: `insurer-float`; c: `insurer-capital`; d: `insurer-cover`; f: `insurer-catastrophe`; g: `insurer-beside` |
| 8, 9. Words | Guidance on one team, on both exceptions to the support, on what a parent may pay in a runoff, and on an order and an end given together. `insurer.json`: small storms, no figure | `insurer-support` |

## The study, for the records (README, log, 9.29.47, 9.28.39's figures for this line)
Own costs, bands, points and the smallest group ($55.0M of equity, about $0.5 billion of assets) are as they were. Both reckonings agree on all 486 cases of each basis.
| | Own costs (charged) | By revenue | By risk weight |
|---|---|---|---|
| Shared costs a month | – | $172,130 | $130,596 |
| Costs a year, base case | $1.99M | $4.06M | $3.56M |
| Breaks even at | 5,500 policies, $11.0M | at no size two teams can reach | 9,650, $19.3M |
| Year at 10,000 policies; after tax on its capital | $1.71M; 19% | -$0.35M; -4% | $0.14M; 2% |
| Put in; lost on the way | $9.8M; $3.3M | $16.7M; $10.1M | $12.8M; $6.2M |
| Earned back | 47 months | not in ten years | not in ten years |
| Break even, of 486 (ordinary, adverse) | 297 (180, 117) | 126 (81, 45) | 153 (99, 54) |
| Earned back (ordinary, adverse) | 204 (141, 63) | 66 (54, 12) | 81 (66, 15) |
| Premium below, within, above, none | 27, 261, 9, 189 | 0, 108, 18, 360 | 0, 135, 18, 333 |
| Months below, within, above, none | 6, 171, 27, 282 | 0, 42, 24, 420 | 0, 60, 21, 405 |
| Crossings; with hiring; undone by a team | 297; 486; 54 | 126; 297; 27 | 153; 324; 27 |

Three teams: $23.0M and 84 months by revenue, $20.5M and 62 by risk weight.
**Misses on the other two bases**, of the 162 cases of a group size. By revenue 120 have no break-even: all 54 cheap ones, every company with one team, and 30 more with two or three (27 at standard rates, 3 dear), most in the adverse market or under exposed storms. By risk weight 111: the same, but 21 more in place of 30. 6 on each lie above $25M, all with three teams. 20 and 24 cover a year but not their start in ten; 8 and 7 take over 84 months. None is below either band.
**Replace everywhere**: $116,690 and $116,666; "9,250 policies, $18.5M" on both; 162 and 96 cases; "it would need $18.5 million". Now: with the bank's common costs it would need $19.3 million by risk weight and could not do it with two teams by revenue.

## Sentences for the records
- 9.29.10: "…in runoff up to what is due and unpaid, bills and claims, or what its capital lacks."
- 9.29.41: "Whatever cost the standing, the bank's own capital included, does not stop it, but for a consent order on the bank and a supervisor's restriction on the parent itself. A pending request to support the bank does not stop it either." `design.md` holds both rows and the paragraphs on the takeover and the standing.
- In place of "a company that cannot pay a bill owes more than it has": "Without cover, one that cannot pay a bill owes more than it has and is its state's at that close. With cover it may be short of cash for months with surplus to spare, since a reinsurer pays from the third month on; it goes on, and in a runoff its parent may pay in what is due."
- STATUS 34 gains: a team's month of hiring before it comes, and a cent on a storm's first estimate.
- `insurer.json` changed in its reasons only: SHA-256 `7bbfd4fd04daae97d64b16c0c46cbdba271f339786ebdd3e8194b849f4bc6e2c`. The sizes of the small storms (8.2, 17, 5.1 points) are w1's.

## For the coordinator and the owner
- The two exceptions (consent order, restricted parent) go to the owner, as you said.
- **A third case is left, not in your order.** A new bank whose leverage falls under its first years' 8% but which is still well capitalized keeps the standing. Support is then refused by the ordinary rules, though it would pass if the bank fell further. The owner's word covers a lost standing only, so I left it.
- The parent may now help its insurer while the Federal Reserve is asking it to help its bank. That follows from the order; the owner may want to hear it.

## Checks
| Check | Result |
|---|---|
| Every insurer test but the two pure files (`insurer-book`, `insurer-storms`), the insurer's config tests, and governance, organization, entity-books, business-authority, holding-capital, capital-markets-authority, investment-bank-authority, valuation (`fw1/r1.log`, `r2.log`) | exit 0 and 0: 196 and 251 passed |
| Typecheck of sim; eslint on sim's businesses, governance, bin and insurer tests, and on config | 0; 0 |
| `--insurer-example` | 0; prints the new bases and the twelve months they were measured on |
| New probe `altered.mts` tried on one state's part | 93 fields, 0 bad |

Not run, by order: long play, the whole suite, the 39 examples. None of them should change by this round, `--insurer-example` apart.

**Probes** (`s29/probes/`): `own.py` completed; `altered.mts` rewritten with parts, the four known loads written in it with their reasons; `play.txt` 57 lines, `altered` in 27 parts instead of 12; `errors.json` 88 lines, this round's 16 among them.
