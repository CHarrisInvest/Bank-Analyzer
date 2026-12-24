# Stage 28 unit B (ID 32) — independent review: PASS

Reviewed: the uncommitted tree over 5baa4604 in `/home/user/Bank-Analyzer` (tree hash `rB/candidate.sha`, the same before and after), unit B's change as `b1-src.diff`.
Order: checklist and specs, then the code and tests. My hand figures, soak, twins and gates came before `b1-handoff.md`, `design.md` and `rA2-report.md`. Those were read while the mutations ran. The pairs, altered fields and the 38 examples came after.
Nothing in the repository was edited. Scripts are in `rB/scripts/`, outputs in `rB/out/`, examples in `rB/cli/`.
No blocking finding. Five non-blocking.

## Verdict by item
| Item | Verdict | Basis |
|---|---|---|
| Own arithmetic | Pass | `hand.mts` dumps facts, `hand.py` computes with constants typed from the config text. Six seeds in a moving economy (stress 1 to its cap of 3), nine months each: one bond, one share issue, one placement, one sale. About 1,200 comparisons, 0 differences (below) |
| B1 gates | Pass | Tests read and run: bank alone and BHC alone refused, board veto at launch and funding, four reviews together, FINRA six months, last blocked and first effective month. Own `gates.mts`: standing lost in each of 14 months, build and partner. Never effective without standing; when a real CRA exam restored the rating, a renewed consent opened it |
| B1 loss and cure | Pass | FHC standing (two causes), agreement and net capital lost: signed deals settle, sales in hand are seen out, only the player restarts. The soak refused every take while not effective |
| B2 three mandates | Pass | Hand figures. A placement or sale adds no inventory, no RWA and no bank posting |
| B3 net capital | Pass, finding 1 | Through the real month, shares accepted at the limit and refused one cent under (`netcap.mts`). Shares signed first, then bonds or more shares, to the cent (`open-shares.mts`) |
| B4 issuer boundaries | Pass | `twin.mts`: 18 months, two seeds, state compared field by field. Bank, common, instruments, register, applications and industry identical. Differences only in the subsidiary, the parent's investment and earnings, and what reads those earnings (group capital, valuation, board sentiment, management rows, log) |
| B5 one owner | Pass | `three.mts`: beside a syndications desk, 12 months with $5.9M of agency fees: bank, credit, programs and the syndications desk identical, 7187 zero in both. ID 27 beside ID 32 was not played |
| Reg W, Volcker | Pass | Advance and distribution refused in every soak month. No order buys, lends or transfers. Every position in the soak traces to a signed underwriting |
| ID 33 unchanged | Pass | `muni.mts` on unit A's tree and on the candidate: five games of 40 months. Hash of every month, desk, view, statements and profitability equal. Unit A's test files are unchanged and pass. `--capital-markets-example`: first two entries equal to unit A's |
| Orders in pairs | Pass | `pairs.mts`: 182 accepted pairs, either order or one patch, effective and suspended. Save, load, packet, worker forecast, two months' identical continuation. No engine fault. 60 cases were faults of my script (it asked for a client that was not there) and test nothing |
| Altered saved fields | Pass | `alter.mts`: 6,740 alterations of 2,559 fields. Accepted: the draws, a false flag left out, `forced` in one month where it changes nothing, and terms changed in every copy at once (my clone shares the object) |
| False refusals | None found | Soak: a save, twin and packet every month, credit spreads to 12%, one game of 230 months |
| Random play | Pass | `soak.mts`: 950 bank-months in 13 finished games, invariants on, own check of net capital, cash, bounds and bank postings every month. No engine fault. Two other runs (3, 6) never opened a desk and are not counted: a refused license, and a setup of mine that could not fund the minimum |
| Forecasts | Pass | No client drawn, no hash changed, worker equal to the game: every fourth month of the soak and in the pairs |
| Config | Pass, finding 3 | Every ID 32 figure has a reason. Pay, spreads, 1% to 3% and stress agree with appendix B §§5, 6, 9.1 and 12 §4.6. No judgment number found in code, no bank name. File hash equals the one frozen at 21:51 |
| Mutations | 27 of 31 killed | Survivors: findings 1 and 2 |
| E2 pins | Pass | The four invented pins return without the five accounts (`pins.mts`). The supplied-data figures were not checked (not allowed) |
| E3 examples | Pass | 38 exit 0. 33 byte for byte with `cli-base`; abl, brokerage, correspondent, ndfi and warehouse add only zero rows of the new accounts and lines, and equal unit A's byte for byte |
| Vitest, once in two parts | Pass | 3,509 passed, 2 failed: the golden hashes of `save.test.ts` and `economy-game.test.ts`. 13 `tools` files could not load in part 1 because my copy lacked their `node_modules`. I added it and ran all 27 `tools` files alone: 305 passed, 0 failed |
| Typecheck, lint | Pass | Six packages 0; eslint on `businesses`, `bin`, `config` and the new tests 0 |

## Hand figures (default seed, month 38)
- Bonds $6,900,000 at 95 bp, 7 years: coupon 5.5824%, fee $65,550, closing $76,380, sold $5,867,000 for $5,818,050.80, kept $1,033,000 at $1,019,013.53.
- Shares $7,000,000 at 5.5%: fee $385,000, closing $150,000, sold $5,903,000 for $5,616,943.45, kept $1,097,000 at $1,021,960.01.
- Placement: nothing placed here (under half offered). $35.0M, $28.2M and $31.7M placed in seeds RB3, RB4 and RB5.
- Sale of $60,000,000 at 1.82%: closed in month 44 for $1,092,000. Fell through in seeds RB1 and RB4.
- Net capital after the month: equity $30,305,972.79, haircut $224,624.95, minimum $250,000, excess $29,831,347.84.
- Tax: 27% after losses carried in cover four fifths, $9,202.68 in month 44, reversed in month 45. Coupons 4228 are in both tax bases.
- Parent's investment equals the subsidiary's equity each month. In the group statement it is eliminated, inventory, fees, gains and coupons equal the subsidiary's, cash is the sum of the three. Group RWA: bonds 100%, shares 300%.

## Findings, all NON-BLOCKING
1. **No test holds the haircut on shares signed earlier in the same month.** `packages/sim/src/businesses/capital-markets-book.ts`, `choose`, `shares+stock+(equity?buys:0)`.
   Reproduce: drop `stock`; every ID 32 test passes, because the boundary test signs the bond first. The code is right: by hand, $10M of shares then $10M of bonds needs $2,677,000, and two $10M share issues $3,550,000; both signed there and one cent under the second is refused.
   Safe to defer because the behavior is verified. Lands: unit C, one test with shares first. Closed when that mutation fails.
2. **No test holds the investment bank's draws apart from the municipal desk's, nor the kind check at submission.**
   `game/month/business.ts`, `BANK_ORDERS` and `BANK_MANDATES` replaced by `ORDER_BOOK` and `MANDATES`: tests pass. The two desks would then share luck. The code is right: in one month with both desks the draws were −0.212 and 0.151 (`both.mts`).
   `capital-markets.ts`, `acceptable`, `takes(...)!==x.kind` removed: tests pass, because `choose` refuses the same order at lock. Lands: unit C, two assertions.
3. **Two sentences of the config's reasons do not match their own figures.** `packages/config/data/businesses/investment-bank.json`, `source`.
   "If all are done they pay about $4.5M a year": all done is $5.8M; $4.5M is with 85% of placements placed and 60% of sales closed. "About the half of revenue": salaries and payout come to 57% of $4.5M, 65% with loading.
   No figure is wrong or needs to change. Lands: unit C, text only; the frozen figures stay.
4. **Net capital counts tax assets.** `capital-markets.ts`, `bankerStanding` and `capitalOf`, take all of the ledger's equity, so a tax receivable (1615, $9,202.68 in month 45 above) or a deferred tax asset without an allowance counts. The real rule deducts such assets.
   ID 27 does the same (`dealer.ts`, `dealerStanding`), and no source of this stage asks otherwise. Lands: one line in the log at integration; Phase 12 if both dealers are to change.
5. **Statutory net capital does not bind a new commitment under the shipped figures.** A quarter of equity for one issue and purchase in cash bind first. It binds after losses. The tests at the cent therefore raise the minimum or lift the house limits. Lands: one line in the log at integration.

Not counted, assigned to unit C: `corporate.ownership` with a finding past due (not met in my runs), dry and booming, overload, issuer default, break-even, cash left after a runoff, group capital after a closing.

## Limits of this review
- For short spells three of my processes ran at once, not two.
- One mutation run ("team stays for a sale") hung and I stopped it. Run again alone it was killed by the tests.
- Not done: browser tests, timing (W13), any game on the supplied data.
