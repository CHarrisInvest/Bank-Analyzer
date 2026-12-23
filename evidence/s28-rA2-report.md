# Stage 28 unit A (ID 33) — second independent review, after correction round 1: PASS

Reviewed: the uncommitted diff over 5baa4604, `/home/user/Bank-Analyzer`. All files hashed before and after my work: unchanged. Nothing in the repository was edited.
Experiments ran in `s28/rA2/`. Checklist, specs and code came first. `f1-handoff.md` was read after my pass over the code and during the first runs; `a2-handoff.md` and `design.md` were not needed.
No blocking finding.

## Verdict by item

| Item | Verdict | Basis |
|---|---|---|
| 1. F1 | Fixed | 1,080 cases: 5 orders (takes, policy, takes with a one-month policy, renew, clear) × 9 others (runoff, convert, restart, offer, capitalize, distribute, advance, staffing mode, style) × first, second or in one patch × desk effective or suspended × both entities × frozen and moving economy. Each: save, load, packet, worker forecast equal to the game's, two months' identical continuation, save and packet again. 0 failures. Orders after a runoff, conversion or restart are still refused |
| 1. F2 | Fixed | By hand, month 19: coupon $4,888.94 × 21/79 = $1,299.59; earning assets with $971,247.75 of bonds $44,462,865.30; margin 5.0371760898%. Engine and `statements` equal in every month played. Group less bank: the subsidiary's coupon × 21/79, and its cash, its bonds and the parent's cash |
| 1. N1, N2, N4, N5, N6 | Fixed | 30 reversions and mutations, each killed by a test (list below) |
| 2. New bounds | No false refusal found | See "False refusals" |
| 3. Packet with old closes | Fixed | Reverting `capital-markets.ts:381` fails a test. Packets loaded every month in games up to month 219, with desks wound down more than 36 months before |
| 4. Changed hand examples | Independent, none weaker | Compared line by line with the tree of the failed review. $1.5M: fee $9,000, execution $8,250, payout $1,800, 85% = $1,275,000, dumped $222,750; 40% share $600,000, fee $2,880. All follow from the config text. Same matchers on the same fields; some assertions added. The conduit, least-spread and 2% cases still test the same rule |
| 5. `reporting.ts` | Identical with no desk | Every one of the 179 older accounts given its own figure: output byte-identical to the baseline. 15-month games, with and without a holding company, frozen and moving: all statements (3 scopes, 4 spans), forecast and profitability differ only by zero rows of the new accounts and lines. The line in 20 §2.1 adds accounts and changes no rule |
| A1–A5 | Pass | As in the first review; A5 now passes |
| D1, D2, D3, D6, D8 [A] | Pass | D8 now passes |
| E1–E8 | Pass | E2: the four invented pins return without the five accounts (`0276bf8ed27ce625`, `577a22e89655d60d`, `fc170f0174f421b5`, `cd4a03b81043b99f`). E3: 38 exit 0, 33 byte for byte, 5 with zero rows only. The figures on the supplied data in E2 were not checked (not allowed) |

## 1. Reversions and mutations (all 30 killed)
- F1: validator resubmits as before; no re-check at all; `submitUnderwriting` ignoring the desk's own instruction.
- F2: 4227 left out; 1350 left out. P1: packet skip removed.
- N2: offer bounds; numbering; subsidiary's cash; bank's cash; busy; old rates; physical; queue; hire; standing terms.
- N4: floor always; floor never. N5: guidance sentence.
- N1, the 11 old survivors: age limit off by one and removed; par at maturity; one denomination; second desk's cash; run; hold; subsidiary's inventory limit; liquidity floor at settlement; overnight funding charge; arrears in the entity view.
- N6 is text: the reasons for the denomination, maturities and study points are there and agree with the figures; no figure changed.

## 2. False refusals: what was tried
A save, reload, twin continuation and forecast packet every month (every fifth month in the kept-history runs), invariants on, nothing steered around:
- 894 bank-months of broad random play (14 games) and 630 of dense play (8 games, 176 months with closings). Bank, subsidiary and both at once (313 months with two live desks in the first set).
- Economies: ordinary, near-zero rates, 14.5%, corporate spreads that take stress to 2.9 of its cap of 3; and frozen ones with Treasuries at −1%, 0% and 42% and a 60-point spread.
- Desks opened, converted to a partner, wound down, finished and reopened (several times in one game), teams of 1, 3 and 9, hiring freezes, suspensions, arrears, supervisory holds.
- 153 turns of one or two months given an economy (`playAlong`); dynamic rate risk 71 times; forecasts under named scenarios and rate shocks.
- Technology conversions, refreshes, upgrades bought and dropped; offices opened, closed and sold in county markets.
- Closes older than the kept history: history cut to 60 months, desks played to months 98 and 108 (first closes at 13 and 23), passing through the 12-month edge where `busy` stops being exact. With the real 240 months no game lasted long enough to pass it (management was removed at months 144 and 219): the mechanism is the same, the length is not tested.
- Banks that failed with bonds in hand: the failed game loads and its packet too.
By reading: the bank's cash bound (`capital-markets.ts:314-318`) counts cash moved in the lock phase. Every such posting (`network.ts:111`, `premises.ts:291`) runs before the desk locks, and the bank's other claims only lower what it may use, so the bound cannot fall under the true figure.

## 6. Hand figures
Own script, constants typed from the config text, a moving and stressed economy; clearance ordered in the fourth month. 104 comparisons, 0 differences (every desk posting, balances, tax bases, margins).
- Department, $5,500,000 bank-qualified, 15 years, 71.43 bp, stress 1.45 at signing: coupon 4.1170%, sold $4,075,000, kept $1,425,000 at $1,444,500.75, fee $39,286.50, execution $10,250.00, payout $7,857.30; life: coupons $11,836.39, trading $28,522.41.
- Subsidiary, $1,950,000, 10 years, 68.51 bp: coupon 3.5562%, sold $1,825,000, kept $125,000 at $125,374.60, fee $13,359.45, execution $8,475.00, payout $2,671.89; life: coupons $933.51, trading $741.47.

## Findings, all NON-BLOCKING
1. **Inherited lines still have F1.** `businesses/swaps.ts:403` re-submits the pending order through `submitSwaps`; the builder reproduced it, and I confirm it by reading only. A policy, renewal or ticket followed in the month by a runoff, conversion or restart makes a save that will not load. `syndications.ts:155` with `:673` has the pattern by the builder's reading. Not unit A's, but a player can lose a save. Land: coordinator to place now; Stage 36 at the latest.
2. **What a save cannot prove**, as the builder lists it: the draws (`noise`, which clients asked), the bank's exact `evidence.cash`, and why a run, hold or failed pro forma stopped a month. Bounded, and no worse than the other desks. Land: accept; one line in the log.
3. **Unit B must widen three closed lists** or its own saves will not load: `drawable` (`capital-markets-book.ts:188`, `underwriting` only), `REASONS` (`capital-markets.ts:292`), and `permits`. Land: B.
4. **Still open from the first review:** N3 (log row, sentence ready in `f1-handoff.md`); N8 and the cash left in a subsidiary after a runoff (C); N9 records, re-pin and `beforeUnderwriting` in the golden chains (integration).

## Runs
- Vitest: packages 3,207 passed, 2 failed; apps and tools 403 passed. The two failures are the golden hashes of `save.test.ts` and `economy-game.test.ts`, as expected before the re-pin.
- Typecheck of every package 0; eslint on `packages/sim`, `packages/config`, `apps/web/src` 0.
- For a few minutes at the start three of my processes ran at once, not two.
- Not done: browser tests, timing (W13), any game on the supplied data, B1–B5 and C1–C4 (not in this tree).
- Kept: `rA2/scripts/` (`dense.mts`, `lib.ts`), `base-cmp*.mts`, `mutate.py`, `batch*.sh`, `log/`, `cli/`. The scripts for the pairs, the hand figures, the broad play, failure, extreme rates and kept history were deleted with my copy's temporary files. Logs remain for the pairs, broad play and the last failure run; the hand, extreme-rate and kept-history results are recorded only here.
