# Stage 28 unit A (ID 33) — independent review: FAIL

Reviewed: the uncommitted diff over 5baa4604, 33 changed and 9 new files. My copy and the live tree were compared file by file at the end and are identical, so this covers the tree as it stands.
Nothing in the repository was edited. Experiments ran in `s28/rA/`. Expectations came from the checklist and specs first; `design.md` and the handoffs were read after my own pass over the code (the last mutations and the 5%/house-limit check ran after that).

## Blocking findings

**F1. An ordinary pair of orders makes a save the engine refuses to load, and breaks forecasts for the rest of that month.**
`packages/sim/src/businesses/capital-markets.ts:287` (with `:69`). The validator re-submits the pending underwriting order; `submitUnderwriting` rejects whenever the case has a pending business
instruction. So: any underwriting order (takes, policy or renew), then `business` runoff or convert, or restart of a suspended desk, in the same month. Both are accepted. `engine.load(engine.save(s))` then
throws `corrupt: Invalid underwriting close`, and so does `engine.loadForecast(engine.forecastPacket(s))`. Playing the month on clears it.
Reproduced: runoff and convert after each of the three orders, restart after policy and renew, both entities (`rA/rv-corrupt.mts`, `rA/rv-f1.mts`). First met by random play.
Why blocking: D8 (interrupted orders, reload with identical continuation). Applied changes autosave, so a player who closes the game here loses that save. B and C build on this validator.
Fix: ignore the case's own later `pending` when re-checking the order. Tried in my copy: load and packet both succeed on the runoff case. Needs a test for each pair. Land: unit A correction.

**F2. Tax-equivalent income and margin leave out the dealer's exempt coupons.**
`packages/sim/src/game/reporting.ts:25-28` and `:33-35`. Coupons go to 4227 (RI 1.e), so they are in net interest income, but `exemptInterest` sums only the bond classes' accounts and 4141, and
`earningAssets` leaves out 1350. 17 §2: "The reporting gross-up in 20 §2.1 uses the full interest."
Reproduced (`rA/rv-tax.mts`), month 19: coupon $2,602.70, federal exemption taken correctly, reported `exemptInterest` 0 and adjustment 0; it should be $691.86. The month's coupon is in the margin's numerator
and the $593,675 of closing inventory is not in its base. The amounts are small; the KPI is wrong in every month with exempt coupons.
Why blocking: A5 (the municipal rules there are), and wrong now. Fix: add 4227 to the exempt set, 1350 to earning assets, and one line to 20 §2.1, whose lists name accounts. Land: unit A correction.

## Non-blocking findings

- **N1. Tests miss the end of a bond's life and several guards.** 26 single-line mutations against the unit A tests: 15 killed, 11 survived. Survivors: age limit off by one, age limit removed, repayment at par at maturity,
  the one-denomination floor on the last bonds (`capital-markets-book.ts:142-145`); a second desk ignoring the first's cash, run on the bank, supervisory hold, a subsidiary's inventory limit and the liquidity floor at
  settlement (`capital-markets.ts`); the overnight funding charge (`profit.ts`); arrears in the entity view (`selectors.ts`). The code is right wherever I probed it (age limit, last bonds, run, hold, forced clearance at settlement);
  I did not probe the second desk's cash, maturity, the funding charge or the entity view separately. Add tests with the F1/F2 correction, or in C2 and D4 at the latest.
- **N2. Weak checks on some saved fields.** An offer edited to a 90% spread loads and pays $900,000 on a $1M issue (`invalidOffers`, `:265`, bounds spread by 1, and par by nothing). Edited `evidence.cash`, `busy`, `physical`,
  `queue`, `hire`, `policy.commitment` and an old close's prime rate also load. Books, deals, marks, coupons and capital evidence are tied. Bound offers by the config's sizes, spreads and noise. Land: B, which edits `invalidOffers`.
- **N3. A subsidiary's borrowed carry is fully deducted.** `bank/tax.ts:422` says there is no interest expense, but this subsidiary may now take an advance; its fee ($5,625 a month on $1M) is posted to 8390. This follows the
  letter of 17 §2 ("book interest expense"), not its sense. Log the choice, or disallow the exempt share. Land: log entry.
- **N4. `freeCash` (`:105`) applies the liquidity floor even when `mixJudged` is false**, unlike `settle.ts` and `securitization.ts`. It only refuses more. Land: B.
- **N5. Lift-out is only tested for its date.** I opened one for each entity: two bankers seated in the fourth month, and an issue closed. It waits the same three months as a build, and portable clients, dispute risk and
  attrition do nothing. Syndications say so to the player; this line does not. Land: guidance text, in A or C.
- **N6. Config reasons** do not mention the $5,000 denomination or the 5, 10 and 15-year maturities, and the study points have none. Every other judgment figure is explained, though several are plain assertions. Land: C, without changing values.
- **N7. Inherited, by reading only:** `businesses/swaps.ts:403` has the same pattern as F1. Not run. Coordinator to place.
- **N8. Group capital is tested before a subsidiary signs, not after its closing** (the builders say so). Exposure is at most half its equity at 20% or 50%. Land: C2.
- **N9. Records still to write at integration:** README command, log, STATUS, OWNER_DECISIONS, and `beforeUnderwriting` innermost in the golden chains.

## Verdict by item

| Item | Verdict | Basis |
|---|---|---|
| A1 | Pass | 3-month registration, $25,000; blocked at filed+8, effective filed+9 (build), +6 (partner), both entities; no FHC, no size lock |
| A2 | Pass | Ineligible and altered-security orders refused on every offer in 400 random bank-months; revenue refused when not well capitalized, at order and at signature. No separate permit check at 11a; what is signed is settled |
| A3 | Pass for 33 alone | `permits` is false for every other line. The test against ID 32 is B's |
| A4 | Pass | Own arithmetic from commitment to last bond, both entities: 158 comparisons, 0 differences (below) |
| A5 | **Fail** | Lines and federal exemption right, TEFRA carry to the cent; the reporting gross-up is missing (F2) |
| D1 [A] | Pass | Strict config, registered family, selectors, CLI example, property tests, no screens |
| D2 [A] | Pass | Lock, clear, cost, 11a, tax; stale, duplicate and future orders refused; pro formas at lock and settlement (N8) |
| D3 [A] | Pass, with N5 | Partner, build, lift-out opened; buy stays a proposal; expiry, suspension, restart, conversion played |
| D6 [A] | Pass | Bounds open at zero; no automatic deal outside them in random play |
| D8 [A] | **Fail** | F1. Otherwise reload each month gave identical hashes |
| E1 | Pass | Invariants on throughout; no forbidden math or clock; no judgment figure in code; issuers numbered |
| E2 | Pass on the four invented pins | 0276bf8ed27ce625, 577a22e89655d60d, fc170f0174f421b5, cd4a03b81043b99f and every older pin return, using my own transform that drops the five accounts by code. Supplied-data hashes not checked (not allowed) |
| E3 | Pass | 38 exit 0; 33 byte for byte; abl, brokerage, correspondent, ndfi, warehouse gain only zero rows of the new accounts and lines |
| E4 | Pass | Two version assertions only, both authorized (checklist, ruling 1) |
| E5 | Pass | Every position traced to a signed client mandate in random play; no buy order exists |
| E6 | Pass | 5.0% qualifies, one cent more goes to grace |
| E7 | Pass | No loan is traded |
| E8 | Pass | FINRA and net capital reading left to the owner |

## The six questions

(a) **Order in `month/business.ts`: right.** Both steps are inside 11a. A firm commitment is paid before a distribution or advance can take its cash; repayment of last month's advance and tax owed are already held back. A capital
contribution ordered this month cannot fund this month's closing, which agrees with "a late rescue fails". It runs only where an underwriting desk exists. Mandates and orders have their own generators (18, 19), used by nothing else.
(b) **Advance check in `entity-validation.ts`: correct, needed and tested.** `apply` pledges cash less tax payable; the check left the tax out. With my own figures over six advances, collateral equals cash less the tax owed, and equals cash in
settlement months. It hides nothing: one cent either way, or the tax amount itself, is still refused. Reverting it fails a test. I reproduced the old fault on ID 33 only.
(c) **The two edited tests: fine.** One number and a dated comment each; 110 joins the refused versions.
(d) **FINRA and net capital: gone from ID 33.** `netCapital` remains for B and nothing in `src` calls it.
(e) **No proprietary position can arise.** (f) **No judgment figure in code; reasons in config, but for N6.**

## Hand figures (script `rA/rv-hand.mts`, constants typed from the config text)

- Department, $2,625,000 five-year revenue bonds at 72.5 bp: fee $19,031.25, execution $8,812.50, payout $3,806.25; $2,070,000 sold at closing, $555,000 kept at $553,612.50; twelve more months to the last bond, coupons
  $5,321.52, trading −$1,336.14.
- Subsidiary, $1,800,000: fee $13,050.00, execution $8,400.00, payout $2,610.00; $45,000 kept at $44,887.50; seven months, coupons $467.35, trading −$97.93.
- Every desk posting and the month-end inventory balance matched in every month.
- TEFRA over three months: $143.55, $101.51, $72.78, equal to the engine. RWA items at 20% and 50% tie to total exposures.
- House limits: a quarter and a half accept at the limit and refuse one cent under it, both entities, through the lock.

## Runs

- Vitest: packages 3,177 passed, 2 failed; apps and tools 403 passed. The two failures are the golden hashes of `save.test.ts` and `economy-game.test.ts`, as expected before the re-pin. Typecheck of every package 0. eslint on `packages` and `apps/web/src` 0.
- Random play: 400 bank-months over three seeds, invariants on, a save, reload and twin continuation every month, forecasts that changed nothing. After F1 was found, these runs avoided its order pairs.
- Also held: failed bank holding bonds, closing with no cash, runoff before the team is hired, runoff straight after the commitment, a forecast equal to the game where nothing is drawn, a forecast packet refused as a save.
- Not done: browser tests, timing (W13), any game on the supplied data, forecast against game in a moving economy.
- Scripts are in `rA/` (`rv-*.mts`; run them from a copy's `packages/sim/bin`). Two small probes, the lift-out one (N5) and the lock and settlement guards (N1), were deleted with my copy's temporary files; their results are only recorded here.
