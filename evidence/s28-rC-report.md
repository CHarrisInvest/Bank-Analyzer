# Stage 28 unit C — independent review: PASS

Reviewed: the uncommitted tree over 5baa4604 in `/home/user/Bank-Analyzer`, unit C as `c1-src.diff`. Diff and all 63 files have the same hashes before and after (`rC/start.sha`, `rC/start-files.sha`). I edited nothing there.
Scripts in `rC/scripts/`, outputs in `rC/out/`, examples in `rC/cli-out/`, Vitest in `rC/full-1.log`, `rC/full-2.log`.
No blocking finding. Eight non-blocking.
Order: checklist, specs and briefs, then code and tests, then my own work. `c1-handoff.md`, `c1-readme.md` and `design.md` were opened after the study, losses, exits, views, FHC runs and most of the soak.

## Verdict by item
| Item | Verdict | Basis |
|---|---|---|
| C4 arithmetic | Pass | `study.py`: 2,940 cases (every study point of both lines, own costs and two levels of shared cost, and each of the four kinds alone at three fees, calm and adverse). Unit flows, fees, shock, pace, first break-even, every crossing, hiring steps, trough, ten-year value, payback: 0 differences. `study3.py`: cash and capital needs of 1,458 municipal cases, 0 differences. At the example's shared costs (7,064,776 and 6,871,044 cents a month) 189 and 192 cases break even and 56 pay back under each, as reported |
| C4 frozen figures | Pass | Against `cm-a1.json` and unit B's file, only the two `failure` blocks are new. Bands, study points and every other value are equal. Sentences changed in `source` only |
| C4 base cases | Pass, findings 1 and 2 | Municipal: $36,954.41 an issue, 38.16 needed, 36 possible, −$79,641 a year. Investment bank: $284,793 a mandate, nine needed and nine heard, +$163,141 a year, −$1,087,488 after ten years |
| C4 failure odds | Pass | 2 in 10,000, 1 in 1,000 and 5 in 1,000 a year, recovery 60% and 40%, each with a reason and a comparison. Plausible, and dated before the first run |
| C1 cycle | Pass | Example rerun: recession against ordinary, 99 against 186 clients at the dealer company, 12 against 21 at the investment bank, fees $0.60M against $6.47M, eight idle quarters against five. Five further seeds of 24 months looked at |
| C2 loss | Pass | `loss.mts`, own annuity prices, figures below. Trading, 1350, RC 5, 20% weight, state tax base, net capital and the parent's investment agree. CET1 falls with income; I did not tie it to the cent. The rate-risk screen was opened, not recomputed (builder's test does that). A failed issuer pays no coupon and leaves par × recovery, 0 for shares, checked in each failure of the soak |
| C3 floor and overload | Pass | Idle months, queue and payout checked every month of the soak. Pay is appendix B's |
| D4 exit | Pass, findings 3 and 7 | `exit.mts`, `exit2.mts`, both lines, all three forms: takes signed in the month of the runoff are refused, a company sale is seen out over months, severance (one month's pay and three more) and termination once. No proceeds, no buyer. Indication recomputed for six cases (`worth.mts`), 0 differences |
| D4 money home | Pass | Below |
| FHC standing | Pass | Below |
| D5 views | Pass | `views.mts`: month, quarter, year to date and trailing at four closing months, three desk forms, from raw ledger periods: 1,456 comparisons, 0 differences |
| D7 forecasts | Pass | `fc.mts`: both lines in one group. Runoff signed, distribution waiting, run under way, draft, and a bank failing in month 3 and in month 16 of 24. Worker equal, state hash and save unchanged, no client and no failure drawn |
| Unit B findings 1–3 | Pass | Three sets of tests present and right, both sentences now match their figures (57% and 65% with loading, $5.8M and $4.5M). Finding 4 below is the same gap for the new generator |
| Units A and B unchanged | Pass | `ab.mts`: 12 games, 360 desk-months with a runoff, unit B's tree against this one: closes, ledgers, tax, capital, alerts, changes, group review and summaries equal. Views differ only by the new `luck` list |
| Random play | Pass | `soak.mts`: ten games, about 970 bank-months, both lines and up to three desks in one group, recessions, exams, findings, CRA changes, runoffs, money home, relaunches. Save, reload and twin each month, worker every fifth. No engine fault |
| Orders in pairs | Pass | `pairs.mts`: 92 pairs, either way round, of each order with a runoff or a conversion, and of the money home with eleven others. 28 were accepted together. Save, worker forecast and three months' identical continuation each time. A converted desk's money comes home too |
| Altered saves | Pass | `alter.mts`: altered order, amount, standing, cure date and desk fields refused. Accepted: draws, unused rate points where no economy runs, one false `forced`, and inherited tax-schedule fields no unit of this stage owns |
| Mutations | 27 of 31 killed | Survivors: findings 4 and 6 |
| Edited assertion | Justified | `capital-markets-authority.test.ts` line 201: a test of this stage, not inherited. It said a closed subsidiary may pay nothing, which c-brief point 5 changes. `advance` and `capitalize` stay refused; `distribute` is covered by `capital-markets-exit.test.ts` |
| Pins | Pass | All four invented pins return without the five empty accounts (`pins.mts`) |
| 38 examples | Pass | 38 exit 0. 33 byte for byte; abl, brokerage, correspondent, ndfi and warehouse differ by zero rows of the new accounts and equal unit B's. `--capital-markets-example` equals `c1-example.json`, 17 seconds |
| Vitest, two parts | Pass | 3,708 passed, 2 failed: the golden hashes of `save.test.ts` and `economy-game.test.ts` |
| Typecheck, lint | Pass | config, data-schema, sim, ui: 0. eslint on the changed folders and tests: 0. `apps/web` and `tools` not run |

## A wound-down subsidiary's money (`settle.ts`, `entity-validation.ts`)
- **Duties first:** the desk must have closed with no securities, sale, cost or arrears, in an earlier month. The tax owed is held back. Since at least three months separate the last income from the first payment, a quarter's tax has always been paid by then; I never met a payment with tax still owed.
- **Early or twice:** tried in every month of the exits and at random in the soak. Refused while the desk is open. One order a month; a cent over is refused at settlement.
- **Ties:** against a twin without the order, the parent's cash rises and its investment falls by the same amount. Parent income, group CET1, group assets, group tax and the bank's ledger are identical. Earnings go first, then paid-in capital. It is a payment from a nonbank subsidiary to its parent, so Reg W's limits on the bank do not arise.
- **Other lines:** none can use it. Removing the line's own condition fails a test.
- **9.16.18:** no conflict. That rule is new equity for arrears; a discharged desk has none. **9.17.4:** a narrowing, not a breach. The ban protects net capital and customers' property, and neither is left. ID 27 is still barred. It needs its row in OWNER_DECISIONS (9.28.28 or as numbered), since 9.17.4's words are general.

## The inherited FHC fault
The fix is right by 03 §2.1, "Review continuing FHC powers after bank capital and failure", and the smallest I can see: the same lines, moved after the calendar's month-end report.
`fhc.mts` gives the stage's base and this tree the same random findings, exams, ratings, actions, cures and losses. The base stopped in 29 game runs of 48 on `corporate.ownership`. This tree never did in about 1,300 months, and equalled the base in every month before the base stopped. Banks with no holding company, or one without the election, were equal in all 97 months, losses included.

## Figures of the loss
Department, yields +2 points and spreads doubled: positions carried after sales at $876,803.94 and $440,583.07 for issues of $10M and $5M, trading −$187,587.40 and −$93,793.71. Income before tax and the state tax base both differ by $93,563.75.
Investment bank, spreads tripled: trading −$146,000.53, equity −$343,991.25 with the month's costs, net capital excess $30,141,102.66, bonds at 100% and shares at 300% in the group.

## Findings, all NON-BLOCKING
1. **The README draft gives no cause for the municipal base case's miss, and does not say it is before tax.** `c1-readme.md`, "Every miss has one of these reasons".
   At closing 36 issues leave $1,431,000, over the $1,410,000 of fixed cost. The miss comes from the 15% unsold: they cost $2,796 an issue more to finance and clear than their coupon pays, $100,641 a year.
   With no financing charge the case breaks even at 28 and is repaid in month 31. The exemption of the coupons, which the study leaves out, is worth about $97,000 a year before tax to a bank that pays tax, and would put 36 issues at about +$18,000. "Never" is right as measured; the reason is thin margin, not an error.
   Reproduce: `rC/scripts/study2.py`. Lands: integration, README and log entry.
2. **The README draft counts paybacks without saying how many a bank can fund** (9.17.17 asks for both). Of 77 municipal cases repaid, 34 are funded; of 108 of the investment bank, 36, all at $30B. At the advised $10B none is: $60M issues need $240M in the subsidiary against $200M free. At $5B only 5 of 32 municipal ones are.
   The example prints `funded`; the text omits it. Lands: integration, README and log entry.
3. **Money cannot come home while the bank is short of capital or the parent of cash.** `settle.ts:466` with `safe`. It is the rule for every entity order and the builder states it, but this is when the parent may need it most. Lands: OWNER_DECISIONS row, for the owner to reconsider.
4. **No test holds the issuer-failure draw apart from the other draws.** `game/month/business.ts:74`: replace `ISSUER_FAILURES` with `BANK_ORDERS` and the cycle and authority tests pass. The code is right. Lands: integration or Stage 34, one assertion.
5. **The desks share one failure generator.** `capital-markets.ts:203–208`. With an investment bank opened before it, a municipal desk's draws move with the number of positions the other holds (`two.mts`: 0.1 alone, 0.3 after two positions). Clients and orders are kept apart by design; failures are not, and nothing says so. No result is wrong. Lands: a line in the log, or a generator for each desk before the re-pin.
6. **Two small guards have no test.** `capital-markets-economics.ts:164` (a failed closing lowers quality) and `capital-markets.ts:402` (a draw above one in a save). A third survivor, `settle.ts:317` (tax held back), cannot matter for these lines, as said above. Lands: Stage 34.
7. **The partner comparison reports 100% where no share would do.** `capital-markets-economics.ts:172` caps `evenShare` at 1. With $7.56M of fees and $0.66M of pay saved the true figure is 1.11, so no partner's account matches the desk. Null would be truthful. Lands: Stage 35 with the screen, or now.
8. **Two inherited tests take over 10 seconds alone:** `outlook.test.ts:255` 11.5 s and `economy-game.test.ts:69` 12.0 s. The stage's base takes 11.7 s and 12.0 s here, so this stage did not slow them. The longest new test takes 6.3 s alone. Lands: STATUS items 6 and 26, as listed.

## For the coordinator, not a fault of the candidate
The main checkout's `denovo/node_modules` was relinked at 00:04, during unit B's review: `tsx`, `vitest`, `eslint`, `typescript` and others point through `s28/rB/repo`. Deleting that folder breaks the checkout's tools. Run `pnpm install --offline --frozen-lockfile` in `denovo/` before the chain, and do not remove `rB/repo` first.

## Limits of this review
- I read the builder's worksheet with the code before writing mine. Mine uses closed annuity prices and typed figures and calls neither.
- For spells of a few minutes three of my processes ran, not two. I paused my own mutation run for some others; the first result of mutation 7 was spoiled by that and was repeated.
- My soaks changed ratings, findings and enforcement by hand between months. Several games ended with the bank failed or the board removing the management.
- The 5% trading test was not recomputed: my own probe used a bank without the CBLR election and shows nothing. I relied on unit A's test at the cent, which passes.
- Not done: W13, browser tests, any game on the supplied data.
