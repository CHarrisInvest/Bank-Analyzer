# De Novo (game workspace)

The De Novo banking simulation. Design spec: `../docs/spec/` (start with `README.md`); build
rules: `../CLAUDE.md`; where the build stands: `../docs/spec/STATUS.md`. This folder is a
self-contained pnpm workspace and shares nothing with the BankSift site at the repo root.

For Phase 9 on Codex, use the [mobile handoff and recovery instructions](../docs/spec/CODEX_PHASE_9.md) on `phase-9`.

```
pnpm install --frozen-lockfile
pnpm check        # lint, typecheck, unit tests
pnpm verify       # everything a stage is checked with, in one run with one summary: check, the backtest, the start
                  # checks, the severe recession, the credit calibration, the deposit betas, the stress test of deposit runs, the
                  # failure check, Phase 7's check of customers won and costs against peers, a ten-year
                  # game held to its budgets (a month, a
                  # forecast, a preview of a change, the save) and to a profit in the quarter that ends in its 36th
                  # month (game.json), the web build and the browser tests (--data rebuilds
                  # the data first; --quick runs check and the browser tests only; --acceptance holds
                  # the ten-year game to the budgets themselves, as at a phase's acceptance, where a
                  # stage holds the timed ones to game.json's stage allowance)
pnpm sim:bench    # scale benchmark: 4,300 synthetic banks through a month
pnpm verify --release  # portable eight-layer check and pinned shipped replay, no timing gate
pnpm sim:run --group-example
                  # H4 only. Four invented closes, JSON in cents. No shipped data or save.
pnpm sim:run --business-example  # Invented released and retained mortgage examples only.
pnpm sim:run --business-authority  # Invented bank, monthly approvals and runoff in JSON.
pnpm sim:run --business-demand  # Four pools and an invented service-cost example.
pnpm sim:run --business-profit  # Invented FTP, allocations, six price/stress curves per pool and exit quotes.
pnpm sim:run --mortgage-example  # Invented channel costs, forward prices, pipeline hedge and buyout in cents.
pnpm sim:run --servicing-example  # Invented origination, retained right, custody, exit and company statements.
pnpm sim:run --sba-example        # Invented 7(a) desk, sales, servicing, claims, runoff and company tie.
pnpm sim:run --treasury-example   # Invented mandates, itemized analysis, sweep flows, boxes, runoff and 216 price cases.
pnpm sim:run --cards-example      # Invented applications, spend, collections, all-in CAC, transfer and 162 budgets.
pnpm sim:run --issuing-example    # Invented bank issuing, conversion, statements, two allocations and 432 budgets.
pnpm sim:run --issuing-corrections # Invented renewal stops, payables eligibility and grace recovery.
pnpm sim:run --trust-example       # Invented bank trust powers, fiduciary flows, fees, studies and discharge.
pnpm sim:run --wealth-corrections  # Household bids, fee timing, contract expiry and provider withdrawal.
pnpm sim:run --wealth-example      # Invented networking, private bank, RIA, internal funds, pricing, exit and payback.
pnpm sim:run --brokerage-corrections # Calls, ownership evidence, new fees and full-robo comparison.
pnpm sim:run --brokerage-example   # Partner custody, bank sweeps and credit, live curves, independent study and exit.
pnpm sim:run --agency-example      # Licensed distribution, carrier settlement, pricing and exit.
pnpm sim:run --agency-corrections  # Paid admissions, eligible renewals, direct annuities and licensing.
pnpm sim:run --equipment-example   # Signed vintages, yield, disposition, both allocations and 432 installations.
pnpm sim:run --batch-a             # Eleven scopes, capacity, interruption, independent servicing and runoff.
pnpm sim:run --months 120 --profitability --span trailing
                  # Closed company report in cents. Also month, quarter, ytd or year. --through is inclusive, zero-based.
                  # Use --patch '{"allocation":{"method":"rwa","month":0}}' for a new game. Revenue is the default.
pnpm sim:run --entity-books  # Invented leasing subsidiary, transfers, separate taxes and runoff.
pnpm sim:run --months 12 --bhc 0 --organization
pnpm sim:run --months 120 --checkpoints
                  # Full-state hashes after 24 and 120 closes and default financial checkpoints.
                  # Also enforces compressed save size. Add --profit for the month-36 gate.
pnpm sim:run      # headless game: --seed, --months, --save, --load. The annual summary includes tax-equivalent
                  # margin, ROA and net charge-offs over average loans (latest 12 closes or available months,
                  # annualized, spec 20 §2.1). --industry for lines each year on what the other
                  # banks earned and spent (their costs by line, people, pay and spending posture, and each size's
                  # efficiency beside its banks' as filed), --funnel for a line each year on the
                  # month's applications, approvals and loans, --staff for a line each year on the
                  # bank's people by function, its lenders and their pay (--posture, --freeze and
                  # --lenders set its staffing), --costs for a line each year on its operating costs by
                  # line annualized over average assets, its tax-equivalent efficiency ratio and what each part of what it runs
                  # on costs (--back-office names the functions it runs in-house), --customers for a line each
                  # year on its customers by kind, products each, the primary share, won, lost and sold, what
                  # relationships do and what one is worth, --satisfaction for a line each year on the retail and
                  # commercial scores, their targets and what each driver adds, what they do to customers, and
                  # the fees and features in force, --features for digital features to buy (by id), --marketing for a
                  # line each year on the marketing budget, the customers each target won and what they cost (true,
                  # seen by last touch, at the margin), payback, brand, prices, retention and the compliance overlay,
                  # --budget, --emphasis, --focus (FIPS codes) and --marketing-lines (JSON) to set it, --technology for a
                  # line each year on each platform's tier, age and any conversion and the upgrades and what they do
                  # (--tiers platform:tier,... and --upgrades by id set them), --incidents for a line each year on the
                  # year's operational losses, each kind of incident's odds and those met, and what examiners read of
                  # staffing and the back office, --network for a line each year on the offices, each one's
                  # contribution after transfer pricing and break-even and the books of the premises, --open
                  # (kind:county@month[:tenure]), --office (action:id@month[:tenure]: close, sell, relocate,
                  # remodel, convert), --first-branch (lease, buy, build), --head-office (lease, hold) and --hq
                  # (tenure:seats@month) to set them (each option of staffing, fees and features, marketing,
                  # technology and the head office takes its area by hand), --program and --dispose for the
                  # modification program and how property taken is sold, --sell for the share of
                  # mortgages made to be sold, --apply for government lending approvals, --partners
                  # for lending partners, --buy for parts of other banks' loans, --patch for any
                  # change to the settings before the first month (JSON, e.g. a policy or a mode:
                  # '{"depositPolicy":{"posture":{"savings":"top"}},"modes":{"rateRisk":"manual"}}'),
                  # --digest for where the treasury's policies stand at the end (postures, the funding
                  # rule, the band for the share hedged, what each rule would do now; the growth gate on
                  # lending and the compliance rule; staffing, fees, marketing, the branch network and
                  # technology: each rule, what is in force and what it would do now) and a count of
                  # what policies and department heads did, --credit for a line
                  # each year on late and modified loans, property held and annualized net charge-offs, --budgets to
                  # time a forecast and a preview and hold the game to the budgets of game.json (within the stage
                  # allowance; --strict to the budgets themselves, over more runs), --profit to stop
                  # with an error unless the bank earns a profit in the quarter that ends in its 36th month, --deposits
                  # for lines each year on whose the deposits are, what is uninsured, what they are
                  # paid, the bank's beta, fees and interchange and what is raised in Treasury (deposit
                  # pricing beyond the rates goes in --patch), --offer and --drop to add and stop deposit
                  # products, --fees for a fee preset for every family of accounts (none, low, medium, high) or
                  # JSON of controls by family ('{"household":{"overdraftFee":20}}'), --brokered and --listing
                  # to sell certificates through brokers and a rate board (dollars, or dollars:months),
                  # --bid=-0.005 to bid for public funds at that much against the federal funds rate,
                  # --reciprocal to place large balances through a reciprocal network, --funding for lines
                  # each year on liquidity and what is borrowed, with the waterfall and the limits at the end,
                  # --join to join the Federal Home Loan Bank, --advance for an advance from it (dollars,
                  # dollars:months or dollars:months@month), --waterfall for the steps the bank turns to when
                  # cash is short, in order, --spare for what spare cash does, --securities for lines on the
                  # portfolio, its marks and capital all in, --invest, --method, --maturity, --step,
                  # --duration and --held for the rule that invests spare cash (classes with their shares;
                  # bullet, ladder or duration), --trades for securities orders as JSON, and --rate-risk for
                  # lines on what a move in rates would do to net interest income and the economic value of
                  # equity, with the gap report, every shock and the board's limits at the end, --hedge for
                  # hedges to strike and close (payFixedSwap:5000000:60@24, cap:3000000:36:0.045@24,
                  # close:1@60), --forward for the share of mortgages made for sale that is sold forward,
                  # --hedges for lines on the hedges held and the book at the end, --runs for lines on the
                  # bank's run score, the alarm among depositors and the other banks being run on, --rise
                  # (month:points) to force a year of rising rates on the game, --alarm (month) to make
                  # depositors everywhere as alarmed as they can be, and --regulation for lines on the bank's
                  # capital, its buffer, the leverage framework and its own targets, its exams and ratings,
                  # the other banks by capital category and the problem banks, its compliance programs and the
                  # examiners' findings, with risk-weighted assets by group, what an exam today would score, every
                  # finding, the programs, the guidance on commercial real estate, partners, property past the
                  # limit, the allowance and capital all in at the end, and the enforcement action in force, what
                  # holds the bank's growth and bars new activities, the de novo plan beside the bank's figures
                  # and the other banks under public actions, and its rating under the Community Reinvestment
                  # Act, what an evaluation today would read of its record, its assessment area and the other
                  # banks' ratings, its applications, charter, fees, Reserve Bank stock and what the discount
                  # window lends on, its deposit insurance, the fund and the size thresholds, and the other banks
                  # closed, how each was resolved and what it cost the fund (see --help; what is spent on the programs goes in --patch:
                  # '{"compliancePrograms":{"bsaAml":0.7}}', and outreach and community development too:
                  # '{"communityReinvestment":{"outreach":2}}'); --charter for the charter the bank opens with
                  # (national, stateMember, stateNonmember) and --convert (charter@month) for a conversion
pnpm sim:calibrate # the economy over many seeds against its calibration bands (uses the committed data)
                  # --layer industry (the banks as filed: their capital, the problem banks and their ratings
                  # under the Community Reinvestment Act), agents (the backtest), stress (a severe recession forced on every bank,
                  # the banks it closes among it), failures (the game's economy on three seeds of ten years, the failures
                  # of each year against the bands of regulation/resolution.json, with what the banks earned beside
                  # 22 §4's ranges and the years summed by recession and by year of the game, and the banks' efficiency
                  # ratio by size beside their medians as filed, those from $100 million to $10 billion held within 5 points
                  # (industry/costs.json, check); --seeds, --years, --detail;
                  # acceptance's measure is --seeds 30 --years 20, about half an hour)
                  # credit (the credit model against the Federal
                  # Reserve's charge-off rates and appendix B), deposits (the banks through the rates of 2022
                  # to 2025, against the betas of their filings) or runs (deposit runs forced on every bank
                  # after a year of rising rates, and a bank built to the pattern of 2023 beside an ordinary
                  # one) or operations (with --markets: the default bank's cost to win each kind of customer,
                  # all in and in dollars of the start, against appendix B §8's anchors (customers/marketing.json,
                  # check), and its efficiency and costs over assets against its size's quartiles as filed from
                  # $100 million and its fifth year (costs/operations.json, check); a bank scripted to grow and a
                  # commercial bank beside it) for the other layers
pnpm --filter @denovo/sim exec tsx bin/deposit-volume.ts
                  # H2 on invented counties, no raw data. Prints JSON lines for each seed and
                  # fixed local household CD contest, 24-month offer + 12-month reset, then
                  # one-at-a-time suburban controls. Money in cents except fixed pull and gain
                  # and segmentsDollars in dollars. Rates and shares are decimals. See 22 §3.2.
pnpm sim:calibrate --layer failures --markets --seeds 3 --years 20 --earnings
                  # H5. Annual realized results, walk from year one, opening size groups,
                  # closing leverage, policy rates, closure counts and history rounding.
                  # outlooks gives each month's highest raw AI cycle ratio, book and base.
                  # Both earnings panels split provision into nco and reserveChange.
pnpm sim:calibrate --layer failures --markets --seeds 30 --years 20 --earnings --detail > /tmp/stability.log
                  # Full 22 §4 panel, FAILURES-1 through FAILURES-30. Keep the
                  # exit status and the text after the 600 H5 rows, including
                  # held windows, year and size tables and resolution detail.
                  # --earnings adds annual open and problem counts, net loss
                  # rate, median funded county HHI and paid deposit rate tails
                  # by line for open filers with positive balances. See
                  # ../docs/spec/phase_75_stage_10.md for the audit and results.
pnpm sim:calibrate --layer operations --markets --strategies
                  # The three operations paths plus conservative, above and manual.
                  # Use --earnings instead for just the usual three paths with attribution.
                  # Both layers prefix diagnostic JSON lines with "H5 ". Dollars, decimal
                  # rates, July-June years. Average stocks in period, final close in end.
                  # detail gives signed contributions by account code. See 20 §3.1, 22 §§4–5.
pnpm --filter @denovo/sim exec tsx bin/profitability.ts
                  # Pure JSON lines. H5-A/B on invented markets. Seven strategies, ten
                  # stochastic years or five years per controlled path. Rows stop at
                  # closure. Compare changes only over equal periods. No raw inputs.
                  # Like operations --strategies, credit holds each monthly close with
                  # product flows, risk, aging and reserve detail (dollars, annual rates).
pnpm --filter @denovo/sim exec tsx bin/credit-pairs.ts
                  # 22 §5.2. Redirect JSON lines to a temporary file. Each month matches
                  # pre-migration exposure for 25 AI books to player credit replays.
                  # own and ai.late use LATE slots 0..4 (missed, troubled, 60, 90,
                  # liquidation). Amounts in dollars. No raw data or simulated saves.
pnpm web          # the game at http://localhost:5173/game/de-novo/ (uses the committed data)
pnpm web:build    # production build of the game to apps/web/dist (the site's deploy on main builds it with
                  # DENOVO_SOURCEMAP=false and serves it at banksift.org/game/de-novo/, unlisted and noindex)
pnpm e2e          # browser tests and screenshots of every screen (see below)
pnpm ui:gallery    # design system gallery at http://localhost:5199 (themes, densities, every component)
pnpm data:check   # compare ../data/raw against the required-file inventory
pnpm data:build   # raw-file gate, then every stage; writes ../data/processed/ and ships to apps/web/public/data/
```

Raw data lives in `../data/raw/` and is never committed. What the checks read of the data build's
output is committed: the shipped game data (`apps/web/public/data/`), the backtest's inputs
(`../data/processed/backtest/`) and the macro series (`../data/processed/macro/`). So a machine
without the raw data (a cloud session started from claude.ai/code or the mobile app) runs
`pnpm verify` in full and everything but `pnpm data:build`, `pnpm data:backtest` and
`pnpm verify --data`. After a rebuild, commit the rebuilt data with the change that needed it.
`tools/session-start.sh` prepares a cloud session (pnpm, dependencies, a browser) and is run for
it by `../.claude/settings.json`. It warns on a Node major different from `../.nvmrc`.
Select Node 24 before verification. See `../CLAUDE.md` §9.

## Verification and diagnostics

Use the pnpm version in `package.json` and Node from `../.nvmrc`. The ordinary pnpm store
reuses downloaded dependencies. Every runner still installs from the frozen lockfile.
`pnpm check` remains the standalone lint, typecheck and unit chain.

`pnpm verify` reports those three steps separately. On machines with at least four available
CPUs and 8 GiB it overlaps lint and typechecking. Vitest starts after both pass. The eight
calibrations run in order alongside those checks. The 120-month game runs alone, followed
by the normal production build and then Playwright's fresh production build with invariants.
On Linux at the same resource threshold verify uses three browser workers. Standalone
`pnpm e2e` retains Playwright's default. All flags above keep their existing coverage.

Look in the ignored `.verify/` for each step's log and `summary.json` for the revision,
local edit flag, data version, machine, runtime, options and elapsed times. Overlapping
steps do not add up to wall time. Use `unit.json` and `browser.json` for individual timings
when those suites run. A previous run can leave files for steps the latest run did not reach.
Compare engine speed only under W13. The month is a mean, forecast and preview are medians
of five measurements each at a stage or fifteen at acceptance. Check the state hash against
the previous stage. The save limit always applies in full.

GitHub's **De Novo checks** runs five independent jobs. The build job lints, typechecks,
builds and inventories both suites. Two Vitest and two Playwright jobs run native shards.
For a single shard use `pnpm test --shard=1/2` or `pnpm e2e --shard=1/2`, replacing 1 with
2 for the other half. For an inventory use `pnpm exec vitest list --no-static-parse`
(dynamic cases require runtime collection) or `pnpm e2e --list`. The final **check** needs
all five successes and compares actual passes against discovery with `tools/partitions.ts`.
Inspect the failing job's log, JSON reports and browser failure screenshots in Actions.
Ordinary push jobs stay independent of hardware timings and the release replay.

To compare an unsharded local run with discovery after `pnpm verify`, run from here:

```sh
pnpm exec vitest list --no-static-parse --json=.verify/unit-list.json
PLAYWRIGHT_JSON_OUTPUT_FILE="$PWD/.verify/browser-list.json" pnpm --filter @denovo/web exec playwright test --list --reporter=json
node tools/partitions.ts --local
```

`pnpm verify --release` runs all eight independent calibration commands even after a
failed layer. It also runs the shipped Consumer game with invariants, profit, file
size and the two ordered hashes in `tools/verification/pins.ts`. A published release
or manual dispatch runs this command in **De Novo release replay** and keeps the
summary and logs. Compare marked observations with the relevant layer's held checks.
The usual full chain requires the same pins. A deliberate re-pin requires evidence
and a dated reason in the change. Never rebuild raw assets to run these checks.

For the [Phase 7.5 financial integrity closeout](../docs/spec/phase_75_financial_closeout.md),
compare the same six shipped strategies on each revision and use fixtures for
additional tax and deposit cases. Keep the opening period separate when comparing
retained earnings with ten years of income. Report local replay, the push
workflow's consolidated check and any actual release workflow run separately.

The closeout uses 21% federal plus a uniform net 6% state rate. Treasury
interest enters both bases. Check municipal relief and carry federally.
Quarterly deferred recognition requires each return's own history and
outlook (17 §4). A release can be partial and is noncash. For DE-NOVO on
`2026-06-30-ba8e91da0b`, v71, rule 14, expect `4de8276a083df04e` at 24 months and
`ba5c60f9675f12b6` at 120. Recreate the ten-year export for hardware testing.

Under 8.15.11 the outstanding accelerated laptop and W12 Edge procedures
are due in Phase 12 before release-candidate sign-off and launch. Keep
current screen reviews, W13 and strict phase checks in place.

### Phase 8 Stage 1 accounting check

Run `pnpm sim:run --group-example` by itself. This exercises the monthly
runner with two invented ledgers and no playable parent. Each row shows
a zero-based period, share count, bank CET1, both entities and consolidated
totals, investment, dividend due, debt and the two leverage ratios. Use
`pnpm exec vitest run packages/sim/test/corporate.test.ts` for refusal,
agency, loss, continuation and conservation checks. See [06 §4.1](../docs/spec/06_entities_accounting_reporting.md#41-wholly-owned-bank-phase-8-stage-1-16-december-2026).

In dollars, the parent borrows and contributes $2,000. The bank earns
$730 after tax. Declaring $400 in period 1 moves no cash. Collection
in period 2 funds a $300 shareholder payment. A $1,000 issue less $30
cost raises shares from 1,000 to 1,250. After $270 tax remittance the
bank has $12,330 cash and the parent $1,070. Consolidated cash is
$13,400 against $2,000 external debt and $11,400 equity. Stage 1 kept
v58 and its prior replay pins. Both reference obligations still stand.

### Phase 8 Stage 2 organization

Use `pnpm sim:run --months 12 --bhc 0 --organization` to apply at opening.
Use `--fhc N` for a separate election after N completed months. First check
the insured bank's reported CAMELS and CRA with `--organization`. An
ineligible filing prints the refusal. No filing is automatic. The final
organization line shows IDs, holders, Fed dates, decision status, restrictions,
the closing bank, parent and consolidated amounts in cents and current
fee quotes in dollars. Month indices start at zero. See 06 §4.2 and 10 §7.1.

In the engine use `submitDecisions(state, { filings: { bhc: true } })` or
`{ filings: { fhc: true } }`. A filings patch replaces that month's queue.
Read `engine.organization(state)`, `forecast.organization` and
`impactBetween(before, after).organization`. For invented cases run
`pnpm exec vitest run packages/sim/test/organization.test.ts`.
Screens are Stage 14. Phase 8 acceptance and launch remain separate.

### Phase 8 Stage 3 group close

Run `pnpm sim:run --months 12 --bhc 0 --organization --statements company --span year`.
The JSON report uses cents. Choose `bank`, `parent`, `consolidated` or `company`
and a calendar `month`, `quarter`, `year` or `ytd`. Use `--through 5` for
December 2026. `engine.statements(state, { scope, span, to })` defaults
to the company's latest closed month. The end index is inclusive and
starts at zero. A company report includes the predecessor bank. A
parent or HC report starts with the exchange. Check `partial` before
comparing spans and `filed` or `parentFiled` for quarter-end YTD detail.

By June 2027 this example has $32,552.22 of parent bills, no parent cash
and $27,413,224.96 of group equity. See 06 §4.3, 17 §8 and 20 §2.3 for
arrears, separate returns, agency clearing, eliminations and the cash
bridge. The group close never authorizes funding. Forecast organization
rows carry legal and group totals and parent liquidity. Retrieve history
from the live game or a full save. Forecast packets omit the archive.

Compare `node --expose-gc --import tsx packages/sim/bin/history-profile.ts`
with the same command plus `--bhc`. Both use an invented bank, validate
reload, annual reports and continuation at 10, 30 and 50 years, and log
memory, encoded history, compressed save and forecast measurements.
Keep these separate from the W13 shipped-data comparisons.

### Phase 8 Stage 4 capital and supervision

Run `pnpm sim:run --months 12 --bhc 0 --organization --regulation`.
Inspect `supervision` under the organization for HC capital in cents, size
measurements, stress plan, debt, liquidity, orders and remaining capacity.
The bank stays on its own PCA and conservation tests. With this formation
the parent has no free cash. Bills enter default in month 4 and the order
falls in month 10 (zero based). No automatic rescue or bank sweep.

For historical detail use `--statements consolidated --span quarter`
and compare `filed.bankCapital` with `filed.holdingCapital` at quarter end.
The organization forecast and impact comparison include future orders.
With a pending support request, `engine.submitDecisions(state, { filings:
{ support: 0 } })` reports inability. A positive amount is in cents and
requires available parent cash. Funded support and reciprocal advances
are exercised on invented books in `holding-capital.test.ts`. Stage 4 had no live
fundraising. Later stages add issuance. Affiliate loan programs remain outside this scope.

### Phase 8 Stage 5 governance

Run `pnpm sim:run --months 12 --bhc 0 --organization --governance`.
The package uses integer cents, annual decimal rates and zero-based months.
Compare `quarters` to the approved `plans`, and `minutes` to the Fed cases.
One vote can precede several months of regulatory review.

Use `engine.previewBoard(state, patch)` before `engine.submitDecisions`.
The same existing limit controls apply in all modes. For example,
`{ creditLimit: 0.03 }` proposes 3% nonperformers. In December,
`{ budget: { growth: 0.08, roa: 0.01, expenseRatio: 0.04 } }`
proposes next year's growth, return and spending rates. A counter requires
a fresh submission. Inspect `engine.governance(state)` for the reasons,
quarterly attribution, capital warning, committee seats and pay record.
The worker stores a rejected board decision without applying any part
of the patch. Special actions always require a player instruction.

### Phase 8 Stage 6 distributions

Use `pnpm sim:run --months 12 --bhc 0 --organization --distributions`
for the unfunded baseline. For a private bank requesting ordinary
dividends after three completed months use

```sh
pnpm sim:run --months 12 --distributions --dividend '3@{"action":"policy","entity":1,"authorized":true,"mode":"policy","policy":{"kind":"payout","rate":0.2},"limit":10000000,"lag":1,"seekExcess":false}'
```

Repeat the flag for separate instructions. Zero-based months, integer
cents and decimal rates. Entity 1 is the bank, 2 the existing parent.
Use `engine.previewDividend(state, dividend)`, then
`engine.submitDecisions(state, { dividend })`. For a special use
`{action:"special",entity:1,authorized:true,amount:100000,declare:9,lag:0,seekExcess:false}`.
Declare is the earliest month, lag counts from actual declaration.
Inspect `engine.distributions(state, amount)` for trial limits, cash
and history, and `forecast.distributions` for conditional events.
See 15 §4.1 for manual declarations and growth, 10 §§4.7 and 7.3 for
non-objection. Keep policy changes and specials player-only. Cancel a
pending order with `{action:"cancel",entity:1,id:1,authorized:true}`.

Run `pnpm exec vitest run packages/sim/test/distributions.test.ts`.
Use `node --expose-gc --import tsx packages/sim/bin/history-profile.ts --bhc --distributions`
for invented earned capacity, dual policies and long-run history checks.
Stage 14 supplies the dedicated screens. Include them in the Phase 12 review.

### Phase 8 Stage 7 credit ratings

```sh
pnpm sim:run --months 12 --bhc 0 --ratings --rating 0:bank:request --rating 4:parent:request
pnpm sim:run --months 13 --ratings --rating 0:bank:request --rating 12:bank:withdraw
pnpm exec vitest run packages/sim/test/ratings.test.ts
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --bhc --distributions --ratings
```

Use zero-based offsets from the start of this run. Each instruction
authorizes only its issuer, bank 1 or parent 2. Use
`engine.previewRating(state, {action:'request',entity:1,authorized:true})`
before submitting the same command under `rating`. The player can
withdraw coverage. Review `engine.ratings(state)` for observations,
explanations, fees in cents and pricing inputs. `forecast.ratings`
is conditional. See 15 §7 for the scale, filing lag and boundaries.
Retain both existing profiles without the flag. W9 v64, rules 7.
Include the liquidity confidence and contingency line labels in the Windows Edge review.
Include Stage 5 dismissal and all earlier references in the same review.

### Phase 8 Stage 8 debt and preferred instruments

```sh
pnpm sim:run --months 12 --bhc 0 --organization --regulation --instruments \
  --instrument '4@{"action":"issue","authorized":true,"entity":2,"kind":"term","months":60,"rate":"floating","amount":100000000}' \
  --instrument '6@{"action":"contribute","authorized":true,"entity":2,"amount":50000000}'
pnpm exec vitest run packages/sim/test/instruments.test.ts
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --bhc --distributions --ratings --instruments
```

Keep the earlier runs without the final switch. The profiler adds an
invented $1M hybrid perpetual bank note. Use the tests for the matched
financing and issuer failure fixtures. No instrument is issued by default.

Each `--instrument` uses a zero-based month and a JSON command. Submit
integer cents, bank 1 or parent 2, and explicit authorization. Use
`engine.quote(state, issue)` for placement, `engine.bankNote(state, issuer)`
for a secondary offer by industry index and `engine.previewInstrument(state, command)`
for a conditional projection. Submit with `{instrument: command}`. Inspect
`engine.instruments(state)` for outstanding and historical terms, IDs,
closing status, limits, payment dates, events and postings. A mandate
can be denied at settlement. Inspect subsequent months in
`forecast.instruments` separately. See 15 §6.1 and Appendix B.

Use `issue` with kind `term`, `line`, `senior`, `sub`, `perpetual` or
`preferred`, months to maturity (0 for perpetual) and rate `fixed`,
`floating`, `hybrid` or `reset` as permitted. Optional fields include
`minimum` subscription, `retail`, `callable` and `price` per dollar of par.
For a callable 10NC5 use `sub`, 120, `hybrid` and `callable: true`.
Use an instrument `id` for `draw`, `repay`, `dividend` (full preferred
coupon on the due date), `purchase`, `tender`, `call` or `sellBond`.
Use `issuer` for `buyBond`. Submit a voluntary `contribute` separately
from borrowing. A supervisory request still uses the Stage 4 response.

Keep all W12 references including dismissal and both Stage 7 labels.
Use a fresh export from the build being tested for the 01 §8 hardware procedure.

### Phase 8 Stage 9 valuation

```sh
pnpm sim:run --months 120 --valuation --checkpoints
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --bhc --distributions --ratings --instruments
```

The `Private valuation` JSON line is the engine and worker's `valuation`
view. Use `current.power` for reported, recurring and next-year earnings,
`current.claim`, `capital`, `debt`, `growth`, `funding` and `costOfEquity`
for the bridge and `current.result` for the multiples, check and fee
sensitivity. Player values including per-share figures are cents. The
`reports` comparisons use industry dollars and zero-based months. They
are dated filing proxies. No quotes are available. See
[15 §8](../docs/spec/15_corporate_finance_valuation.md#8-valuation-and-stock-price).

Compare `last`, `age` and `stale` with the current estimate. Appraisals
begin at month 11. For null amounts read `history[month].result.reason`.
The one-year residual is a sensitivity only. Use `forecast.valuation`
and the preview's paired values for scenario effects. The CLI also times
the standalone issuer, comparison construction after a quarter and
appraisal arithmetic. The timing sample never publishes another filing.
With checkpoints, `Without valuation` removes the archives added since Stage 8 from
a copy to compare the two Stage 8 Consumer bodies (`7a688b0ff1a5124d`,
`c630c095e0ca05df`). Run timing gates separately without these flags.

### Phase 8 Stage 10 private capital

```sh
pnpm sim:run --months 120 --open branch:06053@36,branch:06085@60 --regulation --common '72@{"authorized":true,"action":"placement","issuer":1,"shares":2400000,"price":"quote","minimum":1,"settle":74}'
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --bhc --distributions --ratings --instruments --common
```

Use `--private` without orders for a baseline. Each `--common MONTH@JSON`
is one manual instruction. Use zero-based dates, whole shares and cents.
The CLI resolves `"quote"` once at submission. The engine requires the
agreed integer price. Minimum means net cash raised or consideration
to sellers. Other actions are `rights`, `employee`, `director` and
`repurchase`. Use issuer 2 after formation. Withdraw an open order
with `{"authorized":true,"action":"cancel","id":1}`. Leave at least
one month for issues, two for purchases, and settle within board validity.
A refused instruction stops the CLI. A failed book leaves a reason and
no transfer. The trial book records potential allocations. Read
`orders[].result` for actual settlement only.

Use `common()` for indications and evidence, dated accounts, votes,
consideration, ownership and tax limits. Use `previewCommon` on the
forecast worker for paired paths, subscription risk and sustained
earn-back in months. Read `forecast.common` for monthly weighted EPS,
TBVPS, capital, parent liquidity and the settlement event. Null value
means unsupported. Null earn-back means no execution, failure or no
sustained parity within the horizon. The forecast cannot promise proceeds,
future growth or a recovery. See 15 §§1–3, 17 §4 and 20 §2.

With `--valuation --checkpoints`, `Without private capital` also omits
the register and schedule for the v66 comparison. `Without valuation`
also omits the Stage 9 archive to preserve the earlier v65 comparison.

### Phase 8 Stage 11 public access

```sh
pnpm sim:run --months 12 --capital 60000000 --access --common '3@{"authorized":true,"action":"list","issuer":1,"tier":"otc","price":0,"shares":0,"minimum":0,"settle":5}'
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --public
```

The first command demonstrates quotation without registration. The second
uses invented capital and constant rates to compare a private path and three
IPO paths before retaining the premier register through 50 years. Use the
separate Stage 10 profiler above for the rated group.

Use `engine.common(state)` for prior-close venue eligibility, indications,
orders, allocations, record counts and public history. Use `previewCommon`
with the same authorized command for the paired projection. Specify `tier`
as `otc`, `national` or `premier` on `list`, `ipo` and `uplist` only.
Use zero monetary and share terms for administrative actions including
`delist` and `deregister`. Allow at least two months for review. For an
IPO specify maximum shares, price in cents and minimum net proceeds.
For `takePrivate` specify all outstanding shares, price and minimum
seller consideration. The CLI accepts `"quote"` for a price indication.
Recheck the actual order and reason after settlement. Neither a quote
nor a favorable projection supplies funding.

Use `--access` to see reporting, filer and cost history in cents.
Use `--valuation --checkpoints` to compare the v67 bodies under
`Without access`. Keep the earlier comparisons above. See 15 §§1–2
for the modeled float and filer conventions and Appendix B for costs.

### Phase 8 Stage 12 trading and expectations

```sh
pnpm exec vitest run packages/sim/test/trading.test.ts packages/sim/test/access.test.ts
pnpm sim:run --months 12 --capital 60000000 --access --trading --common '3@{"authorized":true,"action":"list","issuer":1,"tier":"otc","price":0,"shares":0,"minimum":0,"settle":5}'
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --public
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --bhc --distributions --ratings --instruments --common
```

The young OTC bank has a venue but no supported price or analyst
consensus in its first year. Use the invented IPO paths for actual
price, liquidity, volatility, equity sensitivity, announcement, return,
half-cut and cost comparisons. Each profile keeps its own 10, 30 and
50-year statements, worker forecast and continuation checks. Timings
inside these profiles are diagnostic. Use the isolated W13 runs below.

Read `engine.trading(state)` or the live worker's `trading()`. Each
close separates offer, market price, dated public anchor, transaction
consideration and research. Read current internal value and historical
appraisal separately. Share prices and EPS are in cents, turnover in
whole shares, growth and total returns in decimals. A missing observation
supplies no volume or next-month float. An outstanding SOX obligation
survives a gap. Record dates follow the actual external register.

Use `--disclosure MONTH@JSON` or `submitDecisions` with a `disclosure`
object. For example, at zero-based month 30 of a public bank game,
`30@{"issuer":1,"authorized":true,"action":"issue","year":2029,"ranges":{"eps":[25,32],"nii":[0.02,0.06]}}`.
Use the parent ID 2 after exchange. See 15 §8 and 26 §4 for the
annual windows, revise, withdraw and respond commands. Compare both
paths with `previewDisclosure`. The worker's `forecast.trading` has
conditional indications and dated announcements without executed trades
or stochastic price draws. Access applications, management guidance
and campaign replies require player authority. The optional
`--valuation --checkpoints` comparison now prints
`Without trading` for v68 before the earlier body checks.

### Phase 8 Stage 13 capital management

Use `--planning` for the current position, live financing indications,
dated consensus and severe paths and binding shortfalls. Use
`--industry` for other banks' placements, attempts and closures. Their
figures are dollars. Player consideration and operating charges are
cents. The AI placement history now changes the full-game replay. The
earlier body comparisons in this guide were reproduced on a control
with only placement execution disabled. Deleting the placement history
from an active game cannot undo downstream competition.

```sh
pnpm sim:run --months 120 --industry --planning --checkpoints
pnpm exec vitest run packages/sim/test/capital-management.test.ts packages/sim/test/capital.test.ts
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --public
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --bhc --distributions --ratings --instruments --common
```

The default Consumer remains below the OTC entry line. The public
profiler compares decisions on invented, already listed issuers, then
continues the unchanged long game. Check `Program` rows for first fills,
subsequent settlement counts, refusals, book and earnings effects,
conditional earn-back, memory and time. Use the tests for an eligible
accelerated block and a fixed tender that clears. The paths illustrate
behavior, not empirical estimates.

For a listed game use `--common MONTH@JSON` as in Stage 11. For example,
a national issuer with a prior print above $1 might sign

```json
{"authorized":true,"issuer":1,"action":"atm","shares":500000,"price":100,"minimum":1,"settle":32,"until":34}
```

Submit at month 30. Use `followOn` with optional higher `tier`, or
`atm` with a floor, `market` or `accelerated` with a ceiling, and
`tender` with a fixed premium price. The optional `until` is inclusive
and only for ATM or market orders. The minimum is per execution, net
issuer proceeds or gross seller consideration. Use `split` with shares
equal to the outstanding count and zero price and minimum for a 2-for-1
split. Use `cancel` with the latest pending ID only. No price fill is
promised. No always-ask action is delegated.

Stage 14 uses `common(size)`, `trading()`, the projection worker's
`capitalPlanning(months)` and `previewCommon(command, request)`.
Show per-share comparisons in common units. Show pending terms apart
from alternatives, earnings and cash apart from capital and regulatory
floors apart from targets. Label the single-book conditional preview.
Ordinary forecasts cannot create secondary volume. Severe planning
requires an economic scenario. On fixed-rate fixtures that path is null.
See 15 §§2–3 and 9 and the 8.13 decisions for scope and assumptions.

### Phase 8 Stage 14 Corporate screens

Open Corporate in a new or saved game. The header names the external
issuer and last closed month. Where both entities can act, use Legal
entity to switch the ticket. This carries across Dividends, Debt &
preferred and Ratings. It never changes the external common register.
Opening a draft, consulting the board preview or changing a style does
not authorize execution. Review the terms, then explicitly authorize.
Check the order history for a later refusal or partial settlement.

| Screen | Evidence and operation |
|---|---|
| Structure | Inspect the exchange, bank and parent books, Fed tests, costs, pending cases and source-of-strength request. Risk preserves the corporate queue. |
| Capital actions | Compare a placement, rights or staff purchase. Inspect venue shortfalls, IPO, access changes, repurchases and programs. Cancel the outstanding balance before replacing a mandate. |
| Shareholders & stock | Select a voting block. Compare appraisal, model and market values, float, returns, adjusted tape, index membership, campaigns and ballots. |
| Dividends | Compare upstream and external capacity. Set mode, formula, ceiling, lag and excess authority together. Inspect record entitlements, payments, arrears and cuts. |
| Debt & preferred | Price the legal issuer, examine the subscription and fees, then check service, calls, bank notes, preferred distributions, facilities and contributions. |
| Ratings | Compare the private assessment to the published opinion, scorecard, issue spreads and surveillance before requesting or withdrawing coverage. |
| Board | Examine directors, committee duties, votes, reasons and counterterms. Compare targets and performance. Edit credit tolerance or propose the next budget in December. |
| Guidance & analysts | Inspect dated consensus, released earnings, surprises and credibility. Sign guidance or respond to an open campaign. |
| Plan > Capital plan | Select a month and path. Compare binding constraints, liquidity, retained earnings, financing, support and residual movement. Alternatives stay outside the forecast. |
| Reports | Pick a scope, span, close and statement. Compare earlier figures, inspect schedules, filter the tables and export CSV. The previous period uses the selected close's share units. |

Home, Changes and Delegation identify signed policy activity. Set all
edits the draft for recurring areas only. Inspect any consent or refusal
in Board. Dismissal ends the CEO's authority while keeping the open
bank distinct from a statutory failure. Reopening an autosave restores
committed decisions, never an unfinished ticket. See 8.14.1–9.

Use the existing Stage 13 diagnostic with `--save /tmp/ten.denovo`
appended for a reusable ten-year game. On Linux run the following from
`denovo/`. The first profile uses the same invented premier company
as Stage 13 with a separate annual ATM path. Check program count,
registers, packet, history and price latency, restoration and continuation.

```sh
pnpm exec vitest run apps/web/test/corporate.test.ts packages/sim/test/capital-management.test.ts
pnpm --filter @denovo/web exec playwright test corporate
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --public --programs
pnpm web:build
cd apps/web
CHROMIUM=/usr/bin/chromium node e2e/table-profile.ts
CHROMIUM=/usr/bin/chromium SKIP_MAP=1 ONE=1 DENOVO_PROFILE_CORPORATE=1 node e2e/profile.ts /tmp/ten.denovo 1
```

This optional profile measures the register, capital path and placement
preview without committing the draft. Keep it separate from the reference
procedure below. Linux timings cannot clear the accelerated checks.

### Phase 8 Stage 15 acceptance

See the [dated acceptance record](../docs/spec/phase_8_acceptance.md)
for methods, scope, exceptions and outcomes. Use Node 24, pnpm 12.26.0,
the committed data and an otherwise idle machine for timings. Save each
exit status before inspecting logs. Keep raw logs in scratch space.
From `denovo/` run the following separately from W13 and verification.

```sh
pnpm sim:run --group-example
pnpm sim:calibrate --layer failures --markets --seeds 30 --years 20 --earnings --detail > /tmp/stability.log
pnpm sim:calibrate --layer operations --markets --strategies > /tmp/strategies.log
pnpm --filter @denovo/sim exec tsx bin/deposit-volume.ts > /tmp/deposit-volume.jsonl
pnpm --filter @denovo/sim exec tsx bin/credit-pairs.ts > /tmp/credit-pairs.jsonl
pnpm --filter @denovo/sim exec tsx bin/profitability.ts > /tmp/profitability.jsonl
node --expose-gc --import tsx packages/sim/bin/history-profile.ts
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --bhc
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --bhc --distributions --ratings --instruments --common
node --expose-gc --import tsx packages/sim/bin/history-profile.ts --public --programs
DENOVO_LOOK=/tmp/denovo-look pnpm --filter @denovo/web exec playwright test visual --update-snapshots
pnpm --filter @denovo/web exec playwright test interface
```

Wait for the final failures summary. Check all 600 paired `Capital` and
`H5` rows, details and windows under 22 §4. The top fee pairs use internal
bank index and dollars. Read the final `status`, zero-based `removed` and
`failure` for each invented profit path. Count partial years explicitly.
The public history profile also tests annual ATM requests through years
10, 30 and 50 with a separate six-month continuation at each date.

Inspect the temporary images and run both production tours below. Stage 15
originally compared against Stage 14 (`987b8715`). Reproduce the Stage 15
reference comparison with `3a1d60ff2940a5e01468c8e1a10d1be9f765a0e5`
as the control and `351eb4f1` as the candidate. Keep that investigation
separate from comparisons against the preceding revision for new work.
Keep the raw sample lines from strict runs. After corrections run in order
without other workloads, then check `.verify/summary.json` and every log.

```sh
pnpm verify --acceptance
pnpm exec vitest list --no-static-parse --json=.verify/unit-list.json
PLAYWRIGHT_JSON_OUTPUT_FILE="$PWD/.verify/browser-list.json" pnpm --filter @denovo/web exec playwright test --list --reporter=json
node tools/partitions.ts --local
```

In PowerShell replace the browser discovery line with this block. Check
each exit status, including verification, before claiming a complete run.

```powershell
$env:PLAYWRIGHT_JSON_OUTPUT_FILE = Join-Path $PWD '.verify/browser-list.json'
try {
  pnpm --filter @denovo/web exec playwright test --list --reporter=json
  if ($LASTEXITCODE) { throw 'Browser discovery failed' }
} finally { Remove-Item Env:PLAYWRIGHT_JSON_OUTPUT_FILE }
```

Both [Windows Edge](#windows-edge-reference-refresh-w12) and
[accelerated Chrome](#accelerated-laptop-evidence-01-8) remain due in
Phase 12 under 8.15.11. Test the integrated build and update the inventory
for intervening changes. The counts below describe the Stage 15 baseline.

### Phase 9 Stage 1 mortgage timing example

Run `pnpm sim:run --business-example` in `denovo/`. The two JSON lines
show closed months from a private, invented ledger. All money in the
output is in cents. Month zero is the request. The first loan can close
in month 6, or month 9 after adding retained servicing. Compare the paths
by transaction, since their calendar dates differ.

| Event | Servicing released | Servicing retained |
|---|---:|---:|
| Starting cash | 10,060,000 | 10,060,000 |
| Principal funded and commission paid | 10,000,000 + 60,000 | 10,000,000 + 60,000 |
| Next month's cash proceeds at 11a | 10,110,000 | 10,100,000 |
| Noncash right recognized | 0 | 10,000 |
| Sale gain | 110,000 | 110,000 |
| Final fee less right consumed | 0 | 12,000 − 10,000 |
| Ending cash | 10,110,000 | 10,112,000 |
| Cumulative pretax | 50,000 | 52,000 |

The loan belongs to the buyer after sale. Only the retained path has
serviced principal outstanding and a duty until the final remittance.
The private example assumes clearance and an immediate payoff in the
following month. It prices neither market risk nor tax, leaves the live
product catalog and saves unchanged and grants no gameplay authority.
See [9.P1](../docs/spec/24_design_decisions_and_realism_notes.md#2026-12-18--phase-9-proposed-plan--business-lines-9p1).

### Phase 9 Stage 2 business authority

Run `pnpm sim:run --business-authority` for an invented fixed-rate example.
The player signs a treasury build in month 1. Review costs $25,000 in opening
dollars through the existing professional expense line. Approval at 3 leaves
six launch months. In month 9 the original eight-month consent has expired.
The player renews at 10, then directs runoff at 11. Each signed instruction
survives reload. Effective authority alone earns nothing.

Use `engine.businesses(state)` for scope, next ID, constraints, advice,
digest and history. Pass a dated `business` command to `submitDecisions`
or compare a draft with `previewBusiness`. For example, after one close
on a fresh bank, use the following patch. Contract amounts are cents.

```json
{"business":{"month":1,"id":1,"action":"launch","terms":{"line":"treasury","route":{"mode":"partner","counterparty":"vendor","bankShare":0.25,"setupCents":100}}}}
```

Only the player can launch, renew, cancel, restart or direct runoff.
Cancel and submit a new ID to change unexecuted terms. Applications show
the dated decisions. Plan grants belong to their original scope. Forecasts
use likely decisions without drawing or granting real powers. The authority
profiles exercise the common engine. Family stages supply actual staffing,
capacity, funding, economics and additional route requirements. Buy stops
at a proposal. No marketplace settlement before Phase 10.

The default `--checkpoints` trace also prints both previous hashes by
omitting the unused register, keeping the ordered replay lines intact.

### Reproducing the Stage 8 and acceptance measurements

Use Node 24 and the pinned pnpm. On an otherwise idle machine run
`pnpm sim:run --months 120 --budgets --strict` alternately on the preceding
commit and the candidate, three times each. Compare medians across invocations
under W13. Quarter-end is the maximum of the actual quarter-end steps. The
stage allowance remains 1.5 times the time limits and strict uses the limits
themselves. A regression of 20% or more on forecast or preview fails the stage.
For phase acceptance run `pnpm verify --acceptance` on its own. It checks
the pinned 24- and 120-month states, reports exact compressed bytes with
`--checkpoints` and uses fifteen samples for each of the two medians.

Repeat W13 on the reference machine before clearing the forecast risk.
Prepare the control in a detached worktree outside the checkout and install
the frozen lockfile in each `denovo/` first. Close browsers and profilers.
Run control then candidate three times in alternating order, serially.
Keep all six logs, exits, hashes and both 15-sample series per invocation,
including failures. Record power mode and any throttling or competing load.
Compare the middle of the three medians per side for each metric.
Also check **each** strict exit and its absolute limits (1,500 ms mean,
3,000 ms max quarter-end, 150 ms forecast, 300 ms preview, 40,000,000
save bytes). A relative pass cannot clear an absolute miss. Investigate
reproduced misses in separate profiles, then repeat after corrections.
Remove the detached worktree when finished.

```sh
node --expose-gc --import tsx packages/sim/bin/history-profile.ts
pnpm sim:run --months 120 --save /tmp/ten.denovo --checkpoints
pnpm web:build
cd apps/web
CHROMIUM=/usr/bin/chromium node e2e/table-profile.ts
CHROMIUM=/usr/bin/chromium node e2e/profile.ts /tmp/ten.denovo 1
```

The history fixture checks every full-year statement, reload, forecast equality and
next close. It reports bytes and milliseconds separately. The grid fixture builds
only in ignored test output and needs no shipped data. Set `CHROMIUM` to a local
Chromium executable, or omit it to use Playwright's browser. Profiles start
a temporary preview on port 4173 and use disposable browser storage. The last
argument is the number of interaction pairs per slot count. Use `PREVIOUS` for
the prior build's export to check refusal, `LOOK` for a screenshot directory,
`SKIP_MAP=1` to isolate other interactions, and `ONE=1` for a three-slot pilot.
See [Stage 8](../docs/spec/phase_75_stage_8.md) and
[Stage 10](../docs/spec/phase_75_stage_10.md#performance-and-operations)
for timing distributions, memory sampling and limitations. Check the
actual renderer when measuring the map. The Linux software path leaves
accelerated Chrome drag and zoom to verify on the reference laptop.

#### Accelerated laptop evidence (01 §8)

Use the specified mid-range laptop with hardware acceleration enabled. Record
the commit, data version, model, CPU, RAM, OS build, GPU, driver, refresh rate
and Chrome version. Start with a clean shell, the shipped assets and Node 24.
From `denovo/` in PowerShell, check each exit before continuing.

```powershell
pnpm install --frozen-lockfile
$game = Join-Path $env:TEMP 'ten.denovo'
pnpm sim:run --months 120 --save $game --checkpoints
pnpm web:build
Set-Location apps/web
$env:DENOVO_PROFILE_CHROME = '1'
node e2e/table-profile.ts
$env:DENOVO_PROFILE_CORPORATE = '1'
node e2e/profile.ts $game 1
```

Both scripts request installed Chrome with a visible window and no software
rendering switches in this mode. Keep the window visible. Check the logged
map canvas renderer against Chrome's GPU status. A software or unknown
renderer leaves acceleration unverified. Keep the raw results for all seven
grid trials and both visits at each of 3, 10 and 30 slots. Separate title
readiness from opening the export. Check list reads between the list markers
for any save bodies. Compare RPC times with actions through paint, including
the preview, independent fan and Plan requested during an automatic save.
Check the log for ownership, capital plan and Corporate preview at each
slot count. Verify actual overlap with saving on the trace. Record the
first usable title against 4 s and both grid operations against 150 ms.

Run recovery separately from timing. After the scripts exit, start
`pnpm exec vite preview --port 4173 --strictPort` from `apps/web`.
In visible Chrome open `http://localhost:4173/game/de-novo/` with
disposable storage. Import the export and wait for Saved. In DevTools
apply the one-shot `Worker.prototype.postMessage` interception from
`forecast.spec.ts`, `corporate.spec.ts` and `save-list.spec.ts` on
separate loads, before requesting the corresponding action. Dispatch
`messageerror` instead of forwarding the first `forecast`, `review` or
`advance` respectively. Verify forecast and preview retry without replacing
the game, invalidation of the old price after editing, and interrupted
turn reload from the last Saved revision with no double advance. Keep
fixture results separate. Stop the server before profiling again.

The cold total sums `encodedBodySize` through Home including HTML. Inspect
`cold resource timing` and the Network panel for caching, missing requests and
uncompressed files. Vite preview serves binary data as supplied. For a
separate compressed transfer run in the same directory, enable local gzip
level 6 on those same binaries. The profiler stops after cold open at each
slot count. Keep both totals separate from the Stage 10 estimate (manifest
`gzipBytes` plus gzip level 6 on other files) and from deployed network results.

```powershell
$env:DENOVO_PROFILE_GZIP = '1'
node e2e/profile.ts $game 1
Remove-Item Env:DENOVO_PROFILE_GZIP
```

Save the Network log (sanitized HAR) for each cold open in both modes.
The script closes Chrome. For separate capture passes use
`node --inspect-brk e2e/profile.ts $game 1` with the relevant switches.
Attach a Node debugger and pause before the first `measure(count)` and
before leaving each count to attach undocked Chrome DevTools and save
evidence. Leave Preserve log on and Disable cache unchecked. Discard
debugger-pass timings. Match requests from
navigation through Home to the timing entries, including workers, and
resolve discrepancies before applying the 15 MB compressed limit.

On a separate pass record Chrome Performance with source maps. In the Frames
track count presented frames over the marked drag and zoom intervals separately.
Check for dropped frames and confirm the map actually moved. For non-drag
hover inspect deck.gl's pick through the result delivered to the hover callback,
including any asynchronous wait. The script reports animation callbacks and
mouse handler time. Neither measures completed GPU work. Retain the trace.
Report presented frame count and elapsed time per gesture against 60 fps.
Pair each sampled hover input with the matching county and coordinates in
`CountyMap`'s `onHover` callback, including the wait for the pick result
against 16 ms. Record missing or coalesced events separately. Unresolved
completion times leave this check open.

Sample worker memory separately, in the same shell and directory.

```powershell
$env:DENOVO_PROFILE_MEMORY = '1'
$env:ONE = '1'
$env:SKIP_MAP = '1'
node e2e/profile.ts $game 1
Remove-Item Env:DENOVO_PROFILE_MEMORY, Env:ONE, Env:SKIP_MAP, Env:DENOVO_PROFILE_CHROME, Env:DENOVO_PROFILE_CORPORATE
Set-Location ../..
```

Use `sample` lines for load, named save, Plan, fan, Continue and concurrent
Plan. Report maximum observed `usedSize + backingStorageSize` per worker and
operation, including blob workers, in decimal MB. Each round waits for replies
then sleeps 100 ms. After a sampling error the profiler checks for worker
exit for up to 500 ms. A live target still fails the run. Note exits, gaps
and missed short-lived workers. Discard
this pass's timings. Capture a memory trace covering load through final
commit, identify the workers and account for native allocations before making
a peak claim against 600 MB. Samples alone cannot establish a peak.

For a test that needs only a default Balanced bank, `existingBank(page, setup)` in
`apps/web/e2e/opening.ts` founds it on first use per worker and data set. Subsequent
tests import a new copy into a fresh context. Only immutable file contents are kept.
Use `prepare` and the original flow for founding, different styles or choices, persistence,
recovery, missing data and file tests. Keep the opening and first-month equivalence checks
on both data sets when changing setup.

## The game (`apps/web`)

The game reads its data from `apps/web/public/data/`, which `pnpm data:build` writes and which is
committed. Without it the game opens and says which file it could not read. The engine runs in
a Web Worker; saves are kept in the browser (IndexedDB) and can be downloaded as `.denovo` files.
Applied decisions and completed turns autosave. Wait for **Saved** before closing the tab.
Settings keeps the last three distinct autosaves per game and all named saves. Opening a file
starts a separate game. If storage fails, retry in Settings or download a file before leaving.
A draft stays out of saves until you apply it. Earlier and incompatible games
remain in storage. Use the row's **Export** to retain the original file. Changes
to state layout require a new `SAVE_VERSION`. For incompatible rule changes not
already covered by the header, raise `RULE_VERSION` in the simulation's save
identity. W9 refuses incompatible files without migration. The shared version
lives in data-schema. Version 70 and rule 13 add public capital programs,
split units and AI placement history. Version 69 and rule 12 add trading, publication
and shareholder evidence. Version 68 and rule 11 add public status, filing history,
float and operating costs. Version 67 and rule 10 add private subscription
books, beneficial ownership and loss limits. Version 66 and rule 9 include valuation assumptions,
monthly common estimates, lagged comparisons and annual appraisals.
Version 65 and rule 8 include the financing terms,
expanded chart, issue and payment register, named investments and fixings.
Version 64 and rule 7 include the rating methodology,
mandates, lagged scorecards, publication history and industry panels.
Version 63 and rule 6 cover mandates, distribution
reviews, obligations, history and the review and payment controls.
Version 62 and rule 5 include governance history,
voting authority, the removal status and player/governance.json.
Version 61 and rule 4 add parent supervision,
HC capital schedules and affiliate controls to the group identity.
Standalone replay hashes were unchanged at v61. Version 60 adds the monthly reporting archive,
parent tax histories and arrears to version 59's ownership, Fed cases
and parent ledger. Rule revision 3 includes operating terms with the
group chart in identity. Keep separate support for timing differences
and losses on each return. Wording changes to a gate message, approval agency
name or marketing unit leave gameplay identity intact.

If the engine stops during a turn with a committed position, reload to open
that position. The interrupted action was never committed. With no current
commit the unsaved warning still applies.

The address it is served under is `/game/de-novo/`; set `DENOVO_BASE` to build for another.

`pnpm e2e` builds the game with the accounting invariants switched on and drives it in a browser
already on the machine (Edge on Windows, Chrome elsewhere; `DENOVO_BROWSER` chooses another
channel). It serves a small invented data set (`apps/web/test/fixture-data.ts`) in place of the real
one, so it needs neither the raw data nor a browser download. The screenshots in
`apps/web/e2e/snapshots/` were taken with Edge on Windows and are compared only there; after an
intended change to a screen, run `pnpm --filter @denovo/web e2e:update` and look at the new images
before committing them. On another machine, set `DENOVO_LOOK` to a folder outside the repository
and run `pnpm --filter @denovo/web exec playwright test visual --update-snapshots`: that machine's
screenshots are written there to be looked at, and the committed ones are left alone.

For the Phase 7.5 and Phase 8 screens, from `denovo/` on Linux use a fresh external directory.

```sh
DENOVO_LOOK=/tmp/denovo-look pnpm --filter @denovo/web exec playwright test visual --update-snapshots
pnpm --filter @denovo/web exec playwright test interface
```

Review both themes, first close, the six signed effects in `earnings-bridge`,
the limits in `earnings-detail`, closure detail, and compact and touch
tables. The interface checks also exercise both 1280 × 800 and 1440 × 900 at all
three densities, keyboard scrolling, long names, double text size and reduced motion.

### Windows Edge reference refresh (W12)

Only on the owner's Windows machine with Edge installed, outside CI, start
from clean `de-novo` in `denovo/`. Leave `CI`, `DENOVO_LOOK` and
`DENOVO_BROWSER` unset. The Windows default is Edge. Record the commit,
Windows build and Edge version. In PowerShell, stop on any failed command.

```powershell
if ($env:OS -ne 'Windows_NT' -or $env:CI -or $env:DENOVO_LOOK -or $env:DENOVO_BROWSER) { throw 'Check reference environment' }
pnpm install --frozen-lockfile
if ($LASTEXITCODE) { throw 'Install failed' }
$old = @(Get-ChildItem apps/web/e2e/snapshots -File -Filter *.png).Name
Get-ChildItem apps/web/e2e/snapshots -File -Filter *.png | Remove-Item
pnpm --filter @denovo/web e2e:update
if ($LASTEXITCODE) { throw 'Capture failed' }
$images = @(Get-ChildItem apps/web/e2e/snapshots -File -Filter *.png)
$images | Group-Object { ($_.BaseName -split '-', 3)[0..1] -join '-' }
Compare-Object $old $images.Name | Group-Object SideIndicator
```

Counted at Stage 36 of Phase 9: for the first refresh expect 356 additions
(`=>`) and no missing names (`<=`) among the 106 existing files. Investigate
differences before accepting any removals. Expect 462 images across Vault and
Ledger (306 at Phase 8). `business-approval-ran-out` and `corporate-parent`
were taken while the page still said "Calculating": let their tests wait for
the engine's answer first.
Each theme has the following
inventory in `visual.spec.ts`. The interface tests exercise both widths at
every density. The reference suite selects representative dense views.

| Per theme | 1280 × 800 | 1440 × 900 |
|---|---:|---:|
| Comfortable | 204 | 1 |
| Compact | 11 | 2 |
| Touch | 11 | 2 |

The former 256-image checklist preceded the two Stage 5 removal
captures. The suite adds 24 comfortable images per theme in Stage 14.
Check all eight `corporate-*` pages plus `corporate-confirm`,
`corporate-counter`, `corporate-parent`, `corporate-facility` and
`corporate-upstream`, both capital plans and the nine `reports-*`
captures. Check the Bank, Risk, Treasury, Industry, Delegation and
Plan links, Home changes, dismissal, Settings and recovery. Verify the
Stage 7 liquidity confidence and contingency line labels. Follow the
Phase 12 schedule in 8.15.11 for this backlog.

Inspect **every image** against 19 §§1.7, 10–11 and the complete
[Phases 5–7 and 7.5 checklist](../docs/spec/STATUS.md#owed-on-the-owners-machine).
Include `home-first-close`, `earnings-bridge`, `earnings-detail`, both
`closure-cost` widths, and compact and touch `modifications`, `loan-pricing-wide`
and `gap-wide`. Include `board-removal` in both themes and verify the September 2026
terminal month, disabled Continue and saved status against the still open bank.
In `modifications`, check that the first loan and its program
are clear of the action bar. In Edge exercise keyboard and focus, names, dialogs,
contrast, non-color cues, chart tables, 200% text, reduced motion, long names,
financial explanations, applied and proposed settings, closure and recovery.
Check the uniform rate during founding, Treasury and municipal treatment,
earnings, Plan and capital. Interrupt a turn and confirm recovery from Saved.
For the closed-bank fixture compare the post-mortem with the banner, title
and Settings lists, accessible Load and Delete names, blank-name default and
current download. All should identify February 2027 as the last month.
Include a long name and check that compatibility text wraps at word boundaries
and that actions stay reachable. Tab through Load, Export and Delete at 200%
and check the focus outline and the full Continue and Return labels on the
title screen. An active game keeps its upcoming month.
Exercise all [Corporate pages](#phase-8-stage-14-corporate-screens) at
both widths and each density in each theme. Include supervisory orders,
board refusals, repeat special rejection, cancellation and reauthorization.
Compare the same close, legal entity, share units and path to the engine
fixture for statement amounts, prior periods, CSV, voting interests and
peak capital gap. Check contrast and signals without color in context.
Record defects, reproduce them before fixing, delete affected images and
repeat capture and inspection. Run `pnpm e2e` in that shell with comparisons
enabled. Check the diff and commit only reviewed references and obsolete-file
removals with any verified fixes on `de-novo`.

`apps/web/e2e/tour.ts` walks the game against the real data and saves a screenshot of every
screen for a person to look over. For a local production tour run
`pnpm web:build`, then `pnpm --filter @denovo/web exec vite preview --port 4174 --strictPort`.
From another terminal in `denovo/` run both commands below. Set `CHROMIUM`
only to select a local executable, for example `export CHROMIUM=/usr/bin/chromium`
on Linux. Otherwise the tour looks for Edge then Chrome.

```sh
pnpm --filter @denovo/web exec tsx e2e/tour.ts /tmp/tour-vault http://localhost:4174/game/de-novo/ vault comfortable
pnpm --filter @denovo/web exec tsx e2e/tour.ts /tmp/tour-ledger http://localhost:4174/game/de-novo/ ledger comfortable
```

For W12 use fresh folders outside the checkout (in PowerShell use
`(Join-Path $env:TEMP 'tour-vault')` and a separate Ledger folder).
Leave `CHROMIUM` unset and set `$env:DEBUG = 'pw:browser'` in the tour
shell. Retain both launch logs and verify the running executable is
`msedge.exe` each time. The automatic Chrome fallback cannot count.
Check `$LASTEXITCODE` immediately after each tour and remove `Env:DEBUG`
when done. Expect 116 images per tour, separate from the 462 references.
Stop the preview after the tour. Inspect the images and both exit statuses.
The tour fails on console errors and uncaught page errors. The bank is
founded interactively, so names and figures can vary. Use the pinned CLI
game for deterministic financial comparisons.

Stages, in build order: geography (`../data/processed/geo/`), institutions (`../data/processed/institutions/`), county features (`../data/processed/markets/`), the deposit market with credit unions (both folders), the loan and fee markets (`../data/processed/markets/loan-fee-tam.*`) the bank seeds (`../data/processed/institutions/seeds.*`, `loan-footprint.*`, `hc-seeds.*`) the macro history and initial state with the charge-off history the credit model is calibrated on (`../data/processed/macro/`) and the asset manifest (`../data/processed/manifest.json`). Each stage writes a validation report
to `../data/processed/reports/`; open `geography.html` for the map, `institutions.html` for names, remaps and structure checks, `county-features.html` for source coverage, estimated values and the figures that rest on config assumptions, and `deposits.html` for how each bank's deposits were moved, the banks not treated as branch banks, and the credit union joins, and `loan-fee-tam.html` for the size of every loan market and fee pool, how each is spread over counties, and the config figures they rest on, and `bank-seeds.html` for tie-out, loan books, where the loans are, the revealed parameters and the holding companies, and `macro.html` for where every national series stands at the start, the stage of the business cycle, and the series estimated past the end of their source, and `assets.html` for what ships, how large it is and the scan for real names.
`../data/processed/private/` and `reports/` contain real institution names and are never shipped.

The last stage copies the shipped files to `apps/web/public/data/<dataVersion>/` with their `manifest.json`, and writes `apps/web/public/data/current.json` naming that version. It copies nothing if a real name is found in any shipped file or the initial load is over budget. Which files ship is `tools/data-pipeline/config/shipping.json`; a new file in `../data/processed/` stops the build until it is listed there as shipped or kept back. The shipped folder is committed.

`pnpm data:snapshot-listing` refreshes `../data/raw/market/public_banks_listing.csv` (which holding companies are public, and on which exchange) from the BankSift screener data. It is run by hand, once; the build only reads the snapshot.

### Phase 9 Stage 3 entity books

Run `pnpm sim:run --entity-books` for the invented leasing build in cents.
Month 10 conveys authority. Month 11 exchanges $100,000 for the subsidiary
interest, 12 commits the $10,000 quote, 13 funds a secured $20,000 advance
at prime and 14 collects it in runoff. Compare bank and company cash, the
child's income, fee and loss reserve and the two returns.

After an effective close, submit one dated batch via `submitDecisions`.
This example signs one instruction for business 1. Use at most one per scope.

```json
{"entityOrders":[{"month":11,"id":1,"action":"capitalize","amount":10000000}]}
```

Use `capitalize` to form or add owner cash, `commit` for the exact initial
quote once, `advance` for one month of secured credit and `distribute` for
closed retained earnings subject to available cash. These are explicit
player instructions in every style. A rejected batch posts no optional
legs. Prior obligations still settle. Compare with
`engine.previewEntities(state, orders, { months: 12 })` before submission.
Use `engine.businesses(state)` for IDs, restrictions, remaining cash,
actions and guidance. `engine.entityStatements(state, 3, 'trailing')`
uses the legal entity ID. Other spans are month, quarter, YTD and year
(lowercase). The optional fourth argument is the inclusive close index.
`engine.statements(state)` includes underlying company balances after
eliminations. Select bank or parent scope to inspect the owner's investment.
No family volume, new operating authority or sale follows from funding.

### Phase 9 Stage 4 demand and operations

Run `pnpm sim:run --business-demand` for the shipped June fiduciary
evidence, the four national totals and sums across all counties, the
difference from storing county values at single precision and an invented
one-client bid in county zero. No game advances. The last examples clear
100 invented relationships and cost 120 tasks, with prices in cents.
Keep count, premium, assets and annual processing volume distinct.

The service templates are in `packages/config/data/businesses/service.json`.
Use the existing launch and renewal steps. For treasury, merchant referral
or local agency at the bank, submit an explicit `entityOrders` commit for
the exact setup, build or lift-out quote after authority takes effect.
Advisory and agency subsidiaries first need separate capitalization.
Use the same commitment there. A zero quote still requires a signed
commit. A settlement at 11a starts service planning at the following lock.
An approved launch alone has no cash, staff or receipts.

For a paid case 1 with next month 12, a sample patch is

```json
{"service":{"month":12,"lines":[{"id":1,"policy":{"mode":"policy","producers":null,"maximum":3,"pricing":"standard","growth":10,"utilization":0.85,"posture":"standard"}}]}}
```

Use `engine.previewService(state, patch.service, { months: 12 })` on
the same starting close as `engine.submitDecisions(state, patch)`.
Set several lines together by distinct case ID. A style or staffing
mode change hands all desks back to that mode unless individually
specified. Only Manual accepts an explicit producer count. A null
count follows workload. Growth limits new clients per month, maximum
limits producers, utilization leaves room for service. Delegated
holds growth during backlog, weak capital or an enforcement hold.
All modes retain signed terms. No policy can commit or restart a line.

Read `engine.businesses(state)` for cases and desk histories (months,
FTEs, capacity, queue, costs, receipts and arrears in cents), templates,
county markets in expected client equivalents and national advisers
in dollars. Multiply county counts by the template's unit for native
volume. `products` reads actual bank stocks and switches. It never
issues a loan, creates a deposit or authorizes an add-on. Forecast
rows carry the operating close under `businesses[month][case].service`.
Rivals freeze and local income growth is flat in projections. Projected
new examinations, automatic hedge changes and new deposit runs remain
excluded. The contracted service example covers no sale, FTP, allocation
or family pricing tree. v73 and rule 16 require a new game.

## Phase 9 Stage 5. Profitability and exits

Use `pnpm sim:run --business-profit` for the invented hand examples. Use
`pnpm sim:run --months 120 --profitability --span trailing` to print the
last twelve closes. Both `--profitability` and `--statements` accept
`month`, calendar `quarter`, `ytd`, `year` and `trailing`, with an inclusive
zero-based `--through`. The management CLI reads the company. For a named
entity or perimeter, call the engine after a close.

```ts
const report = engine.profitability(state, {
  scope: 'company', span: 'trailing', dimension: 'line', sort: 'raroc',
})
const allocation = { method: 'rwa' as const, month: state.meta.monthIndex }
const preview = engine.previewAllocation(state, allocation, { months: 3 })
// To elect this basis from the next lock, submit { allocation } separately.
```

- Use `scope` for bank, parent, consolidated or company, or `entity` for a
  subsidiary ID. Group by line, product, segment or entity. Sort descending
  by pretax, net, trend (latest monthly change) or RAROC. The latest eligible
  peer publication covers whole banks. Read `unavailable` for evidence gaps.
- Amounts are cents unless stated. Revenue includes signed FTP. Direct cost
  includes payout. Subtract direct expense, allocated costs, overhead and
  provision once. New-production expected loss is a memo. A missing rate
  or return has no usable denominator. The line called `alm` holds Treasury
  mismatch. The `treasury` business sells services. `legacy` retains unassigned
  activity. Untagged bank cash flows through ALM.
- Compare `health[].byRevenue` with `byRwa` for pretax sensitivity.
  The optional `method` overrides history for analysis. Election defaults to
  revenue, persists at lock and never changes the ledger. `series` gives
  the underlying monthly facts. `statement` carries the corresponding
  cash, equity and filing evidence. Forecasts include monthly allocation rows.
- A current monthly report bridges annual office dollars to management totals.
  Office and county management estimates use existing deposit shares in cents.
  Vintage and pooled lending program details cover current exposures or flows.
  A signed referral agreement can be read individually under `partners`.

`engine.businesses(state)` shows available reference quotes under
`profiles[].breakEven`. Read `cases[].economics` for the funded desk's
current costs, price and stress curves, all sign changes through capacity,
distance to the next nonnegative result, ramp payback and sale indications.
Null payback means no sustained recovery within the modeled horizon.
Prelaunch quotes omit uncommitted setup and future corporate charges.
Scale advice never changes eligibility. Buy sensitivity is in `acquisition`.

Use `engine.previewBusiness` to compare proposed terms with unchanged policy.
Only the player submits dated business actions. For an existing funded case
include its `id` and the open `month` with one of the following.

- `action: 'offer'` takes `askingCents` and a positive fraction `share` up
  to 1 of the last closed book. The quote finds no buyer in this phase.
  No receipt, transfer, financing capacity or discharge follows.
- `action: 'runoff'` closes intake. Existing work, arrears and repayment
  duties continue. Termination and subsequent staff cuts are charged once.
- `action: 'convert'` adds `counterparty`, `bankShare` and `setupCents`.
  On an eligible bank Build or Lift-out, this signs runoff and requests
  separate partner approval. Refusal leaves runoff in force. After approval
  commit the new case explicitly. Only newly cleared work earns its share.

Save v74 and rule 17 require a new game. The worker receives the election
and pending instructions without the management history. Shipped data is unchanged.

## Phase 9 Stage 6 Mortgage banking

Run `pnpm sim:run --mortgage-example` for the invented 16-file desk. Prices are decimal fractions,
volumes in the curves are files, money in cents. Costs include commissions, processing, fixed and
step charges and an illustrative shared allocation. The $400,000 file costs $11,687.50 at capacity.
At an unchanged note rate, 100 bp bid plus 75 bp borrower fee less 12.5 bp closing forward and
2.5 bp pipeline trade earns $6,400. At 250 bp it earns $12,400. Twelve files at $3,400 contribution
before $43,000 fixed and review costs lose $2,200. Thirteen earn $1,200. The four-month ramp
at four, eight, twelve and sixteen files starts $100,000 down and recovers in month 16.
These are opening-price sensitivities. The live desk uses signed terms and the latest allocations.
Do not infer a gain or a break-even from the $250M annual recommendation or $500M government guide.

Use the existing business command, with an additional mortgage mandate, after the first close.
For example, file the following through `engine.submitDecisions` in month index 1.

```json
{"business":{"id":1,"action":"launch","month":1,"terms":{"line":"mortgage",
  "route":{"mode":"build","producers":2,"rampMonths":4,"platformCents":10000000},
  "mortgage":{"product":"res_1st_fixed30","agency":"gse","rural":false}}},
  "modes":{"mortgageSales":"manual"},"loanSales":{"mortgageShare":{"res_1st_fixed30":1}}}
```

Read `engine.businesses(state)` for reviews, renewal, funding and staffing. If approved, renew
expired consent explicitly and submit the exact entity commitment after effectiveness. The
licensed `mortgageOffice` sources for the bank and needs separate parent funding and subsidiary
capital first. The signed team supplies processing capacity. The bank's existing lenders close
the loans. The ordinary lending switch, credit controls and funding limits still apply.
Partner requires aggregator execution. A lift-out's portable leads compete inside the cleared pool.
Buy and sale indications cannot transfer a book. Keep outstanding contracts until discharged.

Use `engine.previewMortgage(state, order, {months:12})` to compare paths, then
`engine.submitDecisions(state,{mortgage:order})`. For a committed case, an order can be
`{id:1,month:state.meta.monthIndex,policy:{channel:'direct',execution:'swap',hedge:0.8,limit:640000000,processors:2}}`.
The limit caps monthly principal in cents. Retail, direct and broker use prior approved locks.
The `correspondent` channel needs an explicit `purchase` amount in cents on each dated order,
full sale allocation and no overlapping locks. No borrower fee or LO commission on a purchase.
Use `aggregator` for any approved product, `cash` or `swap` for GSE fixed 15/30 and `ginnie`
for approved government production. The government product requires the existing FHA/VA program.
Rural adds a USDA housing review, separate from business and farm programs.

Read `cases[].mortgage.history` for lock, settlement, funding and delivery and
`engine.profitability(state,{dimension:'channel'})` for identifiable production. Other activity
stays unassigned in that cut. HFS basis includes borrower fees or a purchased premium.
The sale bid includes the servicing release and guarantee adjustment. Do not add them again.
The next month delivers covered swaps, retaining uncovered AFS pass-throughs with cash
equalization. Ginnie pools sell through with a limited buyout tail. Stage 7 adds the separate retention election below.

## Phase 9 Stage 7 mortgage servicing

Run `pnpm sim:run --servicing-example` for an invented bank in cents. The JSON includes delivery,
custody, claims, six independent price and stress curves, monthly company results and a trailing close.
Read `engine.businesses(state)`, `engine.profitability(state)` and `engine.statements(state)`.
Use `engine.previewServicing(state, order, {months: 12})` to compare with unchanged instructions.

1. Launch `servicing` or `servicingOffice` with the usual route and signed
   `servicing: {government: false, fairValue: false}` terms. Both need a separate servicer grant.
   Government scope adds another review. The licensed BHC operator needs its own capital and
   home license. Renew expired consent and commit the exact terms after an effective close.
2. Submit `{servicing: {id, month, policy: {retain: true, limit: 640000000, utilization: 1}}}`
   to the bank. Limit caps new monthly principal in cents. An external owner can instead bring
   a dated `contract` in cents to a staffed operator. Its principal, MSR and advances stay outside.
   Mortgage Sales governs recurring decisions. Neither automated mode can sign contracts.
3. A funded Stage 6 sale releases unless the complete delivery fits the mandate and available room.
   The example's first $542,963.75 sale includes $1,402.42 carry and costs $678.70 to deliver forward.
   Replace $2,714.82 release cash with $6,599.87 of rights. $542,968.04 cash + $6,599.87 rights
   − $538,891.52 carrying value − $1,402.42 interest = $9,273.97 gain. The commission was at closing.
4. On the next turn $3,794.02 collections = $3,680.90 remitted + $113.12 retained fee.
   $6,515.57 opening custody + $7,465.75 receipts − $554.84 disbursed = $13,426.48 external escrow.
   The custodian pays $9.85 float. The bank receives $2.71 ancillary income. No custody funding.
5. A business offer records terms only. Conversion winds down the original and requests partner
   review. Runoff stops additions. A separate `{servicing: {month, id, transfer: true}}` during
   runoff surrenders remaining rights for zero after the issuer window. Advances and insurance
   claims still collect. No marketplace transaction or presumed reinvestment.

The curves use $200,000 average principal, two seats and opening prices. At 25 bp with 2.5% late,
$487.50 annual performing fees plus $12 ancillary less $117.75 blended processing and $110
funding and loss allowance leave $271.75 per file before $28,000 monthly fixed and shared costs.
At 1,236 files the monthly deficit is $9.75. At 1,237 the surplus is $12.90. Above 3,000 files
add $3,000 monthly. The 5,000-loan recommendation conveys no authority or minimum.
These are steady cash economics. The accounting close also carries amortization, marks and actual FTP.


## Phase 9 Stage 8. SBA desk

Run `pnpm sim:run --sba-example` for JSON in cents. Only this invented bank changes stand-in
7(a) demand to 18% of its county deposits annually. `history` starts after funding and uses
zero-based turns. `lifetime` includes every company close. `line`, `company` and `statement`
cover the trailing window at runoff. `curves` is a separate forward cash exercise.

1. Use `approvals: ['sbaLender']` in Programs and offer `sba_7a` once approved. Existing
   approved commercial production can stay in portfolio. Launch `line: 'sba'` with the
   common route terms, complete reviews, renew expired consent and fund the exact
   `entityOrders` commitment on open books. USDA requires its own grant. The 504 first has
   no 7(a) sale. Consult `engine.businesses` for authority, staffing, quote and operating history.
2. The desk initially retains all principal. Send
   `{sba: {id, month, policy: {share: 0.75, fee: 0.0125, utilization: 1}}}` to sell up to
   three quarters of each eligible guarantee at closing with 125 bp servicing.
   `engine.previewSba(state, order, {months: 12})` takes the inner order. Loan Pricing modes
   use prior closes. Policy pauses on uncovered prior losses and Delegated also caps sales
   at 75%. No mode signs a purchase. Check `engine.programs` for balances in dollars and
   `engine.profitability` for closed earnings and supporting program and cohort balances.
3. In the fixture the application is at 0, launch at 1, renewal at 10, funding at 11 and
   instruction at 12. Seven prior completions qualify at 18. Three files for $2,318,938.52
   deliver $1,743,220 of guarantees. $1,848,639.42 cash + $11,255.10 rights − $1,770,750.53
   allocated cost = $89,143.99 gain. $575,718.52 stays on book before the deferred discount.
4. Sign runoff at 30. A separate `{sba: {month, id, transfer: true}}` can surrender a
   performing investor book for zero. Both the last close and the settlement after current
   collections and credit must be clean. New arrears or a claim refuse the whole order.
   A full payoff leaves nothing to surrender. Check `refusal` in the monthly row. There is
   no transfer charge on refusal. Servicing and claims continue until discharge or a new
   successful instruction. The bank retains credit and its annual lender charge even after
   a transfer. An offer records terms only.

### Independent 7(a) cash checks

A $200,000 file has $150,000 insured, a $4,500 agency charge to the borrower and a $68.75
monthly lender charge at opening principal. At prime + 275 bp, ten years and 100 bp retained,
108.5 gives $162,750 cash. Relative cost is $200,000 × $162,750 / $212,750 = $152,996.47.
The $12,750 premium divides into $9,753.53 gain and $2,996.47 deferred yield on the $50,000
residual. Net cash funding is $37,250. Residual cost $47,003.53 less funding equals the gain.
The entire $2,996.47 stays deferred through delivery, even if all older loans pay off.
From the next turn `accreted` records yield on paying balances and accelerates prepaid basis.
For $1,200 deferred with 12 months left, one full paying month earns $100. Prepayment
of a quarter instead releases $300 plus $75 on the rest. Arrears suspend scheduled yield.
The last payment releases the remaining cents. There is no accrued interest at delivery.
At a flat 9% for a full paying month the bank earns
$375 on its residual and collects $1,125 for the investor side, retaining $125 and forwarding
$1,000. $10,000 principal paid early at that mix means $2,500 bank principal and $7,500
remitted. At 125 bp on the original sold amount the monthly fee would be $156.25, with
$31.25 above adequate compensation. Discount this excess monthly over at most 36 months.
Amortize the booked right with time and principal runoff. A surrender expenses the balance.

At immediate default before payments, 60% severity on the uninsured $50,000 costs
$30,000 of principal either way. Before sale $170,000 remains to liquidate including a
$150,000 purchase. With a $3,000 opening ACL and zero closing ACL that requires $27,000
provision. After sale the $47,003.53 carrying basis falls to $20,000 collateral value.
The $2,996.47 unearned discount offsets gross loss in `discountApplied`. The net charge-off
is $27,003.53, requiring $24,003.53 provision on the same opening and closing ACL. A later
$500 recovery reduces provision by $500 at the same closing ACL. The $150,000 agency payment
passes to the investor next turn outside bank cash. Current principal RWA
before fees is $80,000 held or $50,000 after delivery, with carrying adjustments in the
actual capital calculation. With $500,000 project cost a 504 first is $250,000 alongside
a $200,000 outside CDC debenture and $50,000 equity. No insured sale proceeds.

The liquidation split follows each identified loan. A $17,000 payment from $170,000 with
$150,000 insured includes a $15,000 guarantee purchase. A simultaneous final $1,000
from a sold residual is all collateral. Total $18,000 = $15,000 purchase + $3,000 collateral.
Only remaining pooled cash uses blended coverage.

### Forecast checks

Projected `estimatedFiles` use funded 7(a) volume divided by the configured $250,000 ticket,
rounded once across tiers, at least one for positive production and capped by available slots.
A tier carries its share of this workload. At 34 prior files, $500,000 in two new performing
files costs $12,000 payroll + $4,000 platform + $2,800 processing + $12,000 step + $100 ongoing
service = $30,900. Prior forecast completions may sustain earned PLP while performance and
approvals permit. Only actual `files` can qualify or restore eligibility. Save v78 and rule 21
require a new game under W9.

### Scale and payback

The one-seat W8 check uses a $250,000 ticket, a 3.5% net funding margin on retained loans,
half-year balances, $1,400 processing and six months of $50 service ($250 adverse).
Fixed costs are $144,000 loaded pay + $48,000 platform + $48,000 shared, with another
$12,000 per 36 annual files. Setup is $60,000 and the ramp takes six months. In the
central case $140,625 sold × 8.5% + ($109,375 × 3.5% − $250,000 × 0.45% − $187,500
× 0.55% + $140,625 × 1%) / 2 − $1,700 = $11,792.19 per file. Twenty files miss by
$4,156.20 and 21 clear by $7,635.99. Twenty remains advice. The live quote uses route
terms, utilization and available allocated cost evidence. The closed books use actual
provision, amortization, matched funding, direct costs and allocations.

Each row gives all annual whole-file crossings through capacity and the first sustained
payback month through month 60 at 25%, 50% and 100% volume. A dash means unattainable
within those limits. Normal capacity is 60 (15/30/60), adverse 30 (7/15/30) at 1.20%
loss. Premium and servicing move independently here to expose their sensitivities.
The transaction quote reprices for the retained fee, term and spread.

| Premium | Share sold | Fee (bp) | Normal crossings | Months | Adverse crossings | Months |
|---|---|---|---|---|---|---|
| 5% | 0% | 100 | – | – / – / – | – | – / – / – |
| 5% | 0% | 150 | – | – / – / – | – | – / – / – |
| 5% | 75% | 100 | 35, 36, 37 | – / – / 11 | – | – / – / – |
| 5% | 75% | 150 | 34 | – / – / 10 | – | – / – / – |
| 5% | 100% | 100 | 28 | – / – / 8 | – | – / – / – |
| 5% | 100% | 150 | 27 | – / 43 / 7 | – | – / – / – |
| 8.5% | 0% | 100 | – | – / – / – | – | – / – / – |
| 8.5% | 0% | 150 | – | – / – / – | – | – / – / – |
| 8.5% | 75% | 100 | 21 | – / 15 / 6 | 25 | – / – / 30 |
| 8.5% | 75% | 150 | 20 | – / 14 / 6 | 24 | – / – / 25 |
| 8.5% | 100% | 100 | 16 | – / 9 / 5 | 19 | – / – / 12 |
| 8.5% | 100% | 150 | 16 | – / 9 / 5 | 18 | – / – / 11 |
| 12% | 0% | 100 | – | – / – / – | – | – / – / – |
| 12% | 0% | 150 | – | – / – / – | – | – / – / – |
| 12% | 75% | 100 | 15 | – / 8 / 5 | 17 | – / – / 10 |
| 12% | 75% | 150 | 15 | – / 8 / 4 | 17 | – / – / 9 |
| 12% | 100% | 100 | 12 | 19 / 6 / 4 | 13 | – / 28 / 7 |
| 12% | 100% | 150 | 11 | 18 / 6 / 4 | 12 | – / 25 / 7 |

## Phase 9 Stage 9 Treasury management

Run `pnpm sim:run --treasury-example` from here for JSON. Money is integer cents, rates
and shares decimal, months zero-based. Use `engine.businesses(s)` for authority, templates,
terms, scale advice, capacity, last bill, sale indications and the interface list. Use
`engine.profitability(s,{span:'month'})` for booked results and the treasury and rental
schedules. For a draft use `engine.previewTreasury(s, order, {months:12})`. The signed
command is `engine.submitDecisions(s,{treasury:order})`.

1. Offer business checking. Sign a bank `treasury` case and commit after it becomes
   effective. Set the ordinary `service` policy for producer limits, staffing, price,
   growth and utilization. County awards during setup consume service capacity.
   Billing begins with delivered items. Unpaid awards never become $250 legacy contracts. Each interface needs its own dated `business` launch and
   `entityOrders` commitment. See `packages/sim/bin/treasury.ts` for all eight.
   Advanced remote capture uses the existing scanner feature. International wires
   require domestic processing. A Build interface specifies processing lanes and ramp
   on the funded team. Partner interfaces share their receipts before the desk split.
2. Submit terms against the **desk** id. For example, at index 19 in the fixture

   ```json
   {"action":"terms","id":1,"month":19,"terms":{"middle":0.025,"adoption":1,"concession":0.05,"sweep":"repo","fraction":0.4,"spread":-0.005}}
   ```

   Use `mmf` for external funds or `none` with zero fraction to unwind. The spread
   is over SOFR. Existing positions settle first. Payments use one representative
   month of overnight rolls. A run sends maturing funds out. An unfilled request
   leaves the difference in checking. Controls and cash restrict intake even below
   full capacity. No automation can sign a case, fund an interface or sell a book.
3. Use `{"action":"boxes","month":19,"terms":{"office":0,"capacity":100,"rent":1000,"mode":"manual"}}`
   independently at an open branch. Capacity zero pays forced releases. Policy and
   Delegated rents respect the ceiling. Staff mode and style changes also reach these
   operations. Apply `business` runoff before a `transfer` with desk id, month,
   counterparty and cost. Check the change log for acceptance or refusal.

### Independent checks in opening dollars

* Processing assumptions in `businesses/treasury.json` use low unit charges on bulk
  items and higher charges for individual messages, foreign review and paper handling.
  At list, $40 ACH + $35 remote + $25 positive pay + $45 lockbox + $25 reconciliation
  = $170 eligible. Two $15 wires, one $35 international wire and a $15 sweep = $80 hard.
  Ten equivalent sets give $2,500. The $15 item cost is $2 + $2 + $1 + $2 + $3 + $3 +
  $1 + $1 for those eight interfaces in config order, beyond $15 for desk servicing.
  The $100 monthly connection per interface covers fixed vendor access, distinct from
  installation and the shared platform. These are W8 judgments, not observed tariffs.
* At 6% funds and 50% credit, a single $100,000 eligible balance has $250 credit.
  A homogeneous client with $32 basic plus $170 eligible uses $202, pays $80 and
  loses $48 unused. At zero rate it pays $282. The live segment spreads balances
  around the mean, so a positive analysis collection can coexist with unused credit.
* Index 19 clears 21.309 mandates and bills 1.149 advanced equivalents. From
  $1,337,220.63 relationship cash, 40% rounds to $534,888.25 repo. The $802,332.38
  left gives $722,099.14 collected. At 1.952% the credit budget is $1,174.61.
  $73.52 basic + $227.28 analysis − $283.07 used = $17.73, split $0.13 basic
  and $17.60 incremental. $106.96 hard makes $124.56 incremental receipts.
  The $17.59 concession is already reflected. Of receipts $37.37 goes to the
  partner, leaving $87.19 before the $8.72 payout. No $250 flat fee on these clients.
* Debit checking and credit 2215. $545,804.34 pledged at 98% lendability supports
  $534,888.25. Debit 5215 and credit cash $1,962.97 at 4.40384686% divided by 12.
  Separately, $50,000 of free collateral at 98% fills $49,000 of $60,000, leaving
  $11,000 in checking. At 3% the expense is $122.50. Month 20 returns the prior
  repo. Of $1,465,699.37 in attached checking, 40% moves to an outside fund,
  leaving $879,419.62. At 4.32938645% divided by 12, $2,115.19 goes directly to
  customers. Month 21 receives $586,279.75 back into checking.
* At 19 the $1,063.60 desk, $800 interfaces, $339.96 workload, $22.45 processing,
  $37.37 partner share and $8.72 payout sum to $2,272.10 direct cost. $124.56 fees
  + $5,798.46 FTP − $1,962.97 interest − $2,272.10 direct − $899.33 allocated
  − $519.78 overhead = $268.84 line pretax. Treasury takes the opposite FTP.
* At $10 rent the target is 80 of 100 slots. One tenth of the gap fills eight.
  $80 less $100 space and $16 servicing loses $36 before allocations. Release
  all eight immediately for $200. Normal turnover carries no forced-release fee.
* Index 22 pays $1,070.51 desk notice plus $800 interface notice, retaining
  51.651 mandates. Transfer at 23 costs $120 with no proceeds. At 24 the team
  is discharged. Trailing $474.13 fees + $22,983.78 FTP − $1,962.97 interest
  − $21,379.79 direct − $8,812.79 allocated − $2,717.28 overhead = −$11,414.92.
  Company net equals statement net of −$1,043,127.81. RWA allocation moves the
  line to −$8,697.64 without changing company income.

### Treasury corrective cases

The `corrections` section of `--treasury-example` uses independent copies of the
invented fixture. All costs and receipts in the JSON are cents.

* `beforeActivation` reports 17.270 switches, no bill and no payout. With 100 opening
  clients, 50 prior signed flat contracts and 20% attrition, up to 40 remain. Serving
  50 including 30 converted leaves room for 20 legacy bills. Without signed work
  that number stays zero. Planning prices still appear in the standalone study.
* `zeroAdoption` pays $800 for access. It earns zero relationship benefit. At 19
  in the live example, all eight services deliver. Quality is one. Reach is
  1.14882 / 21.30896. Multiply by (2 − $124.56 / $351.83 − 0.005) for about 0.08847.
  Only used services count. A full analysis credit can coexist with real service.
* `domesticRunoff` returns $534,888.25 of principal, pays one $100 notice, keeps
  seven connections at $700 and collects $6.06 of incremental analysis with no hard
  wires or sweeps. With no domestic wire route, the bank rejects new foreign items.
  Losing the scanner similarly stops remote items. Existing mandates, access charges,
  ordinary queues and settlement continue. Blocked items incur no unit costs or
  fees. Restoring access resumes current activity without rebilling rejected items.
* `transfer` starts with $979,092.81 in available cash. Deduct $600 shared, $1,066.68
  desk and $800 interfaces. The $976,626.13 ceiling clears. A cent more or an $800
  excess fails, preserving 17.260 mandates and $75.37 of receipts. Other continuing
  desks reserve cash before transfers. Refused instructions expire at execution.

### Reading the price study

Each result contains all signed crossings, distance, capacity and half, three-quarter
and full utilization cases. A null crossing or payback means none within that capacity
or the 120 months. Recovery must persist through the horizon. In the zero-rate full
repo bracket, partner fixed $1,000 + $600 shared + $600 overhead + $800 = $3,000.
$250 × 70% × 90% − $30 = $127.50 per client. At 23, lose $67.50. At 24, earn $60.
Build adds $10,000 team and replaces $1,000 with $5,000 for $17,000 fixed.
$195 each leaves −$35 at 87 and +$160 at 88. The $1,000 step at 100 can reverse
the result. At 90% price Build earns $77.50 at 99 and loses $750 at 100.
The independent flat-curve scenarios use a $100,000 balance, zero, 4% or 8% rates,
full or no sweep, six-month ramp and $10,000 initial outlay. Stress halves capacity
and reachable demand, reduces adoption to 75% and raises costs 25%. Live desk
sensitivities instead hold the latest attachment mix, collections, FTP and allocations.

## Phase 9 Stage 10 — Agent cards

Run `pnpm sim:run --cards-example` from denovo. The invented bank uses no supplied
game. Money in the JSON is cents except CAC, which is opening dollars. Counts are
expected relationships and dates are zero-based months. See `packages/sim/bin/cards.ts`.

* File `business` with `line: 'agentCards'`, an issuer contract in `terms.cards` and
  the usual route. Quote a bounty in cents, 10–20 bps, acceptance and the first
  excluded intake month. Partner must name the same issuer and set bankShare to
  bps / 10,000. Build and Lift-out cover distribution only. Buy has no settlement.
  Authority alone earns nothing. Commit exactly the route exposure through
  `entityOrders` on a later turn, even at zero cost. An adverse projected funding
  mix can refuse the same commitment that succeeds in the live economy.
* Use the dated `service` policy for growth, price positioning, utilization and staff.
  `engine.previewService` compares the draft and applied plans. Manual advanced
  marketing lines take target `cards` and channels including `partnership`,
  `coBrand`, `search` and `mail`. Fee-business emphasis can target an offered card.
  Distribution means buying introductions, without operating an issuer rewards scheme.
  Search uses $15 a click and a judgment one response per ten clicks.
  Mail uses $0.65 per piece and 0.3% response. The respective starting costs
  per response are $150 and $216.67 before fit, fatigue, saturation and auction pressure.
* Inspect `engine.businesses(s).cases` for history, annual CAC and economics.
  `engine.profitability(s,{span:'trailing',method:'revenue'})` or method `rwa`
  includes the period's card evidence and the closed line. The ordinary marketing
  table measures media spend. Use the business evidence for all-in acquisition.
  Forecasts freeze rivals, use existing run rules and cannot manufacture votes.
* Stop intake with `business` runoff. After notice, request a dated `cardTransfer`
  with action `transfer`, desk id, the signed issuer as counterparty and cost
  in cents. Use `engine.previewCardTransfer` first. No sale is assumed. Cleared
  prior duties and available funds are checked at lock. A refused request
  requires a new instruction. Otherwise the existing customers run off.

### Audit the invented book

The assumptions are frozen judgments in `businesses/cards.json`, the cards
template in `businesses/service.json` and the fit matrix in `customers/marketing.json`.
A household slot models a primary wallet, with no inferred issuer file. At one
slot per participating household the contest cannot increase the county pool by
buying another channel. Ninety percent completion after approval and four in five
activations allow separate application fallout and dormancy. The base $75 transfer
is about four years of $1.47 monthly recurring income per active card. The $25
and $150 cases span roughly one and eight years. The base purchase estimate is
half a $2,000 monthly addressable wallet, with 2% returned. These are commercial
illustrations, not observed issuer agreements. Servicing costs cover bank inquiries
and compliance only. The partner keeps credit approval, funding, rewards, billing,
collections, losses and ownership.

The following checks put the judgments in operating units. They do not calibrate
the results to the acquisition range.

* Of 1,000 households, reserve 400 for non-use or ineligibility. Of 600 already
  served, 12 shop per month at 2% turnover. Constant turnover implies a 50-month
  mean life before service or satisfaction effects. A separate cross-sell bid
  of three per thousand eligible relationships each month competes for the same
  slots. At standard terms 100 organic applications yield 65 approvals,
  58.5 wins and 46.8 paying activations. At 15 bp an active wallet generates
  $17.64 per year. Over 50 months that is $73.50 before costs and discounting.
* Per $75 activation, $7.50 of staff incentive leaves $67.50 before other
  expenses. A partner takes another $18.75 and a co-brand takes $30 for
  access to its audience. The co-brand trades a lower $100 introduction cost
  against $125 for partnership and the higher success fee. No distributor
  earns a commission on an organic activation.
* A $5 review allows ten minutes of outside processing at an illustrative
  $30 per hour. Discount and premium positioning imply $5.56 and $4.55
  of assistance per application, with the same inverse effect on appeal.
  At that rate $0.35 allows a seven-minute inquiry per ten accounts a month.
  Partner access reserves half a producer's 5,000-account capacity and
  costs one fifth of the $5,000 monthly in-house fixed bill. At 1,500 accounts
  $525 of monthly variable expense is joined by a $500 support step.
  Bank hires use the existing local pay and staffing curves separately.

### Hand reconciliation

* Given 100 switches, AI, outside and bank weights 1, 1 and 2 give the bank 50
  organic applications. Twenty paid introductions leave 80 open and yield
  20 + 40 = 60 applications. Approval is 40 × .65 + 20 × .65 × 1.025 = 39.325.
  After 90% completion, ten slots bind both with and without the campaign.
  Attributed wins are positive, incremental wins zero and CAC undefined.
* With 100 active cards and ten newly activated, 100 × $2,000 × .5 = $100,000.
  Reverse $2,000. At 15 bp, $98,000 pays $147. Add ten × $75 once for $897.
  The $89.70 incentive is expense. In isolation $1 million qualifying at
  10/15/20 bp pays $1,000/$1,500/$2,000 before bounty and costs.
* At index 12, 68.62788 applications → 44.72912 approvals → 40.25620 wins.
  Of these 0.96918 attach to existing households. Activation gives 32.20496
  active, 8.05124 inactive. $33,202.05 less $664.04 gives $32,538.01.
  $48.81 residual plus $2,415.37 bounty debits 1690 and credits 7190 by
  $2,464.18. The next settlement debits cash and credits 1690. No second income.
  $2,000 media + $194.50 disclosure + $353.76 review + $136.75 distribution
  + $241.54 acquisition incentive = $2,926.55. Total direct expense also
  includes $4.88 remaining incentive, $1,030.96 access and $14.53 workload,
  giving $3,976.92. Shared platform $600 enters the allocation pool once.
* Year two earns $31,280.99 bounty plus $3,888.57 residual on $2,592,380.87
  qualifying after $52,905.74 returns. Round each close independently.
  $24,000 + $2,359.34 + $4,681.10 + $1,565.79 + $3,128.11 = $35,734.34
  acquisition spend. Divide each close by its marketing price index.
  $34,226.66 / 79.35345 = $431.32, above B §8. The independent $30,000 /
  100 example gives $300. Do not divide by 95.86818 attributed accounts or
  all 521.34981 eligible wins. Build and lift-out also assign payroll in
  proportion to applications among applications and completed service tasks.
* $35,169.56 − $140.94 FTP − $49,914.49 direct − $45,164.27 shared −
  $4,325.13 overhead = −$64,375.27. Switching to $37.74 RWA overhead gives
  −$60,087.88. ALM keeps the opposite FTP. Small allocated capital makes
  return ratios extreme. Consolidated NI under either method is −$1,054,264.17.
* Index 24 stops intake, pays one $1,070.77 notice, settles $3,229.55 and
  earns $528.71. The $1B transfer fails at 25. Another $476.03 is earned on
  surviving use. Index 26 settles it and returns service for $120. Zero duties
  at 27. The service transfer never pays for a card loan.

### Read the study

The 162 rows vary one input at a time, with organic and distribution comparisons,
three scales and normal/adverse operations. Each row reports crossings on both
sides of every step, distance, attainable status after demand loss, and sustained
payback through 120 months at half, three-quarter and full use. Null means no
crossing ahead or no durable recovery. Acquisitions in ramp include net growth
and replacements. The independent partner case has $1,000 monthly access and
$600 platform, before any further overhead. The $500 step starts at 1,500.
The live curves freeze current allocated costs, channel mix and settlement funding.

The original 700–850 account estimate credited every account with an active
wallet and omitted application review. Per open account, monthly income is
.8 × ($1.47 + .02 × $75) = $2.376. Less 10% payout, $0.35 support and
.02 × $5 / (.65 × .9) review leaves about $1.6175. The independent quotient
$1,600 / $1.6175 gives 989.2. At 989 the rounded loss is $0.34 and at 990
the gain is $1.29. Keep the original miss. The adverse organic case crosses
at 1,345, falls below zero at 1,500 and recovers at 1,766, outside a 2,500
desk's halved demand. At 25% paid introductions and 2,500 slots, a $150
bounty moves the first crossing to 1,131 and durable recovery to months
3/2/1 across the three utilization paths. Separately, $70 per application
gives 2,061 accounts and only full use recovers, in month 3. At 75% wallet
share the crossing is 2,429, with no durable recovery in the horizon.

All six live curves have null distance and payback. At the full normal
capacity of 2,500 the 10/15/20 bp cases lose $7,167.55/$6,227.15/$5,286.77
monthly. With 25% higher costs and 1,250 attainable clients, losses are
$9,174.78/$8,704.58/$8,234.39. These sensitivities do not change the contract.

## Phase 9 Stage 11 — Own cards

Run `pnpm sim:run --issuing-example` in denovo. This invented game starts with
the agent contract, authorizes a new bank line and submits a separate commitment.
The command prints JSON. Inspect `closes[].issuing` for counts, prior obligations,
cents and rates, `books` for consumer then business, `years` for acquisition and
`reports` for the two trailing allocations. `study` contains all crossings through
capacity, the next profitable distance and three 120-month paths per case.
`economics.curves` uses the live team's installed base, terms, allocation and cost.
Test independently with `pnpm exec vitest run packages/sim/test/issuing.test.ts`.

A launch uses `terms.line = 'ownCards'` and `terms.issuing` as in
`packages/sim/bin/issuing.ts`. The player's processor quote includes expiry,
processor acceptance, rates, business share and optional co-brand. The optional
conversion names a live funded agent and its releasing issuer. Without release,
do not request conversion. No loan purchase is implied. The signed processor
and distributor remain separate from recurring `service.lines[].issuing` policy.
Use `previewService` on a draft. Read `businesses`, `profitability`, the decision
digest and credit views after applying it. Own cards have one new-business funnel
across both products. Keep the ordinary loan pipeline closed to independent card
orders. Existing debit, checking analysis and ATM controls have no pricing effect
on this network. All examples below are invented.

### Hand bridges

- In a 100-applicant pool the top three tiers approve 15 × .95 + 25 × .85 +
  35 × .65 = 58.25 before channel effects. At 90% completion that gives 52.425
  openings, 41.94 active and 10.485 dormant with sufficient room. At opening prices,
  $60,000 consumer income and an 8% T3 line give $4,800. A scheduled 10% raise
  gives $5,280. A subsequent 10% cut gives $4,752. With $1,000 owed that leaves
  $3,752 available. A cut below principal cannot repay the debt. Each existing
  line pool shrinks with attrition before review. Only new accounts get today's
  income multiple. At 8% prime the reference spreads give 21% and 19% APR.
- 100 open, 80 active, 44 revolving and 36 paying in full. At 50% of a $2,000
  wallet each would spend $1,000 in a neutral month before product and reward
  effects. December at 1.20 gives $96,000 across 80. A $50 annual fee gives
  $4,000 on activation and $3,500 at renewal if 70 of those survive. Dormant
  accounts have lines but no spend or fee. Reviews and fees use expected cohorts.
- $1,000,000 net gives $18,000 / $20,000 / $22,000 credit interchange at
  1.8% / 2% / 2.2%. Rewards are $0, $10,000, $16,000 or $20,000 at none,
  1% cash, premium or 2% cash. On the 2% interchange example subtract $1,500
  network, $2,000 processing, $1,000 purchase fraud, $2,000 distributor at
  90% bank share and $2,000 optional brand share. Premium leaves −$4,500
  before interest, funding, credit and operations. Separately, $1M gross with
  $20,000 returned removes $400 of 2% income and $200 of 1% rewards.
  Post $9,800 expense and payable. Pay it once next statement or keep the debt
  through interruption. Returns precede settlement. No delayed disputes modeled.
- On $1,500 opening, $500 in grace pays in full with zero interest. The other
  $1,000 pays $300. At 20% APR, $850 average carried × .20 / 12 = $14.17.
  With $400 new net purchases, $1,500 + $400 − $800 = $1,100 before losses.
  New balances start in grace. Exclude arrears and use the existing cure entries.
  $10,000 charged off at 90% severity leaves $1,000 scheduled collections
  in months 6–24. A $1M consumer book at B's annual references loses $40,000
  through cycle or $105,000 at peak. These are calibration anchors, not monthly
  loss orders. Delinquency moves on actual funded cells.
- On $1M current drawn and $3M undrawn, credit stress EAD at 70% / 90% would
  be $3.1M / $3.7M. This is a scenario measure. Funded current RWA is $1M,
  unused contributes $0 under 6.1.2 and still enters liquidity stress. ASC 326-20-30-11
  excludes unconditionally cancellable future draws from off-balance-sheet credit
  losses. Funded lifetime loss follows forecast, reversion, tier, seasoning,
  arrears and monthly payment decay. At a flat 1% monthly hazard, 90% severity,
  $1,000 principal and 30% payment, the first two modeled monthly losses
  are $9 and $6.237 before further runoff and final rounding.
- With 500 surviving agent holders, 80% consent, T1–4 weighted approval 63.5%
  and 90% completion, 228.6 could switch. At 150 slots only 150 do. $25
  conversion cost × 150 = $3,750 before inflation, issue and application work.
  No replacement bounty. At 80% activation 120 may spend. If the issuer owed
  $500 at opening, settling it debits cash and clears 1690. Only remaining agent
  spend can earn a new residual. In the command, the first $169,610.51 gross
  less $3,392.21 refunds funds $166,218.30 of bank loans. The $1,249,314.57
  limit leaves $1,083,096.27 available. First provision and ACL are $865.11.
- Integrated payables requires an active commercial portfolio and funded treasury.
  Attach the separate `integratedPayables` module. With 10 enrolled checking
  clients but six active commercial cards, six × 100 items × $0.25 = $150 hard
  receipts and $30 unit cost at standard prices. The $100 interface still costs
  $100 when blocked. No second purchase or deposit. A raw 75% adoption target
  cannot attach clients lacking eligible checking. Release costs follow Stage 9.
- At month 35 the bank holds $1,278,662.26. Months 36–47 add $10,571,839.73 net,
  collect $9,534,325.60 and write off $15,874.95, closing at $2,300,301.44.
  $10,171.20 opening ACL + $29,752.95 provision − $15,874.95 gross losses +
  $236.51 collections = $24,285.71. Ledger figures are integer cents. Counts
  and acquisition dollars before the final division retain fractional precision.

### Independent operating budget

W8 estimated 1,100–1,600 accounts from about $9 contribution and $12,000 fixed.
The miss remains. Gross $800 less returns gives $784 monthly. Revolvers carry
$784 × .55 / .30 = $1,437.33, full payers $352.80. After half a payment the
interest base earns $20.8713 at 20.5%. Subtract $15.6637 for 6.5% funding and
4% losses on $1,790.13, add $7.84 interchange net of cash back, subtract
$3.528 network, processor and fraud, $0.35 servicing and $6 replacement CAC.
$3.1696 monthly before the $500 step at 1,500 gives a crossing at 3,944
(−$2.22 at 3,943 and +$0.95 at 3,944). The initial estimate understated
total funded balances and counted too much interest on transactors.
Even 5,000 slots do not repay acquisition and setup within ten years at base.
Premium pricing reaches 2,402 but adverse demand halves reachable capacity.
At 5,000 standard slots the no-reward crossing is 1,090 with full ramp recovery
in month 43. Premium rewards never cross. Changing payment to 15% crosses at
793 and recovers at 31, whereas 37.5% never crosses. See the JSON for each
approval, limit, wallet, revolve, loss, fraud, processor, interchange and CAC
shock. Price and cost sensitivities are illustrative. The budget normalizes to
a consumer statement, fixed FTP and replacement CAC, with no sale or tax credit.

### Close and reporting checks

For the issued example use months 36 through 47 inclusive. Carry fractional
accounts but round posted money to cents. These are separate principal bridges.

| Book | Start | Purchases after refunds | Payments | Gross loss | End | Available | End ACL |
|---|---:|---:|---:|---:|---:|---:|---:|
| Consumer | $852,536.71 | $7,047,893.23 | $6,355,498.91 | $11,167.97 | $1,533,763.06 | $3,692,148.44 | $17,443.68 |
| Business | $426,125.55 | $3,523,946.50 | $3,178,826.69 | $4,706.98 | $766,538.38 | $1,846,417.44 | $6,842.03 |

At 47 the limits sum to $7,838,867.32. Utilization is 29.35% and 29.34%.
The 6.75% prime produces 19.75% and 17.75% APR. For each of the 96 closes
check opening plus net less payments and write-offs against ending funded.
Carry previous ACL plus provision plus recoveries less write-offs. At runoff
disable additional draws, keep scheduled collections and clear the last payable.
Principal remains through 94 and the last recovery arrives at 104.

Use the existing bank and holding company chart mappings. Both books
feed RC and HC 4.b. Consumer principal 1434 feeds RC-C and HC-C 6.a,
business 1424 feeds item 4. Consumer $160,317.91 on 4135 maps to RI
1.a.(3)(a) and business $72,291.93 on 4120 to RI 1.a.(2). Both map to
HI 1.a.(1)(c). The bank's $211,436.79 on 7190 feeds RI and HI 5.l.
Fee detail is a management attribution within that total. Unidentified peer
fees stay outside the issuing estimate. Debiting rewards expense and crediting
accrued expenses creates one liability. Debit that liability on settlement.

The year costs $8,920.46 for applications and issuance, $24,000 for media
and $2,473.80 for disclosure. This Partner fixture has zero acquisition wages.
Deflate each month's cost before summing. $31,955.90 in opening dollars
divided by 60.759861 incremental wins gives $525.94. Absorb those costs once.
$78,350.19 including issuance, network, partner, processor, fraud and collections
plus $105,718.41 rewards, $26,473.80 campaigns and $16,978.85 fixed and unit
cost gives $227,521.25 direct. Interest plus fees less $78,780.84 FTP gives
$365,265.79. Subtract direct, $331,958.35 allocation and $29,752.95 provision
to get −$223,966.76 before overhead. Subtract $27,368.44 or $15,682.78.
Revenue allocation leaves −$249,457.57 after line tax. Divide by $196,075.96
to get −127.22% ROE. Add $31,715.52 operational capital to that denominator
for −109.51% RAROC. The $68,385.21 TTC memo does not charge income again.

### Issuing corrective cases

Use `pnpm sim:run --issuing-corrections` from denovo. The three invented checks
print cents and fractional expected accounts. For the regression suite use
`pnpm exec vitest run packages/sim/test/issuing.test.ts`. Save 83 and rule 26
record the close inputs for validation. No pre-beta migration. The comparisons
below use the same fixtures on 0750ce61 and the correction.

**Renewals.** With a $50 fee, months 12 and 13 earn $1,352.52 and $1,456.88.
At 14 either expire the processor or sign runoff. In both cases $744.57 of
earned rewards settle at 14. The survivors still have a billing history.
A renewal requires authority and functioning service on the anniversary.
Skip a disabled anniversary without later catch-up. Retain receivables,
credit losses, reward liabilities and recovery work.

| Months 14–25 | Expiry | Runoff |
|---|---:|---:|
| Removed month 24 and 25 fees | $1,052.79 + $1,134.15 | $415.66 + $411.47 |
| Corrected annual fees | $0 | $0 |
| Revenue allocation pretax before → after | −$28,375.77 → −$30,308.89 | −$27,055.52 → −$27,786.33 |
| RWA allocation pretax before → after | −$27,989.03 → −$30,175.97 | −$26,826.26 → −$27,653.39 |
| Group net before → after | −$954,064.88 → −$956,260.54 | −$956,429.23 → −$957,259.73 |

Revenue overhead falls $253.82 and $96.32 respectively. At group level
−$2,186.94 fees − $8.93 extra interest expense + $0.21 lower direct expense
= −$2,195.66. The runoff bridge is −$827.13 − $3.45 + $0.08 = −$830.50.
Group taxes were unchanged under both allocations.

**Integrated payables.** Issue 1% commercial, fund the add-on at 31 and read
the month 32 invoice. Commercial eligibility comes from the prior lock. In
the payables-only case 1.48985203175 eligible cards serve a potential
2.56383145147 checking clients. The deposit basis is $2,983,526.65 ×
1.48985203175 / 2.56383145147 = $1,733,738.48. At 90% collected, $1,560,364.63
× 1.652% / 12 = $2,148.10 earnings credit, down from $3,696.59. $95.35 basic
less $95.30 applied leaves $0.05. Use full precision until posting.
148.9852 items × $0.25 still earn $37.25. The interface remains $100.
Relationship value falls from 0.00179861 to 0.00104518.

Treasury FTP falls from $12,111.19 to $7,037.86. Revenue overhead falls
$524.67. Line pretax moves from $3,812.50 to −$736.16 by revenue and
$5,068.88 to −$4.45 by RWA. The internal funding offset cancels on the bank
books. Group NI changes by two cents from $9,448.79 to $9,448.77 after the
checking schedule settles the uncovered accounts. No principal leaves the bank
merely because attribution changed. With ACH also delivered, keep the full
$2,983,526.56 basis and $9,328.12 NI. Weight payables by its own eligible
fraction and ACH by its full reach. Combined value falls from 0.00622010 to
0.00491731. If the cards stop, ACH can continue for contracted clients.

**Recovery.** After four closes, save and restore both products. The only
grace amount in each tier is 45% of this month's funded purchases rounded to
cents. Older vintages carry zero. Check total funding against the loan flows.
Next-month interest is $1,486.68 + $671.87 = $2,158.55 and principal received
is $75,408.57 + $37,709.46 = $113,118.03. Erasing grace had raised interest
to $3,123.79 and cut payments to $65,621.33. Recovery now rejects that save.
Rebuild the APR from prime and the product spread, demand from seasonal and
stress inputs, approvals from the organic and paid channel mix and gross
purchases from qualifying dollars and the refund rate. The tests also change
a single cent of grace, shift it between tiers, and add equal amounts to
purchases and refunds while holding net purchases constant.

### Trust example

`pnpm sim:run --trust-example` runs catalog 24 against invented counties. Money is cents,
rates are fractions, and counts are expectations. The command prints study budgets, signed
terms, service closes, both trailing allocation views and the runoff discharge month.
Each county unit represents $250,000 at acquisition. A $10M custody ticket consumes 40 units.
Dividing original units by ticket size gives mandates. Market gains do not win clients.
One retirement sponsor counts once regardless of participant count.

Hand checks at standard pricing

* The blended floor ends at $400,000 and the tier floor at $300,000. At $6M the tiers
  earn $10,000 + $30,000 + $5,000 annually. Custody at 2–5 bp on $100M earns $20,000–50,000.
* At 17, 25 personal accounts bring $6.25M and half of $250 per account. Of $3,125 earned,
  $3,062.50 arrives now. A disruption next month reverses the entire $62.50 claim.
* $100,000 invested 60/40 with equity down 25% and bonds up 5% ends at $87,000. $10,000
  of settled estate proceeds earns $200. A 100-person plan earns $500 for a whole month.
  Internal management on $400,000 at 20 bp adds $66.67 for the month, zero new assets.
* In each row deduct transferred and departed money, distribute and withdraw from retained
  balances, include contributions and allocated market P&L, then add new awards. Collective
  holdings are included in managed money. Only fees move into bank books. Claim movement
  plus cash equals signed income. See the dated Stage 12 table for the operating case.

The independent study uses two seats at national pay, a $100,000 commitment and six-month ramp
for its frozen personal case. At two seats the $410,000 team costs $541,200 loaded per year.
Desk and shared platform cost $79,200, controls $19,200 and annual examination $7,500.
At 240 accounts add $18,000 step expense. After incentive and file cost each contributes
$2,580 per year. $619,200 less $665,100 leaves a $45,900 annual deficit. The live curves use
actual payroll, capacity, signed terms, latest allocations and claim FTP. A null distance or
payback means no achievable crossing or sustained recovery within the modeled range.

#### Trust corrections

The same command includes the collective interest roll-forward in each row's `fund`.
The interest stays inside managed AUM. Opening + subscriptions + investment return
− releases for underlying withdrawals and distributions − departures − transfers
equals the closing interest. Only delivered service earns a fee. An operational
interruption does not withdraw an investment or create a second market return.

* At month 51, $14,812,198.91 − $1,481,219.90 leaving − $57,252.80 released
  − $208,350.20 market loss leaves $13,065,376.01 in collective interests.
  No subscription, transfer or new fee. Of the old $755.94 claim, $748.38
  arrives and $7.56 reverses. Month 102 releases the last $79,408.85.
* At month 50, 205.870116 original county units represent 146.036916 mandates,
  108.098013 participants and $50,356,907.49 of marked assets. The live curves
  report the exact close in `observed`. $37,789.15 income − $2.06 claim FTP
  − $155,579.68 direct and allocated expense = −$117,792.59 pretax.
* Live comparisons scale the signed book through its current size, keeping
  the current fee elections and delivered mix. Beyond it, price eligible new
  mandates using the observed ticket sizes, participants and internal holdings.
  Capacity scenarios hold current allocations and operating conditions fixed.
  `available` is false when the desk cannot quote a live expansion. The separate
  `study` and pre-launch quotes retain the frozen assumptions.

### Wealth example

Run `pnpm sim:run --wealth-example` from `denovo/`. Read the final JSON line.
The three banks are independent inventions. Amounts are cents, ages and dates
are monthly indices, account counts are expectations. In each example
`view` is the decision view after month 25, `reports` compares the two expense
allocations, `filing` shows the external classification and `history` continues
through runoff. The six live curves use the observed book, price only incremental
awards and hold the team and allocation fixed. A null crossing or payback means
none within capacity or the applicable horizon of up to 120 months.

* $100M × 0.008 = $800,000 annually. On one $6M mandate the marginal slices
  earn $10,000 + $30,000 + $5,000 = $45,000. Six $1M mandates earn $60,000.
  Half a month on the single award earns $1,875. Collect $1,837.50 and carry
  $37.50. Next month credit $0.38 and collect $37.12. Incentive $562.50.
  With 60% equity returning 10%, flat bonds at zero and one month of aging,
  $6M + $12,500 − $20,083.33 − $6,000 + $359,185 = $6,345,601.67.
  Prices lock on admission. Annual tiers apply per like mandate within each
  ticket, vehicle and price cohort. Partial service scales both principal and
  mandate count. The mark starts after the award month.
* $100,000 eligible provider revenue yields $30,000–40,000 to the bank.
  Month 25 gross $26,053.97 × 35% rounds to $9,118.89. The provider keeps
  $16,935.08. Reverse $1.86 of the prior $186.49, collect $184.63 and
  $8,936.51, carry $182.38. Income $9,117.03 equals cash + ending claim
  − opening claim. Fees less $0.75 FTP, $4,003.74 direct, $2,346.99 allocated
  and $975.54 overhead give $1,790.01 pretax. Only the referral share net
  of credits enters 5.d.(1). No bank advisor payout or provider securities.
* Private banking opens month 25 with $31,323,602.04. Subtract departures
  $415,843.56, add $64,391.16 contributions, deduct $106,232.87 distributions
  and $30,907.76 withdrawals. No awards. Equity loses $382,718.80 and bonds
  gain $47,339.84. End $30,499,630.05. $24,209.67 billed less $4.95 credits,
  $2 FTP and $131,783.17 loaded expense gives −$107,580.45 pretax.
* The holding company's registered subsidiary has $12,058,921.86 including
  $4,823,568.75 in proprietary funds and $2,411,784.36 in models. Allocate
  $203.19 within $9,528.87 advice, add $812.77 distinct fund management
  and reverse $1.58 for $10,340.06 in 5.l. Payroll $35,657.56, payout
  $3,102.49, administration and review $8,783.80, platform $8,569.56 +
  $600 and servicing $420.69 sum to $57,134.10. Add $48.36 outreach.
  Subtract $57,182.46 from $10,340.06 for −$46,842.40 pretax.
  $200,000 initial equity plus three $150,000 equity votes precede runoff.
  No fresh bill in month 26. The month 27 successor takes $11,416,384.94
  with consent. Costs discharge at 28. A failed vote, cash shortage or
  unpaid balance can prevent discharge. No support or automatic acquisition.
* In the independent `study.paths`, two seats cost
  2 × ($140k + 0.5 × $60k + 0.1 × $170k) × 1.32 / 12 = $41,140 monthly.
  Add $8,000 platform, $600 shared, $1,200 controls and $1,500 at 200 units.
  Each $250k at 80 bp retains $1,400 annually after payout, less $96 upkeep.
  $52,440 × 12 / $1,304 needs 483 units, beyond 240. At 600, monthly
  surplus is $12,760. Full use repays $100k plus six-month ramp at 24.
  At 35% the provider route needs $3,000 × 12 / ($700 − $96) or 60 units.
  The 30% and 40% cases need 72 and 52. Keep the misses against the frozen
  70–105 prior. Inspect every transition in `crossings`, the next profitable
  distance, capacity result and three sustained recovery cases per curve.

### Wealth corrections

Run `pnpm sim:run --wealth-corrections` in `denovo/`. The last line contains
four invented comparisons. All money fields are integer cents. The examples
use the same open-book service engine and prior-close authority as the game.

* `mixes` tests an offer of 10 households × 80% undisputed × 75% retained = 6.
  If the fraction of dollars in $6M mandates is L, expected households per
  $250k unit are (1 − L) + L / 24. Divide household bids by this figure.
  For 0%, 50% and 100% large, 6 households need 6, 11.52 and 144 units, or
  $1.5M, $2.88M and $36M. At 50%, 5.76 small and 0.24 large accounts sum to six.
  Twelve advisors and 10% monthly switches isolate conversion. All three
  mixes also win 21.424273 cross-sales, 0.162019 professional introductions
  and 0.028271 marketing clients apiece. With two advisors and the original
  market, 52.146398 units buy only 2.172767 large accounts. All sources
  share the county's available switches. Avoid counting provider-only
  accounts as existing bank relationships.
* `commission` isolates the date boundary with an empty qualified desk.
  On 100 units ($25M), steady monthly advice earns $16,666.67. Withhold
  $5,000 incentive and $3,800 fixed and unit cost for $7,866.67 contribution.
  When commissioned, 40% in a 20 bp fund earns another $1,666.67 before
  rounding the combined charge. $18,333.33 − $5,500 − $3,800 = $9,033.33.
  Early awards keep their original service. With $20k upfront, a one-month
  ramp, half-period billing and 15% referrals at $300, payback at half,
  three-quarter and full use takes 11/6/4 months early vs 9/5/4 when ready.
* `expiry` quotes after month 16, expiring at 18. Only 17 remains billable.
  The 135 and 180 unit standard paths previously showed 24 and five months
  to recover. Both now report null. `paybackMonths` is the eligible horizon.
  `fundReady` requires both a signed election and next-month readiness.
* `provider` adds an optional signed `network.review` with `afterMonths` and
  `minimumAssets` in cents. Review the prior close once. Until then, cap
  the recovery horizon at the review. Equality satisfies the contract.
  Below the minimum the provider terminates before the next contest.
  At 15, $25,710,725.66 misses the four-close $100M contractual floor.
  At 16 subtract $2,571,072.57 departures, add $48,207.61 contributions,
  subtract $77,931.60 distributions and $23,139.65 withdrawals, add
  $359,854.28 equity and $34,447.63 bonds. The provider retains $23,481,091.36.
  The bank collects $101.10 and credits $1.02 on the $102.12 prior claim.
  One $1,678.38 termination cost, no fresh fee, final discharge at 61.
  A concurrent bank exit settles once. Agreements without the clause have
  no asset minimum. The $100M general recommendation remains advisory.

At month 25 in `--wealth-example`, changed relationship attribution leaves
assets and fees unchanged. Private direct expense falls $0.38, allocations
rise $5.71 and revenue-based overhead rises $0.33. Total expense rises $5.66
from $131,777.51. RWA-based pretax falls $5.33 to −$105,095.05. Networking
and RIA pretax and all independent planning results are unchanged.

### Brokerage example

Run `pnpm sim:run --brokerage-example` from `denovo/`. The last JSON line
includes the signed partner example at month 25, allocated results, RI detail,
six live curves, the independent worksheet and the final discharge. Cents,
annual decimal rates and expected account counts. All scenarios are invented.

Sign `wealth.network.brokerage` with a networking launch or a separately
reviewed conversion. Omit it to keep the Stage 13 referral agreement.
`bin/brokerage.ts` gives the complete elections. A signed program needs a
positive participation fraction and evidence of approval. The initial
agreement reserves the features and their sequence. Schedule dates assume
continuous readiness. Each `after` counts operating months from equities.
The three-month lead accrues only with authority, staff, funding and working
controls. Margin follows options and cannot cover more accounts. Annuities
add a license review to the original filings. The bank still needs the
board vote, unexpired consent, a funded commitment, staff and technology.
Active program lists in a statement describe that close. Current restrictions
and the next review can prevent intake even after a good month.

Use the ordinary `service` edit with a month and a line containing `id`,
`policy` and optional `brokerage: {rate, free, ltv}`. Manual takes the entered
values. Policy caps the rate at the share of prior SOFR in configuration.
Delegated also chooses free data and adjusts LTV for a backlog, collateral
calls or weak capital. Styles and set-all affect staffing mode. Preview with
`engine.previewService`. Signing, converting, renewing, committing, restarting,
exiting and a qualified, consented transfer remain player actions.
The provider cannot transfer unsettled positions, live bank exposure or
margin through a service instruction. Outside securities stay off RC-T.

#### Independent cash checks

* One established $250,000 account with no opening cash or returns allocates
  $25,000 to cash. A 25% managed election invests $56,250 of the remaining
  $225,000. At 80 bp the monthly fee is $37.50. It receives one mark inside
  the client balance. The model bills fees separately from custody principal.
  Two $5 orders and 2 × 25% × 25% option contracts at $1 give $10.13 after
  rounding. A quarter subscription at $20 adds $5 when paid. Free research
  still costs $1.50 at base prices. A 25% annuity election on a new $250,000
  admission moves 5% × 25% × $250,000 = $3,125 to the insurer. The upfront
  commission is $93.75 or the annual 25 bp trail starts at $0.65 per month.
* Two equal $300,000 cash positions with one linked depositor already at
  $240,000 in the same ownership category leave $10,000 + $250,000 insured
  and $340,000 exposed. Evidence is required. For an unchanged $25,000
  sweep at 2%, monthly interest is $41.67 paid outside next month.
  A 4% one-month transfer rate less 5 bp option cost gives $82.29 of FTP
  with a Treasury offset. A last-day exit still costs half a month's interest.
  Run withdrawals come from the remaining balance after normal departures.
* On $100,000 of qualifying collateral, a 15% haircut and 60% LTV permit
  $51,000. Half drawn at SOFR 4% plus 2% earns $127.50 on a full month.
  $25,500 unused over three years at 1 bp gives $7.65 before overlay.
  The funded loan uses ordinary grid credit and lifetime allowance. A
  separate $100,000 dealer block supports $40,000 at 50% initial and 80%
  utilization. In the test an 80% decline leaves $20,000 in each block.
  Each sells $20,000. The provider bears its own $20,000 shortfall. The
  bank retains the unsatisfied claim. From $250,000, $50,000 after the
  decline less both sales leaves $10,000. Crypto has a separate outside
  position, levered return proxy and volume halt. A $1,000 token position
  with a 10% equity decline loses $300 and crosses the 25% halt threshold.
* The live close has $25,414,731.88 outside plus $2,796,951.94 on deposit
  = $28,211,683.82. The outside amount includes $24,229.77 cash, $37,580.34
  unsettled, $18,752,453.32 equities, $252,809.59 crypto and $6,347,658.86
  managed. Another $204,879.88 of insurer contracts is excluded. The bank
  earns 35% × $19,500.32 = $6,825.11. The provider keeps $12,675.21.
  Less $1.40 reversal gives $6,823.71, also $6,827.11 cash plus $136.50
  closing claim less $139.90 opening. Interest $5,540.52 less $4,747.45
  expense plus $7,531.43 FTP and $6,823.71 fees less $2.16 provision,
  $42,201.93 direct costs, $89,285.81 allocated and $1,612.98 overhead
  gives −$117,954.67. The second allocation gives −$116,611.43.

#### Scale and limits

The independent worksheet runs 1,728 paths over tickets, trades, shares,
sweep rates and cash fractions, advisory adoption, line usage, expense stress
and supervision. For the lean comparator, $2,700 monthly fixed divided by
($25,000 × 2% / 12 + $10 × 35% − $8) gives 72.65 units before rounding.
72 lose $24 and 73 earn $13.17. Rebuild to 120 units in six months with
$5,000 upfront and no sweep spread in the first quarter. Sustained recovery
is month 13. This comparator omits local seats. Its 65–90 and 6–15 priors
do not promise recovery for a staffed bank. Read every crossing in
`study.paths`, including reversals at cost steps. Live curves hold the current
recurring mix per unit, bank spreads, loss experience and team fixed, adjust
new orders for price and stop at the known authority horizon. Uncommissioned
add-ons earn no assumed benefit. Actual accepted volume still requires county
demand. Preserve negative and unattainable results.

### Brokerage corrections

Run `pnpm sim:run --brokerage-corrections` in `denovo/` for an invented
four-close crash, alternative ownership files on the same close, partial
and full advisory invoices and the fully managed comparison. Amounts are
cents. Run `--brokerage-example` for every study path, incremental quotes,
both overhead allocations and the complete exit.

* A service line accepts `linkedDeposits`, the verified same-category cents
  per linked owner for the edit month. The signed file covers the initial
  placement. After that, send the current balance each month, including
  zero when confirmed. Omission or `null` leaves linked sweeps uninsured.
  It changes the insurance calculation and run exposure, never the deposit
  principal. The example refreshes $240,000 at month 25. The simulation
  cannot identify individual owners in the pooled retail book.
* On a $25,000 performing draw with $20,000 of pledged stock left, the
  bank receives $20,000 and retains a $5,000 deficiency. The specific
  allowance is $5,000. Track the claim inside 30, 60 and 90 days past due.
  With no collateral remaining, charge it off against the allowance on
  the next close. No new draws while it is unresolved. Ordinary defaults
  still use the existing loss model, capped to available sale proceeds.
  A 99% departure from a $100,000 pledge leaves at most $1,000 for sale,
  even with $250,000 of new client assets. An uncovered default creates
  no second claim on the dealer's block or a departing customer's stock.
* A new $56,250 managed position bills $28,125 × 0.8% / 12 = $18.75
  on admission and $37.50 for a full month. The marginal schedule scales
  both the ticket count and fee basis. For the mixed-price test, two
  established invoices of $47.75 and $57.25 pay 35% × $105 = $36.75.
  Less two at $8 handling and $1.50 data leaves $17.75. Two more premium
  tickets bring the total invoice to $219.50. The bank gets $76.83,
  leaving $38.83 after handling and data. Free subscriptions still cost
  $0.75 on admission and $1.50 for a full month at base prices.
* Full robo adoption leaves no self-directed orders once commissioned.
  In the one-unit, two-order, 35% lean path with no sweep or loan, the
  worksheet crosses at 54 instead of 51. At 120 units, $30M × 0.8% / 12
  × 35% less $2,700 and $960 leaves $3,340 per month. Keep the first
  three months of equity trading. Recovery remains month eight. Across
  the study there are 778 crossings, 1,010 unattainable paths and 622
  sustained recoveries. Its trades are realized activity sensitivities.
  The live quotes use separate admission and continuing invoices, with
  signed rates on installed positions and offer rates on additions.

### Agency example

Run `pnpm sim:run --agency-example` from `denovo/`. Read the final JSON line in cents.
This invented national bank forms a parent, issues parent equity, elects FHC status,
applies for the home classes, renews consent and separately capitalizes and commits
a one-producer subsidiary. Compare the month-40 statement, both allocation methods,
the six live sensitivity curves, the independent study and the last three runoff closes.
The two-seat test retains arrears on the same $500,000 capitalization.

* Sign `terms.agency` with `protection`, `localAgency`, `limitedAgency` or `agency`.
  See `bin/agency.ts` and `test/agency.test.ts` in the sim package. Give the home state,
  product premium weights totaling one, producer classes, expiry, appointed carrier,
  acceptance, consent and disclosures. Dates use the first excluded month. Credit
  contracts require the consenting retained material loan IDs. Standalone debt protection
  uses the contract class, credit insurance requires licensing. A county below 5,000 is
  only a national bank proxy. Never infer state powers from it. A bare legacy authority
  without a distribution agreement writes nothing.
* Put `agencyId` and the named `carrier` on an ID 28 annuity election only for direct
  distribution via a funded, appointed life agency with `annuities` signed.
  Optionally sign its alternate by name in `replacement`. Without a direct election, the
  networking split remains. The broker subtracts the premium once. For a 25% election,
  5% placement on $250,000 sends $3,125 to the insurer. At 3% upfront, $93.75 goes
  into the selected channel, $32.81 for a 35% network share. A 25 bp annual trail
  instead earns $0.65 on one fully delivered month. No new counted agency client.
* A dated service edit changes growth, utilization, price and hiring. Growth and
  capacity are $2,000 premium units. The price of a policy stays with the vintage.
  `agencyTransfer` needs a dated counterparty, successor qualification, consent
  and cost in runoff. No credit file transfer. Conversion signs a separate review.
  A Buy proposal's incoming amount is annual agency revenue, never available cash.

#### Agency hand checks

1. $300,000 personal coverage at $1,500 per policy is 200 expected policies,
   or 150 premium units. At 13.5% the carrier owes $40,500 plus $1,500 on meeting
   its $200,000 monthly placement threshold. The desk retains $14,700 at 35%.
   Collect $11,760 and pay $4,116 to producers. Of $2,940 due next month,
   $29.40 reverses and $2,910.60 collects. A $600 cancellation with 11 months
   left returns $550 through the carrier and claws back $25.99 from the desk.
2. Two loan files split $1,000 equally between credit and externally backed
   debt protection. $500 at 15% and $500 at 12% give $135. At simultaneous early
   termination, each of four $250 allocations returns $229.17 through the carrier.
   Rounded commission reversals of $34.38 twice and $27.50 twice total $123.76.
   The lender has no benefit proceeds or new recovery assumption.
3. On $200,000 of anniversary premiums, 89% retention places $178,000. If the
   75% carrier withdraws, $133,500 moves at renewal to the remaining appointment.
   Separate midterm cancellation and county contraction reduce actual retention.
4. Independent base at 1,242 units has $207,000 monthly placements and $30,015
   gross including override. Deduct $10,505.25 payout, $16,666.67 fixed, $1,863
   service, $800 step and $170.78 replacement cost. The result is $9.30.
   See the integer-cent study in `agency-economics.ts`.
   The $3M scale is advice. Study capacity is an independent productivity
   sensitivity. Live curves retain actual team, signed mix and the earlier
   contractual stop. Unknown peer exposures have no imputed yield.
5. On $100,000 placed in the example mix, personal P&C earns 13.5% of $40,000,
   commercial P&C 16% of $30,000 and life, health and benefits earn 18%, 10%
   and 6% respectively on $10,000 each. That totals $13,600 before splits.
   Neither carrier reaches its override threshold. A 75% primary appointment
   accounts for $10,200 of the total and $2,040 of the $2,720 closing claim.
   If it fails next month, reverse that $2,040 and dispute $6.80 of the $680
   remainder. The alternate pays $673.20. At 35%, producers earn $235.62 on it.
6. At month 40, $723,774.92 in force plus $93,530.71 placed less $48,910.92
   expired and $1,349.70 cancelled leaves $767,045.01. Renewals are included
   once in placements. Of 19.469 eligible relationships, 17.328 renew.
   Carriers return $763.73 to clients. Collect $10,176.14 now and $2,518.60
   on the opening $2,544.04 claim. Reverse the other $25.44. The closing
   claim is $12,720.18 less $10,176.14, also $2,544.04. Deduct $103.89 in
   clawbacks from collections. Both income and net receipts are $12,590.85.
   On $12,694.74 collected, producers earn $4,443.16. Add $10,372.97 payroll,
   $4,483.07 fixed and administration, $846.20 variable including media and
   $600 shared. Expenses of $20,745.40 leave a loss of $8,154.55. No assumed
   sale proceeds. For the independent base, 25% cost stress moves the first
   profitable volume to 1,595 units, 95 above the recommended scale. The
   $3M book loses $1,289.58 a month with no sustained recovery in 60 months.

### Agency corrections

Run `pnpm sim:run --agency-corrections` for the independent check of the
invented month-40 close above. The final JSON line gives cents, the observed
paid share, all crossings, distance and three recovery cases per curve.
A null distance means the book cannot break even within its funded capacity.
A null payback means the ramp has no sustained recovery within the review window.

* $50,000 of new placements represents 25 premium units. Divide $20,000 by
  $1,500 for personal, $15,000 by $6,000 for commercial and $5,000 each by
  $1,800, $4,800 and $20,000 for life, health and benefits. That gives 19.90278
  expected policies. At $1,720.51 per paid win, acquiring them all through media
  would cost $34,242.93. The paid fraction was 0.0060535255, or 0.120482 wins,
  so the actual bill was $207.29. New prices change this conversion. With no
  paid wins the quote retains the campaign expense as fixed. At 383 whole units
  the standard steady monthly estimate changes from a loss of $16,502.87
  to a loss of $10,491.55. Compare the actual month, with admissions and
  renewals, separately.
* An invented all-paid personal desk uses $30 per acquisition, or $40 per unit.
  The installed book pays 13.5% less a 1% dispute on the deferred fifth, then
  35% producer cost. Each month deduct $1,000 fixed, $1.50 service and $0.16
  claims administration per unit, plus 11% annual replacement. At 79 and 80
  units the desk earns −$7.05 and $5.53. With $3,000 setup and 25 units a month
  to 100, the first positive balance at month 2 reverses. The cumulative balance
  reaches −$3,228.08 at month 12 and −$145.16 at 24. Recovery holds from 25.
* Four $1,000 credit contracts come due. One loan is delinquent, one is exiting,
  one was repaid and one is current. Only the current loan can renew. At 89%,
  place $890 and earn $133.50. A surviving ineligible loan keeps its remaining
  signed term. Earlier payoff still triggers prorated cancellation and reversal.
* For direct annuities the original carrier retains principal. Its failure on
  a $100 fee after $80 cash and $28 payout reverses all $20 outstanding, with
  zero subsequent cash or producer payout on that claim. A signed alternate
  can accept new money only. A $3,125 replacement placement earns $93.75
  upfront or $0.65 for a full month of trail. Neither earns on the failed book.
* After expiry submit `business: {action:'relicense', id, month, evidence:
  {state:'CA', licenses:['casualty','life','health'], expires:100}}` on the
  suspended example. The state and classes must match the original. Filing
  at 32 costs $4,500 in opening dollars once. Ordinary review is due at 35.
  Grant permits a separate player `restart` at 36. Original consent renewal
  stays a separate action. After runoff and discharge use a new ID, launch
  mandate, approvals and funding. The old desk and claim history stay intact.

### Equipment leasing

Run `pnpm sim:run --equipment-example` and `pnpm sim:run --batch-a` from
`denovo/`. Read the last JSON line. Currency fields are cents except
`shared.marketing` and county `footprint` in dollars. The first uses an
invented stand-in market with positive lease demand. The second uses competing
banks, county markets and a funded parent. Neither changes a shipped seed.
`--entity-books` still exercises an operating subsidiary without a production
mandate, including its separate tax return and secured financing.

* Submit a dated business launch. Choose `equipment` (bank), `leasing`
  (operating subsidiary) or `leasingCompany` (BHC subsidiary). Example
  `terms` for the bank at month 1 with the next ID and manual loan pricing

  ```json
  {
    "line": "equipment",
    "route": {"mode":"build","producers":1,"platformCents":10000,"rampMonths":3},
    "lease": {"ticket":12000000,"months":36,"residual":0.1,"option":"return",
      "vendor":{"name":"dealer","accepted":true,"share":0.6,"expires":100,"dispute":0.02}}
  }
  ```

* A partner requires a matching vendor. Omit the vendor for relationship-only
  origination. In Partner mode the externally arranged share uses the indirect
  dealer risk proxy. Each bank or operating subsidiary program adds $180,000
  of annual compliance need at opening prices under 6.3.8. Volume stays in
  the rolling review after exit. Other routes source referrals and underwrite
  internally. The modeled monthly payment buys completed introductions.
  Expense this marketing service on delivery. The originating fee paid by
  the borrower earns over the term. There is no second dealer reserve.
  A funded bank or operating-company dealer takes one of the same twelve
  slots as ordinary partner programs. Acceptance and commitment in either
  order respect the ceiling. Expired vendor evidence cannot become effective.
  After empty runoff a fresh mandate requires its own review and funding.
  Appendix B's scheduled amortization is the contractual schedule. The product
  file's 5% CPR is the pooled early termination proxy.
  Options are `return`, `purchase` or one `renew` extension.
  Eight-month consent may lapse while the plan or notice is under review.
  Renew explicitly. Wait for effectiveness and another turn, capitalize a
  company first, then submit the route's full `commit` via `entityOrders`.
  Buying and offering a book create proposals only. An authorized conversion
  signs a new partner and vendor, leaving the original files in runoff.
* Submit `lease: {month,id,policy:{utilization:1,review:true,modify:true}}`
  to set the workload ceiling, material review election and workout policy.
  `loanPricingLevel`, `loanStandardsLevel` and tier limits use `equipment_lease`.
  Read `engine.businesses(s).cases[i].equipment`, the equipment section of
  profitability, and `engine.previewLease(s,order,{months:2})`. A freeze
  delays hiring. A bar requires cure and explicit restart. Runoff permits
  `lease: {month,id,successor:{name:'Servicer',approved:true,acceptsArrears:true}}`
  after unpaid costs clear. This outsources collection, with title, credit,
  tax and residual risk unchanged. Re-entry after discharge needs a new mandate.

#### Equipment hand checks

* At zero interest $1,200 less $120 residual gives 36 × $30. A sale at par
  less 5% realizes $114 and a $6 loss. A zero bid loses $120. Purchase collects
  $120 once. Renewing $120 gives 12 × $10. If $30 of the last $150 is delinquent,
  80% pays $24 and renews $96. The $30 remains in workout. With no cure, 40%
  severity leaves at most $18 in delayed proceeds. Two defaults of $1,000
  and $2,000 charge off $3,000, with at most $1,800 recovered and no return.
* On $1,200 at 6% with $6 paid up front the initial carrying value is $1,194.
  Immediate payoff collects $1,200 plus $12 termination, earns the remaining
  $6 fee and releases all $1,194. With no residual and a zero fee the first
  month's yield on $1,200 at 6% is $6. Interest stops on missed balances.
  A $6 fee taxed immediately adds $1.62 of gross timing difference at 27%
  before the valuation allowance. The same difference reverses as the fee earns.
* With two identical $1,200 machines, one skips the penultimate $30.
  Carry $180 in arrears and $150 current. If a quarter of arrears cures at
  maturity, collect $30 + $15, return $120 + $30, and hold $135 in workout
  including $90 residual. Default at 40% severity leaves $81 recoverable.
  A late cure after extension settles the expired balloon separately.
* At month 23, $1,277,171.20 opening plus $216,055.89 equipment less $1,080.29
  fees, $31,407.57 principal, $5,436.89 early basis and $332.42 charge-offs
  gives $1,454,969.92. Face $1,461,663.30 less net leaves $6,693.38 timing
  difference. With $5,742.91 ACL that gives $3,357.80 gross deferred tax
  before valuation and jurisdiction rounding. The $128,583.86 dealer share
  costs $1,285.84. $7,532.18 income less $5,460.90 performing FTP, $1,013.76
  provision, $21,946.36 costs and $48,281.12 allocated leaves −$69,169.96.
  Replace that allocation with $52,118.17 for −$73,007.01.
* On the company example the first net investment is $153,039.59 less
  $765.19 signing fee. Cash flow shows −$152,274.40 investing, with $424.84
  provision added back in operations. Advance fees enter prospective pricing
  over observed investment months. Actual booked funding stays at its owner.
* `independent` checks both live quotes using a separate cash budget.
  `allocated[].paths[].index` identifies matching `study.paths` inputs at
  the two frozen prior monthly allocations of $48,067.71 and $51,907.27.
  Compare 45 and 46 crossings to 317 before overhead. Renewal spreads
  replacement and servicing over the original life and extension, with
  zero sale proceeds. The residual amortizes during the extra twelve months.
* Read `methods[].curves` and `study.paths[].curves`. Distance is from the
  whole-file count, null when no higher crossing exists and zero if profitable.
  Payback requires staying nonnegative to the last modeled month. The positive
  control uses one full producer, $240k ticket, 36 months, 5% residual, no
  dealer, 6.75% coupon, 4% funding and 40 bp loss. $126k average × 2.35% / 12
  plus ($1,200 − $600) / 36 less $12 servicing gives $251.4167 per active
  file. Against $20,500 fixed, 81 lose $135.25 and 82 earn $116.17. At 130
  active, cumulative earnings cover the $3,000 setup from month 45.

#### Batch A reconciliation

`--batch-a` uses invented favorable filing odds and splits competing banks'
commercial balances between C&I and leases. The agent contract authorizes
conversion before own issuance. At 62 read `shared`, `allocations[].byLine`
and `other` together, including central costs and eliminations. Payout is
inside expense. $718,345.78 interest plus $364,391.95 other income less
$69,900.64 funding, $37,454.21 provision and $1,155,146.30 expense gives
−$179,763.42. Reconcile the two allocations to `statement` and `change`,
and compare `facilities`, `spending`, `pools`, `duties` and `collateral`.
Five specialist seats include two in leasing. The equipment share of
commercial marketing is $251.70. Month 63 interrupts new production; since 28 December 2026 (9.36.15)
of mortgage banking, servicing and guaranteed lending too: that month
mortgage capacity is nothing and pretax income −$655,582.07, where it was
−$649,167.60. At 150 the guaranteed principal held is $162,453.59.
Servicing adds $895,073.16 at 67 while equipment runs off.

`unfunded` at 150 retains $262,248.82 of SBA principal and $251,762.31
of unpaid Agency expenses. A zero client count leaves the payable intact.
For an existing leasing or Agency subsidiary in runoff, submit a fresh
`entityOrders` capitalization capped at the prior unpaid amount. Normal
authority, cash, capital and liquidity restrictions still apply. The
invented owner funds the arrears at 151. The following month pays the
creditor. `cured` shows the discharged Agency and `exit` at 270 shows
the last SBA principal cleared. Servicing transfer conveys no credit
exposure. Save 93, rule 36 refuse incompatible older state.

### Broker-dealer subsidiary

From `denovo/`, run `pnpm sim:run --dealer-example` with Node 24 and
pnpm 12.26.0. Read the last JSON line. The invented national bank uses
favorable reviews to exercise application, renewal, capitalization, a
two-producer Build and monthly service. Amounts below are dollars. The
command emits cents, decimal rates, fractional client equivalents and
zero-based month indices. `bin/dealer.ts` contains the complete decisions.
Use `--brokerage-example` and `--brokerage-corrections` for the independent
Partner route and `--batch-a` for the predecessor run without the dealer.
Save 95 and rule 38 reject incompatible saves. No seed changes.

#### Opening and operation

* Sign `brokerDealer` with a permitted parent and a qualified Wealth
  contract. Include `dealer` with SEC, SIPC, principal, representatives,
  segregation, control, accepted clearer and supervised brokerage terms.
  The agreements are evidence assumptions. No public register lookup is
  simulated. Follow the review due dates in `view`. On ordinary dates
  licensing takes three months and FINRA six in parallel. The $5,000
  application is a filing expense. Renew lapsed consent explicitly.
  Six further months for new business put this example at filing + 12.
  At settlement $1.5M cash for equity creates a parent investment and
  child equity of $1.5M, eliminated together on consolidation. Commit
  $10,000 separately. The capital floor alone cannot cover the commitment.
* Elect features at signing. Start with equity orders. Options need
  suitability and supervision. Margin follows options, with three
  operating months per step. Managed accounts require registration.
  Crypto custody remains outside. An annuity election needs a license,
  suitability and one effective placement. With an Agency link, only the
  licensed recipient earns the commission. Bank SBL stays in ID 26.
  Policy caps the sweep rate using the last SOFR. Delegated can also
  change research terms. Check staffing overrides, queues and utilization
  before increasing intake. A style change cannot sign a release.
* Month 36 has $21,847,308.97 in equities plus $7,396,296.46 in managed
  custody. Add $12,030.47 segregated, $297,798.21 outside crypto,
  $43,782.19 unsettled and $3,275,212.40 swept for $32,872,428.70 of
  client assets. $36,712.99 of prior pending sales settled. These are
  customer positions, with just one bank liability for the sweep.
  The $500M indicator is false. The dealer is operating.
* Of the sweep, $1,002,076.83 has coverage evidence and $2,273,135.57
  remains exposed. A linked owner with $240,000 already held in the same
  category has at most $10,000 left on a $25,000 sweep. Without the
  monthly follow-up `linkedDeposits` attestation, assign that owner zero
  proven room. The sweep requires agency title, ownership and records.
  The bank applies brokered funding restrictions, concentration, run
  exposure and shared liquidity room. Two desks share one product.
  With $100 at 2% and $300 at 4% held flat, the rate is 3.5% and the
  expense weights are 2 to 12. Split a $4 FTP credit $1 and $3.
* $945,142.56 equity less $119,854.93 rounded-up haircut on $799,032.85
  performing debits, $189.40 claims and $43,782.19 pending sales gives
  $781,316.04 net capital. Required capital is $250,000, leaving
  $531,316.04 excess. At $20M of debits the requirement becomes $400,000.
  Cash is just $145,920.31. There is no new advance room. Fund a breach
  with authorized parent equity and apply for explicit restart.
* A $100 pledge supports at most $50 initially. On a $40 debit and a
  75% price fall, maintenance permits only $18.75. Sell $25, charge $15
  to provision and earn no interest on that call. Repeat independently
  on two lots for $50 cash and $30 loss, no remaining principal. A
  verified cleared $1 receipt next month debits cash and credits
  provision $1. Set `service.lines[].receipt` to
  `{"chargedMonth":37,"paid":100,"verified":true,"cleared":true}` for a
  month-37 charge. A larger-than-loss or stale receipt fails. No scheduled
  proceeds. Monthly marks approximate continuous calls. Departing clients
  pay only from the sale of their marked, controlled pledge. Outstanding loans use
  average performing principal at SOFR plus 400 bp, reset monthly.
* Month 36 principal starts at $807,186.21, sells $8,153.36 of collateral and ends at
  $799,032.85. Dealer interest is $5,570.57. The invoice combines $963.45
  orders, $87.56 execution, $5,294.19 advice, $780.85 crypto, $2,343.75
  annuities and zero paid research. Of $9,469.80 billed, $9,280.40 clears
  today. Collect $166.69 of $168.37 due and reverse $1.68. Cash fees are
  $9,447.09 and earned fees $9,468.12. Producers earn $2,840.94. Clearing
  and custody cost $689.60 inside direct expense. Margin interest never
  enters the fee invoice.
* Line pretax combines those fees and interest, $12,052.71 FTP less
  $5,025.21 bank interest, $55,549.17 direct including $2,840.94 payout,
  $77,884.81 allocated and $2,230.65 overhead. Result −$113,598.44.
  With $739.90 overhead the result is −$112,107.69. Revenue allocation
  leaves −$113,653.89 after $55.45 attributed tax. The two legal returns
  keep their own loss limits. Treasury offsets funding and the signed
  pools offset common cost. Keep $430,869.14 economic capital and
  $17,042.62 operational risk distinct from net capital.

#### Delivery and continuation

Submit `service.lines[].delivery` with the target's policy in the dated
service command. An example for the second desk as source follows.

```json
{"source":2,"provider":"outside","authorized":true,"release":true,"accepted":true,"consent":0.5,"portable":0.8,"disputed":0.25}
```

In `delivery`, month 37 refuses. Month 38 pauses new source trading to
clear pending sales. Both transfer zero. A fresh submission at 39 limits
movement to 50% × 80% × 75% = 30% of eligible retained clients and to
free target capacity. Small tickets $940,036.26 plus large $313,345.42
leave and arrive at exactly $1,253,381.68. The remaining $28,337,870.33
still earns the provider $553.59. The delivered portion has zero partner
share. The combined sweep is $2,823,548.83 + $5,465,577.91 = $8,289,126.74.
Prior claims stay with the original signer. A mismatched price, encumbered
book, managed mandate, annuity, crypto or unresolved servicing duty blocks
this simplified delivery. No cash proceeds or forced sale of those books.

In `batch.active` at 92 the incumbent sweep $5,750,716.65 and dealer sweep
$4,554,609.29 equal $10,305,325.94. Bank credit $1,950,474.97 and dealer
margin $281,400.32 use separate collateral. The provider earns $21,312.35.
By 94 dealer runoff leaves no margin or dealer sweep. The bank still holds
$6,124,754.15 for the original provider. Customer positions and claims
survive a failed handoff. Use a dated `wealthTransfer` with consent, a
qualified successor and funded cost once clear. Continue servicing until
all duties and payroll clear. Fund past arrears by fresh equity only.

#### Scale comparison

`view.wealth.brokerage.sensitivities` holds installed signed prices and
quotes additional tickets. Each allocation has six live misses, including
stress. `study.paths` compares both routes on a common cost basis at
$80,115.46 or $78,624.71 monthly shared cost. A separate annual worksheet
checks every integer sign transition and 120 months of ramp balances.
Check `crossings`, `distance`, `capacity`, `atCapacity` and `cases`.
A null distance means no attainable break-even. Sustained recovery requires
nonnegative cumulative earnings including setup through the horizon.
The quote starts with stated equity and holds seats constant.
For a dealer, sustained payback also requires funding throughout. It assumes flat markets and
continued authority, abstracts from tax and uses a loss allowance. See the
actual close for elections, realized losses and liquidity. These figures
are illustrative, with no filing yield inferred.

Each method has 144 Partner and 864 owned paths. All miss, including
$50M capital and up to 20 producers. The best result at capacity loses
$47,926.39 monthly at 2,400 units, premium pricing, eight trades, 2%
sweep, 25% margin election and no managed allocation. Keep both W8 misses.
The separate Stage 14 lean example crosses at 73 and pays back at 13.

#### Stage 17 W13

Original implementation at `d2f26908`. See [corrective runs](#stage-17-corrective-w13) for the current version.

20 December 2026, Linux x64 AMD EPYC 9V74, four CPU quota, five visible,
16 GiB, Node 24.22.3 and pnpm 12.26.0. Data 2026-06-30-ba8e91da0b.
The control copy of `denovo/` included frozen dependencies. Checked
all 1,251 tracked files against the Git object IDs at f0e6c075. The
same implementation ran W13 and stage verification. Ran serially with
no other test load. Power mode unavailable. Two quota throttles totaling
32.881 ms. Command `pnpm sim:run --months 120 --budgets --strict`.

| Round and revision | Exit | Hash | Mean / max quarter ms | Forecast median and 15 samples ms | Preview median and 15 samples ms |
|---|---|---|---|---|---|
| 1 f0e6c075 | 1 | c58c467d841d4490 | 253.61 / 730 | **152.51** · 207.21, 205.99, 191.89, 160.29, 159.47, 152.51, 143.62, 142.60, 133.64, 132.69, 153.23, 199.13, 145.99, 141.56, 152.30 | **176.24** · 211.16, 183.83, 183.51, 199.86, 204.50, 155.48, 155.11, 175.69, 176.24, 160.76, 208.96, 175.80, 177.21, 159.99, 158.40 |
| 1 Stage 17 | 0 | c58c467d841d4490 | 234.89 / 433 | **132.20** · 150.06, 146.03, 148.19, 138.68, 128.45, 125.31, 122.85, 142.12, 134.40, 130.06, 124.83, 124.04, 168.62, 132.20, 106.72 | **164.45** · 142.01, 178.51, 168.48, 151.89, 164.47, 149.20, 130.06, 144.53, 164.45, 155.62, 150.69, 167.62, 188.16, 171.08, 167.80 |
| 2 f0e6c075 | 0 | c58c467d841d4490 | 231.11 / 438 | **114.54** · 166.03, 126.31, 122.69, 121.19, 130.49, 114.20, 116.79, 113.71, 112.92, 115.07, 106.80, 106.35, 104.02, 114.54, 110.45 | **143.60** · 139.11, 153.44, 163.32, 167.30, 172.37, 143.57, 166.57, 139.91, 143.64, 136.09, 146.84, 136.81, 130.40, 136.40, 143.60 |
| 2 Stage 17 | 0 | c58c467d841d4490 | 229.06 / 647 | **118.54** · 145.56, 125.60, 118.95, 122.42, 115.68, 146.00, 118.54, 111.91, 110.10, 116.04, 113.50, 109.15, 111.80, 121.73, 120.23 | **139.48** · 150.86, 139.48, 136.87, 157.43, 147.99, 134.93, 138.86, 143.58, 147.20, 135.81, 130.70, 136.15, 175.83, 144.89, 132.17 |
| 3 f0e6c075 | 0 | c58c467d841d4490 | 250.07 / 498 | **117.85** · 148.70, 131.61, 117.85, 114.88, 125.13, 122.61, 111.24, 125.38, 114.44, 124.14, 153.74, 109.34, 107.49, 108.52, 106.43 | **141.03** · 153.74, 151.97, 161.34, 137.97, 138.18, 127.90, 127.55, 142.11, 130.76, 139.81, 181.45, 141.85, 141.03, 144.12, 133.62 |
| 3 Stage 17 | 0 | c58c467d841d4490 | 227.93 / 657 | **129.35** · 139.71, 136.41, 119.47, 163.33, 158.36, 122.91, 117.84, 115.59, 168.36, 173.26, 134.05, 120.39, 129.35, 119.43, 119.79 | **145.47** · 154.60, 141.31, 143.02, 149.33, 145.47, 126.76, 128.65, 135.75, 132.15, 131.29, 161.56, 177.26, 155.07, 153.46, 148.15 |

Every run reported 25.4 MB against 40 MB. Only the first control missed
strict forecast. All three candidate runs passed. The middle forecast
rose 117.85 → 129.35 ms (+9.76%) and preview 143.60 → 145.47 ms (+1.30%).
Both remain below the 20% regression limit. Mean month 250.07 → 229.06 ms.
Median maximum quarter 498 → 647 ms (+29.92%). The individual maxima
overlap (438–730 and 433–657 ms) and the highest was on the control.
No repeatable quarter-specific dealer workload appears in this inactive
replay. These maxima do not identify a cause. Retain the variance, the
prior 166.24 / 180.18 ms control results with two strict forecast misses,
and reference-machine follow-up. No change to timing allowances.

### Broker-dealer corrections

Run `pnpm sim:run --dealer-corrections` alongside `pnpm sim:run --dealer-example`.
The first uses branches of the same invented close for each comparison.
Read cents on the last JSON line. The worked example above now uses the
corrected rules. Historical results at `d2f26908` remain in 24 §7.

* In `conversion.markets` compare a portable fraction of 80% with zero
  from the same checkpoint. Of $1,253,381.68 received, $444.28 was cash
  and $124,893.88 was already swept. Mark the other $1,128,043.52 under
  the same retained-position cash flows as the original desk. The net
  stock change on these tickets is ±$337,547.36 at ±30%. With delivery,
  total client assets are $60,349,972.20, $81,099,430.83 and $101,848,889.46
  at −30%, flat and +30%. Each is one cent below its undelivered control
  from separate ticket rounding. The two market effects match exactly.
  Keep the signed price and age. A delivery confers no other election.
* In `conversion.files` the shocked tickets finish with $90,942.64 swept.
  The recipient reports zero existing linked balance. With the source
  missing, at $240,000 and at zero, proven insurance totals $32,870.12,
  $55,891.47 and $81,427.92 respectively. Use the smaller available linked
  room, zero if either file is missing. Keep unrelated coverage separate.
  The one $6,011,713.79 deposit includes both desks in all three cases.
  Refresh the remaining linked evidence monthly. Defer during a run.
* In `shocks` begin with $799,032.85. At −95% sell $25,216.95 on the
  departing pledge and $226,952.62 on the continuing pledge. Cash
  $252,169.57 plus provision $546,863.28 clears principal. No interest.
  At −100% both sales are zero and all principal is lost. Flat runoff
  realizes $799,032.85. Neither a departure nor a lower loan target
  proves a payment. A verified next-month $1 receipt reduces the prior
  charge by $1. The exit test rejects early transfer and follows the
  fresh, qualified handoff through discharge on both saved branches.
* In `history`, month 36 has $531,316.04 net capital excess but just
  $145,920.31 operating cash. Before advances reserve commitments, tax,
  arrears and the cash floor, then check the capital minimum and all
  deductions to the last cent. Exclude this month's proceeds. Without
  help cash reaches zero at 41 with $6,569.08 unpaid. At 49 the suspended
  firm owes $335,394.13 and capital is $20,331.66 short. No automatic cure.
* In `study.paths[].cases[].funding` and live owned curves, liquidity and
  capital dates count from one. Track cash and equity at the subsidiary.
  Only group contribution includes the bank's sweep and shared allocation.
  `additionalEquity` is peak unmet need if funded in advance. A shortfall
  leaves `payback` null. `conditionalPayback` assumes that equity and
  requires cumulative earnings to stay nonnegative through the end.
  For $1,000 setup and +$600, +$600, −$300, +$100, +$100, first recovery
  is 2 and sustained recovery 4. If $1,100 is due against $1,000 capital
  excess, $100 needs approval before month 1. No capital counts as income.
  The best registered full-scale quote runs short $3,194,800 in month 11
  and needs $10,398,600.96 through 120. Per allocation 288 owned paths
  have zero capacity and another 262 exhaust funding at their last case.
* `positive` is a separate invented check with 20 producers, $150M capital,
  2,400 units, eight trades, 2% sweep, 50% margin participation and no
  managed accounts. Revenue allocation crosses at 1,471 / 1,459 / 1,448
  units and RWA at 1,467 / 1,455 / 1,443 for discount / standard / premium.
  Standard revenue goes from −$304.51 at 1,458 to +$40.77 at 1,459
  ($364.75M). All six recover at month 20 at capacity without added equity.
  Keep this outside the registered grid and frozen W8 bands.

#### Stage 17 corrective W13

20 December 2026. Linux x64 AMD EPYC 9V74, four CPU quota, five visible,
16 GiB, power mode unavailable. Node 24.22.3, pnpm 12.26.0 and data
`2026-06-30-ba8e91da0b`. Verified the control copy against all 1,257
tracked files under `denovo/` at `d2f26908`. Frozen dependencies.
Ran `pnpm sim:run --months 120 --budgets --strict` three times per
revision in alternating order without simultaneous builds or tests.

**Initial corrective implementation, failed W13.** Two quota throttles
totaled 9.318 ms. All six saves displayed 25.4 MB. The third candidate
also missed strict forecast. Forecast 117.56 → 142.09 ms (+20.87%),
preview 143.31 → 154.35 ms (+7.70%). The stage check started serially
after replay and was stopped early (exit 143) when the comparison failed.

| Round and revision | Exit | Hash | Mean / max quarter ms | Forecast median and 15 samples ms | Preview median and 15 samples ms |
|---|---|---|---|---|---|
| 1 d2f26908 | 0 | c58c467d841d4490 | 225.21 / 480 | **113.51** · 170.99, 126.77, 118.41, 115.27, 120.66, 114.07, 112.73, 113.51, 111.01, 112.23, 116.28, 106.85, 108.83, 113.17, 112.18 | **143.31** · 155.18, 143.31, 151.95, 147.96, 142.04, 131.61, 141.70, 141.94, 125.18, 125.47, 138.05, 175.31, 148.92, 148.80, 152.18 |
| 1 Corrected | 0 | c58c467d841d4490 | 231.77 / 413 | **142.09** · 204.15, 166.34, 142.76, 151.46, 156.99, 135.98, 133.53, 132.72, 124.33, 144.47, 156.86, 142.09, 133.94, 127.35, 139.45 | **162.70** · 205.27, 193.87, 209.01, 157.69, 201.81, 155.72, 159.24, 162.70, 157.69, 170.16, 201.63, 190.51, 161.18, 152.77, 144.02 |
| 2 d2f26908 | 0 | c58c467d841d4490 | 236.38 / 442 | **122.58** · 154.40, 139.03, 129.27, 128.08, 140.52, 130.33, 122.12, 119.52, 116.78, 122.58, 118.85, 114.81, 120.68, 118.77, 124.41 | **148.06** · 176.93, 148.06, 145.93, 155.51, 155.93, 149.28, 141.15, 141.31, 146.76, 194.62, 159.05, 147.81, 151.57, 143.65, 145.52 |
| 2 Corrected | 0 | c58c467d841d4490 | 229.35 / 530 | **118.61** · 153.82, 148.71, 150.63, 126.69, 118.12, 115.37, 126.17, 124.95, 116.44, 118.61, 119.45, 115.33, 112.64, 112.96, 117.29 | **149.81** · 166.29, 155.64, 152.03, 153.45, 177.66, 131.91, 134.79, 137.34, 142.38, 138.12, 137.76, 141.28, 191.35, 149.81, 151.75 |
| 3 d2f26908 | 0 | c58c467d841d4490 | 235.84 / 389 | **117.56** · 143.65, 135.39, 119.45, 124.67, 127.22, 118.59, 117.56, 115.22, 107.30, 112.47, 107.96, 109.49, 110.43, 111.27, 121.31 | **136.33** · 163.73, 134.90, 138.52, 140.53, 141.22, 132.50, 130.67, 133.03, 125.61, 194.55, 146.86, 131.16, 136.33, 141.61, 129.86 |
| 3 Corrected | 1 | c58c467d841d4490 | 239.94 / 416 | **159.15** · 159.15, 164.12, 179.67, 167.64, 172.08, 157.19, 153.79, 130.46, 119.04, 148.59, 137.35, 180.33, 131.43, 165.20, 199.61 | **154.35** · 220.08, 193.88, 181.34, 175.09, 199.70, 147.47, 151.15, 150.19, 154.35, 139.83, 146.97, 140.82, 180.07, 162.15, 143.98 |

A CPU profile on an invented 120-month bank without service cases showed
work in the common profitability and transfer calculations. Group loans
as the facts are built, assign sole-segment expenses directly, resolve
the overnight transfer rate once per close and finish allocations on
one owned copy per method. This preserves all months and all rows.
For the inactive example and the month-36 dealer, serialized 24-month
full and worker forecasts and both monthly allocations matched byte
for byte across the change. The invented inactive profile's middle
sample (42 forecasts, upper middle) moved from 112.02 to 110.33 ms.
The timing spread leaves the cause of the original spike uncertain.
No change to the forecast, preview or save gates.

**Final corrective implementation.** Same machine, command and control.
One quota throttle totaling 3.780 ms. This revision also ran the full
stage chain. Every exit was zero and each save displayed 25.4 MB.

| Round and revision | Exit | Hash | Mean / max quarter ms | Forecast median and 15 samples ms | Preview median and 15 samples ms |
|---|---|---|---|---|---|
| 1 d2f26908 | 0 | c58c467d841d4490 | 244.30 / 440 | **117.55** · 164.62, 163.48, 136.74, 117.55, 131.67, 114.95, 115.02, 111.27, 105.04, 114.31, 109.50, 128.10, 112.73, 121.64, 138.11 | **155.29** · 264.82, 159.28, 171.44, 145.31, 156.28, 144.80, 155.29, 143.49, 136.70, 198.81, 156.43, 140.35, 169.26, 136.38, 138.05 |
| 1 Corrected | 0 | c58c467d841d4490 | 226.77 / 476 | **110.90** · 130.59, 123.21, 122.53, 124.24, 112.69, 110.90, 110.75, 109.19, 105.90, 112.52, 108.82, 107.87, 107.26, 106.49, 114.07 | **140.78** · 143.58, 140.60, 144.45, 162.76, 140.78, 133.66, 130.50, 129.68, 130.08, 136.12, 131.78, 156.77, 146.10, 172.22, 145.15 |
| 2 d2f26908 | 0 | c58c467d841d4490 | 227.22 / 427 | **114.20** · 129.83, 127.81, 127.66, 121.94, 130.73, 113.42, 112.85, 113.47, 108.28, 112.51, 118.25, 112.08, 114.20, 111.42, 117.37 | **146.75** · 171.39, 151.50, 145.29, 147.37, 135.52, 144.78, 131.61, 146.75, 146.94, 193.76, 156.81, 150.88, 141.09, 133.90, 138.71 |
| 2 Corrected | 0 | c58c467d841d4490 | 215.55 / 495 | **106.60** · 138.82, 117.23, 115.93, 111.05, 111.27, 106.60, 106.64, 105.49, 104.53, 106.68, 102.68, 104.98, 102.59, 103.43, 105.02 | **143.35** · 145.55, 136.47, 133.13, 150.71, 143.35, 130.30, 143.07, 148.39, 158.39, 144.37, 142.50, 177.45, 155.16, 142.13, 138.49 |
| 3 d2f26908 | 0 | c58c467d841d4490 | 221.56 / 410 | **120.60** · 134.24, 141.32, 122.93, 121.03, 120.60, 115.66, 116.25, 111.65, 105.99, 112.44, 115.42, 118.22, 121.43, 137.81, 129.30 | **141.11** · 165.83, 157.71, 140.32, 144.54, 160.66, 126.13, 124.09, 131.00, 131.27, 127.81, 199.69, 150.97, 141.11, 141.70, 135.15 |
| 3 Corrected | 0 | c58c467d841d4490 | 218.06 / 442 | **112.69** · 131.98, 123.93, 160.77, 119.14, 121.87, 112.69, 112.61, 112.09, 105.66, 113.16, 112.48, 107.83, 109.33, 107.57, 127.45 | **137.29** · 151.78, 145.50, 137.05, 156.23, 137.29, 126.21, 127.18, 137.62, 131.59, 133.17, 132.72, 169.77, 167.90, 139.29, 131.12 |

Forecast 117.55 → 110.90 ms (−5.66%) and preview 146.75 → 140.78 ms
(−4.07%) passed the relative limit. Mean month 227.22 → 218.06 ms
(−4.03%). Median maximum quarter 427 → 476 ms (+11.48%), with all
six individual quarter maxima below 500 ms. Keep both series, the earlier
forecast misses and the Phase 12 reference-machine investigation.

### Correspondent banking

The worked sequence below records the original Stage 18 control. Use
[the corrective evidence](#correspondent-banking-corrective-evidence)
for current settlement terms, earned versus received interest, changes
from month 24, and the limits on attainable volume.


Run `pnpm sim:run --correspondent-example` in `denovo/`. The final line is
JSON in cents. The fixture, respondents and shocks are invented. It files
at 1, renews expired consent at 10 and separately commits the Build at 11.
It shows the active desk, all four reporting periods, both allocations,
the comparison grid, stress, losses, transfer and final discharge.

Use `business.terms.line = 'correspondent_banking'` and a bank route.
For example, the Build in `packages/sim/bin/correspondent.ts` includes

```json
{
  "route": {"mode":"build","platformCents":1000000,"rampMonths":3,"producers":1},
  "correspondent": {"domestic":true,"accepted":true,"reviewed":true,"expires":180,"limit":10000000,"placement":5000000}
}
```

An ordinary bank activity still needs the applicable reviews, adequate
capital, dated domestic file, operating capacity and funding. The $5B
indicator is guidance. Partner outsources processing, leaving the bank
responsible for the balances. A Lift-out competes with a finite roster.
Buy waits for Phase 10. An effective mandate alone books no business.
Reapply for a conversion. Pay for the new mandate separately after the
old one releases its obligations. Restart is explicit.

Use the service decision for the current month with the case ID, policy and
`interbank` field. A recall requests all available placements. Notices
identify **prior** respondent IDs and are consumed once. For example

```json
{"recall":true,"notices":[{"id":1,"status":"blocked"},{"id":2,"status":"draw"}]}
```

Use `current` to clear a block, `watch` to identify deterioration,
`withdraw` to end a relationship and `failed` for a failed institution.
An actual loan receipt after charge-off requires status `receipt`,
`chargedMonth`, positive `receipt` cents and `verified: true`. One receipt
per failure. The engine rejects amounts above charged principal. These are
evidence inputs. The engine cannot authenticate external documents.
A named, accepted `successor` on runoff takes the service. The bank
still owes its deposits, settlement arrears and commitments. There are
no assumed rights to transfer credit, collateral, proceeds or set-off.

#### Working the invented book by hand

* At 15, two domestic banks deposit $500,000 in total. Debit settlement
  cash and credit 2175. Place $100,000 at the two banks in 1130 and draw
  $80,000 to 1475. Each asset purchase reduces settlement cash. The two
  respondents together show a $500,000 claim, $100,000 deposit liability,
  $80,000 borrowing and $120,000 unused facility. Initial net cash +$320,000.
* EFFR 3.63%. Two times $40,000 × 3.88% / 12, rounded separately, gives
  $258.66 in 4140. Twice $50,000 × 3.43% / 12 gives $285.84 in 4215.
  $250,000 average deposits × 2.33% / 12 gives $485.42 expense in 5165,
  payable next close. Service earns 400 × $7.50 = $3,000 in 5.l.
  Gross counterparty settlement +$323,544.50 here and −$323,544.50
  there. Processing $400, servicing $200 and payout $150 are separate.
* One year at one basis point gives $8 funded and $12 unused reserve,
  $20 provision. Performing RWA = 20% × ($100,000 + $80,000 +
  20% × $120,000) = $40,800. No borrowing capacity against these claims.
  Gross first-month withdrawal and draw stress is $620,000 before any
  other funding demands. Give no credit for a future recall.
* At 23 there are 16 active relationships and two departed borrowers
  still under commitment. $4M due-to, $800,000 due-from, $720,000 drawn
  and $1.08M undrawn give $347,200 RWA. Cash from principal and interest
  $324,614.66 plus $24,000 fees less $6,310.42 prior interest payable
  gives $342,304.24, opposite the respondent file. Deduct $36,065.43
  for operations including shared cost to get $306,238.81 line cash.
* NII $4,614.66 less $7,281.25 plus $24,000 fees and $7,542 matched
  funding credit gives $28,875.41 revenue. Deduct $6.67 provision,
  $35,465.43 direct costs, $71,351.93 allocated and $7,231.67 overhead.
  Revenue allocation loses $85,180.29. With RWA overhead the loss is
  $79,137.59. No current tax benefit. Allocated capital $79,656 includes
  $43,200 operating risk. Both ROE and RAROC are negative. The extreme
  annualized ratios reflect the small capital base and full startup costs.
* At 24, $60,000 incremental draw, $250,000 withdrawal, $50,000
  returned and $500,000 deposits give +$240,000 before interest. ID 6
  cannot return $50,000 or earn on the blocked $90,000. Only $700,000
  is callable. At 25 recall that amount, pay $500,000 withdrawals
  including the failed estate and charge $40,000 loan principal and
  $50,000 placements separately. Cash +$200,000 before income, no
  assumed recovery. A separate test collects $700 against a dated
  $40,000 loan claim and rejects $40,000.01.
* At 27 pay $3.25M deposits and collect $140,000 matured principal
  plus $1,939.95 interest. $600,000 drawn and $900,000 unused stay
  behind. No sale gain. Last discharge at 36.

| Period ending at 23 | Matched credit | Fully allocated pretax and net, revenue basis |
|---|---:|---:|
| Month | $7,542.00 | −$85,180.29 |
| Quarter | $19,704.50 | −$254,847.58 |
| YTD | $33,089.50 | −$517,619.53 |
| Trailing | $38,932.50 | −$848,509.93 |

Read `grid.rows` for each mix, price, capacity, current contribution,
crossing list, remaining units and three payback paths. Null means
unattainable within the indicated capacity or horizon. Both live methods
miss every curve at 40 slots. Before measurement, the W8 Build hypothesis
used roughly $30,000 monthly team cost and $1,000–2,000 per relationship
with three wins a month, hence 15–45 relationships and 9–36 months.
It understated shared and allocated costs. Keep both misses.

The independent calculation reprices a replacement book at the close
and holds the allocation base fixed. Test one and two teams, $100k or
$250k deposits, zero or $50k placements, 40% or full usage, 80/100/120%
fee levels, ordinary and +100 bp funding, three prices and two overhead
methods. Stress halves volume, adds 25% to costs, draws in full and
removes placement income. Charge for unused capacity from signing.
Across 1,152 curves there are 56 crossings at 62–80 (46–64 additional),
1,096 without a crossing and 19 of 3,456 ramps with sustained recovery
at months 56–113. These operating sensitivities assume ongoing funding,
approval and replacement demand. They do not guarantee those resources
or model an acquisition. There is no terminal sale value.

#### Scope of the evidence

The agreement represents a reviewed independent U.S. bank file. The
controls approximate monitoring, exposure limits and financial review
under Regulation F (12 CFR part 206, especially §§206.3–4). The house
single-name test charges the full commitment and placement against
10% of prior total capital or a tighter house lending ceiling. Aggregate
room uses 75% of that capital. These percentages are conservative house judgments. No reliance on an adequately capitalized
exception, collateral, set-off or an intraday exclusion. Existing claims
can outlive fresh capacity. The engine does not establish legal compliance
from bank size or verify ownership, affiliates, daily balances, exceptions,
insurance aggregation or a respondent's capital certificate. Missing
review blocks origination. The liquidity proxy treats the entire direct
deposit as exposed. Actual insurance coverage remains unknown.

Separate settlement records cover the outside banks' reciprocal claims
and cash only. They do not create independent AI general ledgers, reuse
filing revenue, price an intraday payment queue or allocate a real bank's
county relationships. Distress uses a monthly loss proxy and external
notices. A blocked asset gets no current yield. A failed unsecured
placement is expensed in full. Prior unused lines remain reserved until
draw, discharge or counterparty failure. Phase 10 owns any actual closing.

#### Stage 18 W13

20 December 2026. Linux x64 AMD EPYC 9V74, quota four CPUs, five visible,
16 GiB, Node 24.22.3 and pnpm 12.26.0. Power mode unavailable.
Alternating isolated `pnpm sim:run --months 120 --budgets --strict` on
the same machine against detached afb174bb. Same supplied game and data
`2026-06-30-ba8e91da0b`. Each save displayed 25.4 MB. Each row gives
the median of its fifteen samples. Compare the middle of the three
medians. The stage fails at a 20% forecast or preview regression.

**First comparison failed.** Forecast 127.99 → 154.55 ms (+20.75%),
preview 152.14 → 163.54 (+7.49%), mean month 242.24 → 234.02 (−3.39%),
median maximum quarter 475 → 473 (−0.42%). The first two Stage 18
forecasts missed strict 150 ms. One quota throttle totaled 7.622 ms.

| Round and revision | Exit | Hash | Mean / max quarter ms | Forecast median and 15 samples ms | Preview median and 15 samples ms |
|---|---|---|---|---|---|
| 1 afb174bb | 0 | c58c467d841d4490 | 233.73 / 475 | **137.35** · 151.77, 154.64, 140.46, 131.69, 136.76, 141.39, 137.35, 126.31, 151.37, 152.28, 128.93, 128.15, 140.53, 135.53, 129.26 | **154.32** · 159.58, 169.43, 154.32, 161.74, 155.59, 190.05, 137.98, 142.61, 137.59, 132.03, 170.12, 154.24, 155.02, 153.00, 137.65 |
| 1 Stage 18 | 1 | bd36ea912616414e | 234.02 / 473 | **154.55** · 221.60, 174.18, 148.46, 149.43, 121.78, 123.64, 191.08, 182.71, 154.55, 150.60, 144.81, 139.98, 167.50, 160.69, 173.31 | **168.93** · 169.92, 174.02, 173.91, 161.48, 169.63, 152.96, 168.93, 146.20, 164.25, 182.69, 168.07, 199.82, 163.37, 165.01, 223.68 |
| 2 afb174bb | 0 | c58c467d841d4490 | 242.24 / 683 | **127.99** · 135.73, 134.90, 121.16, 126.30, 151.34, 132.64, 126.34, 122.12, 124.42, 123.21, 127.99, 130.40, 140.26, 117.68, 135.99 | **148.40** · 156.02, 153.22, 144.86, 139.42, 141.12, 139.76, 145.72, 146.05, 148.40, 140.28, 174.79, 158.65, 156.27, 159.46, 149.23 |
| 2 Stage 18 | 1 | bd36ea912616414e | 233.07 / 476 | **171.81** · 212.12, 171.81, 156.18, 144.20, 166.57, 188.73, 153.52, 156.89, 143.49, 209.92, 208.60, 146.50, 176.74, 172.32, 173.39 | **163.54** · 212.72, 207.45, 165.27, 186.21, 163.54, 164.59, 161.47, 160.84, 170.01, 151.86, 149.43, 164.91, 150.67, 138.00, 155.22 |
| 3 afb174bb | 0 | c58c467d841d4490 | 248.39 / 451 | **118.04** · 132.33, 130.05, 128.29, 130.78, 123.37, 118.04, 113.52, 112.91, 111.91, 117.45, 126.28, 108.96, 117.10, 107.66, 118.45 | **152.14** · 163.44, 146.90, 165.23, 155.81, 161.72, 151.78, 155.34, 144.41, 146.36, 133.00, 136.27, 171.39, 152.14, 150.20, 159.53 |
| 3 Stage 18 | 0 | bd36ea912616414e | 241.26 / 446 | **115.51** · 142.77, 132.93, 149.58, 133.86, 135.25, 115.51, 113.08, 114.38, 113.90, 113.53, 113.87, 111.99, 120.91, 113.27, 121.78 | **142.57** · 166.17, 142.57, 154.83, 142.32, 145.29, 128.43, 137.13, 147.07, 140.32, 140.83, 173.54, 149.94, 148.97, 138.24, 128.71 |

**Final comparison.** Collect class liquidity and pledge values on the
same market marks and reuse full loan totals for rating concentration.
Full and worker forecasts and both profit allocations matched byte for
byte on invented inactive and active controls. No quota throttles.
The six Batch A collateral views also expose `liquidWorth` and
`fundingForSecurities` calculated from the same marks. The Trust,
Wealth and Dealer views add an empty correspondent selector.
All pre-existing fields in the twelve inherited examples match afb174bb.
All six strict exits were zero. Same implementation as stage verification.

| Round and revision | Exit | Hash | Mean / max quarter ms | Forecast median and 15 samples ms | Preview median and 15 samples ms |
|---|---|---|---|---|---|
| 1 afb174bb | 0 | c58c467d841d4490 | 237.37 / 441 | **126.94** · 134.63, 131.01, 117.83, 122.94, 141.49, 114.91, 117.22, 127.21, 112.27, 137.89, 126.94, 129.40, 121.11, 124.49, 139.00 | **142.01** · 148.04, 149.51, 144.51, 141.85, 142.01, 131.69, 144.43, 139.82, 146.74, 140.96, 136.92, 180.28, 146.19, 137.17, 131.42 |
| 1 Stage 18 | 0 | bd36ea912616414e | 248.77 / 510 | **120.68** · 168.03, 146.86, 136.50, 131.15, 131.28, 120.97, 114.56, 114.77, 119.08, 109.29, 106.83, 107.79, 114.09, 120.68, 128.94 | **139.64** · 153.48, 158.90, 140.91, 160.02, 139.64, 127.90, 129.14, 132.29, 136.45, 124.33, 131.66, 177.12, 140.26, 134.97, 145.73 |
| 2 afb174bb | 0 | c58c467d841d4490 | 227.58 / 409 | **115.51** · 127.29, 120.48, 111.33, 115.29, 123.14, 111.13, 117.47, 110.93, 111.89, 113.24, 109.28, 115.51, 148.43, 145.46, 143.30 | **147.56** · 161.66, 143.70, 164.93, 165.70, 136.41, 131.03, 140.55, 164.29, 186.18, 135.69, 147.56, 155.15, 136.18, 218.01, 140.38 |
| 2 Stage 18 | 0 | bd36ea912616414e | 230.82 / 417 | **113.76** · 143.08, 126.81, 121.64, 118.91, 126.71, 109.72, 112.57, 113.76, 106.85, 121.16, 112.78, 104.69, 107.71, 107.18, 115.92 | **137.17** · 163.26, 131.61, 136.16, 152.02, 152.77, 134.36, 137.17, 131.27, 131.82, 131.30, 129.28, 141.35, 187.97, 161.44, 143.53 |
| 3 afb174bb | 0 | c58c467d841d4490 | 227.30 / 448 | **114.90** · 130.24, 129.93, 126.65, 124.08, 121.08, 117.49, 114.90, 112.40, 110.02, 116.50, 108.47, 106.21, 106.89, 105.26, 106.05 | **142.69** · 149.45, 154.97, 142.69, 172.66, 143.03, 147.69, 132.48, 135.30, 144.19, 141.73, 141.89, 136.66, 140.69, 139.63, 159.89 |
| 3 Stage 18 | 0 | bd36ea912616414e | 227.38 / 406 | **113.13** · 134.23, 118.23, 116.27, 115.46, 113.22, 113.13, 114.98, 112.08, 108.59, 116.36, 107.53, 106.45, 109.56, 108.85, 112.84 | **139.73** · 166.58, 164.18, 136.29, 155.51, 139.10, 133.31, 146.47, 127.32, 139.73, 125.47, 132.48, 166.60, 146.00, 135.76, 142.58 |

Forecast 115.51 → 113.76 ms (−1.52%), preview 142.69 → 139.64 (−2.14%).
Mean month 227.58 → 230.82 (+1.42%), median maximum quarter 441 → 417
(−5.44%). Preserve the earlier failure and reference-machine investigation.

### Correspondent banking corrective evidence

20 December 2026. The preceding worked book and both timing series are
the original [504ad2e2](https://github.com/CHarrisInvest/Bank-Analyzer/commit/504ad2e2fac340a2a1eacaaceaa485fd47484522)
control. The following amendments apply from save 97, rule 40,
correspondent schema 2. No migration. Data remains `2026-06-30-ba8e91da0b`.
Run `pnpm sim:run --correspondent-corrections` for invented independent
shocks and the funded study, or `pnpm sim:run --correspondent-example`
for the original sequence with explicit estate release at 26.
Both end in JSON, amounts in cents. The conditional study is retained.

#### What settles and when

The original code consumed a draw during a block. Replaying blocked,
draw, current on name 1 left $40,000 on 1475 after all three closes.
An operations flag also sent that $40,000 straight to 150%. It applied
the watch loss rate even to unused credit. A separate watch notice
alone moved the deposit out, returned the placement and funded $60,000.
The subsequent loss was $100,000 on credit and zero on placement.
A failed name during a common outage paid out $250,000. Finally, moving
ten cents between calculated cash and its mirror left their sum zero.
The existing replay could detect edited saves but shared the calculation's
errors. These were reproduced on the untouched revision.

Use the same service instructions and prior IDs as above. Each notice
is consumed once. Its contractual effect remains in the file.

* `blocked` holds a name, `released` lifts just that hold. A common
  outage stops transmission across all names for its duration. Neither
  state cures credit or ends service. Intake needs explicit restart after
  suspension. `current` confirms both a cure and settlement availability
  for that name. It cannot override a common interruption.
* `draw` tenders the remaining commitment before expiry. Reject another
  tender while one is pending, when fully drawn, past expiry, in arrears,
  on nonaccrual or failed. Ordinary usage and run stress only add the
  unrequested balance. Demand from a run remains a stress assumption.
  An actual draw can precede a stochastic default in the same close.
* On $100,000, $40,000 funded plus $60,000 unused equals the limit.
  $60,000 of the unused is pending, zero remains free for another tender.
  No principal or cash posting on acceptance. No interest on that $60,000.
  After two blocked closes the funded loan has $258.66 accrued, two
  coupons of $129.33. Release debits 1475 and credits settlement cash
  $60,000 once. The new $100,000 earns $323.33 at 3.88%. Collect both
  prior coupons and the new coupon. No new authorization is required.
* Pay opening deposit coupons, requested principal and accepted draws
  in standing roster order within the gross settlement budget. This is a
  monthly simulation order, with no claim about legal priority. No reliance
  on incoming deposits, recall or recoveries. Opening cash and permitted
  waterfall capacity use the shared collateral schedule and growth room.
  The normal funding step actually raises cash. A transmission block
  leaves balances unpaid. A binding resource shortfall settles only what
  fits, retains the rest gross and signals liquidity failure. Capital
  failure still takes precedence. The player's failed book stops there.
  No simulated distribution from its receiver.
* Earmark pending draws, pending withdrawals and accrued deposit interest
  in Treasury's cash floor. Competing lending reserves the whole unused
  amount once, including pending. Stress calls every due-to and unused
  dollar once plus interest. Earmarking is a demand on capacity, never a
  second asset. Retain the principal under 2175 and coupons in accrued
  interest payable. No interest on unpaid interest. As before, accrue
  5165 on average principal and assign each cent by cumulative rounding.
* On failure during the common outage, retain $250,000 and $242.71
  opening interest, accrue $485.42, owe the estate $250,728.13.
  No cash moves. The other name also remains unpaid. At 17, debit 2175
  $250,000 and accrued interest $728.13 for this name, credit cash
  $250,728.13. The bank pays $1,456.25 interest across both names.
  The estate still gets $242.71 for the final half month, paid at 18.
  Deposit liabilities, credit and asset losses are gross. The insurance
  stress proxy supplies no legal coverage or preference finding.
* Maturity cancels only free unused room. Collect eligible matured
  principal independently, honor delayed funding on release and call
  matured delayed principal at the next available close. Service transfer,
  conversion and runoff convey no bank assets or liabilities. Freeze an
  accepted tender at default with a full unfunded reserve. Adjust only
  the remaining expected losses for management judgment. Require a
  verified legal release, for example
  `{"id":1,"status":"discharge","chargedMonth":18,"verified":true}`.
  This ends only the pending credit obligation. It cannot release deposits.
* `watch` constrains automatic expansion and triggers review. No automatic
  draw, exit or cash. Ordinary churn and actual withdrawals still apply.
  `missed` starts a monthly 30/60/90 clock until evidence of cure.
  `nonaccrual` can precede 90 days. At 90 the business model also stops
  accrual. Early arrears and watch use the existing 10% credit stress
  overlay without changing the 20% performing weight. A block alone
  leaves the ordinary lifetime ACL and unfunded reserve calculation intact.
  Interest in suspense is carried as a gross receivable until payment,
  reversed against income on nonaccrual for loans or failure for placements.
* For that name, $8,000 funded RWA plus $2,400 from the 20% conversion
  and 20% weight on $60,000, plus $10,000 on 1130. Pending stays inside
  unused. After full draw, $20,000 loan RWA. At qualifying nonaccrual on
  $40,000 it is $60,000, up $52,000, or $5,460 extra at the example's
  10.5% allocation target before interest adjustments. No fee-risk change
  from reweighting alone. At 16 with 11 months left on this name and no
  management overlay, ordinary ACL / reserve are $3.67 / $5.50 versus
  $3,666.67 / $5,500 under review before portfolio rounding. At 90 days
  reverse the two $129.33 unpaid loan coupons. The CLI gives booked
  aggregate provisions, regulatory capital, line returns and operating risk.
* An on-demand recall in ordinary service can settle at once. During
  watch, keep the request open and give no liquidity credit. Evidence
  `{"id":1,"status":"returned","returned":5000000}` debits cash and
  credits 1130 $50,000. A $20,000 receipt leaves $30,000 at risk.
  Cure without a recall leaves the placement invested. On failure before
  receipt, expense $50,000, reverse two uncollected $142.92 coupons in
  4215 and charge $40,000 credit against ACL. Recognize no future proceeds.
  `placementReceipt` takes the same dated verified receipt fields as
  `receipt` against a separate charged placement. One receipt per asset
  per failure while the file remains open. Recovery reduces loss. The
  placement loss estimate is a monthly risk memo, with write-off at failure.
  Document authenticity, intraday finality and broader industry books
  remain outside the model. Regulation F house ceilings, July 2026
  treatment and review limitations above continue.
* `tape` carries opening contracts and individual gross movements.
  `reciprocal.ts` reconstructs each outside balance, coupons, availability,
  commitments and cash. Compare the transfer and loss evidence, retained
  journal legs by account and owner, closing balances, reserve roll and
  archived management results. Journal detail follows ordinary retention,
  with the full contract history in saves and a bounded forecast anchor.
  Check all prior files against the new opening roster, closing hold
  status and available placement totals independently of the cash sum.
  Tests alter an opening, omit a draw, duplicate a posting, change a limit,
  pair equal cash errors and perturb a provision. Each fails validation.

#### Credit and operating risk in the corrective example

Dollar amounts below are the whole line on separate paths from the
same opening at 15. CET1 and total capital are bank measures. Operating
capital inside the allocation is $8,100 during the block and $10,800
on the three arrears dates and watch. A blocked file earns no service
fees. A watch file can continue to buy service. The credit provision
includes the change in the unused reserve. Line tax is zero.

| Event | ACL | Unfunded | Provision | Line RWA | Allocated capital | CET1 | Total capital |
|---|---:|---:|---:|---:|---:|---:|---:|
| Block 16 | 15.33 | 23.00 | 18.33 | 81,654.45 | 16,673.72 | 26,010,965.01 | 26,111,426.66 |
| Watch 16 | 3,678.33 | 5,517.50 | 9,175.83 | 81,628.58 | 19,371.00 | 26,003,034.53 | 26,103,495.88 |
| 30 days, 16 | 3,678.33 | 5,517.50 | 9,175.83 | 81,654.45 | 19,373.72 | 26,003,034.31 | 26,103,495.98 |
| 60 days, 17 | 3,344.00 | 5,016.00 | −835.83 | 81,708.90 | 19,379.43 | 25,857,904.86 | 25,969,872.54 |
| 90 days, 18 | 3,009.67 | 4,514.50 | −835.83 | 133,685.75 | 24,837.00 | 25,700,075.33 | 25,828,295.73 |

From 60 to 90 days, add $52,000 RWA on the principal and take out
20% of $258.66 reversed loan income. Add 20% of the next $142.92
placement coupon receivable. Net increase $51,976.85 after rounding.
The 10.5% allocation rises $5,457.57. The bank capital changes include
the rest of that month's book. Observe the distinction between management
capital attributed to this business and the bank's actual capital tests.

#### Replaying the original sequence

Month 15 and both month 23 methods including the four windows above
reproduce. At 24 only the blocked name's current coupons ($129.33 loan,
$142.92 placement) are accrued without receipt. Carry $485.42 of its
opening deposit interest. At 25 reverse both coupons and retain the
estate's deposit and arrears. Gross withdrawals change from $500,000
to $250,000, then $500,000 to $750,000 at 26 on express release.
The $700,000 returned placement, $50,000 placement loss and $40,000
charge-off at 25 remain. At 27 collect $140,000 principal and retain
$600,000 drawn and $900,000 unused. Final discharge still occurs at 36.
The bank pays a final extra $242.71 coupon at 27. Small later differences
reflect the changed cash, capital, funding and allocation bases.
Line tax is zero throughout this comparison. All amounts below are
dollars, original → correction. Provision in the table covers credit
and its unfunded reserve, before the separate placement loss.

| Month | Withdrawals | Reciprocal cash here | ACL | Unused reserve | Provision | Interest income | Expense |
|---|---:|---:|---:|---:|---:|---:|---:|
| 23 | 0.00 | 342,304.24 | 48.00 | 72.00 | 6.67 | 4,614.66 | 7,281.25 |
| 24 | 250,000.00 | 261,112.24 → 261,597.66 | 1,708.50 → 43.50 | 2,559.00 → 61.50 | 4,147.50 → -15.00 | 4,393.49 → 4,665.74 | 8,009.38 |
| 25 | 500,000.00 → 250,000.00 | 216,883.23 → 467,368.65 | 35.67 | 51.00 | 35,819.17 → 39,981.67 | 2,392.61 → 2,120.36 | 7,766.67 → 8,009.38 |
| 26 | 500,000.00 → 750,000.00 | -485,874.06 → -737,087.61 | 29.50 | 43.00 | -14.17 | 2,392.61 | 6,795.83 → 7,038.54 |
| 27 | 3,250,000.00 | -3,114,855.88 → -3,115,098.59 | 23.33 | 35.00 | -14.17 | 1,939.95 | 3,155.21 |

| Month | Pretax | Line cash | Line RWA | Allocated capital | Bank CET1 | Bank total capital |
|---|---:|---:|---:|---:|---:|---:|
| 23 | -85,180.29 | 306,238.81 | 347,200.00 | 79,656.00 | 25,028,984.78 | 25,244,463.87 |
| 24 | -86,495.77 → -82,199.90 | 224,884.93 → 225,370.35 | 398,800.00 → 346,854.45 | 85,074.00 → 79,619.72 | 24,910,401.84 → 24,914,837.16 | 25,133,171.91 → 25,136,957.91 |
| 25 | -169,464.41 → -173,415.50 | 181,076.57 → 431,561.91 | 186,400.00 | 60,072.00 | 24,725,387.90 → 24,725,487.84 | 24,952,403.89 → 24,952,503.83 |
| 26 | -93,239.40 → -93,498.11 | -528,458.33 → -779,679.97 | 186,400.00 | 54,672.00 | 24,622,071.08 → 24,622,151.69 | 24,855,505.49 → 24,855,586.10 |
| 27 | -101,736.89 → -101,738.26 | -3,145,095.89 → -3,145,338.54 | 156,000.00 | 16,380.00 | 24,499,101.06 → 24,499,181.29 | 24,739,195.83 → 24,739,276.06 |
| 28 | -98,504.33 → -98,512.65 | 48,296.20 → 48,296.10 | 135,200.00 | 14,196.00 | 24,379,747.71 → 24,379,824.42 | 24,636,934.15 → 24,637,010.85 |
| 29 | -102,001.69 → -102,009.66 | 11,263.62 | 124,800.00 | 13,104.00 | 24,271,451.44 → 24,271,525.94 | 24,543,962.16 → 24,544,036.65 |
| 30 | -102,706.26 → -102,706.29 | 50,951.33 | 104,000.00 | 10,920.00 | 24,157,226.22 → 24,157,297.32 | 24,434,609.51 → 24,434,680.59 |
| 31 | -103,061.99 → -103,061.89 | 49,998.54 → 49,998.55 | 83,200.00 | 8,736.00 | 24,056,847.11 → 24,056,913.95 | 24,351,599.54 → 24,351,666.35 |
| 32 | -103,054.26 → -103,054.09 | 49,682.69 → 49,682.70 | 62,400.00 | 6,552.00 | 23,961,353.39 → 23,961,414.99 | 24,264,273.61 → 24,264,335.17 |
| 33 | -102,985.75 → -102,992.82 | 49,388.99 → 49,389.00 | 41,600.00 | 4,368.00 | 23,853,802.81 → 23,853,858.67 | 24,167,369.14 → 24,167,424.95 |
| 34 | -103,045.28 → -103,059.56 | 49,091.70 → 49,091.71 | 20,800.00 | 2,184.00 | 23,716,902.37 → 23,716,952.06 | 24,046,175.46 → 24,046,225.09 |
| 35 | -86,695.58 → -86,695.39 | 48,784.67 | 0.00 | 0.00 | 23,605,638.98 → 23,605,682.53 | 23,946,959.10 → 23,947,002.59 |
| 36 | -69,480.72 → -69,480.21 | -69,480.72 → -69,480.21 | 0.00 | 0.00 | 23,516,026.97 → 23,516,067.85 | 23,867,361.18 → 23,867,401.86 |

#### Which crossings can the bank actually reach?

`study.rows` identifies each replacement curve by method (0 revenue,
1 RWA), physical slots, price, stress and signed mix. Read
`variableBreakEven` as the first positive incremental contribution
after variable costs and cost steps, `crossingEvidence` for every
fully allocated sign change with the adjacent signed cents and distance
from 16. The old `grid` still gives each conditional ramp and payback.
The original 56 / 1,152 crossings and 19 / 3,456 recoveries are conditional.
All 19 require 80 of 80 slots, 16 premium and three standard. The 90%
policy caps 40 / 80 slots at 36 / 72 before backlog and churn. It rules
out 36 crossings by itself. Of all 56, 49 require an extra 20% fee
multiplier on top of the selected price. The other seven need the
additional 100 bp Treasury rate. Neither input is an election under this
contract. The remaining 20 inside the utilization ceiling therefore
also fail. **Zero attainable crossings and zero sustained recoveries**
on the tested agreement and market. Frozen 15–45 and 9–36 bands still
miss under both overhead methods. No replacement judgment bands.

Each case's `path` indexes the comparable *registered* bank replay.
`maximum` is zero for an inadmissible mix. Its reported peak need,
gap, capital shortfall and suspension describe the linked valid bank,
not a hypothetical bank permitted to charge unregistered prices.
The conditional cost and demand stress is a sensitivity. It cannot
supply a funded franchise. No optimization over future rate paths,
hypothetical equity, unapproved restarts or different agreements.

Run 36 full invented banks from the same pre-filing state through 120
monthly closes after commitment, within the 180 agreement. Vary the
staffing ceiling, actual pricing, zero or $50k placements and utilization
of 50%, 75% and 90% in place of the old 100% target. Add a signed
100% override and an adverse operational path. No external contribution
beyond the opening common equity. These are 38 runs on an invented
market, with no supplied bank games. The engine locks actual staff,
producer hiring, support and manager lags, ramp, technology, compliance,
growth, cost, backlog, enforcement, concentration limits and demand.
It competes for the finite roster including retained commitments,
renews only qualifying tenders and carries exit obligations. The
interruption case combines a draw, default and recall. Read each
monthly roster and results series in `paths`, `override` and `incident`.

At each close independently sum outside cash from the reciprocal
record, less signed pay, processing, payout, shared and other actual
desk costs. Tie to line cash under both allocations. Separately accumulate
fully allocated pretax including matched FTP. Start both series down
the $10,000 Build commitment. Peak funding need is the maximum of
gross callable deposits, payable interest and unused commitments less
cumulative net external cash. The bank must cover competing stress
outflows and its minimum with timely stress resources on the same
collateral, and maintain leverage, CET1 and total targets. Report the
largest stress deficit separately from actual cash exhaustion. Count
payback only after the last loss in either series, with cash covering
the gross reserve and no intervening suspension or shortfall. Keep the
whole path even after a disqualifying close. Allocated fees at risk,
RWA, capital, ROE, RAROC, taxes, FTP and line income are visible by
method. Treasury bears the rate mismatch.

| Maximum producers | Price | Peak active before interruption | Peak need, $50k placement |
|---|---|---:|---:|
| 1 | Discount | 36 | $6,401,664.97 |
| 1 | Standard | 36 | $6,423,660.55 |
| 1 | Premium | 36 | $5,972,091.80 |
| 2 | Discount | 71 | $12,022,250.39 |
| 2 | Standard | 71 | $11,862,909.79 |
| 2 | Premium | 61 | $9,998,539.62 |

The six 90% runs above had zero capital and stress funding gaps and
no bank cash exhaustion. Service interruption at game month 71 was
the first path stop, independent of the price and capacity screens.
The two-producer standard override peaked at 77, below 80. Early
interruption at 23 capped that separate adverse path at 14.
Positive arithmetic control in cents starts at −100,000 with 10,000
reserved, receives 60,000 twice, spends 40,000, receives 60,000.
First recovery at two reverses at three, sustained at four. A one-cent
liquidity or capital deficit disqualifies it. This only checks the
funding test and makes no positive claim about registered economics.

#### Batch A timing investigation

Same machine as the W13 table. Vitest on `equipment.test.ts -t 'Batch A'`,
three independent workers in sequence, default 20 s timeout, all assertions.
Uninstrumented seconds 11.301 / 11.909 / 12.842 → 10.950 / 10.579 / 10.750.
Median −9.73%, slowest final sample 9.050 s inside the limit. Intermediate
codec trial alongside the size test 11.678, then 10.954 / 11.680 / 11.006
before consolidating the marker walk. All passed. The first profiling
attempt sampled the idle launcher. Used Vitest worker `--execArgv=--cpu-prof`
instead. Intermediate instrumented case 11.684 s. CPU sample estimates
below include nested work, so do not sum rows.

The fixture grows from an invented industry with eleven lines through
270. It saves at 150 before and after the vote, again after cure and at
the final exit. Encoding used to construct a diagnostic path and clone
every plain object even when it contained no typed arrays. Now retain
only stack keys and copy changed ancestors during synchronous encoding.
No references survive serialization. Keep the Stage 18 layout, fflate
levels, complete header, identity and hash checks. Allocate independent
typed destinations in one private parse walk. Require ordered aligned
markers and zero outer padding. Restore bytes in the inflated buffer
before hashing. No fresh JSON encoding of the hash input. The material
loan check now sums only occupied cells after the full grid and each
delinquency slot passed their own bounds checks. With nonnegative
available amounts zero claims necessarily fit. Standalone validation
still checks the entire grid. No shared scratch, history truncation,
change to Stage 17 FTP, scheduling change or skipped invariant.

| Worker CPU samples, approximate ms | Original | Correction |
|---|---:|---:|
| Batch A inclusive | 14,106 | 11,322 |
| Month advancement | 10,011 | 7,973 |
| Business validation | 1,706 | 1,378 |
| Bank check including material cells | 754 | 173 |
| Clearing / entity settlement | 207 / 109 | 191 / 97 |
| Management validation / capture | 256 / 145 | 179 / 125 |
| Encode save / tree including stringify | 1,712 / 598 | 1,537 / 588 |
| Deflate / inflate self | 669 / 247 | 596 / 225 |
| Decode save / state validation | 2,185 / 1,130 | 1,636 / 843 |
| JSON parse / revive | 187 / 152 | 170 / 122 |
| Zod parse including startup | 979 | 798 |
| Hash self / garbage collection | 204 / 597 | 166 / 366 |

Observed worker test 14.655 → 11.644 s under profiling. Launcher-only
attempt 13.464 s. Sampling and CPU contention vary. The isolated tests
are more useful than attributing every change to one optimization.
The prior GitHub durations under the same 20 s limit were Stage 16
correction 22.341 → 19.005, Stage 17 correction 24.059 → 21.373 →
24.770 → 24.218 → 17.838, Stage 18 23.286 → 22.483 → 17.680.
All failures stand. Original Stage 18 local 14.567 s, fan 10.703 s,
national plan 11.9 s. GitHub fan 12.131 s and national 8.3 s.
Keep the earlier national timeout on three workers and recovery on two,
the Stage 17 W13 +20.87% failure and 159.15 ms miss, and both Stage 18
W13 series above. A shared runner can still exceed the limit.

#### Stage 18 corrective W13

First comparison, before the reserve review below.

20 December 2026. Alternated isolated `pnpm sim:run --months 120 --budgets --strict`
on Debian 13 Linux x64 AMD EPYC 9V74, five available processors,
four CPU quota (400000/100000), 16 GiB. Node 24.22.3, pnpm 12.26.0,
same locked dependencies, DE-NOVO and data `2026-06-30-ba8e91da0b`.
Detached 504ad2e2 outside the checkout, installed frozen offline, removed
after measurement. No concurrent test chain. Read the middle of each
15-sample series then the median of three rounds. Strict limits 1,500 /
3,000 / 150 / 300 ms and 40 MB decimal. Strict CLI displays one decimal
for file size. No failed pair or retry.

| Round and revision | Exit | Hash | Mean / max quarter ms | Forecast median and all 15 samples ms | Preview median and all 15 samples ms | Save MB |
|---|---|---|---|---|---|---|
| 1 504ad2e2 | 0 | bd36ea912616414e | 230.79 / 412 | **123.54** · 174.13, 136.93, 145.71, 118.18, 135.97, 121.52, 135.32, 130.54, 123.54, 137.02, 117.75, 111.27, 117.60, 115.24, 111.68 | **167.47** · 153.36, 161.39, 150.65, 162.70, 178.42, 157.25, 181.13, 169.94, 165.61, 167.47, 159.96, 172.24, 167.97, 213.05, 198.20 | 25.4 |
| 1 correction | 0 | bd36ea912616414e | 227.15 / 419 | **130.05** · 140.64, 149.13, 124.02, 130.05, 149.75, 135.86, 130.85, 124.01, 111.42, 114.14, 115.93, 133.29, 135.67, 122.39, 120.20 | **150.13** · 193.01, 193.51, 151.90, 157.89, 150.13, 145.38, 142.31, 133.63, 157.55, 140.23, 177.61, 210.30, 148.34, 137.84, 136.62 | 25.4 |
| 2 504ad2e2 | 0 | bd36ea912616414e | 226.02 / 424 | **131.85** · 131.85, 141.93, 119.02, 126.34, 149.61, 139.77, 139.87, 143.01, 121.15, 122.66, 121.66, 134.31, 116.53, 137.05, 117.84 | **146.45** · 178.49, 144.63, 136.85, 172.60, 139.29, 137.81, 166.04, 168.24, 152.41, 144.42, 138.98, 131.67, 190.88, 159.09, 146.45 | 25.4 |
| 2 correction | 0 | bd36ea912616414e | 233.40 / 462 | **116.85** · 142.63, 142.52, 127.95, 117.67, 128.21, 116.85, 117.52, 112.41, 105.22, 109.28, 108.42, 105.57, 109.68, 113.45, 129.16 | **145.48** · 133.99, 136.73, 143.71, 135.86, 142.30, 143.05, 146.54, 145.48, 141.92, 148.20, 194.38, 175.83, 153.23, 150.57, 168.57 | 25.4 |
| 3 504ad2e2 | 0 | bd36ea912616414e | 229.10 / 457 | **116.70** · 136.75, 124.63, 118.75, 117.53, 124.14, 108.41, 107.79, 106.36, 104.60, 115.45, 113.48, 128.65, 116.70, 115.33, 120.57 | **143.62** · 163.23, 140.75, 142.50, 144.08, 160.38, 134.18, 147.50, 140.33, 137.05, 140.95, 138.91, 162.39, 166.12, 153.16, 143.62 | 25.4 |
| 3 correction | 0 | bd36ea912616414e | 229.98 / 470 | **117.30** · 131.92, 138.94, 122.51, 133.69, 124.51, 116.55, 126.28, 117.30, 103.09, 113.71, 106.42, 111.12, 105.94, 107.74, 120.55 | **144.12** · 160.89, 137.69, 133.00, 144.12, 136.62, 133.05, 206.76, 142.56, 138.51, 164.33, 141.05, 187.11, 191.68, 176.09, 150.39 | 25.4 |

Mean month 229.10 → 229.98 ms (+0.38%).
Maximum quarter 424.00 → 462.00 ms (+8.96%).
Forecast 123.54 → 117.30 ms (-5.05%).
Preview 146.45 → 145.48 ms (-0.66%).
One quota throttle of 2.859 ms.

#### Failed tenders and final verification revision

During the first complete verification, an additional manual test
isolated a reserve error on a failed respondent with a pending draw.
The inherited allowance step multiplied the entire unfunded estimate by
the player's overlay. On a $60,000 frozen claim and $14.50 of expected
loss on other lines, −20% gave $48,011.60 and +50% gave $90,021.75.
I stopped the preliminary chain during unit and operations work. Lint,
typecheck, backtests, industry, stress, credit, deposits, runs and
failure results were available. Both W13 series are retained. Only the final chain counts.

At the same two settings require $60,011.60 and $60,021.75. The frozen
part remains $60,000 until dated legal discharge. The examiner overlay
still applies to all estimated losses on other respondents. Cross-check
the frozen amount from outside tickets and independently recheck the
prior roster and placement availability. Both extremes and discharge
pass. The three focused suites passed 58 cases. Focused lint and sim
typecheck passed. The nine recovery and forecast browser cases also
ran separately. The final source went through a new six-run comparison and
a fresh 14-step chain. The machine, command, alternating order,
15 samples per metric and strict limits are unchanged.

| Round and revision | Exit | Hash | Mean / max quarter ms | Forecast median and all 15 samples ms | Preview median and all 15 samples ms | Save MB |
|---|---|---|---|---|---|---|
| 1 504ad2e2 | 0 | bd36ea912616414e | 229.56 / 553 | **131.61** · 138.13, 127.89, 125.05, 139.12, 159.70, 131.61, 113.29, 141.42, 148.30, 141.14, 179.22, 121.39, 115.02, 118.43, 118.16 | **158.57** · 169.74, 160.86, 160.39, 153.40, 152.23, 145.14, 163.78, 158.57, 143.28, 150.13, 171.61, 173.78, 144.02, 147.67, 166.54 | 25.4 |
| 1 correction | 0 | bd36ea912616414e | 249.42 / 462 | **113.04** · 138.75, 129.48, 123.74, 118.66, 113.04, 110.71, 115.83, 108.91, 101.39, 114.68, 108.04, 106.02, 111.68, 106.46, 113.39 | **139.92** · 168.67, 136.81, 139.51, 145.87, 144.57, 128.93, 143.73, 133.02, 132.84, 131.05, 131.57, 139.92, 175.33, 159.74, 140.64 | 25.4 |
| 2 504ad2e2 | 0 | bd36ea912616414e | 235.35 / 497 | **113.44** · 129.08, 140.93, 133.25, 127.36, 119.72, 106.17, 112.95, 108.41, 124.03, 128.11, 113.44, 107.06, 110.29, 107.68, 110.88 | **141.75** · 187.56, 132.30, 149.16, 137.74, 141.75, 124.29, 125.24, 142.91, 129.67, 135.29, 130.89, 144.61, 182.78, 167.56, 157.32 | 25.4 |
| 2 correction | 0 | bd36ea912616414e | 236.85 / 637 | **118.92** · 144.47, 141.74, 129.70, 127.97, 133.74, 124.31, 118.92, 113.30, 109.86, 128.65, 113.05, 109.80, 105.49, 105.28, 117.96 | **164.95** · 149.97, 180.95, 148.18, 160.69, 163.88, 158.63, 136.88, 164.95, 167.88, 174.59, 199.62, 216.65, 194.07, 164.17, 166.57 | 25.4 |
| 3 504ad2e2 | 0 | bd36ea912616414e | 229.64 / 469 | **123.52** · 136.29, 151.05, 130.18, 139.95, 142.48, 127.71, 122.36, 120.36, 112.66, 123.52, 118.95, 112.90, 116.62, 116.85, 137.72 | **153.84** · 180.43, 167.70, 171.71, 161.69, 147.21, 142.50, 197.27, 153.84, 144.34, 180.24, 130.00, 136.18, 156.20, 144.60, 133.81 | 25.4 |
| 3 correction | 0 | bd36ea912616414e | 261.48 / 434 | **124.11** · 145.58, 135.15, 132.29, 123.38, 130.17, 113.50, 124.11, 136.03, 152.05, 124.02, 121.35, 119.62, 109.91, 118.45, 157.52 | **133.03** · 165.87, 158.41, 138.67, 145.02, 155.43, 132.54, 127.39, 127.63, 140.62, 129.59, 129.96, 128.94, 133.03, 138.66, 132.59 | 25.4 |

Mean month 229.64 → 249.42 ms (+8.61%).
Maximum quarter 497.00 → 462.00 ms (-7.04%).
Forecast 123.52 → 118.92 ms (-3.72%).
Preview 153.84 → 139.92 ms (-9.05%).
Quota throttles 0 with 0.0 ms total.

#### Local checks on the final implementation

The same 37 implementation, configuration and test files were
checksummed before W13 and compared before and after verification.
No workflow, seed, dependency or timeout changes. The two-worker
`VITEST_MAX_WORKERS=2 pnpm verify` passed 14/14 in 916.771 s. Fresh
unsharded runtime discovery and `node tools/partitions.ts --local`
found one pass apiece for 2,548 Vitest in 180 files (+24 in one more
file) and 88 Playwright in 11 (unchanged). Batch A 12.838 s, headroom
7.162 s. Outlook fan 10.361 s. National capital plan 9.590 s on three
browser workers. Stage replay mean 239.50 ms, maximum quarter 471 ms,
five-run medians 139 and 148 ms, compressed 25,372,384 bytes, vs the
40,000,000 byte limit. Keep the >1,200 kB build warning (main, engine
and forecast), and browser color-environment warnings.

Both historical comparisons and all eight calibration layers passed,
as did the nine portable checks. Matched 3,973 banks. Historical
credit from January 1985 through June 2026. Severe annualized losses
3.12%, 19 forced runs and 51 failures on the short panel. Retain two
opening diagnostics (community margin and adjusted ROA), six failure
diagnostics (high ROA and efficiency), four operating cost and efficiency
lines and the checking-beta differences. Preserve the earlier 7,200
closes with 1,387 closures, Manual loss $8.488M and leverage 3.295%,
fee concentration, high returns, liquidity failures and calibration
misses. No fresh phase acceptance or source rebuild.

Ordered hashes at 24 and 120 remain `8632f71f0c34a778` and
`bd36ea912616414e`. The zero-slot reconciliation above still applies.
Ordinary replay quarter to 36 $83,967.34, release at 45 $418,219.50,
NI $9,100,942.66, assets $383,329,667.81, CET1 $37,600,942.66.
Rechecked the same DE-NOVO opening with `--months 120 --industry
--planning --profitability --span trailing --checkpoints`. Trailing
pretax $3,746,087.53 less $325,662.03 tax gives $3,420,425.50.
Provision $1,256,953.28 versus expected production loss $647,503.74.
RAROC 20.94%, equity cost 10.90%, net FTP zero. Both 24-month paths
survived. The severe path's peak $23,097,682.30 gap at index 141
measures a target shortfall. No statutory failure occurred.

The final CLI rerun exited zero for all thirteen inherited commands
and the corrective study. Byte comparison against 504ad2e2 matched
entity-books, trust-example, both wealth, both brokerage, both agency,
equipment-example, batch-a and both dealer outputs. This includes the
two collateral fields, all earlier selector extensions and the original
dealer and equipment misses. In correspondent-example, bands, comparison,
reports, evidence, the entire grid and exit are identical. Both methods
change only the description of the conditional basis. At 23 the existing
values change only inside the expanded files, input and settlement
mirror. The later closes change as reconciled above. Largest exposure
includes unpaid income. Review and interruption now have separate
measures. Events include payment status, draws and estate balances.
The business selector adds policy capacity and reserves, the failure
view retains gross claims. All 56 adjacent signed-cent checks in
correspondent-corrections matched the independent reconstruction.

Keep 463 unresolved fiduciary-income filings totaling $328,276,000
outside any inferred yield. Preserve FDIC and SBA source checks, paired
owner-machine verification and conditional Phase 8 acceptance. No change
to the planned Windows Edge, tour, laptop or reference-forecast work.

### Mortgage warehouse lending

Phase 9 Stage 19, catalog 13, 20 December 2026. From `denovo/` run
`pnpm sim:run --warehouse-example`. This prints an invented independent
mortgage lender book in cents, two allocation methods, all replacement
curves and funding paths, statements, simultaneous adverse events and
runoff. See [9.19.1–17](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-19--mortgage-warehouse-lending).
Use `engine.businesses(state)` for the actual agreement, outstanding
files, operating constraints, reserve detail, guidance, economics and
exit estimates. Use `engine.previewService` for draft comparisons on a
private copy. Screens remain Stage 35.

#### Who owes what

The bank lends on perfected interests in **other lenders' closed
mortgages**. It books one NDFI advance. The mortgage company owns the
underlying files. A bank mortgage lock, HFS loan, servicing portfolio,
securities lot, respondent or affiliate never supplies a file. Eligibility
is attested at agreement level. A unique case, lender, opening month
and window identify a collateral parcel. The outside tape is modeled,
with no individual mortgage, lien registry or investor confirmation
feed. No separate loan-production, servicing or sale income arises.

Use the shipped national mortgageWarehouse stock ($356,098,570,000)
as the broad bank envelope. The purchase and refinancing drivers are
about $1.450T and $755.082B annually. Read both from loan-fee-tam.
Use one twelfth of annual originations times prior mortgage demand and
season, with 62% independent share plus up to ten points of nonbank pull
(05 §§3.2, 3.4). Stock bounds signed limits. Flow bounds fresh pledged
face, including blocked tenders. Missing market data admits no new bids.
Divide flow and contact opportunities by one plus the outside weight
times the price factor. Discounts trade new spread for volume. Aggregate
outside providers absorb the remainder. No issuer or filing yield is
imputed. Stage 34 retains individual rival and industry reconciliation.

The signed service mandate, lender commitment and parcel mature
independently. Keep the existing three-month interest-only balloon as
the outer 90-day collateral test. Appendix B §2's 15–25 days measure
normal takeout. Rotate expected days by month and lender, with windows
at days 0 and 20 and 30/360 simple interest. Check intramonth room
before reusing principal. A one-year facility expires without an explicit
renewal of an eligible clean file. The generic 12-month amortization
and 90% refinance assumptions do not originate or extend these parcels.
Use the signed advance up to 95%, floored to cents after the market
mark. At maturity remove collateral from availability. Continued delay
with missed maturity or a missed-payment notice stops accrual. A hold
on draw and takeout alone preserves independently paid coupons. Cure,
verified release and actual repayments are distinct.

The $1B recommendation is advisory. Apply ordinary bank powers, plan
review and applicable exemptions, the existing eight-month consent
clock, six or three months of preparation and any overlapping reviews.
No extra mortgage originator license is assumed for this bank loan.
In the fixture Build files at 1, reaches its earliest date at 9, needs
renewed authority at 10 and pays $10,000 separately at 11. Partner
reaches 6 and retains bank credit risk. A 70% processing share applies
to the upfront fee. Lift-out moves six of ten proposed files in the
test. Buy and its integration terms remain a Phase 10 proposal. Manual
holds the desk policy. Policy and Delegated use locked operating inputs
and pause intake after a deficiency, charge or pending tender. The
common service control records the applied action, override, cause,
digest and change history. Keep applications, funding, restart, renewal,
conversion, transfer and exit with the player. Suspension and runoff
stop new commitments. Available signed credit still runs to maturity.

#### April 2028, absolute index 21

The invented market has $120M of lines and annual $2B purchases and
$1B refinancings. Manual securities preserves cash. Automatic investing
left no room over the cash floor in the negative control. At 21 the
independent flow is $167,030,304.36. The standard bid can access
$55,676,768.12, pledges $14,161,136.00 and leaves $152,869,168.36
outside. The opening 13 lines exhaust the $13,128,156.35 concentration
ceiling for another $1M name. Four bids are refused.

On lender 1, SOFR 4.83925224% plus 225 bp gives 7.08925224%.
The $362,045.26 carry earns $1,069.43 over its remaining 15 days.
A $680,598.87 pool supports $646,354.73 after the mark, but only
$637,954.74 fits on day zero. This advance earns $1,884.43 over 15
days plus $797.44 in yield fees. Both balances return before the second
window. Another eligible file then draws $646,354.73 and earns
$1,272.83 in ten days plus $538.63 of the $807.94 collected fee.

| Control in dollars | Independent reconstruction | Closing result |
|---|---|---|
| Pledged face | 6,393,552.80 + 14,161,136.00 − 13,474,120.80 | 7,080,568.00 |
| Borrowing base | 7,080,568.00 − 356,256.77 haircut and mark | 6,724,311.23 |
| 1473 | 6,073,875.11 + 12,792,911.97 funded − 12,142,475.85 returned | 6,724,311.23 |
| Unused | 13,000,000.00 − 6,724,311.23 | 6,275,688.77 |
| 1480 credit | 3,545.15 + 15,991.14 taken − 15,745.69 earned | 3,790.60 |
| 4140 credit | 47,146.75 coupons on 7,980,540.28 average + 15,745.69 earned | 62,892.44 |
| 1120 movement from credit | 12,142,475.85 + 47,146.75 + 15,991.14 − 12,792,911.97 | −587,298.23 |
| 6110 expense | 857.25 funded ACL + 3,200.21 unfunded − 4,222.29 opening reserves | −164.83 |
| RWA | 6,720,520.63 net performing at 100% + 1,255,137.75 converted at 20% | 7,975,658.38 |

Charge 1120 for principal advanced and debit it for returned principal,
fees and collected interest. Debit 1480 as income is earned. There
is no second service invoice. Use 07 §1 and the chart for RC-C / HC-C
9.a, correcting the reading of 12 §3's “1.a, fees”. Deferred yield is
in RC-C / HC-C 11. Shared 4140 reaches RI 1.a.(6) / HI 1.a.(1)(d).
Use product dimensions to separate accounts 1473 and 1475 in the
joint correspondent test. Reserve 1490 is a contra-asset, 2345 a
liability. Keep the contractual unused exposure in commitment detail.
The special credit register feeds delinquency, gross loss and recovery
schedules, repricing, liquidity and the existing capital calculation.
Nonaccrual attracts 150%. Pending draws stay inside unused exactly once.

The bank's April pretax income is $350,248.02 interest less $48,867.56
interest expense and $60,130.34 provision, plus $13,420.28 other income
less $363,690.06 operating expense, giving −$109,019.66. Zero tax
and OCI take equity from $25,780,793.00 to $25,671,773.34. Each return
has −$51,290.73 taxable base this month, $3,734,075.77 losses to carry.
The $1,008,200.46 loss asset and $160,420.74 timing asset have a full
$1,168,621.20 allowance. Keep separate 21% and 6% returns, independent
80% limits and §382. No loss pooling. Bank cash $15,455,549.62 less
$25,279.57 operating and $2,864,262.63 investing plus $2,314,179.09
financing closes at $14,880,186.51. Line cash includes $54,743.19
direct costs and $600 shared service in addition to credit cash flows.

| Period through 21 | Line interest including yield fees | FTP | Provision | Pretax and net by revenue / RWA | Line cash change | Bank net |
|---|---|---|---|---|---|---|
| Month and quarter to date | 62,892.44 | −32,848.25 | −164.83 | −135,610.10 / −138,836.64 | −642,641.42 | −109,019.66 |
| YTD | 212,600.88 | −111,843.39 | 830.23 | −552,749.01 / −565,920.74 | −3,333,852.16 | −348,795.67 |
| Trailing 12 | 275,827.13 | −145,136.49 | 4,057.46 | −1,080,636.47 / −1,099,801.66 | −6,863,569.97 | −1,367,833.42 |

Monthly revenue allocation deducts $108,047.63 allocated and $3,028.30
overhead. RWA changes the latter to $6,254.84. Keep the one-month match
on performing principal-days, offset in Treasury. Preserve mismatch
there and the signed-cent allocation offsets. Allocated capital
$950,650.52 includes $113,206.39 operational risk. Revenue-method ROE
−194.32%, RAROC −171.18% against 13.27% equity cost, with $280.18
expected loss. The RWA method gives −198.94% and −175.25%. These are
annualized, uncapped small-book results. The holding-company test checks
bank credit once in consolidation, no separate parent business, issuer
eliminations, cash, internal offsets and publication dates on available
peers. Group cash confers no additional capacity.

#### Credit and discharge

The annual rate is 0.05% plus the capped demand shortfall times the
0.45 percentage point severe increment. Keep three months of funded
expected loss, 10% on late balances, a year on unused exposure and
100% on frozen obligations outside overlays. Divide annual NCO by 10%
LGD and twelve for the monthly live default draw. Driven paths and
projections omit that draw. Actual payment evidence can still change
status. This is a short-term specialty approximation. The historic
portfolio calibration tests the existing generic product independently.

| Index | Evidence | Roll-forward of combined provision in dollars |
|---|---|---|
| 22 | Lender 1 delayed, 2 held with 394,042.44 pending, 3 missed 570,313.00 | 57,854.68 + 2,921.32 − 4,057.46 = 56,718.54 |
| 23 | Lender 3 cured. Lender 2 failed. Keep the gross estate claim and freeze the pending draw | 713.97 + 397,417.74 − 60,776.00 + 605,957.56 charge = 943,313.27 |
| 24 | Secured liquidation and separate dated release of 394,042.44 | 838.95 + 2,900.11 − 398,131.71 − 545,361.80 collected = −939,754.45 |

Charge principal against 1490, then credit 1490 only on proceeds.
Liquidation on the next unblocked turn is modeled at the lesser of
marked collateral and 90% of the claim. No generic scheduled recovery.
Retain the full frozen tender reserve until verified discharge.
The service handoff to a consenting successor at 25 leaves $12M of
bank obligations. The desk completes at 32 and remains clear at 43.
An indicative revenue-based value of $231,694.79 at 21 falls to
$162,186.35 under stress. Absent a buyer, proceeds are zero.
Conversion needs independent authority and prior discharge. A failed
player stops with claims disclosed in the post-mortem. Neither the
lender default nor a failed installation test closes the player.

#### Independent contribution and funding study

Frozen W8 judgments in businesses/warehouse.json were 12–25 lenders
to cover a $25k–50k monthly installation at roughly $2k per lender
after FTP and expected loss, and 6–36 months for ramp and recovery.
The $1M line at 60% average utilization underlies that estimate.
There is no sourced payback range. Both allocation methods miss both
bands. Keep the miss. Holding the actual team, allocated costs and
step schedule produces a much higher fixed burden. The signed horizon
only supports a 12-month test. There is no evidence for automatic
renewal or a profitable month beyond it.

The engine sweeps every integer from zero to physical capacity.
`bin/warehouse-study.ts` independently reconstructs the amounts, sign
changes in either direction, distance, capacity and ramp funding in
cents. For the ordinary 20-day comparison use two $450k parcels. Each
earns $1,772.31 plus $562.50. Subtract $25 monthly expected loss on
$600k average to get $4,644.62 before costs and FTP. Match at 4.93925224%
annualized. Multiply $180 per name and the $5,500 step at 18 by
1.06667957 for prices. Round the aggregate components independently.
Fixed monthly cost is $163,323.09 or $166,549.63. The revenue case
moves from −$129,612.23 at 17 to −$133,495.98 at 18. Even the best
price and tenor leave a $68,606.23 monthly deficit at capacity.
There is no sign change, reversal or finite distance to a crossing.
The separate positive arithmetic fixture moves from −$2,000 at zero to +$45 at one name and
recovers a $100 start in month three on $45 a month. Removing cash
blocks payback. With $34,000 fixed, 16 → 17 moves −$1,280 → +$765,
17 → 18 reverses to −$2,690, then 19 → 20 moves −$645 → +$1,400.
Distance from zero to first crossing is 17 in that arithmetic control.

| Standard $1M, 20 days | Revenue allocation | RWA allocation |
|---|---|---|
| 7 additional lines from free cash, monthly | −$149,442.15 | −$152,668.69 |
| 13 as a standardized comparison, monthly | −$137,544.20 | −$140,770.74 |
| 24 / 36 / 48, monthly | −$121,598.04 / −$97,802.13 / −$74,006.23 | −$124,824.58 / −$101,028.67 / −$77,232.77 |
| 48, discount / premium, monthly | −$79,406.23 / −$68,606.23 | −$82,632.77 / −$71,832.77 |
| Severe at physical 48, before demand limit | −$129,407.71 | −$133,440.89 |
| 48 target, loss through last feasible month including setup | $165,391.12 | $168,617.66 |
| 48 target, conditional 12-month trough | −$1,398,117.63 | −$1,436,836.11 |
| Peak external cash needed including principal | $48,672,130.11 | $48,707,622.05 |
| Cash gap / capital gap | $41,276,867.00 / $0 | $41,312,358.94 / $0 |

This is a replacement installation using remaining cash after prior
claims. It gives no credit for selling or unwinding the existing desk.
The incremental cash bound alone buys seven whole lines on $7,395,263.11.
The live institution already has 13 and can add **zero** at its current
concentration. Distinguish those results from the hypothetical team of
two with 48 physical slots, 43 under policy, four prospective lenders
monthly, 120 in the national stock, collateral for 58 standardized
lines, 13 under concentration and 175 in remaining risk capacity.
Check cash before receipts and after external expenses. Accumulated
cash losses erode leverage, CET1 and total target room. FTP affects
earnings only. In the 48 target example four are feasible, the eighth
would breach cash in month two and further progress is conditional.
A suspended comparison cannot claim funded payback.

Both methods × 15, 20 and 25 days × $500k and $1M × three prices ×
normal or severe gives 72 comparisons. Stress halves demand and ramp
targets, raises costs 25% and uses severe loss. Test 50%, 75% and 100%
of each adjusted target. All 216 paths suspend in months 2–8. Across
them peak needs run $8,228,875.78–$48,854,234.45, cash gaps
$833,612.67–$41,458,971.34 and capital gaps zero. The last feasible
accumulated loss ranges from $164,941.12 to $1,436,732.10. Zero
conditional or attainable crossings and zero sustained conditional or
funded recoveries. These are frozen-budget comparisons with equal
parcels, constant staff, rates, season and allocations. They exclude
future financing, changing competitors, later approvals, operating
surprises and any affiliate support. Use a live forecast for the
bank path. A comparison suspension has no legal effect.

#### Stage 19 W13

20 December 2026, 16:16:24–16:20:06 UTC, host 7f10b8a6ce7a,
Debian 13.7 Linux 6.18.64 x86-64, AMD EPYC 9V74. Five processors
visible and available (0–4), quota 400000/100000, four CPUs. Memory
18,882,637,824 bytes visible, 17,179,869,184-byte limit, no swap.
Node 24.22.3, pnpm 12.26.0, identical locked dependencies and data
`2026-06-30-ba8e91da0b`. Alternated detached 35f7ea60 outside the
repository and the candidate three times, DE-NOVO and
`pnpm sim:run --months 120 --budgets --strict`. Removed the comparison
worktree. No concurrent verification workload. One-minute load fell
from 2.72 to 1.15, with two quota pauses totaling 5.590 ms. No failed
round or retry. Every run checked invariants and recorded 123 alerts.
Strict CLI prints size to 0.1 MB. The exact chain figure follows below.

| Round and source | Exit | 120 hash | Mean / max quarter ms | Forecast median and 15 observations ms | Preview median and 15 observations ms | Save MB | Quota pauses / ms |
|---|---|---|---|---|---|---|---|
| 1 35f7ea60 | 0 | bd36ea912616414e | 220.74 / 514 | **108.53** · 137.51, 128.82, 114.63, 114.65, 114.85, 107.40, 103.94, 102.61, 103.61, 108.53, 106.08, 105.58, 102.27, 116.26, 134.17 | **139.26** · 176.27, 183.95, 152.36, 153.75, 139.26, 130.52, 127.10, 126.69, 148.92, 124.50, 127.65, 172.73, 143.23, 137.50, 133.72 | 25.4 | 0 / 0.000 |
| 1 Stage 19 | 0 | bd36ea912616414e | 233.47 / 604 | **112.10** · 132.20, 128.56, 116.92, 123.60, 117.10, 112.10, 109.84, 109.40, 107.29, 112.18, 109.91, 105.27, 108.81, 112.25, 110.84 | **136.26** · 145.91, 142.23, 136.61, 150.42, 136.26, 129.30, 149.34, 126.47, 130.03, 129.57, 176.65, 144.39, 135.94, 132.91, 133.09 | 25.4 | 0 / 0.000 |
| 2 35f7ea60 | 0 | bd36ea912616414e | 225.82 / 459 | **114.71** · 146.69, 135.93, 121.98, 115.78, 123.03, 111.87, 110.51, 114.71, 124.65, 112.20, 109.64, 106.51, 106.63, 106.80, 123.81 | **137.83** · 164.07, 137.83, 136.37, 148.85, 147.15, 126.43, 148.87, 133.52, 160.47, 124.29, 134.67, 128.38, 130.63, 190.50, 140.68 | 25.4 | 1 / 5.210 |
| 2 Stage 19 | 0 | bd36ea912616414e | 224.98 / 506 | **115.08** · 128.88, 133.50, 136.75, 119.79, 118.93, 110.03, 114.07, 115.18, 103.82, 115.08, 110.59, 106.86, 103.02, 107.78, 121.88 | **147.06** · 142.19, 165.08, 211.76, 142.45, 167.02, 156.10, 152.01, 133.93, 148.12, 143.84, 142.47, 189.16, 147.06, 136.05, 139.69 | 25.4 | 0 / 0.000 |
| 3 35f7ea60 | 0 | bd36ea912616414e | 222.03 / 465 | **117.06** · 164.45, 158.79, 140.90, 126.37, 127.93, 127.09, 121.74, 111.17, 115.87, 110.75, 116.47, 104.46, 113.93, 117.06, 115.32 | **144.42** · 174.12, 143.59, 139.41, 160.15, 150.17, 132.71, 134.45, 149.83, 135.28, 134.76, 134.31, 144.42, 175.28, 145.63, 165.36 | 25.4 | 1 / 0.380 |
| 3 Stage 19 | 0 | bd36ea912616414e | 232.68 / 486 | **146.77** · 181.16, 164.88, 158.21, 154.16, 152.33, 146.77, 124.11, 125.54, 132.07, 160.87, 142.66, 140.76, 136.88, 147.72, 141.79 | **159.73** · 173.67, 159.73, 146.68, 183.67, 156.48, 221.74, 170.04, 182.30, 152.60, 154.14, 146.82, 184.84, 165.71, 156.55, 150.53 | 25.4 | 0 / 0.000 |

Mean month 222.03 → 232.68 ms (+4.80%).
Maximum quarter 465.00 → 506.00 ms (+8.82%).
Forecast 114.71 → 115.08 ms (+0.32%).
Preview 139.26 → 147.06 ms (+5.60%).

Take the median within each set of 15, then the median of the three
rounds for each source. Both changes are below the 20% W13 gate.
All six runs passed 1,500 ms mean, 3,000 ms maximum quarter, 150 ms
forecast, 300 ms preview and 40,000,000 bytes. The last Stage 19
forecast median of 146.77 ms has limited headroom. Retain all previous
misses, runner timings, retries and optimizations above.

#### Additional ledger checks and verification history

I reconstructed the signed product lines for 21–25 and 32 separately
from the CLI output, then compared the sums of **all** product provisions
and reserve balances to the shared 6110 journal and closing 1490 and
2345. The warehouse share comes from the credit roll-forward. Individual
product tags alone would omit the shared entries. The first external
worksheet compared positive and negative zero at discharge with strict
object identity. Subtraction from zero fixed the worksheet. The ledger
and simulator did not change.

| Close | Warehouse cash change | Warehouse principal change | All loan provisions | All funded ACL | All unfunded reserves |
|---|---|---|---|---|---|
| 21 | −587,298.23 | 650,436.12 | 60,130.34 | 590,950.68 | 3,200.21 |
| 22 | −374,837.82 | 433,049.99 | 30,688.38 | 619,346.91 | 2,921.32 |
| 23 | 1,102,209.68 | −1,657,504.35 | 973,610.32 | 589,808.08 | 397,417.74 |
| 24 | −333,570.47 | 937,185.92 | −903,909.39 | 622,860.63 | 2,900.11 |
| 25 | 264,985.81 | −206,378.15 | 15,038.74 | 634,430.31 | 3,242.05 |

A separate desk-wide interruption followed by lender failure preserves
$394,042.44 inside the reserve. At −20% overlay the total is $399,027.39,
at +50% it is $403,389.23. For a holding company formed on a separate
branch of the fixture, the 27 bank and consolidated schedules each
show $4,558,836.90 principal, $5,441,163.10 unused, $47,646.24 monthly
interest and $24,790,075.11 closing cash. Bank NI −$92,149.55 less
$3,740.69 incremental parent costs gives −$95,890.24 consolidated.
Parent pickup eliminates. The parent has zero cash. The peer date is
27. For both methods, each of the four spans and all three scopes,
cash and income tie, net internal charges are zero and equity movement
equals comprehensive income here. Parent and HC spans start at formation.
Thus YTD and trailing consolidated interest for this line are both
$169,952.27 while the longer bank windows show $574,470.02 and
$627,829.71.

During development the automatic investment fixture produced no wins.
Keep it as a negative control. Fixed a stale rate position at discharge,
a branded month type and three lint errors. The first 19-case run
failed on renewal at concentration, too little history for a trimmed
packet and a one-month assumption for the $45/month positive control.
Used a separately paced mandate with room to renew, extended history
and checked $100 ÷ $45 independently. Final focused warehouse 21/21,
affected Chromium 9/9. The blocked browser download used the existing
system Chromium fallback. The detached frozen install needed the shared
store. Retried the CLI harness after exporting its output path and
allowing tsx local IPC. All 26 earlier commands then matched detached
35f7ea60 byte for byte, including mortgage, servicing, equipment,
Batch A, both dealer and both correspondent commands. Stage 18 retains
56 conditional crossings and 19 sustained recoveries with zero
demonstrated attainable crossings or funded recoveries.

First `VITEST_MAX_WORKERS=2 pnpm verify` on 20 December finished 13/14
in 901.373 s. 2,568 passed, one failed. The treasury persistence test
still asserted 97. Updated that exact version assertion to 98 and
its dated comment. No runtime change from the six W13 measurements.
Focused treasury 30/30. Batch A 12.515 s and fan 10.944 s on that
first chain. All 88 browser cases passed, national 9.5 s as printed.
Replay mean 252.97 ms, max quarter 457, forecast 182 and preview 159
over five samples, 25,372,384 bytes. The forecast exceeded 150 ms
while within the 225 ms stage allowance. Keep this observation separate
from the six 15-sample strict runs.

Final local `VITEST_MAX_WORKERS=2 pnpm verify`, same machine, four
quota-adjusted CPUs and three Chromium workers, **14/14 in 900.342 s**.
Checked the summary and all logs. No timeout or coverage change.

| Step | Seconds | Result |
|---|---|---|
| Lint / typecheck | 33.926 / 53.204 | All packages |
| Unit and property | 511.726 | 2,569 in 181 files. Batch A 13.172 s, fan 9.878 s |
| Historical agents / opening industry | 16.491 / 4.986 | 3,973 matched, 27 unmatched filers and 249 acquirers excluded. Opening community margin 3.66% vs 3.81%, adjusted ROA 1.27% vs 1.37% flagged |
| Severe / historical credit | 14.957 / 27.564 | 3.12% peak annualized losses. January 1985–June 2026 product history, 0.050% / 0.50% warehouse benchmarks |
| Deposit history / forced runs | 15.465 / 51.460 | Industry 0.39 / 0.24 vs 0.36 / 0.20. Opening bank checking 0.53 / 0.42 vs 0.11 / 0.02. 19 forced runs and the 2023-pattern liquidity failure |
| Failures / operations | 92.850 / 101.939 | 51 closures, five high ROA observations and 78.5% efficiency flagged. Four cost and efficiency rows marked, seven of seven qualifying default years inside the quartiles |
| Pinned replay | 37.557 | 243.83 ms mean, 444 ms max quarter, five-sample forecast 169 ms above the strict target but within the stage gate, preview 164 ms. 25,372,384 bytes |
| Build / browser | 2.773 / 295.066 | 88 in 11 files, no retries. National plan 10.044 s. Retain NO_COLOR / FORCE_COLOR warning and chunks over 1,200 kB (main 2,091.58, engine 2,279.05, forecast 2,230.50 kB) |

All eight calibration layers and the pinned replay satisfy the nine
portable requirements. Preserve previous diagnosis and the full timing
history including Stage 18 corrective 916.771 s local, Batch A 12.838 /
17.293 s, fan 10.361 / 10.650 s, national 9.590 / 7.8 s local / GitHub.

Fresh runtime discovery using Vitest with `--no-static-parse`, Playwright
`--list` and `node tools/partitions.ts --local` matched 2,569 and 88
cases respectively, each exactly once. No stage acceptance command.

Inactive reconciliation on 20 December 2026 against 35f7ea60. Save
97 → 98 and rule 40 → 41 for signed collateral, outstanding tenders,
credit and cash treatment. Same data and ordered hashes at 24 and 120,
`8632f71f0c34a778` and `bd36ea912616414e`. No migration or re-pin.
Quarter $83,967.34, release $418,219.50, cumulative NI $9,100,942.66,
assets $383,329,667.81, CET1 $37,600,942.66. Rechecked the same
opening with `--months 120 --industry --planning --profitability --span trailing --checkpoints`.
Trailing pretax $3,746,087.53 less $325,662.03 tax gives $3,420,425.50.
Provision $1,256,953.28, expected production loss $647,503.74, RAROC
20.94% versus equity cost 10.90%. Net FTP and overhead offsets zero.
Both 24-month paths survive through 143. The severe target shortfall
peaks at $23,097,682.30 at 141. No statutory failure.

Keep 463 unresolved fiduciary-income filings totaling $328,276,000
unallocated. Retain fee concentrations, the earlier long-panel misses,
FDIC/SBA and owner-machine checks and conditional Phase 8 acceptance
including Windows Edge, production tours, accelerated Chrome and the
reference forecast. Stop after Stage 19. Stage 20 requires separate
authority and a new session.

### Warehouse corrective pass

20 December 2026. From `denovo/`, use `pnpm sim:run --warehouse-example`
for the original worksheet and `pnpm sim:run --warehouse-corrections`
for the paid installations below. See
[9.19.18–24](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-19--warehouse-corrective-pass).
Comparison starts at [8ac5bbaa](https://github.com/CHarrisInvest/Bank-Analyzer/commit/8ac5bbaa4fef0d206ca9bffddd59f563a9fd51c1),
[all six jobs green](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50653113468),
[exactly once](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50653113468/job/156300406490)
for 1,329 + 1,240 Vitest and 44 + 44 Playwright. Keep the original local
and GitHub timings including Batch A 13.172 / 17.139 s, outlook fan
9.878 / 11.346 s and national plan 10.044 / 7.7 s.

#### Orders, collateral and preserved evidence

At 27 a renewal signed with runoff or conversion used to pass submission
and save, then fail ownership reconciliation. Reject the conflicting patch
before accepting its minutes. A separate earlier valid order remains in
force. Test either order, a combined patch, corrupt saved drafts, forecast
isolation and identical live continuation.

At 22 hold lender 2, at 23 record failure, then at 24 sign runoff and
`{id:2,status:'discharge',failedAt:23,verified:true}` during interruption.
The old version consumed the notice. The corrected parcel retains the
instruction date through a second interruption at 25. Carry the gross
$605,957.56 estate claim and $394,042.44 inside unused, fully reserved
even at −20% or +50% management overlays. In 26 collect $545,361.80 once
and release $394,042.44 without cash. No second receipt or release in 27.

A tender waits 30 or 10 days from the two windows and adds 30 per
blocked turn. Advance only against the latest marked base. A working
lien can support a smaller amount. In the separate whole-book outage
$6,275,688.77 waits. Five marks reduce available advances by $1,469.23.
Only $6,274,219.54 funds, with the difference still undrawn. Calculate
fees and floating interest from remittance. The age of the lien includes
waiting time, while missed payments require a funded loan.

A 90-day or explicitly disqualified tender has zero base. Preserve the
obligation and reserve without cash, fee, interest or manufactured
delinquency. The previous version advanced $394,042.44 after five holds
and an adverse eligibility notice. The corrected stale tender stays
inside unused after expiry. A verified withdrawal of `1/2/22/0` on line
2 at 35 during interruption releases it at 36. Service costs clear and
the desk finishes at 37. The command identifies the exact pending parcel
and requires `status: 'withdraw'` and `verified: true`. A failed line
uses the separate failure-date instruction. No automatic substitution.

At 21 the opening spendable balance after existing payables is
$15,403,845.76. Reserve $600 for shared service, 3% of $33,881,592.18
in deposits, the team, step and potential service costs, then
$6,926,124.89 of prior unused. Floor the result to $7,395,263.11.
Opening total capital $26,256,312.71 gives $13,128,156.35 at 50%.
The former save validator accepted zero free cash with identical awards.
The change moved the comparison from seven available lines to zero
and the standard full ramp's first shortfall from month two to one.

Restore now reconstructs cash, limits, capital margins and awards
from the prior balance sheet, credit book, capital and locked policy.
It includes any opening postings already made before locking. Compare
retained sources and check the input fingerprint even when no award
changes. Tests alter derived limits and refresh that check, then alter
cash and its source together. Both fail. A compact forecast keeps only
bounded service and ledger history. It can check the saved inputs,
arithmetic, waiting ages and surviving ledgers but cannot independently
recover omitted pages. The fingerprint detects accidental changes.
It does not authenticate a deliberately rewritten save.

#### Twelve actual operating closes per installation

Invented fixtures use the same $1M facilities and frozen W8 ranges as
the original worksheet. The first two pay $10,000 at 11. For each
replacement, sign runoff at 22 and wait for discharge at 32. File again
at 33, renew expired authority at 42 and pay $10,000 at 43. The mixed
case also files a correspondent partnership at 23 and pays it at 31.
No sale proceeds, parent support, automatic renewal or fresh capital.
Each row includes the setup once and 12 actual closes at 12–23 or
44–55. Losses are pretax dollars under each allocation.

| Cash and installation | Lenders by close | Peak funding need | Revenue loss | RWA loss |
|---|---|---:|---:|---:|
| Retain cash | 0, 0, 0, 3, 6, 9, 12, then 13 × 5 | $13,206,642.30 | $1,352,914.12 | $1,382,498.25 |
| Automatic securities | 0 × 12 | $515,559.81 | $1,348,309.31 | $1,348,309.31 |
| Paid replacement | 0, 0, 0, 4, 8, then 12 × 7 | $12,196,440.26 | $1,399,039.90 | $1,425,732.47 |
| Replacement with correspondent | Same 12 reached | $12,191,237.23 | $1,135,590.07 | $1,163,781.06 |

For each close the CLI matches principal, earned yield, cash and
operating payments to product and desk journal tags, and provision to
the change in both reserves plus charges less recoveries. For funding,
start with actual paid setup and carry cumulative net external payments.
Protect opening unused plus all new limits and desk payments before
receipts. Check again after settlement with ending unused. Track peak
need separately from the bank's available cash above its floor and
target capital margins. Count shared platform cost once. FTP and
internal allocations change earnings only.

At 21 the signed product cash movement is −$587,298.23 and desk cash
cost $55,343.19. Income $62,892.44 less $32,848.25 FTP, plus $164.83
reserve release, less $54,743.19 direct cost and $111,075.93 allocated
gives −$135,610.10. RWA allocates $114,302.47 and gives −$138,836.64.
The 48 physical and 43 policy places leave staff room for 30, contacts
four, unused national stock 107, cash seven, risk 175 and concentration
zero. The extra seven from the static comparison cannot be added here.

At 49 the replacements have 24 physical and 21 policy places. Contact
pace and aggregate headroom both allow four additions. Prior domestic
claims of $1,751,916.67 contribute to $5,566,815.64 reserved in the mixed
case. This lowers cash capacity from 44 to 42 and risk capacity from
151 to 143. Both reach 12 and ultimately have 48 physical and 43 policy
places. Shared costs and allocations change earnings. The mixed case
does not evidence new mortgage demand. The automatic securities control
first falls below the cash floor at 12, with a maximum gap $108,497.52.
All other measured cash gaps and all capital gaps are zero. No legal
suspension occurs.

Every monthly contribution and cumulative result stays negative.
The accumulated trough is the final loss in each row. No crossing,
reversal, finite distance to break-even or sustained recovery occurs.
Retain the original 72 conditional curves and 216 ramps, the separate
positive arithmetic controls and both W8 misses. These four paths test
changing prices, staffing, competition and funding in one invented
economy. They cannot establish attainable results in all markets.

#### Corrective verification and W13

Reproduced the renewal failure, lost discharge, mutable inputs and stale
funding on the starting revision. The first targeted run passed 19 of
21 prior warehouse tests. Rejecting each partially covered tender left
$2,287,826.24 pending at 24. The first retained forecast close also
lacked its prior ledger page. Capping at the current marked amount and
checking available history fixed both. A new test initially expected
desk completion in the withdrawal turn. The final test checks both
credit release and the extra operating close. During independent review,
two mixed runs at 48 and 36 caught an overly broad validation rule for
retired desks. Restrict the competing obligation check to the relevant
live dates. Also remove the duplicate $600 shared fee in the cash-gap
worksheet. The new CLI independently reconstructs the earlier desk's
entire cash reservation.

Final focused lint, config, data-schema and sim typechecks passed.
85 tests across four files passed in 33.46 s. Forecast and recovery
passed 9/9 with one Chromium worker in 1.2 minutes. The earlier 26 CLI
examples matched 8ac5bbaa byte for byte. A recursive comparison of
`--warehouse-example` found every prior value unchanged. Additions were
waiting days, release queue, curtailed amount, waiting base and
deficiency, underwriting sources and input check. The initial sandbox
could not open tsx IPC or access the offline dependency store. The same
commands ran with the required environment access.

20 December 2026, 17:29:05–17:32:54 UTC, 7f10b8a6ce7a, Debian 13.7,
Linux 6.18.64 x86-64, AMD EPYC 9V74, five available CPUs (0–4) with
400000/100000 quota, 18,882,637,824 visible memory bytes and
17,179,869,184 limit, no swap. Node 24.22.3, pnpm 12.26.0, data
`2026-06-30-ba8e91da0b`. Detached 8ac5bbaa outside the repository,
offline frozen install, alternating three rounds against the corrective
implementation, then removed the worktree. No simultaneous test,
browser or CLI workload. One-minute load 2.19 → 1.43. One quota pause
of 0.422 ms. Every `pnpm sim:run --months 120 --budgets --strict`
checked all invariants, 123 alerts. All exits zero. CLI size uses
0.1 MB resolution. Medians use the 15 observations on each side and
the median of those three medians.

| Round and source | Exit | 120 hash | Mean / max quarter ms | Forecast median and 15 observations ms | Preview median and 15 observations ms | Save MB | Quota pauses / ms |
|---|---|---|---|---|---|---|---|
| 1 8ac5bbaa | 0 | bd36ea912616414e | 232.71 / 439 | **115.78** · 134.95, 123.42, 127.19, 115.78, 125.53, 114.15, 111.15, 113.07, 116.32, 117.88, 114.45, 114.32, 104.45, 112.76, 215.22 | **163.98** · 166.83, 163.98, 156.35, 146.67, 151.01, 139.60, 134.83, 146.55, 193.00, 167.55, 206.30, 244.00, 153.14, 264.29, 177.95 | 25.4 | 0 / 0.000 |
| 1 Corrective | 0 | bd36ea912616414e | 251.10 / 681 | **123.90** · 150.47, 151.65, 123.90, 172.33, 134.97, 123.40, 118.37, 126.63, 108.13, 118.43, 127.01, 123.62, 122.52, 115.64, 130.55 | **149.41** · 167.04, 171.26, 143.22, 138.57, 147.00, 133.56, 144.02, 138.04, 156.31, 137.29, 149.41, 193.66, 161.26, 151.05, 154.20 | 25.4 | 0 / 0.000 |
| 2 8ac5bbaa | 0 | bd36ea912616414e | 246.92 / 723 | **139.56** · 192.47, 128.22, 146.52, 140.71, 159.84, 244.92, 204.69, 128.26, 133.95, 136.04, 139.56, 122.19, 129.99, 140.64, 122.70 | **156.07** · 191.05, 136.32, 141.95, 168.50, 141.77, 142.19, 137.78, 156.07, 146.67, 156.46, 162.71, 177.69, 194.74, 179.06, 150.97 | 25.4 | 0 / 0.000 |
| 2 Corrective | 0 | bd36ea912616414e | 230.74 / 448 | **118.52** · 138.68, 137.07, 119.87, 118.52, 133.07, 120.55, 117.20, 112.39, 107.94, 110.96, 107.25, 107.10, 111.28, 119.78, 121.80 | **134.90** · 148.41, 145.81, 134.67, 139.47, 154.27, 127.58, 126.64, 124.60, 136.22, 134.48, 139.77, 129.73, 134.90, 127.90, 162.15 | 25.4 | 1 / 0.422 |
| 3 8ac5bbaa | 0 | bd36ea912616414e | 230.50 / 506 | **133.95** · 138.90, 147.70, 135.73, 139.67, 136.07, 147.81, 128.27, 144.53, 118.61, 127.97, 123.30, 119.66, 115.04, 111.92, 133.95 | **137.93** · 140.96, 152.49, 136.54, 161.29, 149.51, 136.29, 137.93, 131.73, 131.28, 128.44, 139.81, 133.72, 133.91, 188.27, 145.36 | 25.4 | 0 / 0.000 |
| 3 Corrective | 0 | bd36ea912616414e | 227.11 / 419 | **118.60** · 130.13, 149.86, 137.28, 123.31, 143.70, 122.34, 113.75, 110.14, 102.59, 118.60, 104.96, 103.92, 105.58, 113.41, 141.85 | **147.31** · 147.31, 144.47, 148.62, 170.54, 146.03, 142.10, 135.92, 138.45, 146.43, 162.10, 141.87, 196.20, 167.15, 159.21, 150.89 | 25.4 | 0 / 0.000 |

Mean month 232.71 → 230.74 ms (-0.85%).
Maximum quarter 506.00 → 448.00 ms (-11.46%).
Forecast 133.95 → 118.60 ms (-11.46%).
Preview 156.07 → 147.31 ms (-5.61%).

All rounds passed 1,500 ms mean, 3,000 ms maximum quarter, 150 ms
forecast, 300 ms preview and 40,000,000 bytes. Neither median regressed
20%. Keep all earlier failures, retries, timeouts and narrow margins.

`VITEST_MAX_WORKERS=2 pnpm verify` passed all 14 steps in 893.511 s
on the same runtime tree as the focused checks and W13. Checked the
summary and each log. All eight calibration layers and the pinned replay
satisfy the nine portable requirements. No retry or timeout change.

| Step | Seconds | Evidence |
|---|---|---|
| Lint / typecheck | 34.665 / 54.259 | All packages |
| Unit | 512.598 | 2,580 in 182 files, Batch A 12.391 s and outlook fan 10.707 s |
| Historical agents / opening | 15.829 / 5.099 | 3,973 matched, 27 incomplete filers and 249 acquirers excluded. Margin 3.66% vs 3.81% and adjusted ROA 1.27% vs 1.37% flagged |
| Severe / credit history | 15.827 / 28.550 | 3.12% peak annualized. January 1985–June 2026 warehouse 0.050% / 0.50%. Warehouse severe industry peak 0.38% |
| Deposit history / forced runs | 15.208 / 51.684 | 0.39 / 0.24 vs 0.36 / 0.20. Checking 0.53 / 0.42 vs 0.11 / 0.02. 19 banks run, 2023 pattern exhausts liquidity |
| Failures / operations | 96.767 / 97.731 | 51 closures, five high returns and 78.5% efficiency flagged. Four marked cost and efficiency rows. All seven qualifying default years within quartiles |
| Portable replay | 37.588 | 250.35 ms mean, 440 ms maximum quarter, five-sample medians 136 ms forecast and 158 ms preview. 25,372,384 bytes |
| Build / browser | 2.816 / 286.230 | 88 in 11 files, national plan 10.430 s. NO_COLOR / FORCE_COLOR and 1,200 kB warnings. Main 2,091.98, engine 2,284.78 and forecast 2,236.24 kB |

Fresh runtime listing via Vitest `--no-static-parse`, Playwright
`--list` and `node tools/partitions.ts --local` proved one pass per
discovered case in both suites. Phase acceptance stays at Stage 36.

20 December 2026 inactive comparison against 8ac5bbaa. Save 98 → 99,
rule 41 → 42 and warehouse schema 1 → 2 for dates, prior sources and
funding semantics. No migration. Unchanged data, month 24
`8632f71f0c34a778` and month 120 `bd36ea912616414e` without re-pinning.
Consumer quarter $83,967.34, release $418,219.50, cumulative NI
$9,100,942.66, assets $383,329,667.81 and CET1 $37,600,942.66.
Separate inactive `--industry --planning --profitability --span trailing --checkpoints`
through 120 reproduced pretax $3,746,087.53, tax $325,662.03 and NI
$3,420,425.50, provision $1,256,953.28, expected production loss
$647,503.74, RAROC 20.94% against 10.90% equity cost. Net FTP, allocated
and overhead each zero. Both 24-month plans survive to 143. Severe
target gap $23,097,682.30 at 141 with no statutory failure.

The corrected correspondent result remains 56 conditional crossings,
19 sustained recoveries and zero demonstrated attainable crossings or
funded recoveries. Both W8 methods missed. Preserve the 463 unresolved
fiduciary filings totaling $328,276,000 and all earlier calibration
and owner-machine items. Stop at Stage 19 under CLAUDE §§8.2 and 8.10.

### Asset-based lending

Phase 9 Stage 20, 20 December 2026. Run `pnpm sim:run --abl-example`
from denovo. Monetary fields are cents. This is an invented commercial
market with annual turnover of one and both ordinary C&I products.
Since 30 December 2026 the bank of this example is held to its board's
limits (Phase 9 review, 2.5): it opens its first line at index 20, not 21.
The second and third open a month later, so the third clears at 27. The worked
close, the loss after it and the installation evidence are worked anew from
what the example prints now, with figures older stages had moved. The dated
reviews and checks below them keep the figures of their own day.
The $2B recommendation concerns typical scale. Legal authority, live
staff and controls, free funding and profit are four separate questions.

#### What is signed and what clears

* Use business line `abl` and its typed mandate. The bank owns the
  principal and first lien under Build, Lift-out and Partner. The partner
  takes its contractual part of the opening fee outside the bank. Buy
  remains a proposal. A sale indication cannot release cash or credit.
  Standard consent lasts eight months. Plan review can outlast it when
  combined with six months to build. Renew explicitly. Partner takes three
  months plus review. No special ABL license in 12 §3. Common authority,
  exemptions, firing, support, technology and compliance rules still apply.
* A positive locked intake takes 9.8% rounded down by tier from existing
  C&I line and term applications, approvals and expected closings. No
  ordinary offer means no flow from that product. Borrowers already
  responded to price, standards, customer relationships and rivals. The
  desk loses extra business on premium bids. Refusals go outside. At most
  one partial ticket carries forward, beneath the next whole commitment.
  A portable file also consumes this flow. No second market or origination
  enters the ordinary loan grid, payroll, SBA, lease or card books.
* Credit/material supplies the median, log dispersion, materiality and
  lending limits. Representative tickets cycle through the median, high
  and low sizes subject to the signed cap. The register tracks every
  file including smaller ones. A file has its own synthetic borrower,
  one working-capital lien, aging buckets, certificate, inventory mark,
  review and watch status. No outside pledge IDs accepted. This enforces
  disjoint modeled claims by construction. There is no source matching
  individual customers to assets inside historic pooled loans.
* Service policy sets staff, growth, utilization and pricing. Policy and
  Delegated can restrain intake, never sign a facility renewal, strategic
  order or outside receipt. Send dated file notices in `service.lines[].abl`.
  To repair title or dispute evidence request verified collateral and a
  field exam. A stale certificate, lost priority or failed audit can block
  an advance without a missed payment. Collections reduce collateral
  before funding and sweep principal at month end. IO means no scheduled
  installment. SOFR resets monthly, 30/360. At expiry outside refinancing
  covers a modeled 80% of payoff, the rest other borrower cash. The
  60-month amortization setting has no installment inside 36 IO months.
* The fee is 75 bp of the commitment, deferred in 1480 and earned over
  the term. A deferred balance beyond principal is a signed zero-weight
  contra-asset in the regulatory bridge. It cannot reduce commitment RWA.
  A borrowing condition does not permit unconditional cancellation.
  Original tenor exceeds a year, so unused takes 50% conversion even when
  a year or less remains. Pending is a subset. Performance weight 100%,
  150% on nonaccrual. Stress interpolates from 40 to 200 bp annual NCO.
  Through-cycle LGD 25% translates loss to hazard. Simplified lifetime
  allowances use three years on performing and unfunded balances, LGD
  on late balances and full frozen tender outside the overlay.
* Service interruption stops settlement and requires restart for intake.
  A documented miss is separate. Accrued unpaid coupon in 1610 reverses
  at 90 days or confirmed failure. Gross charge-off creates one remaining
  estate claim. Verified proceeds settle once up to the lesser of claim
  and current net collateral. A frozen request needs independent verified
  discharge keyed to failure month. Dated releases wait through interruption.
  Exit and consented servicing transfer retain live bank obligations.
  Conversion cannot fund overlapping credit. No verified settlement
  means duties may outlast maturity. Bank failure retains its own record.

#### Independent worked close and loss

Index 27, October 2028. File 1 removes $303,839.14 aged out,
$750,562.81 collected and $22,933.86 diluted. Three remaining invoice
buckets total $1,972,360.51. Subtract $98,618.03 concentration excess
then exclude 5%. At 80% the $1,780,055.35 eligible invoices support
$1,424,044.28. Inventory of $1.2M less 8% obsolescence, at 50%, adds
$552,000. The 3% reserve takes $59,281.33, leaving $1,916,762.95.
A $730,288.96 pending draw fits alongside prior principal. The sweep
leaves $549,437.19 and the next request for $750,562.81 inside unused.

At 27 the five C&I line tiers start with $2,240,397.40 of would-be
production and retain $2,020,838.47. Term tiers go from $1,960,347.72
to $1,768,233.66. The two reductions sum to $411,672.99 for ABL.
Nothing is added to the original $4,200,745.12. Fractional cents
remain in the original tiers. With what earlier months carried forward
they fill a third commitment, $898,657.93, which clears in this month.

Across three files $969,711.04 opening principal + $1,630,288.96 draws
− $1,640,128.43 swept = $959,871.57 debit balance in 1423 (RC-C / HC-C 4).
File 3 has not drawn. At SOFR 4.626404% plus 225 bp the coupons of the
other two total $14,898.88. Earned fees $1,020.56 bring the ABL credit to
shared 4120 to $15,919.44 (RI 1.a.(2), HI 1.a.(1)(c)). The new file pays
an opening fee of $6,739.93. Remaining deferred $31,969.34.
Unused $3,938,786.36 includes pending $2,224,256.08. RWA equals net
carrying value plus $1,969,393.18 converted, or $2,897,295.41.
ACL is $11,518.46 and unfunded $47,265.44. The combined provision of
$10,783.90 is 1.2% of the new commitment. The other two did not change.

One field visit costs $1,615.92 at current prices. Direct expense
$34,535.14, the provision, matched FTP $10,240.54, shared allocation
$78,118.89 and revenue overhead $487.37 leave −$118,246.40. RWA allocation
leaves −$119,254.21. Quarter to date is the same opening month.
YTD −$1,058,893.99 / −$1,064,576.40 and trailing −$1,216,344.33 /
−$1,222,026.74. Operational capital $28,654.99, total $332,871.01,
expected loss memo $319.96. Revenue-method annualized ROE −466.43%
and RAROC −426.28% against 13.34% cost of equity remain uncapped.
The peer published at 27 covers one whole bank through 26. No separate
filing yield. Compare a new parent's reports only after legal formation.

The following independently sums the monthly rows in the CLI, checks
the statement tax bridge, principal schedule and operating, investing
and financing cash, and divides annualized net by average capital
excluding or including operating capital for ROE or RAROC respectively.
Product excludes the separate service desk. Each pair gives revenue
then RWA allocation. FTP, shared allocation and overhead each sum to
zero across the bank, including the Treasury and rounding offsets.

| Through 27 | Product pretax | Line net cash | Bank pretax | Tax | Bank NI | Bank cash change |
|---|---:|---:|---:|---:|---:|---:|
| Month and QTD | −$33,228.58 / −$34,236.39 | −$3,656.86 | −$121,081.31 | $0.00 | −$121,081.31 | $752,133.04 |
| YTD | −$222,643.23 / −$228,325.64 | −$1,187,579.38 | −$515,531.95 | $0.00 | −$515,531.95 | $5,721,087.31 |
| Trailing | −$222,643.23 / −$228,325.64 | −$1,248,562.34 | −$792,599.95 | $0.00 | −$792,599.95 | $4,793,930.95 |

The sale calculation takes $72,924.87 of trailing gross revenue at
twice sales and a 35% distressed factor given the loss. Quality is
one and there is no growth adjustment. Rounded normal and adverse
indications are $51,047.41 and $35,733.19 after the latter's 30%
discount. There is no buyer and no cash or capital release.

The desk receives no tax credit in this installation. The bank carries
its own tax, losses and valuation allowance, and owes no tax in these
spans. For example, monthly product cash is $31,478.28. Pay the
$34,535.14 direct expense and the $600 shared bill to reach line cash.
RI 1.a.(2) of $333,489.67 already
includes the $15,919.44. Only the remaining $317,570.23 comes from
other product dimensions. The holding company test forms the group
later and compares the partial span before checking all four full spans.

At 28 file 1 fails audit with $549,437.19 deficient. File 2 misses
payment with inventory marked to 20%. File 3 is interrupted. At 29
file 1 cures and file 2 fails. Charge $410,434.38 gross. Freeze
$889,565.62 pending. At 30 aged receivables have run off. Verified
liquidation nets $1.2M × 20% × 92% × 85% = $187,680.00. At 32 the
separate tender discharge and servicing transfer leave two other bank
files. All duties end at 64. Tests also interrupt releases and put
a verified draw on hold through maturity.

#### Installation evidence

The W8 ranges in businesses/abl.json preceded observation. Twelve
price, stress and overhead combinations at each of $1M, $2M and $3M.
The independent worksheet checks each integer and 108 half, three-quarter
and full capacity ramps plus any crossing volumes, with dated audit bills,
upfront receipts, actual cash and capital constraints. The hypothetical
replacement holds staffing and overhead fixed and assumes equal ceilings.
The live simulation varies ticket sizes, funding, collections and losses.
The standard $2M case has 32 physical and 28 policy slots. Demand allows
seven, concentration eight, cash six and capital 72. Cash binds.
The monthly fixed burden including allocations is $110,555.93 /
$111,563.74. At capacity the respective contributions are −$70,597.74 /
−$71,605.55. At six they are −$101,851.83 / −$102,859.64.
No sign change, reversal, attainable crossing or sustained recovery.
Distance is undefined. Both methods miss the 18–36 facility and
12–36 month bands.
The cash test at 27 has $12,647,646.23 of headroom and risk limits allow
$145,773,424.02. On a full-target ramp at standard pricing, conditional
flow supplies seven files in 36 months, with five funded before
the floor binds in month 28. The two conditional paths reach losses
of $3,834,423.49 / $3,870,704.65. Peak needs of $17,254,649.25 /
$17,290,930.41 imply gaps of $4,607,003.02 / $4,643,284.18.
Across all ramps the peak is $17,380,478.30, the maximum conditional
cash gap $4,732,832.07 and capital gap zero. These are plan tests.
No statutory failure follows from a negative plan margin alone.
The tests independently force crossings at 19, 20 and 23 with invented
lower overhead, and remove cash to check that FTP cannot fund a recovery.

Each installation pays $10,000 then runs 36 months from index 12.
Peak includes unused commitments. Cash gaps measure the required floor.
Neither cash-retaining path misses. The automatic path first misses at
12, misses in 25 months and reaches its worst gap at 36.
No capital gap or legal suspension occurred. No positive month, cumulative
reversal or funded payback under either allocation. The highest monthly
contribution was −$8,847.69. Preserve these shortfalls.

| Installation | Peak files | Peak external need | Worst cash gap | Cumulative by revenue | Cumulative by RWA |
|---|---:|---:|---:|---:|---:|
| Retain cash | 8 | $14,315,490.59 | $0 | −$3,940,706.91 | −$3,985,974.96 |
| Automatic securities | 4 | $7,917,501.27 | $240,704.18 | −$3,476,865.55 | −$3,484,010.41 |
| Competing credit | 8 | $14,299,886.49 | $0 | −$3,707,966.07 | −$3,753,141.51 |

The two eight-file paths spend $74,626.22 and $74,580.78 on audits,
$41,818.78 and $42,817.86 on monitoring. Automatic securities spends
$16,826.75 and $8,759.53.
In the last path the respondent plan filed at 12 is refused. A fresh
filing at 23 becomes effective at 28. The fixture signs a $100 order at
31 and again until one settles. The board asks for 60% liquid assets
from 31, so those of 31 and 32 are refused. At 33 the floor is back at 15%
and the order settles, allowing
concurrent respondent credit up to $880,000 and senior claims up to
$1,208,600.00. The ABL growth setting is one from 32. No automatic order,
affiliate support, filing income or capital injection.

#### Stage 20 review and W13

Starting from the cloud work branch at `5873b5ec`, explicitly fetched
and switched to clean `de-novo` at `57b12d4d18c20b3f08272789add37bf9914b53f8`.
Tracking originally covered main only. The six ultimately successful
[jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50659264313)
and [one result per case](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50659264313/job/156322237893)
include the inherited unit2 retry detailed in STATUS. The system pnpm
did not match and Corepack resolution failed. Installed pinned pnpm
outside the repository. An initial offline worktree install could not
see the store. Reused all 386 packages and verified the offline frozen
install in the check environment. The first sandboxed tsx launch could
not open its local pipe. Used the permitted runner for local sockets.

Development exposed an undrawn fee exceeding principal by $14,583.33.
Separate the excess in the capital bridge. A liquidation test caught
new invoices entering a delinquent pool. Stop replenishment on missed
payments. The first competing run tried to fund a refused plan. Keep
the refusal and retry the application only when permitted. Two tests
looked under the wrong selector and one compared pre-formation bank
months with the parent's shorter history. Check each legal span. Fixed
optional-value narrowing and import lint findings. Focused runs passed
100 cases in five files and 13 corporate and forecast browser cases.
The last focused run passed all 24 ABL cases including concurrent missed
payment and interruption. The 28 prior CLI outputs match byte for byte.

20 December 2026, Linux 6.18.64 x86_64, Debian 13, host `1c3747d08031`,
AMD EPYC 9V74 80-Core Processor, CPUs 0–4 available, quota 400000/100000
(four CPUs), 16 GiB limit. Node 24.22.3, pnpm 12.26.0, Chromium
156.0.8078.79. Data `2026-06-30-ba8e91da0b`. Alternated
`pnpm sim:run --months 120 --budgets --strict` from denovo in a detached
outside worktree and the staged implementation. No concurrent builds,
test runs or other simulations. Times in milliseconds. One-minute load
and cgroup throttling deltas record machine conditions. Same ordered
hash `bd36ea912616414e` and 25.4 MB displayed for every run. Each
forecast and preview uses the median of fifteen. Compare the three
medians per revision. Preserve the entire first comparison. Its second
candidate exceeded 150 ms. With only 56 µs throttled, the cause is
unresolved. Both relative medians improved. Repeated the complete
sequence unchanged, including budgets and sample counts.

First comparison

| Run | UTC | Exit | Mean month | Slowest quarter | Forecast | Preview | Load start → end | Throttled µs |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1-base | 18:35:00–18:35:39 | 0 | 226.48 | 408 | 127.02 | 152.92 | 4.59 → 3.13 | 0 |
| 1-candidate | 18:35:39–18:36:20 | 0 | 244.73 | 494 | 121.91 | 145.21 | 3.13 → 2.17 | 0 |
| 2-base | 18:36:20–18:36:58 | 0 | 232.83 | 662 | 122.46 | 154.96 | 2.17 → 1.65 | 0 |
| 2-candidate | 18:36:58–18:37:39 | 1 | 251.79 | 455 | 160.93 | 182.36 | 1.65 → 1.51 | 56 |
| 3-base | 18:37:39–18:38:16 | 0 | 233.02 | 431 | 116.19 | 135.51 | 1.51 → 1.31 | 11,409 |
| 3-candidate | 18:38:16–18:38:52 | 0 | 223.18 | 397 | 108.39 | 140.02 | 1.31 → 1.36 | 0 |

Medians in ms, starting revision → Stage 20. Mean month 232.83 → 244.73 (+5.11%), quarter 431.00 → 455.00 (+5.57%), forecast 122.46 → 121.91 (-0.45%), preview 152.92 → 145.21 (-5.04%).

<details><summary>All forecast (F) and preview (P) observations in ms</summary>

```text
1-base F 149.35, 145.16, 127.02, 119.65, 174.69, 131.48, 127.84, 114.59, 128.79, 114.95, 130.95, 114.32, 114.51, 113.49, 122.92
1-base P 156.85, 148.10, 156.08, 175.54, 154.57, 135.35, 144.56, 155.43, 145.99, 151.69, 177.13, 152.92, 145.86, 149.10, 153.31
1-candidate F 160.09, 134.25, 121.91, 116.99, 130.78, 122.83, 121.82, 122.59, 142.53, 169.50, 119.25, 115.00, 114.29, 119.89, 116.07
1-candidate P 164.18, 153.84, 135.32, 144.76, 155.75, 135.40, 129.19, 145.21, 157.33, 130.80, 133.86, 150.35, 137.20, 196.23, 159.50
2-base F 165.52, 128.73, 129.43, 127.04, 132.83, 122.46, 118.11, 115.81, 105.45, 120.37, 125.40, 111.82, 116.99, 122.57, 116.58
2-base P 165.40, 154.74, 214.63, 186.90, 150.88, 158.63, 165.82, 143.29, 138.83, 162.81, 196.49, 154.96, 140.57, 148.49, 149.31
2-candidate F 199.07, 143.90, 125.15, 138.10, 147.71, 159.76, 142.15, 180.59, 196.55, 167.78, 165.36, 160.93, 143.89, 163.14, 197.48
2-candidate P 263.34, 190.20, 232.52, 232.62, 250.54, 179.95, 179.22, 182.42, 173.40, 176.62, 159.12, 243.72, 180.78, 182.36, 173.13
3-base F 131.95, 138.55, 127.44, 121.12, 134.04, 113.39, 117.70, 112.47, 104.30, 110.45, 105.04, 108.09, 109.71, 116.19, 127.75
3-base P 175.05, 135.51, 148.00, 152.55, 143.81, 141.12, 123.74, 134.29, 127.05, 130.78, 128.28, 124.17, 122.75, 137.16, 175.92
3-candidate F 136.52, 122.06, 114.35, 110.40, 123.18, 112.42, 112.18, 105.72, 103.76, 108.39, 103.92, 101.79, 103.66, 103.27, 106.87
3-candidate P 136.33, 156.12, 170.18, 142.80, 186.20, 133.56, 141.23, 132.36, 136.78, 136.49, 164.62, 153.54, 139.30, 138.37, 140.02
```

</details>

Complete repeat on the same code

| Run | UTC | Exit | Mean month | Slowest quarter | Forecast | Preview | Load start → end | Throttled µs |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1-base | 18:39:00–18:39:38 | 0 | 235.46 | 452 | 129.45 | 148.41 | 1.15 → 1.42 | 0 |
| 1-candidate | 18:39:38–18:40:16 | 0 | 244.66 | 672 | 116.89 | 160.73 | 1.42 → 1.22 | 0 |
| 2-base | 18:40:16–18:40:53 | 0 | 229.99 | 437 | 122.48 | 149.94 | 1.22 → 1.17 | 0 |
| 2-candidate | 18:40:53–18:41:29 | 0 | 225.60 | 497 | 128.25 | 142.21 | 1.17 → 1.31 | 0 |
| 3-base | 18:41:29–18:42:05 | 0 | 223.96 | 421 | 113.49 | 144.99 | 1.31 → 1.32 | 199 |
| 3-candidate | 18:42:05–18:42:42 | 0 | 232.15 | 421 | 114.69 | 139.43 | 1.32 → 1.18 | 99 |

Medians in ms, starting revision → Stage 20. Mean month 229.99 → 232.15 (+0.94%), quarter 437.00 → 497.00 (+13.73%), forecast 122.48 → 116.89 (-4.56%), preview 148.41 → 142.21 (-4.18%).

<details><summary>All forecast (F) and preview (P) observations in ms</summary>

```text
1-base F 150.28, 138.13, 134.37, 131.97, 147.35, 129.45, 130.53, 114.99, 104.10, 112.32, 117.03, 127.18, 112.82, 130.17, 115.21
1-base P 150.41, 153.52, 143.10, 149.86, 147.30, 148.41, 133.29, 136.99, 139.74, 156.23, 177.75, 155.84, 162.70, 139.41, 137.62
1-candidate F 132.13, 125.93, 116.89, 115.04, 117.17, 125.51, 113.47, 117.42, 111.07, 110.85, 109.03, 115.10, 105.44, 142.10, 121.43
1-candidate P 284.76, 184.40, 168.53, 148.99, 148.07, 162.33, 179.66, 159.94, 143.54, 148.22, 160.73, 186.14, 158.39, 175.95, 151.73
2-base F 124.19, 140.85, 122.48, 124.29, 129.70, 118.54, 122.68, 114.99, 106.28, 132.22, 138.47, 113.40, 108.68, 110.78, 113.65
2-base P 162.61, 153.81, 163.24, 157.34, 161.53, 132.77, 140.70, 143.38, 139.44, 138.88, 134.30, 143.96, 182.27, 149.94, 159.46
2-candidate F 128.85, 119.05, 114.46, 111.26, 114.46, 128.53, 139.63, 128.25, 127.92, 131.16, 137.87, 129.23, 127.05, 136.11, 114.01
2-candidate P 142.21, 164.96, 140.63, 172.41, 158.58, 135.29, 131.62, 136.51, 132.31, 134.41, 137.94, 194.63, 158.78, 142.92, 148.06
3-base F 131.72, 127.55, 117.97, 113.18, 122.77, 114.46, 119.41, 113.49, 110.62, 110.90, 110.48, 108.61, 112.24, 116.25, 111.77
3-base P 142.00, 154.10, 139.55, 141.91, 151.15, 138.60, 142.65, 144.99, 153.74, 140.22, 181.71, 149.15, 155.43, 142.54, 152.47
3-candidate F 132.98, 129.11, 127.19, 120.76, 128.94, 118.78, 114.69, 110.10, 103.57, 165.54, 106.82, 103.05, 102.30, 103.70, 103.51
3-candidate P 150.28, 133.56, 158.78, 136.25, 143.13, 137.54, 135.04, 131.58, 147.61, 132.65, 139.43, 185.98, 149.26, 133.38, 370.66
```

</details>

The repeat passed all six strict commands under 1,500 ms mean,
3,000 ms quarter, 150 ms forecast, 300 ms preview and 40,000,000 bytes.
Neither forecast nor preview median regressed 20% on either comparison.
The detached worktree was removed. The 25.4 MB display rounds the
size. Replay reports exact bytes below.

#### Stage 20 verification

The first `VITEST_MAX_WORKERS=2 pnpm verify` finished 13/14 in
952.218 s. The treasury policy save test still expected version 99.
Vitest passed 2,603 of 2,604. Both discovery commands succeeded and
the partition check rejected the unsuccessful unit report. All 88
browser cases passed. Batch A 12.645 s, outlook fan 9.807 s, national
10.644 s. Replay mean 256.37 ms, maximum quarter 629 ms and five-run
forecast and preview 156 and 167 ms. The forecast exceeded the strict
target within the 225 ms stage allowance. Save 25,372,385 bytes.
The only package change after W13 was that dated assertion from
99 to 100. All 30 treasury policy cases passed separately in 9.74 s.
No coverage change, timeout adjustment or weakening of round-trip checks.

The complete second run on the final package tree passed 14/14 in
946.233 s. Inspected `.verify/summary.json`, every step log and the
case reports. Both historical backtests and all eight calibration layers
passed their existing gates. Keep all twelve diagnostic rows. The nine
portable requirements are the eight calibration layers plus pinned replay.

| Step | Seconds | Evidence |
|---|---:|---|
| Lint / typecheck | 35.139 / 56.213 | All packages |
| Unit and property | 546.091 | 2,604 cases, 183 files. Batch A 12.286 s, outlook fan 11.246 s |
| Historical agents / industry | 17.576 / 5.159 | 3,973 matched, 27 incomplete and 249 acquirers excluded. Opening community margin 3.66% vs 3.81%, adjusted ROA 1.27% vs 1.37% flagged |
| Severe / credit | 14.886 / 28.553 | Industry peak annualized NCO 3.12%, C&I 2.46%, warehouse 0.38%. Historical product exercise 1985–2026 ABL 0.400% and 2.00%, warehouse 0.050% and 0.50%. No new empirical claim about field terms |
| Deposit history / forced runs | 15.962 / 52.715 | Middle bank 0.39 / 0.24 vs 0.36 / 0.20. Middle pricing checking 0.53 / 0.42 vs 0.11 / 0.02. Runs on 19 banks. The 2023-pattern bank loses $79.4M and closes for liquidity |
| Failures / operations | 95.644 / 101.746 | 51 failures, five marked high returns and 78.5% efficiency. Four marked cost or efficiency rows. Default within peer quartiles all seven eligible years |
| Ten-year game | 37.337 | Invariants, both pins and profit. Mean 242.91 ms, maximum quarter 676 ms, five-sample forecast 132 ms and preview 179 ms |
| Production build / Chromium | 2.830 / 303.745 | 88 in 11 files, national plan 9.960 s. Zero flaky or skipped. NO_COLOR / FORCE_COLOR and 1,200 kB warning retained. Main 2,095.78, engine 2,318.40 and forecast 2,269.71 kB |

Fresh `pnpm exec vitest list --no-static-parse --json=.verify/unit-list.json`
and `PLAYWRIGHT_JSON_OUTPUT_FILE="$PWD/.verify/browser-list.json" pnpm --filter @denovo/web exec playwright test --list --reporter=json`
followed by `node tools/partitions.ts --local` confirmed every one
of 2,604 Vitest and 88 Playwright cases passed exactly once.

20 December 2026 against 57b12d4d. Save 99 → 100, rule 42 → 43 and
ABL schema 1 for new collateral, authorization and settlement state.
Warehouse stays at 2. No migration or re-pin. Compressed 25,372,384 →
25,372,385 bytes. Both independent
`pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints`
runs confirmed unchanged month 24 `8632f71f0c34a778` and month 120
`bd36ea912616414e`. Consumer quarter $83,967.34, release $418,219.50,
cumulative NI $9,100,942.66, assets $383,329,667.81 and CET1
$37,600,942.66. Trailing pretax $3,746,087.53, tax $325,662.03 and
NI $3,420,425.50, provision $1,256,953.28, production loss memo
$647,503.74, RAROC 20.94% against 10.90% equity cost. FTP, allocation
and overhead each net to zero. Baseline and severe survive all 24
months through 143. Severe plan gap peaks at $23,097,682.30 at 141.

Retain Stage 18's 56 conditional crossings, 19 sustained recoveries
and zero demonstrated attainable crossings or funded recoveries.
Stage 19 retains 72 curves, 216 ramps, 13 / 0 / 12 / 12 actual peaks,
$108,497.52 automatic cash gap and no crossing or sustained recovery.
Keep both methods' misses in each stage, uncapped returns, historical
diagnostics, fee concentrations and 463 unresolved fiduciary-income
filings totaling $328,276,000. No new source evidence. Owner-machine
and Phase 8 obligations in STATUS stand. Stop at Stage 20 under
CLAUDE §§8.2 and 8.10. Stage 21 needs new authorization and session.

### ABL corrective pass

20 December 2026. From denovo run `pnpm sim:run --abl-corrections`
for an invented three-file book. Output amounts are integer cents.
The original `--abl-example` remains the installation and profitability
study. Decisions [9.20.17–22](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-20--abl-corrective-pass)
cover the narrower correction.
Since 30 December 2026 the bank of this example is held to its board's
limits (Phase 9 review, 2.5): its first line opens a month earlier, so
every step below comes a month earlier. File 1 is the same to the cent.
The last three rows of its table changed, being sums over three files.

#### Settlement through interruption

File 1 fails at 27 with a junior lien. The charge is $569,711.04 gross
and $730,288.96 remains frozen inside unused. At 28 the bank receives
verified first-lien evidence and a verified final sale for the claim.
On d5942ac9 this collected $569,711.04 immediately. A one-turn hold
saved only the amount. A month on the uncleared lien drove proceeds to
zero and the entire estate disappeared. Reproduced across save and reload.

A held request now retains the filing month of the correction and the
tender. An exam requires actual capacity. On a clear file the bank takes
the least of verified proceeds, the gross remaining claim and current
net collateral. Invoices age and inventory can fall during the hold.
One final sale exhausts the claim. Any short recovery remains a loss.
The separate draw needs its own dated withdrawal or discharge.

| File 1 in the interrupted case | 28 | 29 | 30 |
|---|---:|---:|---:|
| Ending claim | $569,711.04 | $0 | $0 |
| Cash debit / ACL credit | $0 | $569,711.04 | $0 |
| Ending frozen draw | $730,288.96 | $730,288.96 | $0 |
| File audited | No | Yes | No |
| All ABL fieldwork | $1,622.54 | $1,624.13 | $1,626.34 |
| All ABL provision | $0.00 | −$569,711.03 | −$730,288.97 |
| Ending 1423 across the book | $849,113.52 | $715,487.35 | $831,554.53 |

The provision equals change in funded and unfunded reserves plus
gross charges less receipts. At 29 other reserve movements add one
cent. Recoveries do not restore 1423 or create yield in 4120.
Simultaneous settlements post one cash debit with one offset to ACL.
The file tape identifies each receipt.

Use `service.lines[].abl.notices`. A later correction on an unresolved
failed estate uses `status: "review"`, the original `failedAt`,
`collateral: "verified"` and `verified: true`. This review cannot pay
a second receipt. New adverse evidence supersedes pending lien repair.
If a positive receipt has no remaining collateral support, the event
log requests fresh evidence and the estate stays open. Submit an
explicit verified liquidation of zero to record a final zero sale.
Pending cures wait for service. A fresh missed payment supersedes a
queued cure and a confirmed failure still charges off the principal.

#### Precision and revaluation

The second hold extends through 29. Inventory of $1,200,000 is marked
at 0.5000006 and no invoice survives to 30. Retain the decimal that
round-trips through JSON, including scientific notation. The engine
divides integer ratios at each contractual floor. It computes exact
haircut complements and rounds the 3% reserve to the nearest cent,
half away from zero. Signed advance rates retain their six-place limit.

| Step | Independent result |
|---|---:|
| $1,200,000 × 5,000,006 ÷ 10,000,000 | $600,000.72 |
| Eligible inventory after 8% obsolescence | $552,000.66 |
| 50% advance | $276,000.33 |
| Reserve | $8,280.01 |
| Availability | $267,720.32 |
| Final recovery after 15% liquidation expense | $469,200.56 |

The former $267,720.53 and $469,200.93 arose from rounding the mark
up to 0.500001. The corrected draw test pays at the limit and blocks
the entire tender a cent above it. The sale posts once at 30, leaves
the frozen draw unchanged and posts no recovery at 31. Properties also
check nine-decimal rates, stress, small exponents and exact endpoints.

#### ABL corrective verification and W13

20 December 2026 on 1c3747d08031, AMD EPYC 9V74 80-Core Processor,
Debian 13 x86_64, Linux 6.18.64, CPUs 0–4 available, 400000/100000 quota
(four CPUs), 16 GiB. Node 24.22.3, pnpm 12.26.0, Chromium 156.0.8078.79.
Checked the clean local branch and live d5942ac9 before editing.
Refreshed a stale remote-tracking reference. [Starting run](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50668791900)
and [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50668791900/job/156351640047)
confirmed six successful jobs after one failed-job retry. Preserve
Batch A 12.286 s locally, 21.529 s against 20 s on GitHub, 10.906 s
independently and 13.651 s on retry. The outlook fan took 11.995 s on
GitHub and the national plan 9.0 s. No timeout or coverage changes.

Focused lint and config, data-schema and sim typechecks passed. The
five-file run passed 98 cases including 19 new regression and property
cases. Chromium passed 19 corporate, forecast and recovery cases.
All 29 previous CLI outputs matched byte for byte, 18,409,717 bytes,
including both earlier credit corrections and the full ABL example.
The new command uses only invented borrowers and markets.

Compared d5942ac9 in an external detached worktree with the frozen
candidate using `pnpm install --offline --frozen-lockfile` for the
comparison and `pnpm sim:run --months 120 --budgets --strict` for each
run from denovo. No competing tests, builds or simulations. One-minute
load and cgroup throttling deltas are below. All six commands exited
zero using data `2026-06-30-ba8e91da0b`, hash `bd36ea912616414e` and
25.4 MB as displayed. Maximum quarter and mean month in ms. Each
forecast and preview is the median of fifteen. The worktree was removed.

First comparison

| Run | UTC | Exit | Mean month | Slowest quarter | Forecast | Preview | Load start → end | Throttled µs |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1-base | 20:10:19–20:10:57 | 0 | 225.95 | 414 | 126.16 | 149.97 | 1.60 → 1.41 | 4,088 |
| 1-candidate | 20:10:57–20:11:36 | 0 | 247.00 | 608 | 129.38 | 156.52 | 1.41 → 1.21 | 0 |
| 2-base | 20:11:36–20:12:14 | 0 | 240.28 | 560 | 114.69 | 147.31 | 1.21 → 1.52 | 0 |
| 2-candidate | 20:12:14–20:12:53 | 0 | 247.92 | 637 | 107.91 | 138.73 | 1.52 → 1.37 | 209 |
| 3-base | 20:12:53–20:13:30 | 0 | 230.08 | 532 | 123.11 | 169.04 | 1.37 → 1.24 | 0 |
| 3-candidate | 20:13:30–20:14:09 | 0 | 241.22 | 460 | 126.36 | 148.98 | 1.24 → 1.18 | 0 |

Medians in ms, Stage 20 → corrective pass. Mean month 230.08 → 247.00 (+7.35%), quarter 532.00 → 608.00 (+14.29%), forecast 123.11 → 126.36 (+2.64%), preview 149.97 → 148.98 (-0.66%).

<details><summary>All forecast (F) and preview (P) observations in ms</summary>

```text
1-base F 143.33, 171.49, 122.39, 121.47, 126.57, 126.16, 126.24, 131.40, 126.81, 172.35, 112.40, 118.89, 119.60, 108.25, 119.35
1-base P 149.97, 155.93, 152.12, 138.85, 144.39, 139.80, 138.49, 135.41, 151.97, 147.83, 196.46, 218.64, 148.09, 212.86, 166.08
1-candidate F 162.32, 163.23, 141.38, 129.38, 126.95, 125.96, 134.38, 120.97, 117.09, 125.96, 129.57, 114.98, 113.47, 132.82, 145.65
1-candidate P 176.88, 175.07, 148.07, 155.27, 167.97, 156.46, 147.75, 160.37, 142.55, 157.82, 140.05, 156.93, 148.83, 208.31, 156.52
2-base F 129.40, 142.13, 135.50, 124.94, 123.10, 112.33, 114.69, 113.60, 105.94, 109.00, 105.86, 104.21, 118.77, 108.23, 123.73
2-base P 147.31, 167.12, 154.22, 155.92, 152.21, 133.73, 137.93, 128.95, 127.44, 132.06, 184.94, 149.54, 136.28, 142.63, 147.73
2-candidate F 149.06, 126.62, 117.79, 128.52, 113.16, 108.63, 107.91, 107.70, 104.46, 107.78, 106.72, 105.12, 101.85, 106.78, 111.11
2-candidate P 144.08, 152.75, 139.22, 138.73, 137.31, 135.91, 134.60, 128.67, 138.29, 128.35, 136.04, 169.84, 154.48, 140.51, 166.41
3-base F 127.18, 126.15, 123.11, 124.68, 127.49, 114.97, 121.82, 128.65, 113.16, 141.86, 129.44, 112.05, 117.76, 114.78, 117.67
3-base P 164.23, 176.19, 160.28, 161.29, 153.73, 179.92, 182.79, 156.91, 162.33, 169.04, 205.53, 202.04, 182.77, 184.59, 149.57
3-candidate F 135.68, 141.73, 128.05, 125.80, 149.30, 148.35, 126.36, 124.37, 126.16, 133.07, 125.85, 137.41, 111.85, 122.19, 115.10
3-candidate P 156.70, 165.15, 150.01, 142.19, 151.93, 150.93, 143.27, 140.76, 140.55, 152.25, 135.99, 176.41, 148.98, 134.56, 147.93
```

</details>

All six results meet the 1,500 ms mean month, 3,000 ms maximum quarter,
150 ms forecast, 300 ms preview and 40,000,000 byte strict budgets.
Both relative medians are inside the 20% gate. Keep previous unsuccessful
comparisons and timing history above.

`VITEST_MAX_WORKERS=2 pnpm verify` passed all 14 steps in 905.571 s
on the same package tree. Reviewed the summary, every log and case
reports. Both historical backtests passed. The eight calibration
layers and pinned replay meet the nine portable requirements. Retain
all twelve diagnostic rows, the checking differences, liquidity failure,
fee concentrations and uncapped returns. No local failures or retries.

| Step | Seconds | Observation |
|---|---:|---|
| Lint / typecheck | 35.399 / 58.478 | All packages |
| Unit | 528.866 | 2,623 in 184 files. Batch A 12.516 s, outlook fan 10.363 s |
| Historical agents / industry | 16.920 / 5.467 | 3,973 compared. Excluded 27 incomplete and 249 acquirers. Community margin 3.66% vs 3.81%, adjusted ROA 1.27% vs 1.37% flagged |
| Severe / historical credit | 16.632 / 29.307 | Peak annualized 3.12%. Historical ABL 0.400% / 2.00%, warehouse 0.050% / 0.50% |
| Deposit history / forced runs | 15.256 / 49.518 | Middle bank 0.39 / 0.24 vs 0.36 / 0.20. Checking under middle pricing 0.53 / 0.42 vs 0.11 / 0.02. Runs on 19 banks. The 2023 pattern still exhausts liquidity |
| Failures / operations | 96.762 / 98.158 | 51 failures, five high returns and 78.5% efficiency flagged, four marked expense or efficiency rows, seven of seven default years in quartiles |
| Ten-year replay | 36.858 | 243.41 ms mean, 478 ms maximum quarter, five-sample forecast 131 ms, preview 145 ms. Compressed 25,372,385 bytes |
| Build / browser | 2.461 / 278.885 | 88 in 11 files. National 10.367 s. NO_COLOR / FORCE_COLOR and 1,200 kB warnings. Main 2,095.80 kB, engine 2,321.35 kB and forecast 2,272.65 kB |

Fresh Vitest runtime listing with `--no-static-parse`, Playwright
`--list --reporter=json` and `node tools/partitions.ts --local` proved
one pass per discovered case. No skip, flaky case or timeout change.

20 December 2026 against d5942ac9. Save 100 → 101, rule 43 → 44,
ABL schema 1 → 2 for the new dated evidence and exact collateral limits.
Warehouse stays at 2. No migration or re-pin. Same data and compressed
size. Independent `pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints`
matched all output except timing. Ordered hashes `8632f71f0c34a778` at
24 and `bd36ea912616414e` at 120. Consumer quarter $83,967.34, release
$418,219.50, cumulative NI $9,100,942.66, assets $383,329,667.81 and
CET1 $37,600,942.66. Trailing pretax $3,746,087.53, tax $325,662.03,
NI $3,420,425.50, provision $1,256,953.28, production loss memo
$647,503.74 and RAROC 20.94% against 10.90% equity cost. FTP, allocated
and overhead each net to zero. Both 24-month paths survive through
143. The severe plan gap peaks at $23,097,682.30 at 141.

Keep both W8 misses for each of Stages 18–20. ABL retains 36 curves,
108 ramps, actual peaks of 9 / 3 / 9 and the $2,069,362.22 automatic
cash gap. No crossing or sustained payback. The synthetic, disjoint
collateral pools cannot establish historical borrower-level ownership.
Retain 463 unresolved fiduciary-income filings totaling $328,276,000.
Phase 8 conditions and owner-machine obligations remain open. Stop
under CLAUDE §§8.2 and 8.10. Stage 21 requires a new session and
separate authorization.

## Fund finance and specialty lending

20 December 2026, 9.P1 Stage 21. Run `pnpm sim:run --ndfi-example` from
denovo with Node 24 and pnpm 12.26.0. The JSON uses invented banks, months
from zero and cents. See [9.21.1–16](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-21--ndfi).
The 9.a product is `ndfi_fund_finance`, business `fund_finance`, service
pool `ndfi`. The $5B recommendation is independent of eligibility,
readiness and profitability.

### Mandate and evidence

- Submit a business launch with a route and signed `ndfi` terms as in
  `packages/sim/bin/ndfi.ts`. Select fund, specialty or mixed. Bind a limit,
  advance and expiry, with exclusive collateral rights, review and
  counterparty acceptance. The common engine applies ordinary bank powers,
  new business (six months) or partnership (three), plan consent and
  overlapping reviews. No additional licensing delay for this profile.
  At index 9 the example needs renewed eight-month consent. Renew at 10,
  pay the $10,000 platform at 11 on open books, then staff and ramp.
  Signing confers no cash. Partner shares upfront fees but leaves bank
  credit risk. Lift-out pays signing and guarantees with portable prospects
  reduced by dispute and attrition. Buy is a proposal awaiting Phase 10.
- Use service policy for producers, maximum, pricing, growth, utilization
  and posture. Manual holds choices. Policy and Delegated use the common
  staffing, risk and capacity controls. The latter stops growth under
  stress. Blocked or impaired files stop automatic intake. Inspect
  `engine.businesses`, `previewService`, the delegation digest and changes.
  A fresh signed order is required for strategy. Forced paths and
  forecasts use the same files without drawing random failures.
- Submit `service.lines[].ndfi` with notices by facility ID and optional
  lists of investors excluded, delayed or defaulted and sponsors in
  default. Use actual identifiers from the latest book. Failure and
  exclusion follow the common investor. Separate pledges have distinct
  face amounts. A normal notice may request an amount or call. An outage
  blocks settlement. Restart intake explicitly after suspension. Review
  enforceability, verify cures and withdraw blocked draws separately.
  A renewal is due exactly at maturity and cannot accompany exit.
  Runoff stops new awards. A consenting successor can service retained
  claims. There is no early sale cash or simultaneous replacement desk.
- A missed payment starts delinquency. At three misses reverse unpaid
  accrual. After four missed periods or actual default charge gross
  principal. Pending requests stay inside unused and freeze in full on
  failure. Verified liquidation and discharge reference the failure month
  independently. A final receipt settles the estate once up to the claim
  and remaining support. No investor receipt survives as another recovery.
  A player-bank failure instead preserves positions in the failure view.

### Sources and judgment

The shipped loan-fee TAM in 2026-06-30-ba8e91da0b reports $380,608,181,000
fund finance and $786,840,904,000 other nonbank credit. Mortgage warehouse
$356,098,570,000, securities-based $573,489,450,000 and other loans
$248,402,233,000 remain separate. These are stocks. Subtract outstanding
commitments before competing for synthetic contacts. Prior equity returns
and business tightening move bids, draw pressure, eligible value and loss.
The invented national markets each have $120M. No county carve, second
material origination, mortgage purchase, SBL advance or fee yield.

Industry books retain separate 24/36-month, 90/80% floating historical
proxies using the same product mapping. Those files cannot establish
individual collateral rights, transitions or overlap across lenders.
Stage 34 owns industry reconciliation. The player model represents only
the floating segments. For funds use SOFR +200 bp, 25 bp upfront, 55%
reference utilization, 1/10 bp annual net loss and 10% LGD (B §2).
All 24 contractual months are IO. The 60-month amortization parameter
creates no principal instalment. Zero CPR and 80% refinance memo leave
a balloon. For finance companies model 36 months, SOFR +325 bp, 50 bp
upfront, 65% use, 40/300 bp loss, 45% LGD and a cash-flow limit without
LPs. These are judgments apart from the historical term. Both use 100%
performing risk weight and 50% unused conversion because the original
binding term exceeds a year. A collateral condition is no unconditional
right to cancel. See 07, 10 §3 and config/data/businesses/ndfi.json.

Six synthetic LPs commit twice each fund's line. One investor is shared.
Cap each at 20% of remaining uncalled face, exclude failed or ineligible
names, apply the market haircut then floor the signed advance. Exact
decimal multiplication uses the corrected ABL arithmetic. Calls normally
go out quarterly, due a month later. Paydowns release bank room but
never restore uncalled capital. The deterministic notice scenarios for
LP and sponsor failures supplement seeded borrower defaults. Reviews
cost $1,500 every six months and at signing, monitoring $300 per task,
indexed, in addition to team, platform and step costs.

### Hand reconciliation

In the retained-cash installation at 15 four $2M lines sign. Cash fees
$20,000 credit deferred fees, $833.32 moves to 4140. Unused $8M includes
$4.4M pending. Reserve $1,600 and converted exposure $4M. At 16 another
four sign and the first four fund. Debit 1474 $4.4M, credit cash. Unused
$11.6M includes $4.4M pending. Converted $5.8M. Funded ACL is four times
$1.1M × 0.01% × 23/12 rounded per file, $843.32. Unfunded reserve
$2,290. Provision $1,533.32. Interest cash $24,321.32 plus $1,666.64
earned fees gives $25,987.96 product income. Net loan cash −$4,355,678.68.
Desk payments $39,029.85 include $6,293.92 reviews, $2,517.57 monitoring
and $600 shared. Exclude the shared payment from direct cost, charge
$17,354.65 matched funding and $74,442.72 or $82,286.00 allocated costs.
Pretax −$105,772.58 or −$113,615.86. Treasury carries the FTP offset.

Four calls at 18 remove $4.4M immediately. On the first line investor 1
has $666,666.67 called and zero uncalled. At 19 the four receipts debit
cash and credit principal. New calls on other lines do not recycle those
pledges. In the mixed example the common LP misses four calls totaling
$2,666,666.68. A separate finance-company failure charges $1.3M. Verified
$715,000 proceeds debit cash and credit ACL once. Servicing transfers at
23 and the last obligation clears by 53. Inspect adverse, failure,
recovery, transfer and final. The four spans in evidence and the holding
company test reconcile bank, parent and consolidated periods, including
formation cutoffs, allocation offsets, dated peer, provision and cash.

### Attainability

W8 before observation used $2M at 55% with about $1,480 monthly
contribution before team and allocations. $30–50k loaded costs implied
20–34 funds and 18–48 months including ramp. The 24-month replacement
study cannot assume a second term. These are comparisons, never targets.
The specialty sensitivity uses its own 36-month contract.

Each of grid and specialtyGrid has 36 curves and 108 ramps under revenue
and RWA allocations. Inspect rows for each $1M/$2M/$3M limit, price and
stress, crossings in either direction with adjacent cents, distance,
physical and policy ceilings, binding factors and paths. The independent
worksheet reconstructs every integer contribution and each ramp. These
are constant-utilization replacement scenarios. Only installed paths
actually exhaust LPs, collect calls and reprice through the economy.

- Physical 64, policy 57, current 8. Neither standard $2M fund curve
  crosses even at 64 (−$86,212.31 / −$92,826.66 monthly). The two $3M
  premium stress crossings at 61 and 63 rely on increased utilization.
  Both exceed policy and active automatic intake is blocked. No sustained
  recovery. The specialty study has nine conditional crossings and nine
  conditional sustained recoveries. Its earliest crossing needs 35 lines,
  while cash supports three at that ticket. Neither book has an attainable
  crossing or funded payback. Preserve the misses for Phase 12.
- Actual paid installations run 36 months. Peak funding protects unused
  promises before receipts. FTP never supplies cash. No automatic equity,
  affiliate rescue or tax pooling. No capital gap or suspension in these
  four paths. All four end at their cumulative pretax troughs.

| Installation | Peak lines | Peak external need | Worst cash gap | Cumulative revenue / RWA pretax |
|---|---:|---:|---:|---:|
| Funds, retained cash | 8 | $17,027,708.19 | $0 | −$4,476,275.83 / −$4,684,675.34 |
| Funds, automatic | 3 | $6,977,174.20 | $712,516.04 | −$3,370,418.65 / −$3,424,814.73 |
| Funds with respondent credit | 8 | $16,785,239.94 | $0 | −$4,029,973.24 / −$4,232,597.00 |
| Specialty | 8 | $16,081,238.72 | $0 | −$3,911,328.56 / −$4,150,313.70 |

The retained fund path collects $35,181,357.16 and pays $78,601.26
monitoring plus $78,200.10 external reviews. Automatic cash misses the
floor at index 12. The competing case reserves respondent claims before
new credit. Higher actual losses than the illustrative margin reflect
ramp, overhead, team sizing and diminishing collateral. Preserve all
earlier misses, including the unmatched 463 fiduciary filings totaling
$328,276,000.
### Stage 21 verification

20 December 2026, Linux 6.18.64 Debian 13 x86-64 cloud host 8b101fd143a5,
AMD EPYC 9V74, CPUs 0–4, quota 400000/100000, 16 GiB cgroup, Node
24.22.3, pnpm 12.26.0, data 2026-06-30-ba8e91da0b. W13 on this one
machine, one benchmark at a time, no competing tests or builds. Baseline
6e89cb68 in a detached worktree outside the repository, alternating with
this implementation. Command `pnpm sim:run --months 120 --budgets --strict`
in denovo. An initial sandbox socket refusal (tsx EPERM, exit 1) produced
no measurements. All timed processes ran with socket access. Timings
below in ms. Both independent checkpoint runs give 25,372,385 bytes
(the strict command prints 25.4 MB) and bd36ea912616414e.

| Run | Mean | Max quarter | Forecast | Preview | Exit | Ordered hash |
|---|---:|---:|---:|---:|---:|---|
| b1 | 225 | 423 | 116.31 | 141.29 | 0 | bd36ea912616414e |
| c1 | 226 | 426 | 130.98 | 153.96 | 0 | bd36ea912616414e |
| b2 | 214 | 414 | 114.26 | 146.53 | 0 | bd36ea912616414e |
| c2 | 216 | 417 | 107.03 | 148.96 | 0 | bd36ea912616414e |
| b3 | 223 | 422 | 125.86 | 153.75 | 0 | bd36ea912616414e |
| c3 | 220 | 446 | 117.1 | 142.38 | 0 | bd36ea912616414e |

Forecast median 116.31 → 117.10 ms (+0.68%).
Preview median 146.53 → 148.96 ms (+1.66%).

Raw samples, b baseline and c candidate.

~~~
b1 forecast 134.46, 127.76, 122.85, 120.38, 116.31, 124.33, 123.44, 114.03, 111.87, 115.96, 115.29, 112.05, 114.22, 108.05, 122.10
b1 preview 168.50, 141.29, 142.35, 153.86, 153.33, 131.08, 126.03, 126.15, 137.53, 126.38, 133.22, 167.18, 161.89, 144.19, 140.31
c1 forecast 149.28, 135.27, 123.37, 121.26, 133.57, 118.70, 123.99, 121.12, 124.78, 131.55, 144.97, 130.98, 112.38, 139.41, 134.91
c1 preview 149.68, 158.11, 153.96, 170.11, 163.84, 164.52, 134.19, 158.27, 158.48, 141.20, 142.48, 128.81, 126.53, 138.90, 178.30
b2 forecast 169.52, 119.57, 118.93, 130.06, 133.14, 134.94, 110.83, 113.43, 113.57, 112.75, 111.64, 110.13, 105.79, 114.26, 116.86
b2 preview 150.61, 138.19, 146.53, 149.96, 167.16, 153.18, 139.99, 133.15, 145.74, 137.58, 137.00, 131.97, 148.22, 203.46, 226.71
c2 forecast 125.70, 115.33, 110.48, 110.20, 108.24, 105.39, 105.59, 104.01, 107.68, 107.03, 105.66, 102.74, 106.28, 106.96, 112.23
c2 preview 163.21, 182.39, 155.18, 144.92, 148.82, 126.37, 140.98, 134.71, 148.96, 127.97, 135.26, 172.22, 150.86, 149.65, 237.83
b3 forecast 155.19, 135.77, 125.86, 134.57, 128.98, 120.04, 117.71, 119.06, 122.54, 130.78, 135.23, 119.02, 116.97, 128.25, 125.54
b3 preview 164.18, 173.48, 152.14, 150.82, 159.19, 144.44, 145.95, 157.15, 142.96, 147.68, 170.25, 143.98, 153.75, 162.17, 162.60
c3 forecast 131.12, 133.98, 117.10, 110.90, 121.98, 110.46, 125.46, 110.48, 106.91, 110.94, 128.32, 119.23, 116.76, 112.25, 126.37
c3 preview 151.04, 160.30, 142.38, 171.20, 180.39, 140.36, 132.68, 130.27, 141.54, 127.59, 151.07, 196.90, 151.32, 142.38, 135.39
~~~

The cgroup throttling counter changed by 0/1/1/0/0/0 intervals across
b1/c1/b2/c2/b3/c3. The timing script used the repository command
unchanged. Non-timed development and CLI comparisons ran between b1 and
c1. Focused development caught an inferred TypeScript cycle, a premature
miss before a draw, an over-specific floor assumption, a zero after a
sweep, signed zero in a cash assertion, an extra blocked tender and an
aggregate cap binding renewal. The corrected fixtures check actual
exposure, all withdrawals and a clean growth-limited renewal. No timeout
or rule was relaxed. The focused NDFI file passed all 24 cases. With the
two earlier correction files the targeted run passed 54.

All 30 previous business outputs through `--abl-corrections` matched
6e89cb68 byte for byte. Separate profitability and 120-month inactive
industry, planning and trailing profitability outputs differed only in
elapsed time. Save 101 → 102, rule 44 → 45, NDFI schema 1, unchanged
ABL and warehouse schema 2. No migration. No re-pin. Preserve Stage 18's
56 conditional crossings and 19 sustained recoveries, Stage 19's 72
curves and 216 ramps with actual peaks 13/0/12/12 and $108,497.52 gap,
and Stage 20's 36 curves and 108 ramps with peaks 9/3/9 and $2,069,362.22
gap. All three still lack demonstrated attainable crossings or funded
recovery. See STATUS and the [Stage 21 record](../docs/spec/24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-21--ndfi).

Local `VITEST_MAX_WORKERS=2 pnpm verify` passed 14/14 in 909.258 s.
Fresh Vitest runtime discovery and Playwright listing plus
`node tools/partitions.ts --local` matched 2,647/185 and 88/11
cases/files, each once. No local verification retry.

| Step | Seconds | Evidence |
|---|---:|---|
| Lint / types | 31.485 / 52.433 | All packages |
| Unit | 533.269 | Batch A 11.476 s, outlook fan 8.601 s, NDFI 24 cases |
| Agents / industry | 15.570 / 4.848 | 3,973 matched banks in 2024–26. Simulated NIM 3.26%. Keep two as-filed misses |
| Stress / credit | 14.991 / 28.692 | 3.12% worst aggregate. Historical proxy stress 0.16% funds and 0.17% other NDFI. Subscription history 0.010% TTC and 0.10% crisis |
| Deposits / runs | 15.509 / 48.257 | 2022–25 beta 0.39/0.24 against 0.36/0.20. Player checking 0.53/0.42 against 0.11/0.02. Preserve forced liquidity failure |
| Failures / operations | 94.657 / 98.420 | 51 failures. Keep six and four marked diagnostics respectively |
| Replay | 36.072 | 237.60 ms mean month, 407 ms maximum quarter, 128/157 ms five-sample medians |
| Web / Playwright | 2.745 / 284.725 | Keep >1,200 kB warning. National plan 9.6 s. No skips, flaky cases or retries |

Both historical backtests, all eight layers and the ninth portable
requirement (pinned replay) passed. Keep the 12 marked observations,
fee concentrations, uncapped returns, source checks and previous timing
history. Stage 36 owns acceptance. Stop before Stage 22.

## BaaS and custody

Phase 9 Stage 22, 20 December 2026. Run `pnpm sim:run --baas-example`
from denovo. It emits separate JSON histories, actual journals checked
before trimming, two allocation reconstructions, conditional studies,
events, competing withdrawals and profitability for month, quarter, YTD
and trailing year. All amounts in the example are cents. The fixtures
are invented. See [9.22.1–17](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-22--baas-and-custody)
and [Stage 22](../docs/spec/24_design_decisions_and_realism_notes.md#2026-12-20--phase-9-stage-22--baas-and-custody).

### Choosing and operating a mandate

Use `business` to launch `baas_sponsor`, `prepaid_payroll` or
`hsa_custodian` with platform acceptance, a reconciler, heightened controls
(required for 35) and a contract limit. These are bank activities. Sponsor
and standalone cards share one book. A separate employer savings desk can
operate alongside either. Apply the eight-month consent window, affirmative
renewal, overlapping reviews, PCA, enforcement, staffing and funding at their
usual dates. Sponsorship and standalone issuance are new activities.
HSA is a savings add-on under 08 §1 and 6.4.6. No nonbank trustee license,
separate deposit departure, trust powers or investment sweep. Partner and
add-on lead times are three months, new build or lift-out six, after
reviews. Build in the example has earliest index 9, partner 6, HSA 4.
At 11a commit real bank cash for setup or signing and guarantees. A vendor
cannot replace the bank's specialists. Allow hiring lag and the team ramp.

Use `service.lines` for the desk policy, `digital` in cents per month
and one dated `program` order. Each third month a roster of twelve rotates
one distributor into a county, subject to eligibility and duplicate checks.
Decline, let the offer lapse or bid with review, negotiated fee, distribution
share, ownership evidence and category balances. A review costs $1,500
at opening prices even on refusal. Acceptance starts onboarding. Register
next month, then fund surviving accounts. Renew explicitly at the anniversary.
Manual holds instructions. Policy applies growth, utilization, pay and pricing
settings. Delegated also slows intake on stress. Switch individually or
through staffing, styles and set-all. Check the proposed and applied paths,
changes and digest. No automatic strategic acts, including authority, waiver,
bid, renewal, verification, successor, restart, investment, sale or funding.

A record is a set of equal claims per contract. Identify each owner by
desk, contract and serial in [first, next). The oldest funded owners leave
first. The funded prefix has the stated balance and the active subset earns
fees. Thus a failed provider cannot erase the outstanding principal.
Blocked exits remain instructions inside deposits. A discrepancy or provider
failure holds settlement. Verification requires an independent matching
count and balance with current linked exposure. It cannot clear during
interruption. Restart a suspended authority explicitly. During runoff a
consented transfer redeems the balance, with final interest, personnel and
queues still due. Conversion needs new authority and discharge before reuse.
Buy, pricing and sale are proposals pending Phase 10. A player bank failure
ends play and identifies remaining amounts in the post-mortem. It implies
neither a processor failure nor a simulated receiver payout.

**Rule assumptions at July 1, 2026.** Follow 08 §§4–8 and 10 §§5,6,12,15.
Under 12 CFR 330.5 and 330.7 require an actual agency relationship, disclosed
capacity and ascertainable interests for indirect ownership. For one modeled
ownership category take the lesser of the unit balance and remaining room
under $250,000 after other same-category deposits. The file supplies a common
linked amount per owner as evidence only. Never post it again. Unknown
exposure or missing records receive zero modeled insurance credit. Direct
HSA savings use named owner records. Assume no other overlap between these
cohorts or with core households. This cannot adjudicate a real multi-tier file.
Broker status is independent. Under the modeled 12 CFR 337.6 facts a fintech
authorized to move funds between banks places brokered money. The alternating
roster also has an exclusive one-bank relationship. Direct employer introductions
carry no placement discretion. No blanket fintech exemption or assumed primary
purpose approval. Restrict new brokered placements and renewals by PCA and
actual waiver. Keep earlier liabilities, insurance and withdrawal risk.

**What is measured.** 12 §§3–4 and B supply the scale recommendations and
50–200 cents per active account per month for BaaS. The shipped products
supply 2110, transaction deposits, RC-E 7 and 2130, savings, RC-E M.2.a.(2),
with interest in 5120. There is no independent prepaid or payroll deposit
definition, load series or identified partner yield. Reuse the transaction
product for these funded obligations. Exclude checking account commissions,
retail relationship acquisition, agent card rewards, revolving credit, payroll
treasury fees, trust assets, brokerage sweeps and correspondent placements.
Use the existing debit interchange rule including the July coverage switch.
Assume no demonstrated special prepaid exemption. Net network and fraud
costs enter direct expense. Program receipts and interchange post separately
on 7190 and 7120 within RI/HI 5.l. No assumed overdraft, uncollected settlement
credit, lending reserve, custody AUM or collateral proceeds. Underlying
assets and cash follow normal capital, interest and liquidity rules.

All remaining tickets, activity rates, HSA pricing examples, partner
competition and behavior in `businesses/baas.json` are W8 judgments.
No inferred historical prepaid, HSA or sponsorship segment. Each rollout
uses one actual county. National search is limited to those footprints.
Household weights and local plus industry media spend determine the blended
search price. Share channel disclosure once and deduct the incremental review from the
signed budget. Net spend buys leads at a $45 base cost
before price and conversion. Lead conversion uses the common outside weight
and growth limit. Net principal comes from rival stocks after ordinary
county competition and before industry allocation. Return exits there.
No national stock added. Forecasts retain last prices and remaining supply
for observed territories, omit new shocks and preserve a continuing run.
This is a monthly simulation of payment and servicing cohorts. No daily
network timing, individual medical tax eligibility, real KYC file or
independently calibrated partner bidding history is implied.

### Independent reconciliation

At index 18 the first payroll contract closes 36 of 2,000 registrations
and adds 2,000. Floor 1,964 × 85% to 1,669 funded, then 70% to 1,168
active. $750 each leaves $1,251,750. Add $2,500 per active payroll load.
Debit cash and credit 2110 for $4,171,750. Debit 2110 and credit cash for
9,344 purchases worth $464,418.23 and other redemptions of $2,455,581.77.
At $1.25 the partner pays $1,460, with $365 distributed back. Credit
interchange $5,138.24. Network $1,679.81, fraud $325.09, monitoring
$1,571.97 and search $441.17 plus $8.83 disclosure precede staff and other service costs. A Partner
processor takes its agreed fraction after distribution. The HSA alternative
receives $3,513,200 and releases $175,200, leaving $3,338,000. Debit 5120
and credit accrued interest $2,924.04 on average balances. The next
unblocked payment reduces the liability and cash without a second expense.

Sponsor through index 47 gives $509,128,300 − $94,755,762.16 purchases
− $395,923,987.84 redemptions − $6,808,550 withdrawals = $11,640,000.
Program fees $364,540, distribution $91,135.13 after contract rounding,
interchange $1,048,361.61, monitoring $272,236.91, media $9,705.74
and disclosure $194.26.
HSA accrued $772,890.66 and paid $741,446.15, leaving $31,444.51 payable.
In the two-desk scenario a continuing run and partner exit remove $4,713,300
of sponsor deposits and $210,000 of HSA savings. Ending deposits are
$1,354,300 and $6,774,000. The run component is $392,550 of $5,648,804.67
bank-wide. The overlapping full withdrawal counts once. Stress separately
removes the largest program per product before residual run assumptions.

At 43 the sponsor earns $74,302.99 plus $47,517.96 FTP against $116,631.65
direct and $408,655.69 allocated for a $403,466.39 loss. At 47 it earns no
fees. $35,726.08 FTP less $84,724.90 direct and $351,150.52 allocated leave
a $400,149.34 loss. Independently
round cumulative shares per cost pool. FTE $226,587.53, accounts $94,554.59,
transactions $0, space $24,003.58, platform $600 and overhead
$5,404.82 explain the allocations. RWA overhead here is zero. Keep the
signed offsets and Treasury mismatch. Trailing revenue-method pretax and net
are both −$4,823,323.67 with zero tax allocated to this line. No standalone
credit RWA or provision. With $99,804.6858 average operational capital,
ROE has no denominator and RAROC is −4,832.76% against 11.77%. Keep the
extreme result. The invented peer through 44, published 45, is one whole
bank with 1.298% ROA. No business-specific peer return is inferred.
Retain separate federal and modeled state calculations at 21% and 6%,
independent 80% limits, §382, Reg W, legal-entity cash and eliminations.

### Attainability and cash

Before observing results, bracket a card desk at 15–50 thousand
registrations and 18–60 months. A $500 balance at a 3% matched rate
credits $1.25 per month. Add $1.25 per active and four illustrative
40-cent purchases before sharing and activity discounts. With $1–2
left per registration, a $30–50k monthly operation implies 15–50k.
For HSA a $2,000 balance at 2% net credits $3.33 before fees, inactivity
and service. Bracket 10–25k and 12–48 months. These W8 estimates differ
from measured fully allocated costs. No change to the prior bands.

Four Build installations spend $10,000 each, then run 36 actual months.
Retain cash by holding securities manual in the first three. The fourth
uses automatic investment. Peak direct need includes setup, direct net
expenses, the shared platform and interest paid, excluding all depositor
principal and FTP. Cumulative pretax includes setup and the allocations
under revenue / RWA. No support issue or affiliate transfer.

| Mandate | Peak registered / funded / active | Peak deposits | Peak direct need | Cumulative pretax under both methods |
|---|---:|---:|---:|---:|
| Sponsor | 26,521 / 22,134 / 15,493 | $13,088,900 | $1,448,083.62 | −$10,609,870.68 / −$10,237,122.02 |
| Standalone | 26,521 / 22,134 / 15,493 | $11,680,650 | $1,457,737.95 | −$10,700,956.22 / −$10,344,000.60 |
| HSA | 13,272 / 11,074 / 7,749 | $22,148,000 | $2,137,745.01 | −$7,035,215.82 / −$6,846,463.93 |
| Automatic sponsor | 13,262 / 11,066 / 7,745 | $4,861,300 | $1,238,576.24 | −$6,153,981.12 / −$6,063,655.91 |

Hiring and readiness block the first three closes. No intake through
26 on automatic investment. Its greatest cash-floor gap is $105,127.01
at 26. HSA runs out of deposit growth room at 23. No observed capital
gap. The common seeded incident at 44 suspends the mandates. Settlement
is interrupted at 45. No restart is requested. All four miss sustained payback. A negative managerial contribution
does not itself close a bank.

For each team at 43 (operating) and 47 (suspended) hold pay, fixed overhead, search, transfer price
and HSA quote constant. Rebuild each registration up to physical capacity
at 50, 125 and 200 cents under ordinary and half-demand, 125%-cost
conditions. Check the $3,000 step at 10,000. The conditional replacement case uses the overnight funding curve less
the deposit option charge even for HSA, a conservative short life against
the actual savings FTP based on behavioral life. It assumes
one program type with explicit annual reviews and fixed acquisition pace.
Attainability also tests signed counterparties, price, authority, utilization,
churn, eleven recruiting months, county funds, leverage and growth room.
Ramps target 50%, 75% and 100% of scenario capacity. Reserve costs before
receipts, keep principal owed, subtract upfront cash, record every adjacent
sign change, accumulated trough and first constraint. Beyond a constraint
the series is conditional. Funded recovery requires both cumulative cash
and contribution to remain nonnegative through 120 without a suspension.
These frozen replacement quotes are separate from a mixed, evolving live book.

The following table uses index 43 (`operating`).

| Mandate | Curves / ramps | Physical / policy | Attainable range | Best monthly at capacity | Peak funding range | Largest cash shortfall |
|---|---:|---:|---:|---:|---:|---:|
| Sponsor | 36 / 108 | 30,000 / 27,000 | 0–20,118 | −$336,908.07 | $49,520,067.81–72,381,991.37 | $26,645,438.63 |
| Standalone | 24 / 72 | 30,000 / 27,000 | 0–20,118 | −$335,469.02 | $49,347,381.81–72,118,279.37 | $27,049,214.58 |
| HSA | 12 / 36 | 15,000 / 13,500 | 8,377–13,500 | −$242,440.56 | $37,253,312.28–48,028,875.33 | $0 |
| Automatic sponsor | 36 / 108 | 15,000 / 13,500 | 0–13,500 | −$240,245.73 | $33,240,351.94–46,212,064.35 | $41,224,701.98 |

No crossing, reversal, finite distance, leverage gap or sustained recovery.
The first constraints on the card paths fall in months 1–106, 1–103 and
1–18 respectively for sponsor, standalone and automatic. Thirty HSA paths
remain admissible but lose money. The others first bind in month 8 or 9.
For example the discount sponsor wallet at full target binds at month 12.
The conditional 120-month cumulative loss reaches $51,079,637.35 and cash
need peaks at $56,322,557.69, leaving a $10,586,004.95 shortfall.

At 47 (`installations` and `automatic`) repeat all 108 curves and 324 paths.
All four still have the same physical and policy seats, but growth and
authority are zero. Every positive target is blocked at month one. The
conditional idle-team funding peaks reach $62,077,067.10, $61,490,108.70,
$42,013,197.90 and $41,467,826.70 respectively. Maximum cash gaps are
$11,291,606.38, $12,162,377.57, zero and $34,819,514.29. No capital gap,
crossing, reversal or recovery. A low-cost test
deliberately crosses and fails the zero-cash funding test. Preserve the
economic misses for Phase 12. The independent worksheet and dated histories
in the CLI contain every limit and adjacent observation.

### Continuity and verification

Stage 21 at d9eee42b over 6e89cb68 passed [six jobs on attempt two](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50682300056).
[Exactly once](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50682300056/job/156394391779)
for 1,358 + 1,289 unit cases and 44 + 44 browser cases. Local 14/14 in
909.258 s. Batch A 11.476 s local, 22.005 s against 20 s on GitHub,
11.413 s independently and 16.988 s after retry of failed jobs. Fan
8.601 / 16.992 s and national plan 9.6 / 8.0 s locally / on GitHub.
Forecast 117.10 ms, preview 148.96 ms. No corrective commit, timeout or
coverage change. Keep the entire earlier history above.

Save 102 → 103 and rule 45 → 46 for new state and behavior on 20 December
2026. BaaS and NDFI schemas 1, ABL and warehouse 2. No migration, seed
change or replay re-pin. All 31 inherited examples including `--ndfi-example`
matched byte for byte. Preserve Stage 21's 72 curves, 216 ramps, 11
conditional crossings, nine conditional sustained recoveries, no attainable
or funded result, actual peaks 8/3/8/8 and $712,516.04 automatic gap.
Keep failed investor calls $2,666,666.68, specialty claim $1.3M and single
$715,000 recovery. Preserve the Stage 18–20 evidence above, ABL recovery
$569,711.04 and frozen $730,288.96 draw, and the 0.5000006 mark's $267,720.32
availability and $469,200.56 recovery. The 463 unresolved fiduciary-income
filings ($328,276,000) stay unassigned. No new filing yield.

#### W13 comparison

Debian 13.7 Linux 6.18.64 x86_64, host bf59988ee406, AMD EPYC 9V74,
five allowed logical CPUs (0–4), cgroup 400000/100000 µs (four CPUs),
16 GiB memory limit. Node 24.22.3 and pnpm 12.26.0. Detached d9eee42b
in /workspace/scratch/base, offline frozen install, then removed. Alternate
baseline b and candidate c, from denovo on one otherwise idle machine,
`pnpm sim:run --months 120 --budgets --strict`. No concurrent tests,
build or calibration. Load averages include earlier work. Report changes
in cgroup throttling periods. All 12 runs exit zero with bd36ea912616414e
and 25.4 MB as printed. Independent checkpoints give 25,372,385 bytes
on data 2026-06-30-ba8e91da0b. F and P below are the fifteen measured
forecast and preview samples after warmup, in ms. Compare medians of the
three runs. Limits 1,500 / 3,000 / 150 / 300 ms, 40,000,000 bytes and
less than 20% regression separately on forecast and preview.

First series before atomic product reservation, campaign review and
provider cyber exposure were finalized. Preserve these measurements.
Before the cyber change the uninterrupted sponsor at 47 allocated
$413,674.93 under revenue and lost $417,256.50. The revised risk
assumption changes the incident path. Keep both observations.

| Run | Mean month | Max quarter | F | P | Exit | One-minute load | Throttled |
|---|---:|---:|---:|---:|---:|---:|---:|
| b1 | 224.19 | 396 | 125.61 | 147.48 | 0 | 2.40 → 1.92 | 0 |
| c1 | 219.68 | 415 | 116.90 | 139.80 | 0 | 1.92 → 1.85 | 1 |
| b2 | 223.62 | 619 | 118.79 | 141.34 | 0 | 1.85 → 1.53 | 0 |
| c2 | 231.21 | 455 | 116.95 | 143.02 | 0 | 1.53 → 1.39 | 0 |
| b3 | 223.35 | 406 | 120.36 | 149.74 | 0 | 1.39 → 1.55 | 1 |
| c3 | 225.54 | 604 | 108.22 | 141.06 | 0 | 1.55 → 1.63 | 0 |

Mean month 223.62 → 225.54 ms (+0.86%).
Maximum quarter 406.00 → 455.00 ms (+12.07%).
Forecast 120.36 → 116.90 ms (-2.87%).
Preview 147.48 → 141.06 ms (-4.35%).

```text
b1 F 149.22, 158.79, 123.81, 122.22, 152.01, 125.61, 131.89, 116.28, 113.98, 124.67, 121.83, 117.83, 144.51, 132.46, 125.95
b1 P 151.49, 147.48, 161.67, 151.43, 158.12, 133.66, 134.21, 134.56, 141.22, 147.03, 159.13, 158.31, 147.07, 153.84, 147.25
c1 F 126.40, 129.59, 128.00, 116.77, 116.90, 169.49, 121.97, 114.48, 106.67, 111.06, 103.16, 109.01, 118.12, 110.76, 118.52
c1 P 149.23, 156.97, 136.34, 149.52, 137.49, 127.07, 146.66, 125.50, 125.29, 131.56, 177.66, 141.18, 139.80, 151.23, 130.04
b2 F 144.33, 142.14, 121.14, 119.39, 127.93, 110.65, 113.62, 109.15, 103.93, 117.25, 110.01, 118.79, 176.85, 117.68, 125.61
b2 P 149.99, 138.92, 138.14, 137.54, 143.28, 135.12, 141.34, 146.82, 137.91, 133.48, 175.21, 155.58, 135.26, 141.70, 151.57
c2 F 164.68, 191.58, 132.97, 132.05, 149.17, 132.77, 116.95, 114.74, 110.17, 109.89, 108.61, 101.52, 109.59, 116.34, 133.74
c2 P 147.81, 150.60, 151.22, 143.02, 163.76, 128.57, 125.76, 131.83, 136.79, 129.67, 140.06, 133.77, 180.47, 153.46, 147.26
b3 F 136.79, 127.08, 120.36, 115.74, 129.09, 120.04, 118.82, 120.36, 121.15, 117.53, 108.09, 111.65, 113.34, 138.48, 126.15
b3 P 152.52, 149.74, 136.83, 148.72, 160.53, 135.50, 134.76, 173.14, 139.37, 128.49, 139.27, 180.68, 157.13, 150.59, 152.64
c3 F 126.89, 130.46, 112.10, 108.22, 127.51, 104.52, 104.43, 110.60, 113.77, 109.41, 105.28, 106.10, 104.94, 107.63, 105.61
c3 P 153.82, 142.73, 146.09, 150.32, 154.64, 134.68, 129.06, 141.06, 134.94, 134.58, 134.96, 134.80, 135.18, 182.65, 144.53
```

Final series on the implementation used for verification. The extra
operating study and zero-admission suspension check were added during
the first detached baseline, before any candidate sample.

| Run | Mean month | Max quarter | F | P | Exit | One-minute load | Throttled |
|---|---:|---:|---:|---:|---:|---:|---:|
| b1 | 221.42 | 468 | 135.81 | 159.79 | 0 | 1.53 → 1.48 | 1 |
| c1 | 235.23 | 468 | 113.61 | 149.80 | 0 | 1.48 → 1.32 | 0 |
| b2 | 224.01 | 393 | 109.60 | 133.09 | 0 | 1.32 → 1.34 | 0 |
| c2 | 218.89 | 441 | 110.12 | 138.31 | 0 | 1.34 → 1.37 | 0 |
| b3 | 219.75 | 430 | 117.84 | 138.11 | 0 | 1.37 → 1.25 | 0 |
| c3 | 227.05 | 506 | 114.61 | 147.77 | 0 | 1.25 → 1.41 | 0 |

Mean month 221.42 → 227.05 ms (+2.54%).
Maximum quarter 430.00 → 468.00 ms (+8.84%).
Forecast 117.84 → 113.61 ms (-3.59%).
Preview 138.11 → 147.77 ms (+6.99%).

```text
b1 F 175.76, 145.91, 162.12, 155.26, 142.43, 135.81, 123.15, 122.63, 120.60, 147.63, 113.13, 134.92, 192.81, 124.05, 122.50
b1 P 166.49, 159.79, 152.93, 169.76, 159.21, 164.15, 152.87, 152.40, 163.24, 145.24, 177.28, 172.86, 151.70, 167.96, 142.43
c1 F 134.69, 131.54, 120.84, 115.44, 116.59, 113.61, 110.75, 112.91, 105.23, 112.47, 113.18, 111.21, 128.20, 131.77, 106.34
c1 P 150.38, 152.21, 144.88, 149.80, 178.81, 147.76, 135.73, 131.43, 147.59, 141.69, 158.20, 179.61, 178.14, 149.17, 150.86
b2 F 127.88, 124.77, 117.60, 115.41, 123.15, 108.64, 109.60, 108.18, 102.17, 108.74, 102.93, 105.37, 106.70, 109.62, 122.44
b2 P 152.39, 155.82, 131.58, 149.19, 146.84, 150.81, 126.53, 127.28, 129.55, 133.09, 129.02, 124.64, 124.93, 165.60, 143.47
c2 F 135.41, 120.25, 131.45, 120.54, 129.61, 112.27, 111.13, 110.12, 104.50, 107.41, 104.87, 105.62, 106.04, 105.51, 104.61
c2 P 135.48, 159.64, 144.37, 163.04, 149.29, 134.92, 138.87, 136.71, 134.74, 166.40, 160.67, 133.72, 138.31, 132.08, 128.91
b3 F 154.86, 161.27, 132.47, 135.29, 157.47, 113.34, 119.97, 116.80, 117.84, 112.20, 106.79, 112.64, 107.83, 120.12, 114.43
b3 P 143.37, 157.69, 138.11, 130.92, 133.87, 141.43, 126.41, 125.42, 136.74, 150.40, 174.43, 153.25, 139.77, 136.56, 128.78
c3 F 135.47, 137.46, 114.61, 127.05, 142.26, 120.32, 121.80, 110.14, 114.19, 117.11, 113.14, 109.69, 113.58, 107.14, 107.44
c3 P 147.77, 142.24, 154.31, 134.91, 149.38, 127.80, 137.06, 128.91, 131.40, 135.76, 185.89, 163.75, 180.10, 151.99, 168.27
```

#### Final local checks

During development the long installation exposed a second count of
interchange in validation. Check the separate 7120 credit once. Exercise
the HSA rate under manual control and start simultaneous withdrawals
with both products funded. After review, `VITEST_MAX_WORKERS=2 pnpm verify`
passed 14/14 on the first run in 955.926 s. Concurrent steps overlap.

| Step | Seconds | Result |
|---|---:|---|
| Lint | 32.720 | Passed |
| Typecheck | 52.816 | Passed |
| Unit and property | 565.407 | 2,667 in 186 files, including 20 new cases |
| Agents | 15.917 | 3,973 matched June 2024 to June 2026 |
| Industry | 4.528 | First quarter NIM 3.26%, community NIM 3.74% |
| Stress | 14.821 | Peak annual net charge-offs 3.12% |
| Credit | 27.548 | All bands met, keep separate fund and other nonbank proxies |
| Deposits | 15.871 | 4,249 banks through 2022–25, median rising/falling 0.39/0.24 versus 0.36/0.20 |
| Runs | 47.203 | 19 forced, $565B, pattern bank closes for liquidity in April 2032 |
| Failures | 94.346 | 51 total, average 2.0 in 13 quiet years |
| Operations | 96.237 | Default efficiency within quartiles 7/7, median-price branch $44.8–48.8M |
| Portable replay | 39.409 | 257.52 ms mean month, 464 ms slowest quarter, five-sample forecast/preview 125/155 ms |
| Web build | 3.151 | Retain 2,102.94 kB index warning against 1,200 kB |
| Browser | 295.124 | 88 in 11 files, retain FORCE_COLOR warning |

Read the summary and all logs. Fresh runtime lists with `--no-static-parse`
and Playwright JSON matched `node tools/partitions.ts --local` exactly
once per case. Batch A 12.966 s, outlook fan 10.955 s and national plan
10.0 s. No timeout or coverage changes. Keep all 12 diagnostic lines.
As filed, community margin 3.66% versus 3.81% and adjusted ROA 1.27%
versus 1.37%. Five high ROAs of 1.56–1.65% and one efficiency of 78.5%
in failures. Four operations rows with five marks. Retain the player
checking betas 0.53/0.42 versus 0.11/0.02, concentrated fees, extreme
returns and liquidity failures. No acceptance run.

Independently run `pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints`.
On 2026-06-30-ba8e91da0b, ordered 24/120 hashes 8632f71f0c34a778 and
bd36ea912616414e, compressed 25,372,385 bytes. The two runs differed only
in elapsed time. Consumer quarter $83,967.34, release $418,219.50,
cumulative net income $9,100,942.66, assets $383,329,667.81 and CET1
$37,600,942.66. Trailing pretax $3,746,087.53 less $325,662.03 tax gives
$3,420,425.50. Provision $1,256,953.28 and expected production loss
$647,503.74. RAROC 20.94% against 10.90%. Both 24-month paths survive.
The severe plan misses its target by $23,097,682.30 at index 141.

Stop after Stage 22. Stage 23 Merchant requires separate authorization
and a fresh session. Preserve Stage 34 industry reconciliation, 35 screens,
36 acceptance, Phase 10 transactions, 11 wider automation and reporting,
12 general calibration and the conditional Phase 8 Windows Edge, production
tours, accelerated Chrome and reference forecast work.

## Merchant services

Phase 9 Stage 23, 20 December 2026. From `denovo/` run
`pnpm sim:run --merchant-example` for the complete JSON evidence.
See [decisions 9.23.1–17](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-23--merchant).
This is the engine for catalog 4. Merchant banking and private equity
belong to catalog 39.

#### Starting evidence

The cloud checkout initially pointed to the older merged 5873b5ec.
Fetch and check out only the verified remote `de-novo` revision
7abc48b275083bcfcda9cf672856039b79ced5c2, parent d9eee42b. The local
tree was clean before implementation. [Stage 22](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50689347927)
passed six jobs on the first attempt. [Consolidation](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50689347927/job/156414201874)
found 1,373 + 1,294 Vitest in 186 files and 44 + 44 Playwright in 11,
each exactly once. Preserve the earlier Batch A history above including
Stage 21's 22.005 s timeout and 16.988 s retry. Stage 22 had no timeout,
retry or corrective commit. Its local chain took 955.926 s. Local and
GitHub times were 12.966 / 14.631 s for Batch A, 10.955 / 14.261 s for
the fan and 10.0 / 11.2 s for the national capital plan. Both alternating
series passed all six runs with final forecast and preview medians
113.61 / 147.77 ms.

The 31 earlier examples and `--baas-example` matched that revision
byte for byte in separate CLI runs. This includes the corrected ABL
$569,711.04 recovery, $730,288.96 frozen draw and the 0.5000006 mark
with $267,720.32 availability and $469,200.56 recovery. Keep the single
$715,000 specialty recovery, failed calls and all automatic funding gaps.
Stage 22 still has one transaction book and distinct HSA savings, 216
curves and 648 ramps with no recovery. Peaks 26,521 / 26,521 / 13,272 /
13,262, $105,127.01 floor gap, suspension 44, interruption 45 and a
$392,550 run component in $5,648,804.67 bank flight. Sponsor trailing
loss $4,823,323.67 and RAROC −4,832.76%. The earlier gross and net
results, warning cases, historical proxies and timing series stand.

#### Signing and operating

Use `quote` in `packages/sim/bin/merchant.ts` to construct a dated
`business` launch. Choose `merchant`, `merchantSub` or `merchantCompany`
for the bank, its operating subsidiary or the BHC's nonbank subsidiary.
Ordinary powers are tested separately from willingness, staffing and
economics. Apply normal charter, board, supervisory, de novo plan,
PCA, BHC formation and subsidiary reviews. The six-month new line or
three-month partner/add-on lead follows the overlapping reviews. Preserve
6.4.6 exemptions and eight-month consent with explicit renewal. There
is no extra modeled state license for this service. Sponsor, processor
acceptance and PCI are signed evidence assumptions, never inferred
from book size. A refused processor earns nothing. Own acquiring needs
both network sponsorship and PCI. $1 billion annual processing remains
advice even when an installation passes all legal tests.

Referral and ISO require Partner. Build and Lift-out install own acquiring.
Portable clients contest capacity after dispute and attrition. Buy
records only a proposal until Phase 10. A funded adjacent upgrade
(`upgradeFrom`) or a signed conversion to referral sends the former
desk to runoff and opens a separately reviewed application. Capitalize
each subsidiary from the appropriate issuer. Commit setup or signing
and guarantees on open books at 11a. Customer awards follow funding.
Keep outside affiliates at arm's length before elimination. Intercompany
capital and pickup eliminate. Processing and customer money stay with
their legal owners. No automatic cash, loss pooling or FTP support.

Use `service.lines` to control hiring, growth, price, posture, utilization
and mode. Manual retains decisions, Policy follows bounds and Delegated
uses known pressure, findings, funding and service conditions. Styles,
set-all drafts, overrides, applied actions, digest and change log use
the shared staffing machinery. Dedicated bankers, operations specialists,
management, technology and oversight compete with the other services.
A finding raises BSA and third-party examination odds under existing
supervision. Monitor queues and overdue claims, pay remediation and
correct the cause. There is no second incident loss. Submit a verified
`renew` before the contractual end or renew while suspended and request
a separate restart. Reconcile an interrupted statement to the cent.
A funded `transfer` requires runoff and a distinct recipient. It carries
no assumed purchase proceeds. Retained obligations continue until
service, payroll, accrued bills, restricted funds, claims and recoveries
are discharged. Only the player can sign these actions.

#### Demand and accounting

The shipped annual control is $5,543,978,700,000. The 3,241 counties
sum to $5,543,978,692,858.848. Retain the positive $7,141.15 input
difference outside the contest. In the independent control AI providers
have $1,417,980,011,261.566, outside providers $4,125,998,407,865.5215,
the player $273,731.7614 and unserved less than a cent. The floating
residual is −$0.00125. No cents from this statistical reconciliation
enter the journal. Preserve the industry yield pending Stage 34 and the
463 unresolved fiduciary filings totaling $328,276,000.

One fractional expected contract represents one average location.
County stocks include the prior book less churn plus accepted awards.
Switching, office reach, competition, referrals, capacity and existing
relationships share that pool. Refusals return to unserved. Initial
activation is partial. Linked prior leads influence ordinary commercial
competition, then consume only available new business DDA inflow at the
segment ticket. Each dollar is available once across desks. Links are
aggregate attribution within the existing account market. They do not
create additional acquisition expense, deposits, owners or debit cards.
Treasury, correspondent and program obligations retain their own books.

Stage 5 illustrated $300,000 × 40 bp × 25% = $300 per year before
operating costs. Keep that illustrative annual ticket and historical
mandate alongside the contract evidence in 12 §4.1 and Appendix B.
The old unsigned illustration remains a residual-only bank Partner
route with no bounty. New signed terms use the 45 bp reference within
30–60 bp and referral share of 15% within 10–25%. All other increments
below are W8 judgments in `config/data/businesses/merchant.json` and the
existing service template. Price negotiation transmits half the quote
change subject to those bounds. Do not read these as observed tariffs.

For a seasoned location at standard prices, $25,000 monthly processing
or 500 $50 payments less $500 refunds gives $24,500 captured. Merchant
charges of $563.50 consist of $416.50 interchange, $24.50 network,
$12.25 processor and $110.25 margin. The processor passes through the
first three. No issuer fee, purchase or fraud is posted a second time.
Referral keeps $16.54 and the provider $93.71. The separate $100 bounty
applies to first-month activations only. ISO keeps $49.61, the provider
$60.64. ISO bears 35% exposure and holds $214.38 security while its
sponsor settles sales. Own keeps $110.25 and has $612.50 security and
$23,324 settlement payable. A 10% internal incentive is payroll expense.

Collect restricted principal by debiting 1690 and crediting 2320, other
assets and liabilities (RC/HC 11 and 20). Reverse those entries for
next-month settlement and later application or release. Other-asset RWA
continues during the hold. Principal never becomes spendable liquidity.
Debit cash and credit 7190 (RI/HI 5.l) for retained income. Accrue
monitoring, merchant fraud and uncovered claims against processing
expense and pay in cash subject to available funds. Recoveries reduce
expense only on collection. Expected loss remains a risk measure. Cash
and net income exclude the processor's pass-through. Prior obligations
survive a growth freeze. Separate entity returns retain 21% federal
and 6% state, independent 80% loss limits and §382. Use the existing
capital, Treasury mismatch, signed-cent allocations, operational risk,
valuation, ROE, RAROC and dated peer reporting.

#### Hand checks and realized paths

The CLI signs at 1, commits at 11 and follows each installation at
12–47. It independently prices captured volume, reconstructs security,
claims and estate timing, reads dimensional cash and fee postings,
checks closing 1690, and splits actual expense pools by cumulative
signed cents. The product, line, entity and consolidated views reuse the
same tape. Check month, quarter, YTD and trailing against statements
under both allocations. See `months[].h`, `contributions`, `reports`,
`operating`, `closing` and `competition`. Values are cents unless marked.

| Observed metric, dollars or expected files | Referral | ISO | Own |
|---|---:|---:|---:|
| Peak stock / active | 177.871 / 177.146 | 222.334 / 221.427 | 444.668 / 442.853 |
| First awards, month index | 12 | 15 | 15 |
| Cumulative linked accounts | 4.180 | 4.067 | 4.074 |
| Attributed new DDA inflows | 5,461,947.65 | 5,335,308.07 | 5,343,725.82 |
| Closing restricted / reserve | 0 / 0 | 94,936.39 / 94,936.39 | 10,871,606.06 / 542,491.22 |
| Peak direct funding including setup | 16,091.77 | 221,954.20 | 887,038.86 |
| Ending direct cash change | −13,053.53 | −210,968.64 | −838,214.26 |
| Accumulated pretax including setup, revenue / RWA | −660,933.93 / −648,490.39 | −2,316,021.89 / −2,285,203.84 | −4,104,189.27 / −4,189,321.23 |

| Trailing through 47, dollars except rates | Referral | ISO | Own |
|---|---:|---:|---:|
| Processing | 53,139,953.18 | 66,424,577.58 | 124,256,548.41 |
| Refunds | 1,062,799.06 | 1,328,491.55 | 2,485,130.97 |
| Charges | 1,197,774.57 | 1,497,209.99 | 2,800,742.62 |
| Interchange | 885,311.63 | 1,106,633.46 | 2,070,114.12 |
| Network / processor | 52,077.16 / 26,038.58 | 65,096.11 / 32,548.03 | 121,771.41 / 60,885.71 |
| Partner retention | 199,195.12 | 161,112.82 | 0 |
| Residual / bounty | 35,152.08 / 1,310.09 | 131,819.57 / 0 | 547,971.38 / 0 |
| Payout | 3,646.21 | 13,181.94 | 54,797.14 |
| Fraud / monitoring | 0 / 6,566.89 | 9,113.45 / 8,208.77 | 48,708.56 / 219,284.68 |
| Total direct expense | 30,166.74 | 182,543.42 | 661,241.23 |
| Allocated, revenue basis | 232,316.08 | 802,553.04 | 1,244,877.48 |
| Pretax, revenue / RWA | −230,035.07 / −226,020.65 | −867,658.63 / −854,397.66 | −1,415,593.61 / −1,461,126.25 |
| Allocated tax / net, revenue basis | −1,148.18 / −228,886.89 | −4,410.00 / −863,248.63 | −3,587.74 / −1,412,005.87 |
| Expected loss | 0 | 11,938.62 | 63,808.21 |
| Average RWA / operational capital | 0 / 5,469.32 | 94,931.28 / 19,772.94 | 10,162,372.06 / 82,195.71 |
| ROE / RAROC, revenue basis | undefined / −4,184.92% | −8,660.39% / −2,902.58% | −132.33% / −122.86% |
| Sale estimate normal / adverse | 25,266.73 / 17,686.71 | 91,342.15 / 63,939.50 | 474,588.54 / 332,211.98 |

Revenue-basis own pretax checks as $547,971.38 less $661,241.23 less
$1,244,877.48. No FTP funding. RAROC keeps operational capital and
uncapped results. No realized sale or liquidation cash. The peer view
is whole-bank only, through 44, published 45 in the referral case.
The bank and bank subsidiary compete to 125.004 and 81.803 locations.
With a separately funded parent they reach 131.499 and 85.038. The ISO
subsidiaries hold $29,885.91 and $31,081.50 respectively. The examples
raise parent common capital explicitly before funding the BHC subsidiary.

With securities left automatic the own desk waits until 28 for awards.
The largest gap to the cash floor is $68,206.73 at 26. The peak stock
is 354.906, trailing processing $76,560,262.33, pretax −$1,499,396.84
or −$1,530,386.16 at RWA weights, direct cash −$1,228,787.31.
No realized capital gap in these five installations. Admission constraints
are separate from statutory failure and from suspension of legal powers.

In invented ACQUIRE-88 at 24, $4,018,490.17 less refunds yields
$3,938,120.37. A concentrated $984,530.09 fails. Own risk at 18%
gives $177,215.42, with $24,613.25 of that block's security. The
remaining performing merchants cover $4,430.39 of ordinary chargebacks.
Runoff at 25 still pays $3,749,090.59 of principal. Transfer at 26
costs $1,000 and settles another $2,937,056.61. Resolve $181,645.81
of claims with $29,043.64 security and a $152,602.17 shortfall.
Release $69,409.37 and retain $77,128.59. At 27 apply $4,627.72,
release $72,500.87 and collect $30,520.43 once. Net failure expense
$122,081.74. Duties discharge at 28. In ACQUIRE-2162 at 24 the
processor fails with $3,222,708.61 frozen. No processing or settlement.
A cent short fails reconciliation. Exact evidence at 25 clears the hold
before explicit restart at 26. A separate simultaneous interruption
and runoff test delays the same charge without forgiving it.

#### Economics and limits of the evidence

Freeze the W8 bands in `merchant.json` before observation. At reference
terms a seasoned file contributes about $7–8, $33–34 or $79–82 a month
after incentives, file costs and risk. An outsourced roughly $1,200
monthly burden, a $12–30k team and a $35–90k team with PCI suggested
60–180, 350–900 and 450–1,100 files. Allow 12–48 months for installation
recovery. These are prior judgments, without a stand-alone historical
merchant series. Actual measured costs can exceed them.

For each operating and closing study (23 and 47), both shared-cost
allocations, three prices and ordinary and adverse volumes and costs,
enumerate whole contracts through physical capacity. Use full monthly
refunds, pass-through, partner terms, monitoring, fraud, expected
shortfall and the staff step. Ramps add new-file friction and referral
activation. The independent worksheet in `sim/bin/merchant-study.ts`
reconstructs signs, adjacent cents, distance, attainable stock and
every 120-month cash path. It tests the largest advance before receipts,
constrained growth, term, capital and cash, retains reversals and requires
sustained recovery through the horizon. Conditional arithmetic continues
after a constraint binds so the unfunded trajectory remains visible.
There is no implied credit line.

Across five installations twice and one post-restart study, 132 curves
and 396 paths, **zero crossings and zero conditional or funded recoveries**.
Distance is undefined. 204 paths hit a funding, term, authority or volume
constraint. The table gives the closing standard price under revenue
allocation, then worst figures across the closing sensitivities in dollars.

| Study | Physical / policy / attainable | Contribution at limit | Peak need | Largest accumulated loss | Cash gap | Capital gap |
|---|---:|---:|---:|---:|---:|---:|
| Referral | 200 / 180 / 180 | −19,210.84 | 3,043,989.59 | 3,043,204.06 | 0 | 0 |
| ISO | 250 / 225 / 225 | −74,219.00 | 12,036,960.49 | 12,034,038.32 | 0 | 0 |
| Own | 500 / 450 / 450 | −121,093.34 | 23,093,601.29 | 23,080,509.10 | 0 | 7,251,381.53 |
| Own automatic | 500 / 450 / 450 | −117,740.74 | 22,528,474.12 | 22,515,381.93 | 15,241,596.47 | 6,888,451.85 |
| Transferred | 0 / 0 / 0 | −16,962.80 | 2,644,420.00 | 2,644,420.00 | 0 | 0 |

At 23 the automatic desk admits zero and all its hypothetical
installations stop qualifying in month one. Post-transfer replacement
still assumes an own platform. The discharged book's actual trailing
result is zero. The band misses survive both allocations. Transaction
cost allocation alone at 47 is $17,345.05, $18,596.76 and $22,011.91.
The latter two also absorb $42,271.66 and $72,686.88 of shared staff
costs. The aggregate transaction driver charges even outsourced
referrals. Preserve this severe sensitivity for calibration. ISO and
own also lack capacity to reach most of the hypothesized range.

A deliberately cheap referral test isolates the discontinuity with
$1,800 fixed, $1,000 upfront and 500 slots. At 243 / 244 files monthly
contribution moves from −$5.75 to $1.63, at 249 / 250 from $38.56 to
−$704.06 and at 345 / 346 from −$2.60 to $4.78. Distance from 250
is 96. The full ramp recovers when financed and fails immediately
with zero available cash. This test is outside the observed studies.

These are replacement sensitivities at current wages, current measured
allocations, a steady funnel and fixed risk shares. They do not simulate
future tax returns, churn replacement, new competition, changing wages
or fresh approvals. Use the realized engine histories for those effects.
Signed sponsor, PCI, renewal, transfer and processor statements represent
modeled contract facts. No external audit, customer-level ownership
registry, multistore grouping or processor bankruptcy waterfall is
available. The aggregate severity and one delayed recovery are W8
assumptions. All fixtures are invented. No seed or data rebuild.

#### Merchant W13

Debian 13.7, Linux 6.18.64 x86_64, host c04d54283a66, AMD EPYC 9V74
80-Core Processor, allowed CPUs 0–4, quota 400000/100000 µs (four
CPUs), 16 GiB memory limit. Node 24.22.3, pnpm 12.26.0 and data
2026-06-30-ba8e91da0b. Detached 7abc48b2 in /workspace/base with offline
frozen dependencies, then removed. Alternate b baseline and c candidate
three times each on this otherwise idle machine. No concurrent tests,
build or calibration. One-minute load includes earlier work, zero new
throttled periods. From each denovo directory run
`pnpm sim:run --months 120 --budgets --strict`. All six exited zero,
ordered hash bd36ea912616414e and 25.4 MB printed. F and P are the
medians of the fifteen forecast and preview samples recorded below in
ms. Thresholds are 1,500 / 3,000 / 150 / 300 ms, 40,000,000 bytes and
less than 20% regression separately on forecast and preview.

| Run | Mean month | Max quarter | F | P | Exit | One-minute load | Throttled periods |
|---|---:|---:|---:|---:|---:|---:|---:|
| b1 | 220.41 | 443 | 113.91 | 138.49 | 0 | 2.57 → 2.04 | 0 |
| c1 | 230.06 | 503 | 114.62 | 151.06 | 0 | 2.04 → 1.65 | 0 |
| b2 | 222.15 | 483 | 116.25 | 142.81 | 0 | 1.65 → 1.46 | 0 |
| c2 | 219.77 | 440 | 124.04 | 148.96 | 0 | 1.46 → 1.51 | 0 |
| b3 | 230.50 | 482 | 136.92 | 168.21 | 0 | 1.51 → 1.34 | 0 |
| c3 | 236.11 | 459 | 129.33 | 145.40 | 0 | 1.34 → 1.22 | 0 |

```
b1 F 128.07, 132.03, 124.94, 115.98, 122.00, 110.04, 111.85, 109.30, 111.64, 116.18, 106.84, 111.61, 111.53, 113.91, 126.78
b1 P 138.49, 186.03, 176.54, 151.72, 170.68, 140.38, 131.04, 137.82, 131.76, 133.84, 167.34, 153.91, 137.81, 133.83, 136.11
c1 F 135.94, 120.79, 114.62, 121.16, 119.26, 126.02, 126.02, 110.68, 107.75, 105.71, 101.58, 101.60, 100.52, 104.36, 116.00
c1 P 140.65, 144.25, 180.35, 141.80, 151.76, 159.65, 151.06, 132.10, 157.29, 178.02, 183.85, 155.47, 135.15, 132.65, 137.71
b2 F 133.25, 131.14, 132.11, 124.93, 144.11, 116.71, 122.54, 116.25, 110.49, 114.03, 109.80, 104.91, 104.37, 107.44, 109.11
b2 P 139.37, 151.98, 140.52, 150.46, 156.65, 136.13, 130.25, 127.87, 142.81, 134.88, 137.64, 151.13, 177.78, 159.79, 144.18
c2 F 140.75, 149.92, 127.77, 130.08, 142.50, 114.99, 124.04, 112.62, 110.21, 126.69, 111.57, 105.88, 107.29, 111.77, 130.58
c2 P 142.49, 152.01, 172.91, 136.75, 145.75, 141.20, 143.00, 148.96, 152.97, 161.10, 191.50, 161.23, 144.89, 137.61, 164.63
b3 F 155.97, 144.52, 130.31, 129.21, 134.16, 129.12, 160.49, 135.83, 141.35, 143.39, 166.10, 154.51, 128.78, 129.97, 136.92
b3 P 177.55, 220.33, 211.73, 168.21, 165.01, 161.83, 151.48, 168.75, 156.89, 211.45, 237.60, 170.90, 154.76, 140.50, 141.61
c3 F 145.41, 144.09, 132.17, 145.31, 174.67, 149.14, 129.33, 116.90, 113.52, 118.02, 120.77, 110.12, 110.21, 124.13, 160.58
c3 P 142.76, 167.62, 151.16, 145.14, 164.32, 137.21, 133.03, 134.84, 146.48, 135.91, 141.97, 154.80, 187.28, 157.00, 145.40
```

| Median (ms) | 7abc48b2 | Stage 23 | Change |
|---|---:|---:|---:|
| Mean month | 222.15 | 230.06 | +3.56% |
| Slowest quarter end | 482.00 | 459.00 | -4.77% |
| Forecast | 116.25 | 124.04 | +6.70% |
| Preview | 142.81 | 148.96 | +4.31% |

#### Stage 23 verification

Review exposed a missing merchant archive field, subsidiary RWA and
cash-reservation checks, and an overly broad county cross-sell exclusion.
Corrected these before the final comparison. The early concentration
fixture gave $152,602.38 and $30,520.48 and the processor hold was
$3,222,709.41. The corrected county linkage gives the journals above.
Focused checks also caught invalid fixture assumptions about parent
issuance, entity scope, control switches and child identity. A synthetic
one-month failure configuration failed reload. Use the reproducible
invented adverse seeds with the production configuration. Focused
type and lint findings were fixed. The 95 affected unit and integration
cases, the additional staff-step reversal case and 19 focused browser
cases passed. The initial sandbox blocked local IPC. Verification ran
with IPC enabled and the pinned toolchain. No timeout, test filter,
coverage, budget or pin changes to the full chain.

`VITEST_MAX_WORKERS=2 pnpm verify` passed 14/14 in 929.774 s on the first
full run, on the same implementation as W13. Concurrent steps overlap.
The summary identifies 7abc48b2 plus local changes. Reviewed every log,
the 12 diagnostic lines, the two historical backtests, all eight
calibration layers and portable replay (nine portable requirements).

| Step | Seconds | Evidence |
|---|---:|---|
| Lint | 35.464 | Passed |
| Typecheck | 54.604 | All packages |
| Unit | 557.790 | 2,688 in 187 files, 21 new merchant cases |
| Agents | 16.547 | 3,973 matched from June 2024 through June 2026 |
| Industry | 4.010 | First quarter NIM 3.26%, community 3.74%, ROA 1.31% |
| Stress | 15.836 | Worst annualized net charge-offs 3.12% |
| Credit | 28.606 | All product and loan bands held |
| Deposits | 16.531 | 4,249 banks over 2022–25, median 0.39 / 0.24 versus 0.36 / 0.20 |
| Runs | 47.387 | 19 forced with $565B deposits, pattern bank closed for liquidity in April 2032 |
| Failures | 93.220 | 51 failures, 2.0 per year in 13 quiet years |
| Operations | 100.176 | Default efficiency in quartiles 7/7, median branch $44.8M–48.8M |
| Replay | 35.917 | 236.55 ms mean month, 418 ms max quarter, 134 / 155 ms five-sample medians |
| Web | 2.680 | Index 2,106.01 kB, above 1,200 kB warning |
| Browser | 278.761 | 88 cases, FORCE_COLOR warning retained |

Keep community margin 3.66% versus 3.81% and adjusted ROA 1.27%
versus 1.37% as filed. Five high ROAs of 1.56–1.65%, one efficiency
of 78.5%, four operations rows with five marks and checking betas
0.53 / 0.42 versus 0.11 / 0.02 remain explicit. Preserve historical
fee concentrations, liquidity failures, extreme returns and calibration
limits. Local Batch A 12.688 s, outlook fan 9.307 s and national capital
plan 10.4 s. No acceptance run.

Fresh runtime discovery with `pnpm exec vitest list --no-static-parse --json=.verify/unit-list.json`,
`PLAYWRIGHT_JSON_OUTPUT_FILE="$PWD/.verify/browser-list.json" pnpm --filter @denovo/web exec playwright test --list --reporter=json`
and `node tools/partitions.ts --local` proved one pass for each of
2,688 cases in 187 files and 88 cases in 11 files.

Independently ran `pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints`.
Save 103 → 104 and rule 46 → 47 on 20 December 2026 record dated
merchant instructions, risk lots and clearing rules. Merchant schema 1,
BaaS and NDFI 1, ABL and warehouse 2. No migration. Inactive ordered
hashes 8632f71f0c34a778 and bd36ea912616414e at months 24 and 120
remained identical. Replay save stayed 25,372,385 bytes. The complete
checkpoint line matched. Consumer quarter $83,967.34, release $418,219.50,
cumulative NI $9,100,942.66, assets $383,329,667.81 and CET1
$37,600,942.66. Trailing pretax $3,746,087.53 less tax $325,662.03
gives $3,420,425.50. Provision $1,256,953.28 and expected production
loss $647,503.74. RAROC 20.94% against 10.90% cost of equity.
Both 24-month paths survived. The severe plan peaked at a $23,097,682.30
shortfall at index 141. No statutory failure there.

Stop under CLAUDE §§8.2 and 8.10. Stage 24 Securitization requires
separate owner authorization in a fresh session. Preserve Stage 34
industry reconciliation, 35 screens, 36 acceptance, Phase 10 marketplace
transactions, 11 wider automation and reporting and 12 calibration.
Conditional Phase 8 acceptance still requires the owner-machine Windows
Edge, production tours, accelerated Chrome and reference-forecast checks.

## Securitization
See the [corrective pass](#securitization-corrective-pass) for current prices, servicing duties, economics and verification.

Phase 9 Stage 24, catalog 34, 21 December 2026. Run
`pnpm sim:run --securitization-example` in `denovo/` for the signed
orders, tapes, prices, close-by-close cash, journal, balance checks,
allocations and economic study. Amounts in that JSON are cents.
[Decisions 9.24.1–18](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-24--securitization)
record the recommended defaults and alternatives.

#### Starting revision and inherited evidence

The clean cloud checkout was on the earlier 5873b5ec. Fetched only
`de-novo`, then matched the local branch, remote and tracking tip
82b120532e39892244c7db89f6027ef82030d5c4, parent
7abc48b275083bcfcda9cf672856039b79ced5c2. [Stage 23](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50694801779)
ultimately passed all six jobs. [Batch A timed out](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50694801779/job/156430053591)
at 21.054 s against the unchanged 20 s limit. The [failed-job retry](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50694801779/job/156432273069)
passed at 16.266 s on identical code. Fan 11.647 s, national plan 8.4 s.
[Consolidation](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50694801779/job/156433772447)
found 1,394 + 1,294 Vitest in 187 files and 44 + 44 Playwright in 11,
one pass per case. Stage 23 local 14/14 took 929.774 s, Batch A / fan /
national 12.688 / 9.307 / 10.4 s. Six strict passes, candidate forecast
124.04 ms (+6.70%), preview 148.96 (+4.31%). Keep the complete history
above including Stage 21 at 22.005 s then 16.988 s and Stage 22 first try.

All 33 starting CLI examples were run in separate trees. A syntax error
during development interrupted one candidate batch at ABL corrections.
The complete repeat matched 29 byte for byte. The only changes in
`--correspondent-example`, `--warehouse-example`, `--abl-example` and
`--ndfi-example` were additional zero rows in balance, income, schedule
lines and detail for new accounts 1340, 2235 and 7185. Compared every
pre-existing field recursively and checked every added amount for zero.
`--merchant-example` matched byte for byte, including $5,543,978,700,000
across 3,241 counties, +$7,141.15 input difference, commercial links,
$152,602.17 loss, one $30,520.43 recovery, discharge 28, $3,222,708.61
processor hold, reconciliation 25 and restart 26. Preserve 132 curves
and 396 ramps without recovery, peaks 177.871 / 222.334 / 444.668,
$68,206.73 automatic gap at 26 and uncapped returns under both methods.
Stage 22 retains conserved disjoint funding, 216 curves and 648 ramps
without recovery, $105,127.01 gap and −4,832.76% sponsor RAROC. The ABL
$569,711.04 recovery and $730,288.96 frozen draw, 0.5000006 mark with
$267,720.32 availability and $469,200.56 recovery, one $715,000 specialty
recovery, earlier failed calls and automatic shortfalls all stand.

#### Operating the program

Use the common business application for `securitization` (bank) or
`securitizationOffice` (bank operating subsidiary). Name distinct trustee,
rater and servicer with acceptance, approval and expiry. Partner pays
setup and shares positive placement gain. Build funds its platform.
Lift-out pays signing and guarantees. No portable leads create owned
receivables. Buy reaches a proposal only. The ordinary powers, applicable
plan and entity filings, 6.4.6 exemptions, overlapping reviews, six-month
new and three-month partner leads and eight-month consent rules still
apply. There is no separate product license clock in 12 ID 34. Renew
stale consent explicitly. Capitalize a subsidiary before committing.
A subsidiary incurs its own costs and taxes, the sponsor retains all
loan, funding and security postings. Common books eliminate investment
and pickup, with no new intercompany fee, loss pooling or implied support.

Use `engine.businesses(state)` for readiness, lots, constraints and
history and `previewSecuritization` for a draft. Submit a dated
`securitization` order with one of issue, policy, renewal (`renew`) or
successor. The issue specifies product, tier/vintage cents, senior and
mezzanine fractions, retention, legal isolation, buyer exchange rights,
continued control, explicit funding fallback, yield limit, outside bid,
trustee, requested rating and servicing. The legal tests model signed
evidence supplied in the instruction. They cannot establish a legal
opinion. Authority alone never delivers collateral, a rating or a bid.
Forecasts use the same books with no surprise execution draw. Existing
5.9.14 runs continue. Read projections as conditional on authority,
frozen rivalry and the forecast's omitted reviews and discretionary
changes. The forecast packet keeps 36 closes plus outstanding obligations.

The staffing switch, style and set-all modes propagate to active desks.
Manual keeps settings, Policy tightens pace after failed execution or
weak ratings, Delegated reviews and limits utilization to 80%. A one-turn
override can displace automatic action. The applied capacity and reason
go into changes and the digest. Hiring, ramp, technology, workload,
monitoring payments, compliance and incident interruptions constrain
capacity. Missing review, unresolved bills, inadequate oversight or
expiry suspend intake. Resolve findings, renew a lapsed mandate, then
request restart. No mode signs a deal. An offer or conversion cannot
sell the book. Runoff stops replenishment and retains all remittances,
advances, expenses and exposure. Only a verified successor accepting
applicable arrears can take servicing. No cleanup windfall or early
debt cancellation is presumed.

#### Collateral and pricing evidence

The shipped loan definitions cover direct and indirect auto, own consumer
and business cards, conventional first mortgages, equipment leases,
private student and personal installment. Private student requires a
program. Personal can use lending or a partner. The compact market fixture
alone supplies neither partner book. In a separate invented case we
funded development and accepted offers for both, then waited through
month 60 and issued against actual seasoned production. A first broad
order lost eligibility at close. The test chooses one viable vintage per
product and verifies the net deferred basis. Cards use the own issuer,
equipment the funded bank lease book and private retained mortgages the
funded servicing desk. No student, personal, card or lease volume is
imputed to the reference bank when the inventory is absent.

One instruction pools a single product. Use current amounts in the first
three tiers, three months after the youngest possible origination,
≤35% in tier three and ≤8% past due per lot. Reject mixed terminal
vintages, late, fresh, individually tracked, modified and previously
assigned amounts. Guaranteed products, purchased parts, HFS, warehouse
lines, other facilities and purchased ABS are outside this tape.
Reserve the lending value backing actual debt. Pending elective pool
sales conflict in both directions. Required credit rolls and earlier
deliveries precede the final ownership check at 11a. Assignment removes
balances, fees, costs and ACL once. Servicing and card authorizations
still see pooled workload or utilization. Equipment keeps the assigned
share out of rent, residual, principal, investment and allowance on replay.

07 §12 and 12 ID 34 provide the classes, senior/mezzanine/residual,
5% retention and $250–500M advice. Appendix B brackets senior spreads
and stress. Auto 60 and card 55 bp use securities proxies. Mortgage 90,
equipment 80, student 95 and personal 100 bp, A penalty 120, mezzanine
and residual increments 250 and 1,050 bp, team noise, enhancement,
costs, demand and runoff parameters are W8 judgments. Spreads widen
with the existing corporate credit state up to 3×. A weaker or overloaded
team gets wider execution error. The grade tests enhancement against
8% plus twice stressed loss and a weak-tier adjustment. Half of required
support can qualify at A. The external bid and yield ceiling can bind
even after rating. Use the shipped loan coupon, credit intercept, cohort
risk and severity, actual term and product prepayment where available.
Constant SMM uses its exact monthly rate. Other models use a simplified
prepayment proxy. This is a weighted cash-flow approximation with a
fixed tape coupon, including ARMs. It does not track individual FICO,
geography, a third-party rating file or a live ABS order book.

#### Journal and retained risk

All figures here are dollars. The worked bank funded a $10,000 platform
at index 11. At 17 it had $3,523,174.42 of cash after prior claims and
reserved $518,259.86. It could pay for issuance before receiving a bid.
The three rated-deal ranks below come from the same $125,720.36 seasoned
direct-auto pool, 56 months remaining, 5.591839% coupon and 1.8% monthly
prepayment. Its prior basis includes neither deferred fee nor cost.

| Rank | Face | Retained face | Price per dollar | Retained value | Risk weight |
|---|---:|---:|---:|---:|---:|
| Senior | 94,290.27 | 4,714.52 | 1 | 4,714.52 | 20% |
| Mezzanine | 18,858.05 | 942.91 | 1 | 942.91 | 197.4220% |
| Residual | 12,572.04 | 628.61 | 0.8387906924 | 527.27 | 1,196.7345% |

Senior clears at 4.765958%, mezzanine at 7.265958%. Discount expected
residual principal and remaining annual spread at 15.265958% over
(56 × 0.5 / 12) / 1.216 years. Subtract expected life losses from the
junior piece first. Round proceeds on each outside slice separately.
$117,508.93 cash + $6,184.70 retained − $125,720.36 basis gives
−$2,026.73 on 7185 (RI/HI 5.g). Debit the allowance $2,187.03 and
credit provision once. Legal and rating $300,000 each, trustee $80,000,
structuring $320,000 and 10 bp on $119,434.32 sold take $1,000,119.43
of cash to execution expense. Deal result before desk costs and tax
is −$999,959.13. Holding under half the mezzanine and satisfying the
transfer criteria allows SSFA. Otherwise keep underlying RWA even
where legal sale accounting is available.

Use K = 8% × underlying weight on current balances plus 50% on late
balances, as shares of total. Integrate full capital below K and an
exponential decline above K with scale 0.5 K over each live attachment
interval. Divide by interval width and 8%, with 20% minimum. The first
loss test on a $100M pool with $55M net defaults wipes $10M residual,
$10M mezzanine and $35M senior, including $2.75M retained face. Stress
also widens required yields and can stop purchases before exhaustion.
This simplified test models significant transfer separately from
accounting. It supplies neither a legal safe harbor nor a capital waiver.

At 18 the bank explicitly chose secured funding if isolation failed.
$156,820.36 principal less $5,880.77 senior, $1,176.16 mezzanine and
$15,682.04 residual retained face gives $134,081.39 cash and the same
liability on 2235 (RC/HC 16). Keep $3,065.27 allowance, with matching
release and re-establishment, zero sale gain and no new trading asset.
The collateral stays in a separate bank loan schedule, unavailable to
other sales and pledges. No asset or debt is booked for self-held notes.
The first deal's 1340 balance (RC/HC 5) falls to $5,961.45.

Index 19 demonstrates both streams and a failed third issue. The sale
returns $216.65 principal with −$3.28 mark, leaving $5,741.52. It earns
$26.90 interest and $25.26 servicing and pays $1.63 collection cost.
The debt pool collects $5,466.03 principal and $729.85 interest, releases
$106.84 of provision and remits $5,192.73 principal, $539.70 interest
and $32.67 servicing. Debt ends at $128,888.66. The rejected bid costs
$600,000 and raises nothing. Desk payroll and overhead cost $60,000,
including monitoring and the extra step. At 21 the retained asset and
debt are $5,317.54 and $118,883.30. Runoff requested at 22 completes at
78. Delayed recoveries settle before discharge. No recurring origination,
sold underlying interest, duplicated servicing or release of the same
allowance is in these amounts.

The separate lease installation at 27 has $1,309,369.31 available before
a $1,006,389.72 floor. $1,000,003.97 required leaves $697,024.38 short.
Changing the securities switch only after opening also failed in review.
Setting manual funding and securities, holding spare cash in reserves
and targeting 25% cash from inception leaves $27,265,449.02 before
$1,007,500.79 reserved. That bank places $4,179.42 of actual performing
lease investment despite the economics. No conditional investor proceeds
finance the closing charge. This comparison keeps the original capital.

Private mortgage servicing uses the Stage 7 strip, fees, file costs,
float, reserve and advance delay. Outside escrow is custodial. Remaining
receivables survive transfer. Other retained service earns the modeled
fee with collection costs. The model assumes contemporaneous settlement
of available interest, recognizes short coupons and never capitalizes
a claim for unpaid coupon. Sale and secured obligations amortize by
rank. Card purchases can continue up to 18 months against eligible
receivables, with a 36-month outer term. A new eligible vintage must
replace actual collections or the trust amortizes. Replacement terms
use the original blended trust assumptions. The credit schedule groups
unresolved pool arrears in the first delinquency bucket. ALM uses term
and coupon proxies for retained investments, loans and obligations,
without treating restricted collateral as incremental liquid resources.

#### Report bridge

Monthly close 21 also starts the quarter. The report uses the elapsed
quarter, YTD and the trailing twelve months, including time before
activation. Negative returns are uncapped. The figures below are for
the line in dollars with ROE and RAROC in percent. No tax benefit is
assigned to these losses. Compare `reports[].totals` with the financial
statements. The common close rejects differences in earnings, cash,
provision, OCI, tax and signed allocation offsets, including nonzero
group FTP. Treasury keeps mismatch. The compact bank has no published
peer vintage, so the peer field is null. The full industry replay uses
the last available publication, never a future observation.

| Span | Method | Direct | FTP | Shared | Overhead | Net | Cash | Average RWA | Operational risk | ROE % | RAROC % |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| month | revenue | 60,032.40 | -101.08 | 26,399.21 | 18.32 | -86,287.11 | -59,339.72 | 148,724.34 | 38.90 | -6,630.64 | -6,614.17 |
| quarter | revenue | 60,032.40 | -101.08 | 26,399.21 | 18.32 | -86,287.11 | -59,339.72 | 148,724.34 | 38.90 | -6,630.64 | -6,614.17 |
| ytd | revenue | 1,828,234.29 | -416.27 | 105,188.55 | 60.14 | -1,936,015.53 | -1,691,739.39 | 157,162.61 | 41.20 | -35,195.86 | -35,108.21 |
| trailing | revenue | 3,063,353.72 | -439.31 | 181,524.61 | 60.14 | -3,249,520.79 | -2,809,349.89 | 53,147.07 | 13.73 | -58,230.52 | -58,087.58 |
| month | rwa | 60,032.40 | -101.08 | 26,399.21 | 339.58 | -86,608.37 | -59,339.72 | 148,724.34 | 38.90 | -6,655.33 | -6,638.79 |
| quarter | rwa | 60,032.40 | -101.08 | 26,399.21 | 339.58 | -86,608.37 | -59,339.72 | 148,724.34 | 38.90 | -6,655.33 | -6,638.79 |
| ytd | rwa | 1,828,234.29 | -416.27 | 105,188.55 | 1,555.08 | -1,937,510.47 | -1,691,739.39 | 157,162.61 | 41.20 | -35,223.04 | -35,135.32 |
| trailing | rwa | 3,063,353.72 | -439.31 | 181,524.61 | 1,582.68 | -3,251,043.33 | -2,809,349.89 | 53,147.07 | 13.73 | -58,257.81 | -58,114.79 |

The first sale's retained RWA is $9,114.44 before rounding the aggregate
capital calculation. The 20% floor applies to senior. The residual
alone contributes about $6,310. The secured deal instead keeps the
underlying loan risk and trading funding counts toward wholesale use.
Costs and signed marks flow through bank tax, capital and liquidity.
Preserve the 21% federal and 6% state rates, separate 80% limits,
§382 and the separate subsidiary return. Negative capital-adjusted
earnings and absent peer multiples can leave no positive exit value.

#### Suitability and sustained recovery

W8 bands frozen in config before observation were $200–500M and 24–72
months. $1M execution divided by 50–20 bp suggests that size range.
Two to six annual cycles allow an initial ramp and repeat issuance.
These diagnostic judgments never block an order. The public advice
remains $250–500M. In particular, do not fit to the early auto crossing.

At 16 the illustrated one-specialist installation has $300M physical
and $240M policy capacity, $2,846,581.38 cash headroom and $24,962,944.02
capital headroom. Setup $10,000. The pre-issue reference month gives
$25,444.50 shared cost under both methods. The realized allocations
diverge above. Tested six classes × 5.5%, 6.5% and 7.5% coupon ×
ordinary and 3× stress under each method. A steady installation buys a
fresh eligible pool at par annually, funds it and all execution before
sale and holds 5% of each rank. No benefit from unproved refinancing,
tax assets or FTP. Three seats test to $900M. A live revolving trust
can replenish, but the hypothetical card installation has no additional
verified receivables and amortizes immediately. The 48-month study
term (36 for cards), 0.6% annual loss, 8% prepayment, 4% funding and
12% capital are common sensitivities, distinct from live product terms.

Annual contribution in dollars at 7.5% ordinary, including lifetime
realization and matched funding of one annual vintage. All 5.5%,
6.5% and stressed curves stay negative. In this bank only auto and
mortgage have eligible balances. A zero attainable issue still carries
a desk. Availability uses the largest eligible single product per class,
with the weak-tier limit, remaining lendable value, cash, capital,
setup, charges and one month of operating cost.

| Pool | Eligible | Attainable | Binds | At attainable | $90M | $250M | $500M | $900M |
|---|---:|---:|---|---:|---:|---:|---:|---:|
| auto | 525,049.99 | 525,049.99 | collateral | -2,091,141.77 | -1,035,899.70 | 851,094.33 | 3,595,523.06 | 8,109,008.38 |
| card | 0.00 | 0.00 | collateral | -857,334.00 | -1,299,184.59 | 77,081.07 | 2,023,496.03 | 5,260,160.01 |
| mortgage | 2,547,856.28 | 1,763,461.59 | cash | -2,084,175.11 | -1,425,751.33 | -231,826.83 | 1,429,680.78 | 4,210,492.30 |
| equipment | 0.00 | 0.00 | collateral | -857,334.00 | -1,296,115.36 | 128,273.45 | 2,149,880.32 | 5,506,851.98 |
| student | 0.00 | 0.00 | collateral | -857,334.00 | -1,490,451.81 | -411,550.01 | 1,070,233.42 | 3,563,487.55 |
| personal | 0.00 | 0.00 | collateral | -857,334.00 | -1,555,074.15 | -591,056.65 | 711,220.66 | 2,917,264.41 |

All detected crossings per method. Each row compares consecutive cents
of issuance. Contributions use signed cents, including the reversal at
the second seat. Distance is dollars above current attainable issuance.
The study searches adjacent sign changes across the configured grid
and both sides of capacity and bid steps. Isolated penny oscillations
inside an otherwise same-sign interval are not exhaustively enumerated.

| Pool | Last size before ($) | First size after ($) | Before (¢) | After (¢) | Distance ($) |
|---|---:|---:|---:|---:|---:|
| auto | 177,834,901.88 | 177,834,901.89 | -1 | 0 | 177,309,851.90 |
| card | 241,038,814.22 | 241,038,814.23 | -1 | 1 | 241,038,814.23 |
| mortgage | 281,067,504.13 | 281,067,504.14 | -1 | 0 | 279,304,042.55 |
| mortgage | 300,000,000.00 | 300,000,000.01 | 14127478 | -6272523 | 298,236,538.42 |
| mortgage | 308,405,940.80 | 308,405,940.81 | -1 | 0 | 306,642,479.22 |
| equipment | 235,591,202.89 | 235,591,202.90 | -1 | 0 | 235,591,202.90 |
| student | 341,285,446.12 | 341,285,446.13 | -1 | 0 | 341,285,446.13 |
| personal | 381,957,242.19 | 381,957,242.20 | -1 | 0 | 381,957,242.20 |

At $300M + one cent the additional $17,000 per month costs $204,000
a year. Demand also contracts in stress. No positive crossing is
attainable. For each of the 72 curves, ramp both the constrained
and best sampled size over 6, 12 and 24 months. Every 120-month path
includes setup, salaries, servicing/monitoring, placement, continuing
assets, matched FTP, deficits, required capital and actual cash. The
JSON retains every monthly pair, all cash or contribution sign changes,
first gap, minimum cumulative contribution and sustained recovery.
Payback requires both cash and contribution to remain nonnegative to
the horizon. The first gap disqualifies funded payback.

Conditional $900M targets with 7.5% coupon in ordinary markets.
Both allocation methods give these same figures. Every row fails
funding at month 1. A dash means no sustained recovery within 120
months even if resources were made available.

| Pool | Ramp | Peak cash need ($) | Cash gap ($) | Capital required ($) | Capital gap ($) | Trough ($) | End net ($) | Conditional recovery |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| auto | 6 | 932,027,979.39 | 929,181,398.01 | 119,322,224.84 | 94,359,280.82 | -536,303.22 | 71,738,843.01 | 111 |
| auto | 12 | 932,380,242.77 | 929,533,661.39 | 119,322,224.84 | 94,359,280.82 | -1,263,818.59 | 70,956,314.49 | 111 |
| auto | 24 | 931,583,334.85 | 928,736,753.47 | 119,322,224.84 | 94,359,280.82 | -1,542,576.24 | 65,853,143.74 | 113 |
| card | 6 | 903,707,619.85 | 900,861,038.47 | 109,250,400.03 | 84,287,456.01 | -970,559.91 | 47,238,614.69 | 98 |
| card | 12 | 903,830,699.13 | 900,984,117.75 | 109,674,589.23 | 84,711,645.21 | -1,480,946.92 | 46,695,490.22 | 98 |
| card | 24 | 904,372,232.33 | 901,525,650.95 | 109,200,914.86 | 84,237,970.84 | -1,651,140.48 | 43,028,743.06 | 110 |
| mortgage | 6 | 940,497,423.14 | 937,650,841.76 | 119,138,945.81 | 94,176,001.79 | -1,205,698.95 | 35,823,727.06 | 120 |
| mortgage | 12 | 940,765,763.69 | 937,919,182.31 | 119,138,945.81 | 94,176,001.79 | -1,598,516.48 | 35,366,074.92 | 120 |
| mortgage | 24 | 941,681,518.24 | 938,834,936.86 | 119,138,945.81 | 94,176,001.79 | -1,709,925.20 | 32,212,161.78 | — |
| equipment | 6 | 937,681,106.56 | 934,834,525.18 | 119,199,919.85 | 94,236,975.83 | -983,104.88 | 47,766,482.68 | 117 |
| equipment | 12 | 937,815,942.01 | 934,969,360.63 | 119,199,919.85 | 94,236,975.83 | -1,487,219.46 | 47,200,800.50 | 117 |
| equipment | 24 | 938,323,601.96 | 935,477,020.58 | 119,199,919.85 | 94,236,975.83 | -1,654,276.67 | 43,398,707.83 | 118 |
| student | 6 | 942,096,274.00 | 939,249,692.62 | 119,108,503.25 | 94,145,559.23 | -1,316,795.07 | 29,863,163.75 | — |
| student | 12 | 942,766,049.57 | 939,919,468.19 | 119,108,503.25 | 94,145,559.23 | -1,654,064.48 | 29,459,428.77 | — |
| student | 24 | 943,357,433.69 | 940,510,852.31 | 119,108,503.25 | 94,145,559.23 | -1,737,699.28 | 26,629,017.64 | — |
| personal | 6 | 944,148,140.95 | 941,301,559.57 | 119,078,090.28 | 94,115,146.26 | -1,427,757.53 | 23,909,793.53 | — |
| personal | 12 | 944,763,920.20 | 941,917,338.82 | 119,078,090.28 | 94,115,146.26 | -1,709,545.77 | 23,559,910.42 | — |
| personal | 24 | 945,031,324.61 | 942,184,743.23 | 119,078,090.28 | 94,115,146.26 | -1,765,439.81 | 21,052,611.56 | — |

There are 16 sign changes across both methods and 22 conditional
recoveries in 432 ramps, all later than the band. Zero funded sustained
recoveries. Each small issue pays the fixed charges again. At high
volume the bank cannot source or fund the pool. Late positive net
can coexist with cash still tied up in retained paper. Keep the
adverse outcomes for Phase 12.

An independent Python calculation outside the engine reconstructed
8,084 grid points and crossing endpoints and 51,840 ramp months.
For each rank, discount principal after junior absorption and coupon
over estimated life. Accumulate retained principal and interest
directly, then deduct FTP on opening marks and annual desk costs.
For ramps sum each surviving vintage's cash to date and closing marks
less funding charges, costs and setup. Rebuild peak pre-sale cash and
12% capital on pending inventory plus residual RWA and accumulated
losses. Compare first breaches, troughs and last negative months.
An initial one-cent difference came from exact integer multiplication
versus binary64 before rounding. A card discrepancy came from assuming
replenishment without committed inventory in the checking calculation.
Matching those two conventions reconciled every tested amount and date.
No parameter fitting or change to the bands.


#### Stage 24 W13

Machine 7ea1d3f69044, Debian GNU/Linux 13, Linux 6.18.64 x86_64,
AMD EPYC 9V74 80-Core Processor. CPU affinity 0–4, quota 400000/100000
µs (four CPUs), 16 GiB memory limit, Node 24.22.3, pnpm 12.26.0,
data 2026-06-30-ba8e91da0b. Same otherwise idle instance, no competing
build, simulations or tests. One-minute load includes earlier work.
The cgroup provides cpu.stat but no cpu.pressure file. Recorded the
change in throttled periods for each run and checked the process list.

Ran `pnpm sim:run --months 120 --budgets --strict` in alternating
denovo trees. B is detached 82b12053 in /workspace/s23 with offline
frozen dependencies, removed afterward. C is the Stage 24 implementation.
B ordered hash bd36ea912616414e, C db257385cb492268. Every strict run
printed 25.4 MB. The exact compressed counts below come from checkpoint
replays. Milliseconds, strict mean / max quarter / forecast / preview
limits 1,500 / 3,000 / 150 / 300, size 40,000,000 bytes, and <20%
regression separately for forecast and preview. F and P use the middle
of fifteen samples. Keep the original sequence, including slow samples.

| Run | Mean | Max quarter | F | P | Exit | Initial load | Throttled periods |
|---|---:|---:|---:|---:|---:|---:|---:|
| B1 | 222.5 | 454 | 112.15 | 133.02 | 0 | 2.58 | 1 |
| C1 | 223.73 | 441 | 108.14 | 137.12 | 0 | 1.97 | 0 |
| B2 | 218.43 | 435 | 123.86 | 140.68 | 0 | 1.75 | 0 |
| C2 | 229.79 | 380 | 129.47 | 147.64 | 0 | 1.60 | 0 |
| B3 | 221.14 | 452 | 113.85 | 141.55 | 0 | 1.52 | 0 |
| C3 | 220.3 | 403 | 110.3 | 142.15 | 0 | 1.29 | 0 |

```text
B1 F   138.03, 128.06, 121.13, 117.44, 119.76, 109.68, 113.27, 112.98, 105.85, 109.45, 108.07, 112.15, 108.94, 110.43, 103.04
B1 P   135.25, 148.70, 134.64, 130.77, 147.09, 135.64, 125.35, 133.02, 123.91, 131.43, 126.92, 126.25, 180.25, 145.39, 131.54
C1 F   132.25, 137.42, 114.29, 109.92, 114.67, 105.30, 105.03, 106.26, 103.21, 102.57, 101.74, 108.14, 109.48, 110.60, 106.45
C1 P   165.90, 141.60, 145.91, 139.89, 151.66, 126.77, 126.58, 124.80, 126.69, 124.67, 186.24, 145.57, 130.47, 137.12, 130.26
B2 F   138.80, 147.81, 144.71, 146.63, 130.84, 116.10, 112.25, 111.39, 113.59, 123.86, 130.29, 116.46, 117.20, 126.59, 113.72
B2 P   150.34, 144.39, 138.04, 150.99, 148.93, 133.60, 135.61, 129.74, 136.84, 140.68, 175.79, 152.46, 153.38, 133.22, 129.59
C2 F   150.08, 147.76, 134.57, 131.89, 134.51, 189.14, 133.84, 126.35, 117.34, 123.96, 129.47, 120.11, 123.80, 120.19, 125.41
C2 P   152.83, 179.78, 149.47, 144.16, 147.64, 144.07, 136.74, 130.77, 138.44, 143.83, 204.14, 170.76, 159.60, 153.13, 144.20
B3 F   135.70, 125.43, 116.04, 113.85, 129.90, 111.78, 112.61, 108.85, 108.78, 119.27, 116.03, 110.77, 111.25, 121.58, 112.73
B3 P   152.22, 138.92, 141.55, 138.45, 150.20, 131.66, 125.97, 136.40, 136.55, 137.26, 177.94, 151.45, 148.80, 142.07, 145.28
C3 F   120.18, 122.00, 121.06, 112.31, 110.30, 112.08, 120.58, 109.75, 101.60, 107.99, 109.79, 115.85, 101.58, 101.55, 100.54
C3 P   128.33, 135.96, 130.66, 132.26, 152.12, 131.43, 143.31, 135.37, 142.15, 144.16, 136.85, 180.78, 155.53, 154.68, 142.83
```

| Median | B | C | Change |
|---|---:|---:|---:|
| Mean month | 221.14 | 223.73 | +1.17% |
| Worst quarter | 452.00 | 403.00 | -10.84% |
| Forecast | 113.85 | 110.30 | -3.12% |
| Preview | 140.68 | 142.15 | +1.04% |

All six strict commands exited zero. The auxiliary shell collecting
host metrics ended with a nonzero exit because cpu.pressure was absent.
The six individual command exits, complete samples and cpu.stat readings
were captured separately. Only B1 recorded throttling (one period,
14,498 µs). No unsuccessful W13 benchmark or rerun.

#### Ordered identity reconciliation, 20–21 December 2026

Save 104 → 105, rule 47 → 48. Schema 1 for securitization. Merchant,
BaaS and NDFI stay 1, ABL and warehouse 2. The new assignment evidence,
pending instructions and payment schedules are incompatible with prior
state. No pre-beta migrations. No data rebuild or shipped seed change.
20 December implementation, verified across midnight. All old checks
remain on the preceding payload. For each period strip only the final
three unused cells from balances, activity and closing. Reject a nonzero
cell. The resulting hashes equal the prior pins. Existing earlier
comparisons continue on that smaller payload.

| Inactive book | 24 before | 24 after | 120 before | 120 after |
|---|---|---|---|---|
| Shipped | 8632f71f0c34a778 | 7452c2fef6fe42fe | bd36ea912616414e | db257385cb492268 |
| Economy test | 443c4ac310a51528 | 29f46ab9a9e11f49 | 6c666d5cec736fb9 | 59be3dbec5abde9a |
| Save test | df0a2cec108db559 | 1859e0e9bad264aa | 5ad4498416c04987 | 7162424a807fe19b |

Compressed save 25,372,385 → 25,372,717 bytes (+332). The ten-year
run, direct financial replay and unit comparisons distinguish the
appended chart layout from any change in inactive economics.

#### Stage 24 verification

Before the final run, targeted checks exposed an initial collision with
a parent financing account, profile ordering, the lease provision
owner, repeated tiers in card authorization, prepayment treatment,
operating cash reservations, secured credit detail and stable funding.
Use 2235, append the profiles, assign expense to the actual owner,
sum all vintages per tier and preserve the product SMM. The preliminary
auto result with fallback prepayment was $117,308.32 proceeds and
−$2,237.90 gain. The shipped 1.8% monthly assumption gives the figures
above. Other development failures included type/lint issues, a short
history expectation, wrong tax scope, a refused early second launch,
missing fixture production, changing collateral and attempts to fund
equipment too late. The corrected focused run passed 94 cases in five
files, both package typechecks and lint. Focused corporate and forecast
Playwright passed 13. Local IPC required running outside the sandbox.
No coverage, time limit or budget changes.

`VITEST_MAX_WORKERS=2 pnpm verify` passed 14/14 on the first full
chain in 913.476 s on 82b12053 plus the candidate changes. Steps
overlap. Inspected summary, every log, both historical comparisons,
eight calibration layers, nine portable requirements and warnings.

| Step | Seconds | Result |
|---|---:|---|
| Lint | 32.392 | Passed |
| Typecheck | 54.591 | Six packages |
| Unit and property | 551.611 | 2,710 in 188 files, 22 new cases |
| Agents | 14.952 | 3,973 matched from June 2024 to June 2026, all figures and totals held |
| Industry | 4.904 | First quarter NIM 3.26%, community 3.74%, ROA 1.31% |
| Stress | 14.705 | Peak annualized net charge-offs 3.12% |
| Credit | 27.867 | 1985–2026 history and severe forecast held product and family bands |
| Deposits | 15.559 | Median 0.39 / 0.24 vs 0.36 / 0.20 filed |
| Runs | 49.350 | Forced runs at 19 banks with $565B, pattern bank closed for liquidity April 2032 |
| Failures | 94.235 | 51 failures, average 2.0 per quiet year across 13 years |
| Operations | 95.339 | 7/7 years in quartiles, median branch $44.8M–48.8M |
| Replay | 36.453 | Mean 238.25 ms, max quarter 403 ms, forecast 138 and preview 143 ms over five runs |
| Web | 2.776 | Index 2,110.23 kB, above 1,200 kB chunk warning |
| Browser | 268.025 | 88 in 11 files, NO_COLOR ignored under FORCE_COLOR |

Local Batch A 11.498 s, fan 8.630 s, national plan 10.3 s.
Preserve 12 marked lines. Filed community margin 3.66% vs 3.81% and
adjusted ROA 1.27% vs 1.37%. Five high ROAs (1.56–1.65%), one
78.5% efficiency observation and five marks in four operations rows.
Checking quote betas 0.53 / 0.42 vs filings 0.11 / 0.02. Keep earlier
calibration misses, fee concentration, negative returns, liquidity
failures and the 463 unresolved fiduciary-income filings totaling
$328,276,000 explicit. No new yield assumed from them.

Independent discovery after the chain used
`pnpm exec vitest list --no-static-parse --json=.verify/unit-list.json`,
`PLAYWRIGHT_JSON_OUTPUT_FILE="$PWD/.verify/browser-list.json" pnpm --filter @denovo/web exec playwright test --list --reporter=json`
and `node tools/partitions.ts --local`. Every one of 2,710 Vitest cases
in 188 files and 88 Playwright cases in 11 files passed exactly once.

Replayed `pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints`
independently. The pre-review and final financial outputs differ only
in three account references to 2230 corrected to 2235. The full
Consumer checkpoint matches, including $83,967.34 quarter, $418,219.50
release, $9,100,942.66 cumulative NI, $383,329,667.81 assets and
$37,600,942.66 CET1. Trailing $3,746,087.53 pretax less $325,662.03
tax gives $3,420,425.50 net. Provision $1,256,953.28, expected production
loss $647,503.74, 20.94% RAROC vs 10.90% equity cost. The 1,549 whole
bank peers are through 116, published at 117. Both 24-month paths
survived. The $23,097,682.30 severe plan shortfall at 141 is separate
from statutory failure.

Stop after Stage 24 under CLAUDE §§8.2 and 8.10. Stage 25 Customer
derivatives requires separate owner authorization and a fresh session.
Leave industry reconciliation for 34, screens for 35, acceptance for
36, marketplace transactions for Phase 10, wider automation and
reporting for 11 and general calibration for 12. Preserve conditional
Phase 8 acceptance and the Windows Edge, production tour, accelerated
Chrome and reference-forecast obligations. No launch or release.

## Securitization corrective pass

21 December 2026. This section supersedes the Stage 24 pricing,
host discharge and resulting figures above. Keep that first record
for comparison. [Defaults 9.24.19–25](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-24--securitization-corrective-pass).
Run `pnpm sim:run --securitization-example` for the new data.
Use `pnpm exec vitest run packages/sim/test/securitization.test.ts`
for the two reproductions, independent receipt checks, posting tests,
long forecast, disruption, delayed collections and corruption cases.

Started clean on local and remote `de-novo` at
[a5278538](https://github.com/CHarrisInvest/Bank-Analyzer/commit/a52785385f697d1601fa3a9ac57f1099b0263f7b),
parent 82b12053. All six [original jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50701444423)
ultimately passed. [Unit 2](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50701444423/job/156451016336)
timed out in Batch A at 20.924 s against 20 s. The [dependent check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50701444423/job/156453304823)
failed. [Failed-job retry](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50701444423/job/156453786843)
passed at 15.927 s on identical code. Fan 17.700 s, national plan
8.1 s. [Consolidation](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50701444423/job/156455556575)
found exactly one pass per case, 1,394 + 1,316 Vitest in 188 files
and 44 + 44 Playwright in 11. Keep every earlier timing and optimization.

#### Price and acceptance

The 5.5% auto tape with $90M starting principal, 3× stress and
80/10/10 structure still meets the AAA enhancement proxy. Interest
of $404,250 less $18,750 servicing pays $348,000 senior and $37,500
of $99,750 mezzanine. Previously it raised $80,119,052.37 despite
the $62,250 immediate shortfall. Discounting only actual allocations
gives an indicative $70,595,561.71. The modeled rated investors
decline, proceeds and gain are zero, and explicit debt fallback also
fails coverage. At 6.5% the first payment clears but later ones fail.

Each quote projects the remaining monthly waterfall through delayed
recovery, holding the current spread, stress and credit assumptions
fixed for that quote. No uncommitted card refills. A new close or shock
reprices remaining cash. Monthly discount factors divide by one plus
current annual yield divided by twelve. The seller's vertical slice
rounds up by rank. Apply actual cent allocations before discounting
each side, then round each side's PV by rank. `price` uses outside PV
per outside dollar, or retained PV if wholly held. `short` counts
unpaid rank coupons while outside notes remain. `impaired` counts
outside principal loss. Rated coverage through the last payment is
a W8 investor criterion. The residual can lose principal. Coverage,
rating, modeled bid, price limit and transfer conditions remain distinct.
Unpaid coupons expire in that month. This is a simplified waterfall
without an arrears carry feature or a stochastic forward curve.

#### Independent posting bridge

Index 17 auto dollars. Outside and retained PV reconstructed with a
separate cash schedule from tape inputs, including cures, default,
prepayments, loss order, delayed recovery and actual split rounding.

| Rank | Face | Kept face | Outside PV | Kept PV | SSFA weight |
|---|---:|---:|---:|---:|---:|
| Senior | 94,290.27 | 4,714.52 | 89,575.76 | 4,714.52 | 20.00% |
| Mezzanine | 18,858.05 | 942.91 | 17,914.98 | 942.93 | 197.42% |
| Residual | 12,572.04 | 628.61 | 7,250.42 | 381.63 | 1,196.73% |

Debit cash 1120 $114,741.16, retained securities 1340 $6,039.08
and 5.g loss 7185 $4,940.12. Credit loan 1430 $125,720.36.
Versus the first pass, proceeds fall $2,767.77 and retained
value $145.62, increasing the loss by $2,913.39. Retained RWA
falls from $9,114.44 to $7,371.55. Debit 1490 and credit 6110
$2,187.03 for ACL. Execution $1,000,119.43 and office $46,000
give net line cash −$931,378.27. At 18, $222.90 principal,
$27.92 interest, $26.19 servicing and a $6.30 mark leave
$6,039.08 − $222.90 + $6.30 = $5,822.48 retained.

At 18 the signed secured issue retains $156,820.36 collateral and
$3,065.27 ACL. The two rated coupons clear the full coverage test.
Contractual par cash and debt are $134,081.39. The documentary
PV is $134,081.17 after monthly cent splits. The $0.22 difference
does not create trading income on a par borrowing. At 19, $5,466.03
collateral principal repays $5,192.73 debt. $729.85 interest funds
$539.70 coupon and $32.67 service. The separate rejected bid has
$91,351.25 indicative PV, no placement and $600,000 paid diligence.
The issue desk starts runoff at 22 and completes at 78.

The independent check summed each dimensional journal, including
office costs, to zero and accumulated 1340 and 2235 from inception.
The balances agree with the actual ledger. Liability shown positive.

| Index | Notes | Debt | Signed 7185 income | Net line cash |
|---|---:|---:|---:|---:|
| 17 | 6,039.08 | 0 | −4,940.12 | −931,378.27 |
| 18 | 5,822.48 | 134,081.39 | 6.30 | −913,775.68 |
| 19 | 5,607.12 | 128,888.66 | 1.29 | −659,302.04 |
| 20 | 5,395.87 | 123,840.54 | 1.43 | −59,321.95 |
| 21 | 5,190.21 | 118,883.30 | 1.59 | −59,339.72 |

Equipment still misses pre-funding by $697,024.38 on automatic
settings. With upfront reserves $4,179.42 basis yields $3,920.01
outside cash and $206.32 retained, a $53.09 loss before costs.

#### Retained mortgage host

A funded two-seat servicer retains the trust at 27. Host runoff at
33 blocks intake. At 39 the first pass declared discharge with no
seats despite $1,005,965.10 principal, an $11,946.22 MSR, $11.27
advances and $211.31 fees. Now it retains both seats. Monthly cash
cost is $14,000 payroll plus $9,000 platform. Opening principal and
delinquencies consume capacity even at a zero mark. Trust accounting
still records custody, servicing fee, file expense and strip once.
An ordinary servicing surrender conveys no trust obligations.

The issuer enters runoff at 40. A successor refusing arrears cannot
take over. Verified handoff at 41 costs $124.71 on $997,719.61
opening principal at $25 per $200,000 file. The remaining $11,824.69
strip is written off. There is no new bank servicing fee or escrow
asset. Of $11.18 advances, $5.33 comes back and $0.28 is lost,
leaving $5.57. At 42 another $5.29 returns and $0.28 is lost.
After that verified 11a close the host pays $23,000 plus $42,000
severance at 43. Discharge once, no payroll at 44. The notes remain
live. Replay checks dated owners, transfers, workload and costs.

#### Realized results at 21

Signed dollars by allocation method. The quarter has one elapsed month.
Line tax is zero. The compact fixture has no dated peer. The independent
industry replay below retains the publication lag and Treasury mismatch.

| Span | Method | Direct | FTP | Shared | Overhead | Net | Cash | Average RWA | Operational risk | ROE % | RAROC % |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| month | revenue | 60,032.40 | -100.60 | 26,399.00 | 18.91 | -86,283.59 | -59,339.72 | 147,291.40 | 45.05 | -6,694.88 | -6,675.43 |
| quarter | revenue | 60,032.40 | -100.60 | 26,399.00 | 18.91 | -86,283.59 | -59,339.72 | 147,291.40 | 45.05 | -6,694.88 | -6,675.43 |
| ytd | revenue | 1,828,234.29 | -414.29 | 105,187.71 | 62.20 | -1,935,996.48 | -1,691,739.39 | 155,632.05 | 49.43 | -35,541.64 | -35,434.46 |
| trailing | revenue | 3,063,353.72 | -436.79 | 181,523.77 | 62.20 | -3,252,414.59 | -2,812,117.66 | 52,491.65 | 16.48 | -59,010.11 | -58,834.24 |
| month | rwa | 60,032.40 | -100.60 | 26,399.00 | 336.34 | -86,601.02 | -59,339.72 | 147,291.40 | 45.05 | -6,719.51 | -6,699.99 |
| quarter | rwa | 60,032.40 | -100.60 | 26,399.00 | 336.34 | -86,601.02 | -59,339.72 | 147,291.40 | 45.05 | -6,719.51 | -6,699.99 |
| ytd | rwa | 1,828,234.29 | -414.29 | 105,187.71 | 1,540.11 | -1,937,474.39 | -1,691,739.39 | 155,632.05 | 49.43 | -35,568.77 | -35,461.51 |
| trailing | rwa | 3,063,353.72 | -436.79 | 181,523.77 | 1,562.44 | -3,253,914.83 | -2,812,117.66 | 52,491.65 | 16.48 | -59,037.33 | -58,861.38 |

#### Fixed assumptions and comparison

Reused the same W8 $200–500M contribution band and 24–72 month
payback band. $250–500M remains advice. Both allocation methods start
at $25,444.50 shared costs per month, one physical $300M seat,
$240M policy limit, $2,846,581.38 incremental cash and $24,962,944.02
capital headroom. Only auto ($525,049.99, collateral bound) and mortgage
($2,547,856.28 eligible, $1,763,461.59 after funding) can supply this
installation. In stress both fail investor coverage. For the other four
classes the illustration has zero available principal. Availability in
other fixtures and the actual funded placements above still stand.

Annual steady contribution in dollars at 7.5%, ordinary market.
Each row assumes fresh eligible purchases at par and full pre-funding.
Three seats permit the outer $900M comparison.

| Class | $90M | $250M | $500M | $900M |
|---|---:|---:|---:|---:|
| auto | -3,517,344.86 | -6,041,808.70 | -10,190,283.56 | -16,705,443.31 |
| card | -3,128,705.64 | -5,004,922.12 | -8,140,510.16 | -13,035,051.16 |
| mortgage | -3,886,468.26 | -7,067,151.52 | -12,240,969.18 | -20,396,677.43 |
| equipment | -3,763,710.75 | -6,726,158.40 | -11,558,982.87 | -19,169,102.08 |
| student | -3,947,741.04 | -7,237,353.66 | -12,581,373.41 | -21,009,405.04 |
| personal | -4,008,943.26 | -7,407,359.85 | -12,921,385.77 | -21,621,427.36 |

No crossing or reversal among the 72 curves. Distance to a profitable
size is undefined. All 3,936 positive ordinary points have bids, all
4,044 positive 3× points fail rated coverage, and the other 72 points
are no issue. Failed attempts cost $600,000 plus overhead. No issue
still costs $857,334 annually. The $300M mortgage at 7.5% contributes
−$8,061,115.14. One cent more costs a second seat, producing
−$8,265,115.14. A separate invented 9.35% mortgage test preserves
the ability to find and check adjacent signs outside the study.

| First cents below / above step in dollars | Left contribution | Right contribution |
|---|---:|---:|
| 284,690,598.70 / .71 | −0.01 | 0.00 |
| 300,000,000.00 / .01 | 112,785.34 | −91,214.67 |
| 312,381,413.08 / .09 | −0.01 | 0.00 |

The default ramps still compare the fundable attempt with the best
grid choice, now zero. Keep the zero targets explicit. The former
$900M targets on ordinary 7.5% curves are repeated separately under
`comparison`. This preserves direct comparison with the earlier 22
late recoveries. Every large ramp fails funding in month one. No
conditional or funded sustained recovery occurred. Report the same
figures for both sensitivities, in dollars. See the CLI for every month,
target, first gap, trough and crossing.

| Class | Ramp | Peak funding | Cash gap | Capital need | Capital gap | Trough | End net | End cash |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| auto | 6 | 1,074,228,942.23 | 1,071,382,360.85 | 258,347,109.53 | 233,384,165.51 | -157,714,654.03 | -157,105,553.06 | -189,513,363.80 |
| auto | 12 | 1,073,204,753.84 | 1,070,358,172.46 | 257,061,767.06 | 232,098,823.04 | -156,429,311.56 | -155,820,210.59 | -188,489,175.41 |
| auto | 24 | 1,067,467,623.38 | 1,064,621,042.00 | 249,757,712.25 | 224,794,768.23 | -149,125,256.75 | -148,516,155.78 | -182,752,044.95 |
| card | 6 | 1,008,225,244.16 | 1,005,378,662.78 | 216,795,619.39 | 191,832,675.37 | -120,423,105.75 | -120,423,105.75 | -119,602,198.93 |
| card | 12 | 1,007,321,519.91 | 1,004,474,938.53 | 215,814,142.88 | 190,851,198.86 | -119,441,629.24 | -119,441,629.24 | -118,698,474.68 |
| card | 24 | 1,002,307,174.70 | 999,460,593.32 | 210,333,284.29 | 185,370,340.27 | -113,960,770.65 | -113,960,770.65 | -113,684,129.47 |
| mortgage | 6 | 1,104,459,321.90 | 1,101,612,740.52 | 288,475,951.81 | 263,513,007.79 | -191,926,249.13 | -191,124,813.78 | -223,445,422.61 |
| mortgage | 12 | 1,103,126,660.24 | 1,100,280,078.86 | 286,883,006.55 | 261,920,062.53 | -190,333,303.87 | -189,531,868.52 | -222,112,760.95 |
| mortgage | 24 | 1,095,538,690.28 | 1,092,692,108.90 | 277,733,334.65 | 252,770,390.63 | -181,183,631.97 | -180,382,196.62 | -214,524,790.99 |
| equipment | 6 | 1,094,405,741.98 | 1,091,559,160.60 | 278,456,151.69 | 253,493,207.67 | -180,548,627.68 | -179,811,156.67 | -212,160,792.09 |
| equipment | 12 | 1,093,175,667.88 | 1,090,329,086.50 | 276,965,504.30 | 252,002,560.28 | -179,057,980.29 | -178,320,509.28 | -210,930,717.99 |
| equipment | 24 | 1,086,203,223.18 | 1,083,356,641.80 | 268,429,620.14 | 243,466,676.12 | -170,522,096.13 | -169,784,625.12 | -203,958,273.29 |
| student | 6 | 1,109,477,435.51 | 1,106,630,854.13 | 293,477,199.89 | 268,514,255.87 | -197,605,250.60 | -196,771,888.01 | -229,077,999.12 |
| student | 12 | 1,108,093,568.59 | 1,105,246,987.21 | 291,833,193.88 | 266,870,249.86 | -195,961,244.59 | -195,127,882.00 | -227,694,132.20 |
| student | 24 | 1,100,198,367.20 | 1,097,351,785.82 | 282,377,158.28 | 257,414,214.26 | -186,505,208.99 | -185,671,846.40 | -219,798,930.81 |
| personal | 6 | 1,114,489,775.84 | 1,111,643,194.46 | 298,472,691.30 | 273,509,747.28 | -203,277,725.25 | -202,412,472.07 | -234,704,095.39 |
| personal | 12 | 1,113,054,762.60 | 1,110,208,181.22 | 296,777,683.55 | 271,814,739.53 | -201,582,717.50 | -200,717,464.32 | -233,269,082.15 |
| personal | 24 | 1,104,852,683.19 | 1,102,006,101.81 | 287,015,636.72 | 262,052,692.70 | -191,820,670.67 | -190,955,417.49 | -225,067,002.74 |

Fundable-size attempts at 7.5% in ordinary markets. Subsequent annual
orders remain conditional. FTP supplies no cash.

| Class | Ramp | First gap | Peak funding | Cash gap | Capital need | Capital gap | Trough | End net | End cash |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| auto | 6 | 13 | 20,569,774.80 | 17,723,193.42 | 20,557,018.05 | 0.00 | -20,550,868.41 | -20,550,868.41 | -20,569,774.80 |
| auto | 12 | 13 | 20,569,236.86 | 17,722,655.48 | 20,556,327.77 | 0.00 | -20,550,178.13 | -20,550,178.13 | -20,569,236.86 |
| auto | 24 | 13 | 20,566,008.92 | 17,719,427.54 | 20,552,185.73 | 0.00 | -20,546,036.09 | -20,546,036.09 | -20,566,008.92 |
| mortgage | 6 | 13 | 21,606,754.02 | 18,760,172.64 | 20,820,644.88 | 0.00 | -20,800,389.51 | -20,800,389.51 | -20,863,718.64 |
| mortgage | 12 | 13 | 21,604,342.67 | 18,757,761.29 | 20,817,723.56 | 0.00 | -20,797,468.19 | -20,797,468.19 | -20,861,307.29 |
| mortgage | 24 | 13 | 21,589,874.55 | 18,743,293.17 | 20,800,195.41 | 0.00 | -20,779,940.04 | -20,779,940.04 | -20,846,839.17 |

The original average-life approximation overstated excess cash and
discounted principal over an assumed life. Actual delinquency, fees,
junior losses, amortization and delayed recoveries now reduce what can
be distributed. These outcomes are conditional on the existing weighted
tape, arrears proxy, stress multipliers, annual purchases, cost structure
and 120-month horizon. There is no inference of market-wide inability to
issue. Leave genuine misses for Phase 12.

An independent Python calculation used forward cent collections and
backward induction over two grade curves. It reproduced every indicative
bid, net contribution, FTP on successful issues, peak cash need, capital
need, first funding or execution gap and sustained recovery across 8,052
points and 56,160 months (432 default and 36 additional comparison ramps).
It also rebuilt the two auto issues, failed order and funded lease from
their own tape inputs, checked eligible ownership bounds and tied line
postings to the five ending balances. Regression cases discount realized
receipts for all six classes and independently check transfer costs,
severance, advance loss, exactly one discharge and negative imports.

#### Batch A investigation

A Node 24 CPU profile on detached a5278538 took 11.357 s in `batchA`.
Of 11,619 samples under that function, 7,475 included `advanceMonth`,
1,847 included `encodeSave` and 1,594 included `decodeSave`. Inclusive
counts can overlap. The largest individual self counts included
loan runoff 736, checksum 637 and compression 565. The fixture has
11 earlier lines, no issued trusts, four actual save/load round trips
and long SBA maturities. The isolated unchanged case passed in 11.563 s
on the baseline and 10.422 s on the candidate. This pair does not
establish a speedup. No evidence localized the GitHub timeouts to
Stage 24. Preserve runner variability as a risk, all validation,
the entire history and the 20 s limit.

#### Stage 24 corrective W13

Machine 7ea1d3f69044, Debian GNU/Linux 13, Linux 6.18.64 x86_64,
AMD EPYC 9V74 80-Core Processor. CPU affinity 0–4, quota 400000/100000
µs (four CPUs), 16 GiB memory limit, Node 24.22.3, pnpm 12.26.0,
data 2026-06-30-ba8e91da0b. Same otherwise idle instance, no competing
build, simulations or tests. One-minute load includes earlier work.
The cgroup provides cpu.stat but no cpu.pressure file. Recorded the
change in throttled periods for each run and checked the process list.

Ran `pnpm sim:run --months 120 --budgets --strict` in alternating
denovo trees. B is detached a5278538 in /workspace/s24 with offline
frozen dependencies, removed afterward. C is the Stage 24 corrective implementation.
B ordered hash db257385cb492268, C db257385cb492268. Every strict run
printed 25.4 MB. The exact compressed counts below come from checkpoint
replays. Milliseconds, strict mean / max quarter / forecast / preview
limits 1,500 / 3,000 / 150 / 300, size 40,000,000 bytes, and <20%
regression separately for forecast and preview. F and P use the middle
of fifteen samples. Keep the original sequence, including slow samples.

| Run | Mean | Max quarter | F | P | Exit | Initial load | Throttled periods |
|---|---:|---:|---:|---:|---:|---:|---:|
| B1 | 216.06 | 457 | 109.32 | 133.43 | 0 | 1.73 | 0 |
| C1 | 227.13 | 463 | 112.59 | 133.91 | 0 | 1.40 | 0 |
| B2 | 221.2 | 486 | 109.23 | 138.45 | 0 | 1.37 | 0 |
| C2 | 225.11 | 424 | 111.81 | 140.73 | 0 | 1.32 | 0 |
| B3 | 221.8 | 410 | 114.3 | 138.32 | 0 | 1.36 | 0 |
| C3 | 223.18 | 633 | 111.85 | 142.77 | 0 | 1.41 | 0 |

```text
B1 F   117.57, 115.11, 120.95, 110.77, 116.64, 112.05, 115.05, 106.89, 107.01, 105.07, 103.91, 105.05, 101.55, 109.32, 101.70
B1 P   138.10, 148.07, 134.60, 138.94, 138.36, 127.34, 133.43, 122.02, 129.78, 145.33, 129.44, 124.58, 126.78, 123.75, 186.60
C1 F   125.00, 136.25, 118.74, 118.49, 119.57, 112.46, 148.01, 114.02, 102.63, 110.16, 101.06, 102.77, 112.59, 103.03, 105.66
C1 P   139.08, 140.69, 133.91, 133.53, 160.07, 125.31, 130.61, 125.89, 134.83, 128.57, 130.03, 136.49, 127.43, 139.34, 183.37
B2 F   121.16, 120.59, 109.23, 109.63, 108.81, 113.20, 112.57, 107.94, 107.60, 114.09, 108.64, 104.30, 106.25, 105.26, 110.58
B2 P   148.39, 143.83, 133.78, 138.45, 152.59, 132.26, 133.98, 131.67, 129.14, 131.26, 170.10, 145.74, 138.75, 136.74, 155.17
C2 F   132.68, 122.84, 113.87, 116.97, 116.15, 111.74, 111.81, 147.53, 101.75, 108.23, 108.35, 120.47, 108.71, 108.93, 106.12
C2 P   131.81, 154.53, 139.94, 139.13, 161.10, 136.77, 147.52, 136.95, 140.73, 167.01, 163.35, 147.45, 143.43, 131.63, 133.33
B3 F   139.19, 132.04, 114.30, 117.64, 130.36, 117.62, 115.00, 121.27, 109.53, 109.26, 105.82, 102.66, 105.68, 107.31, 109.88
B3 P   147.28, 134.69, 131.05, 146.54, 153.29, 142.99, 125.65, 126.31, 140.36, 126.08, 129.74, 129.50, 163.31, 143.66, 138.32
C3 F   137.72, 133.03, 126.76, 118.10, 128.20, 114.65, 111.85, 109.20, 110.46, 111.31, 108.36, 108.71, 103.22, 109.20, 132.90
C3 P   146.01, 149.07, 143.12, 144.14, 156.85, 127.35, 134.79, 126.83, 127.66, 135.16, 172.24, 142.77, 138.98, 142.09, 147.42
```

| Median | B | C | Change |
|---|---:|---:|---:|
| Mean month | 221.20 | 225.11 | +1.77% |
| Worst quarter | 457.00 | 463.00 | +1.31% |
| Forecast | 109.32 | 111.85 | +2.31% |
| Preview | 138.32 | 140.73 | +1.74% |

#### Corrective verification

Save 105 → 106, rule 48 → 49 and securitization schema 1 → 2.
No pre-beta migration. Removed the unused bullet-life cap. Bid,
refusal, opening trust workload and transfer evidence now persist.
The other business configurations, shipped data and inactive account
layout stay fixed. Old and new ordered month 24 / 120 hashes
`7452c2fef6fe42fe` / `db257385cb492268`, compressed 25,372,717 bytes
on both. The three-account bridge back to Stage 23 still produces
`8632f71f0c34a778` / `bd36ea912616414e`. No replay pin change.
All 33 earlier CLI examples including Batch A and merchant matched
byte for byte against a5278538. The Stage 24 CLI adds bid and
refusal evidence, separates executable from fundable amounts and
updates marks, reports and conditional economics as shown above.

During development the initial six par-based tests, posted gain and
old crossing expectations failed under the new cash schedule.
Independent allocations and journal checks account for the changes.
The first package check also caught a circular inferred type and a
missing tape import. Corrected both before verification. The three
affected package checks, focused lint and 98 tests across five files
passed. Corporate and forecast Playwright passed 13/13. No history,
timeout, assertion coverage or budget reductions.

`VITEST_MAX_WORKERS=2 pnpm verify` passed all 14 steps in 921.168 s
on the W13 machine. Steps overlap. Checked the summary and each log,
both historical comparisons, eight layers and the pinned replay
(all nine portable requirements).

| Step | Seconds | Result |
|---|---:|---|
| Lint | 33.077 | Passed |
| Typecheck | 56.348 | Six packages |
| Vitest | 547.887 | 2,714 cases in 188 files including 26 securitization cases |
| Agents | 16.384 | 3,973 banks matched from June 2024 to June 2026. All figures and totals held |
| Industry | 5.048 | Simulated margin 3.26%, community 3.74%, ROA 1.31% |
| Stress | 15.043 | Peak annualized charge-offs 3.12% |
| Credit | 28.504 | 1985–2026 history and adverse bands held |
| Deposits | 16.565 | Median rising / falling 0.39 / 0.24 versus filed 0.36 / 0.20 |
| Runs | 47.662 | 19 banks with $565B. Pattern bank failed for liquidity |
| Failures | 89.919 | 51 total, 2.0 average across 13 quiet years |
| Operations | 96.479 | 7 of 7 years within efficiency quartiles |
| Replay | 36.526 | 239.71 ms mean, 410 ms max quarter, five-run medians 125 / 146 ms |
| Web | 2.584 | Index 2,110.40 kB, 1,200 kB warning retained |
| Playwright | 277.789 | 88 passed in 11 files. FORCE_COLOR overrides NO_COLOR |

Full local Batch A 12.821 s, outlook fan 10.248 s, national plan
10.8 s. Keep all twelve marked lines. Filed community margin 3.66%
versus 3.81%, adjusted ROA 1.27% versus 1.37%, five high ROAs of
1.56–1.65%, 78.5% efficiency and five operations marks in four rows.
Keep checking quote betas 0.53 / 0.42 versus filed 0.11 / 0.02,
fee concentrations, high returns, historic liquidity failures and
463 unresolved fiduciary-income filings totaling $328,276,000.

Fresh runtime discovery with `vitest list --no-static-parse`,
Playwright JSON listing and `node tools/partitions.ts --local`
confirmed one pass each for all 2,714 unit and 88 browser cases.
The separate `pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints`
matched the first Stage 24 run's checkpoint, profitability and capital
plan objects in full. Consumer $83,967.34 quarter, $418,219.50 release,
$9,100,942.66 cumulative NI, $383,329,667.81 assets and $37,600,942.66
CET1. Trailing $3,746,087.53 pretax, $325,662.03 tax, $3,420,425.50
net, $1,256,953.28 provision and $647,503.74 expected production loss.
FTP zero, RAROC 20.94% against 10.90% cost. Whole-bank peers 1,549
through 116 published at 117. Both plans survived 24 months with no
statutory failure. Severe peak planning gap $23,097,682.30 at 141.

Stop after the Stage 24 corrective pass under CLAUDE §§8.2 and 8.10.
Keep the Phase 8 conditions and deferred owner-machine checks above.
Stage 25 Customer derivatives needs separate authorization and a fresh
session. No acceptance, transaction, launch, deployment or merge.

## Customer derivatives

Phase 9 Stage 25, 21 December 2026. Run
`pnpm sim:run --customer-derivatives-example` in `denovo/`.
The JSON uses cents, annual decimal rates and zero-based months.
`signed` contains the terms, underlying files at settlement, current
replacement values, exposures and funding. Compare `journal` with
`closes`, `reports`, `detail`, `valuation` and `history`.
`incident` is a separate seeded dealer stress. `installations` uses
actual invented games. `studies` contains the conditional economics.
None changes the shipped data or assigns another bank's filing yield.

### Authority and evidence

The [owner decisions](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-25--customer-derivatives)
apply 5.P2, 5.7–5.10, 6.1.4–5, 6.4.6, confirmed 9.P1 and 12 ID 21.
`customerSwaps` is direct. `swapOffice` is a wholly owned bank
operating subsidiary staffed and paid on its own return. The bank
remains the legal counterparty to both swaps and owns the loan in
either route. No permission for independent subsidiary dealing, no
implicit downstream cash, no new Reg W exception and no tax pooling.
A $1B recommendation changes neither legal capacity nor approval odds.
Size still affects dealer pricing under 5.8.6.

**Provisional July 1, 2026 registration screen.** The spec names the
test but supplies no operative text. The environment refused access
to eCFR, GovInfo, CFTC and Cornell. The owner explicitly authorized
this conservative implementation pending verification. Check
[17 CFR 1.3, swap dealer](https://www.ecfr.gov/on/2026-07-01/title-17/chapter-I/part-1/section-1.3)
and applicable orders before relying on the legal details. No claim
that the following thresholds, exclusions or consequences were
independently sourced in this session.

* Treat $8B aggregate gross effective notional and $25M of dealing with
  special entities as inclusive review ceilings. Test both on each
  admission. Admit equality under this screen alone. One cent above
  either stops the ticket for registration review. No grace period,
  forced unwind, registration grant or regulatory filing simulated.
* Approximate the trailing twelve months conservatively by keeping the
  entire anniversary month plus subsequent turns through the proposed
  trade. Pool all modeled controlled desks, conversions and runoff. Count
  the new client amount and offset separately, the special client amount
  once within the total and a replacement dealer leg again. Termination
  and amortization do not restore headroom. No outside affiliate activity
  database. Recheck any real group perimeter, effective-notional adjustments,
  prior registrations, special-entity classification and transition period.
* No reliance on an insured-depository loan-origination exclusion,
  separate hedge exclusion, interaffiliate exclusion, utility treatment,
  non-dealing label for offsets, end-user relief or presumed netting sets.
  Ordinary ALM risk management remains outside this customer dealing
  register. The modeled CSA and ticket controls are operating assumptions,
  not a determination of clearing, mandatory margin, reporting or conduct
  duties. Unverified powers, documentation or acceptance confer no access.

Submit a dated `business` instruction with a swap agreement, then
`entityOrders` for any subsidiary capitalization and the actual platform,
signing and guarantee or partner commitment. Standard launch takes six
months, partnership three, after overlapping applicable reviews. Existing
add-on clocks stay unchanged. A loan by itself does not establish a
three-month desk. No separate registration processing route. The example
files at 1, clears the plan at 3, needs fresh eight-month consent at 9,
renews at 10, settles at 11 and hires before quoting. Partner pays a
share of fees. A lift-out brings staff subject to ramp and signed costs.
No portable relationship supplies a confirmed derivative. Buy and sale
are Phase 10 proposals. An indication gives neither proceeds nor novation.

Use `engine.businesses`, `engine.previewSwaps` and a monthly `swaps`
instruction. Sign one batch, policy, renewal, replacement or bilateral
close per desk and month. Existing material prime borrowers only. Check
the retained cents, maturity, credit grade and counterparty limits again
at clearing and H4. Eligible products are explicitly listed in
`packages/config/data/businesses/swaps.json`. Exclude purchased leads,
unidentified grid slices, fixed and reset loans, sold SBA shares, floors,
watch, modifications, arrears and already pledged swap demand. Neither
a warehouse facility nor an ABL pool creates another eligible file.
The legal loan balance, interest, guarantee and provision stay with Lending.
The desk has no second principal, borrower acquisition or servicing fee.

Manual retains the quoted policy. Policy applies the utilization ceiling
and tightens it when prior losses, detached contracts or missing offsets
persist. Delegated adds a fee floor, monitoring and a capacity ceiling.
Staffing mode changes and style drafts update the desk. A manual override
can accompany a signed batch and lasts one turn. Check the business digest, applied action and changes.
No mode signs a contract. A missed review, weak oversight, an incident or
unpaid prior obligations can halt intake. Cure, explicitly renew expired
terms and request restart. Review the forced and forecast paths as
conditional. They draw no fresh dealer failures and retain the inherited
limitations on idiosyncratic credit, rival, run and approval behavior.

### Reconstructing the books

The invented stand-in varies only commercial demand and management
settings. At 17 five potential tickets sum to $2,232,176.12.
The bank signs three for $1,437,132.77. For loans 3, 12 and 9 take
80% of the observed $859,107.48, $689,900.01 and $247,408.49,
rounding down separately. Remaining signed terms are 12, 9 and 6
monthly settlements. On the first file the borrower pays prime plus
112.35 bp on the loan and fixed less prime on the covered part. The
bank receives fixed and pays prime to the borrower, pays the same
fixed and receives prime from the dealer. The loan remains floating.
The uncovered portion has its original economics. Spreads, floors
and a quarterly dealer reset can leave basis risk.

Use the existing monthly Treasury discounts. Add opening prime minus
the hedge index to each projected index forward. Weight by discount
factors, divide by their sum and add the running dealer ask. For each
leg independently discount the difference between fixed and the
applicable floating fixing times notional divided by twelve, reversing
the sign for the dealer. A known fixing stays fixed until its reset.
Coupons begin the following turn and accrue and settle in that turn.
No coupon receivable remains at an ordinary close. Partial amortization
crystallizes the reduction at that month's mark. No automatic resizing
upward on new draws. A missing file or renewed cohort detaches the
contract through maturity or agreed termination. A disappearance alone
cannot establish full prepayment, sale or default. Observed 90-day default
accelerates closeout. There is no voluntary speculative leg.

| Month 17 posting | Debit dollars | Credit dollars |
|---|---:|---:|
| 1345 client trading asset RC/HC 5 | 588.55 | |
| 1645 posted cash RC/HC 11 | 29,331.80 | |
| 2375 dealer trading liability RC/HC 15 | | 589.14 |
| 7186 CVA RI/HI 5.l | 0.59 | |
| 7186 execution and documents | 2,074.85 | |
| 7186 fees | | 5,029.96 |
| 1120 bank cash | | 26,376.69 |
| Total | 31,995.79 | 31,995.79 |

The three client clean marks are $336.53, $203.68 and $48.93.
The opposite marks sum to −$589.14. Charge 10 bp on positive
unsecured client marks, rounded separately. IM is 2%, rounded up
per trade, $28,742.66, plus $589.14 VM. Fees are 35 bp per ticket.
Execution includes 4 bp plus $500 per confirmation pair. Income of
$2,954.52 less $30,000 office cost gives −$27,045.48 before FTP and
shared expenses. The office debits 8110 and 8390 $15,000 each, crediting
1120 $30,000. All starting terms in this batch have zero add-on.
RWA is $588.55 plus 20% of $29,331.80, or $6,454.91. A longer
$1M trade adds $5,000 per side through month 60 and $15,000 above it.
Risk weights apply separately. Received collateral stays in custody.
Documented recognition moves the secured portion to zero weight.
IM remains a dealer exposure. Gross trading assets plus liabilities
and retained trust securities count toward the 5% CBLR test.

| Close | Client asset | Dealer owed | Posted cash | Trading result | Bank NI |
|---|---:|---:|---:|---:|---:|
| 17 | 588.55 | 589.14 | 29,331.80 | 2,954.52 | −147,312.55 |
| 18 | 611.54 | 612.16 | 29,354.82 | −0.03 | −159,089.12 |
| 19 | 614.80 | 615.42 | 29,358.08 | 0 | −145,336.86 |
| 20 | 598.19 | 598.78 | 29,341.44 | 0.03 | −170,976.33 |

At 20 the asset falls $16.61 and the liability falls $16.64.
The $16.64 collateral release is cash. Equal opposite coupons cancel.
The remaining three cents are trading income. A standing ±400 bp
shock at 17 moves aggregate clean client value to −$45,666.15 on
a rise and +$49,679.09 on a fall. The latter calls $49,089.95
additional cash. No new ALM slot, hedge designation, basis adjustment
or OCI. Static shocks revalue both contracts with credit adjustments
held constant. Only residual resets, strike differences or missing
offsets enter gap and static income sensitivity. Actual settlements
are trading revenue. The funding waterfall and liquidity stress see
posted dollars and incremental calls independently of FTP.

The common-dealer stress uses two confirmations and a deliberately
near-certain seeded failure in a separate invented catalog. At 18 the
desk loses $24,624.11. At 21 it collects $9,849.64 from the dated
claims, once. The original customer obligations survive the dealer.
On loan 3 the $14,082.25 posted claim less $85.55 coupon and
$349.72 closeout leaves $13,646.98 unsecured. On 12 the corresponding
$11,242.08 less $59.59 and $205.36 gives $10,977.13. The custodian
holds no offsetting receipts. Round 40% separately to $5,458.79 and
$4,390.85. At 18 actual cash rises $145.14 from customer coupons,
posted cash falls $25,324.33, the asset rises $14.85 and the liability
falls $540.21. The net change is −$24,624.13. At 21 cash comprises
$145.14 plus the two recoveries. No credit for merely signing a
replacement.
The test separately refuses an unaccepted replacement, then admits a
signed quarterly-reset bank. An underfunded call leaves a measured
shortfall, suspends intake and preserves already encumbered cash.
The simultaneous default test offsets prior posted cash only under
the same documented closeout, never against another customer. The
recovery proxy writes off the entire uncovered claim first. Unpaid
contract settlements remain liabilities and take priority over intake.

The normal example signs runoff at 21. Service continues through
the final coupon at 29. At 30 the desk pays $30,000 for the last
seat and separation plus $11,000 for platform termination, verifying
zero contracts, claims, arrears and cost at 31. An offer or conversion
provides no buyer or authority to free old collateral. A settled
mutual close is available. Across all normal closes, coupons and
closeout offset, marks sum to zero and the posted balance ends at
zero. Cash and trading revenue both equal $2,955.11. Less $537,215
paid desk costs and $10,000 setup gives −$544,259.89 directly. No active contract assignment without
novation in the marketplace phase. The price indication at 20 is
$2,417.02 or $1,691.91 adverse, quality 1, proceeds zero.

### Attribution and economics

Dollar results from the 20 close. Quarter and YTD both span 18–20.
Every subject reports through the common product, line and entity
dimensions. Child office expenses, child tax, equity pickup and
eliminations stay separate from principal trading. Treasury takes
the other side of the overnight margin charge. Signed-cent shared
allocations and FTP sum to zero across the consolidated scope.
The current example is loss-making with no recognized line benefit.
The returns below are uncapped, sensitive to very small allocated
capital and annualization. No swap-specific dated peer yield exists.
Retain the report's dated peer context and missing basis.

| Allocation and period | FTP | Pretax and net | Cash | Mean RWA | Capital | ROE % | RAROC % |
|---|---:|---:|---:|---:|---:|---:|---:|
| Revenue month | −91.20 | −53,649.24 | −30,118.36 | 6,466.48 | 679.03 | −94,817.36 | −94,810.37 |
| Revenue quarter and YTD | −273.69 | −160,625.23 | −90,414.64 | 6,478.47 | 680.25 | −94,452.56 | −94,450.24 |
| Revenue trailing | −364.86 | −370,468.48 | −261,791.33 | 2,157.53 | 669.72 | −163,533.36 | −55,316.71 |
| RWA month | −91.20 | −53,656.95 | −30,118.36 | 6,466.48 | 679.03 | −94,830.98 | −94,823.00 |
| RWA quarter and YTD | −273.69 | −160,652.82 | −90,414.64 | 6,478.47 | 680.25 | −94,468.78 | −94,466.47 |
| RWA trailing | −364.86 | −370,041.44 | −261,791.33 | 2,157.53 | 669.72 | −163,344.86 | −55,252.95 |

Revenue month checks to $0.03 less $30,135 direct, $23,423.07
allocated and $91.20 FTP. Operational capital adds $0.05 in the
month and $443.18 on the trailing basis. Use common 21% federal
and 6% state tax, separate 80% limits and §382 in the live engine.

**Frozen W8 comparison.** A $360,000 annual platform, monitoring
and specialist base against an assumed 15–35 bp net contribution
suggested $100–250M annual signed volume and two to six years to
repay installation and ramp. Both bands missed. The conditional
one-year study independently prices execution, dealer ask, margin
carry, stress loss, monitoring, steps and both observed allocations.
The assumed addressable volume is 20% of size, a W8 judgment.
It holds the small fixture's cash and capital headroom constant for
comparison. Per size, test $250k/$1M/$2.5M, 15/35/60 bp fees,
2/3.5/5 bp ask, one/two/three staff and base/triple credit and
margin stress. Refill one-year cohorts over a twelve-month ramp.
Tax positive monthly study income without assuming use of losses.
No interest income from notional, collateral reuse, external equity
or FTP cash. Cash tests include pre-fee cost and initial setup.
The gap in capital includes cumulative losses and dealer margin RWA.

* 972 curves, 32,076 annual points, 116,640 ramp months, no
  crossings or reversals and no sustained payback. Tests independently
  rebuild the 486 revenue curves and 58,320 months. 576 curves have
  nonpositive ticket contribution even before standing costs.
  With $100M / $200M / $400M of conditional eligible demand,
  utilization binds at 12 / 25 / 38 live tickets for 1 / 2 / 3
  specialists against 16 / 32 / 48 physical slots. The best RWA
  allocation result is −$524,649.84 annually. Across both methods,
  maximum capital need $12,961,938.60 and gross cumulative losing
  months $12,815,138.60.
* Best attainable annual result −$524,557.32 at twelve $2.5M
  contracts, one seat, 60 bp, 2 bp ask, base stress and revenue
  allocation. Fee $15,000 less $1,000 execution, $500 documents,
  $500 dealer ask and twelve times ($187.50 carry + $41.67 loss)
  gives $10,249.96. Deduct $540 monitoring per contract per year.
  Eleven contracts lose $534,267.28. A thirteenth loses $514,847.36
  outside policy. Even sixteen lose $485,717.48. At least 55 additional
  tickets beyond twelve would be needed ignoring further steps and
  staff. The count limit binds before demand. Distances are optimistic
  lower bounds, null where the marginal amount is nonpositive.
* Best case ten-year deficit $5,237,477.98 after setup, gross losing
  months $5,227,477.98, peak need $5,849,227.94 and margin $600,000.
  Largest peak across all runs $18,509,013.60 and margin $5.7M.
  None exhausts the conditional $18,981,303.99 cash and $22,306,683.95
  capital cushions. Survival and recovery are separate tests.
* Actual funded comparison uses three invented equity-heavy banks
  capitalized at inception, with common local demand and no rescues.
  At assets $529,357,416.18, $1,046,027,916.55 and $2,081,450,975.48
  each signs $911,955.02, receives $3,191.84 and spends $864.78 on
  execution. Initial posted cash $18,902.26 / $18,637.00 / $18,637.00.
  Peak $19,561.61 / $19,383.00 / $19,383.00. Trading results on entry
  $2,326.40 / $2,326.66 / $2,326.66. Through discharge at 37 each
  loses $724,482.94 directly including setup. Higher assets tighten
  the dealer ask but produce no extra eligible files. Both the low
  attainable flow and fixed-cost mismatch remain for calibration.

### Stage 25 verification

Baseline [Stage 24 correction](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50708670651)
at bec3e12c over a5278538. Attempt one, six successes. The
[check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50708670651/job/156475727458)
verified 1,394 + 1,320 unit cases in 188 files and 44 + 44 browser
cases in 11 files exactly once. Batch A 17.443 s, fan 12.698 s,
national capital plan 9.1 s. Local 14/14 in 921.168 s with
12.821 / 10.248 / 10.8 s. Six strict passes at 111.85 / 140.73 ms
(+2.31% / +1.74%). Preserve the original Stage 24 20.924 / 15.927 s,
Stage 23 21.054 / 16.266 s, Stage 22 first attempt and Stage 21
22.005 / 16.988 s results and all prior history. Four full Batch A
round trips, distributed monthly and persistence optimizations and
20-second bound unchanged.

The cloud tree opened on work at 5873b5ec with main-only tracking.
Verified the live ref, fetched de-novo and compared the index and
files with the remote tree before switching without tracking.
Node v24.22.3 and pnpm 12.26.0 from scratch, locked install.
Default sandbox denied Git, npm and tsx IPC. The first batch of CLI
starts failed before simulation. Replayed every command with IPC
available. The browser CDN refused download. Playwright selected
packaged Chromium by its normal configuration.

Save 106 → 107, rule 49 → 50, swap schema 1. No migration.
Securitization, ABL and warehouse remain 2. Merchant, BaaS and
NDFI remain 1. Data 2026-06-30-ba8e91da0b. Ordered 24 / 120
e43cf81c3f408aa1 / 16f33bb978fb6977. With all four new accounts
verified zero and removed from balances, history activity and
closing columns the hashes are 7452c2fef6fe42fe / db257385cb492268.
Retained both former pins as assertions in the two synthetic
golden games too. Of 34 CLI examples, 30 matched byte for byte,
including merchant and securitization. Correspondent, warehouse,
ABL and NDFI matched after excluding zero 1345, 1645, 2375,
7186 and the new zero RC/HC 15 schedule line. No input, yield,
price, default, recovery or outlier was changed.

Early checks caught a dictionary prototype unsupported by the
codec, the CVA bridge, the quarter-opening age, strict optional and
period typing and lint. After including the underlying relationship
in the concentration check, a $3,845,321.77 loan exceeded 15% of
$25,537,247.70 total capital. Kept the refusal and tested the next
eligible close separately. Focused lint, package checks, 12 new
cases, 269 related cases and 11 affected browser cases passed.

#### Stage 25 W13 and review

21 December 2026, host 1314fd10f9d7, AMD EPYC 9V74, five CPUs
0–4, cpu.max 400000/100000, 16 GiB memory limit, no swap, Debian
13 x86_64 Linux 6.18.64. Idle apart from the session and system
services. No concurrent builds or tests. Read cpu.stat before and
after each run. B is the detached bec3e12c tree outside the repo
in /workspace/scratch/baseline with frozen offline install. C is the
candidate for each series. First series before the expiry correction. Alternated `pnpm sim:run --months 120 --budgets --strict`
in their denovo directories. All B runs hash db257385cb492268, all C
16f33bb978fb6977. The strict command prints 25.4 MB for each.
Exact size comes from checkpoint runs. Time in milliseconds, maximum
1,500 mean, 3,000 quarter, 150 forecast and 300 preview. Maximum
40,000,000 bytes. Each regression must be below 20%.

| Run | Mean | Max quarter | F | P | Exit | Throttled periods |
|---|---:|---:|---:|---:|---:|---:|
| B1 | 225.85 | 478 | 118.11 | 147.43 | 0 | 0 |
| C1 | 222.77 | 412 | 128.25 | 148.97 | 0 | 0 |
| B2 | 220.77 | 504 | 108.22 | 140.06 | 0 | 0 |
| C2 | 217.45 | 391 | 115.89 | 173.58 | 0 | 0 |
| B3 | 226.91 | 436 | 132.23 | 156.06 | 0 | 1 |
| C3 | 224.62 | 421 | 133.02 | 155.46 | 0 | 0 |

Forecast 118.11 → 128.25 ms (+8.59%).

Preview 147.43 → 155.46 ms (+5.45%).

```text
B1 F 126.41, 142.47, 115.10, 113.80, 118.11, 118.27, 133.16, 115.80, 105.99, 161.07, 106.96, 129.82, 105.33, 116.13, 141.38
B1 P 160.02, 149.65, 147.43, 172.64, 158.07, 143.66, 141.75, 136.43, 142.50, 128.99, 135.78, 142.84, 170.95, 153.17, 148.56
C1 F 149.20, 146.65, 125.48, 130.88, 129.36, 122.35, 133.67, 128.46, 136.63, 121.44, 119.13, 117.75, 128.25, 121.21, 118.71
C1 P 149.94, 149.65, 147.97, 144.18, 148.97, 144.72, 143.76, 132.92, 136.24, 164.41, 235.50, 158.15, 157.24, 150.13, 145.52
B2 F 120.07, 124.15, 120.58, 116.37, 127.17, 112.66, 112.94, 108.22, 105.39, 106.27, 102.51, 104.00, 104.12, 106.69, 103.82
B2 P 138.22, 153.12, 140.06, 145.15, 162.62, 131.00, 130.04, 138.65, 158.94, 139.33, 156.93, 137.08, 139.15, 164.73, 193.38
C2 F 121.68, 116.19, 116.64, 115.89, 122.58, 119.90, 118.42, 113.93, 111.44, 112.00, 115.70, 112.00, 111.37, 115.61, 124.30
C2 P 152.97, 178.61, 181.36, 183.91, 161.14, 159.56, 173.58, 153.55, 157.72, 151.72, 186.27, 215.49, 208.45, 176.87, 147.80
B3 F 164.59, 140.06, 129.50, 146.39, 134.07, 127.95, 127.14, 137.52, 125.47, 116.63, 117.46, 134.66, 148.67, 115.45, 132.23
B3 P 198.39, 164.38, 150.65, 156.21, 185.56, 141.51, 132.51, 137.35, 143.12, 153.11, 143.33, 198.42, 156.06, 159.84, 164.91
C3 F 167.47, 190.05, 141.62, 173.82, 162.11, 124.32, 175.38, 153.95, 133.02, 117.24, 123.68, 115.69, 113.38, 113.95, 113.26
C3 P 151.92, 153.78, 158.82, 141.13, 148.51, 156.13, 155.46, 135.18, 140.92, 144.95, 189.63, 166.93, 171.21, 156.84, 181.61
```

Removed the detached worktree after the six successful comparisons.
The first and third candidate forecasts exceed the baseline median
individually. Keep all observations. Both median comparisons pass.

A separate Python reconstruction from CLI JSON interpolated the
Treasury curve and compounded each monthly discount in ordinary
double precision. Par rates 6.8493758043%, 6.8295712599% and
6.8096657918%, plus five bp each. Verified all 27 live pair-months,
coupon offsets, current ownership at signing, each journal balance
and the four trading closes. Across both overhead methods, independently
assigned each month's ticket cohort by its position in a twelve-month
rotation. Rebuilt 32,076 annual points and 116,640 monthly results,
including positive-period tax, trough, cumulative deficit, losses,
cash and capital peaks. All tied. The standalone comparison was a
one-time calculation. The committed tests repeat the revenue grid.
The trailing entity, product and line totals each give −$1,899,252.70
of whole-bank NI on the small invented example. No dated peer is
available on this stand-in. These are separate from Consumer.


#### Review and final W13 comparison

The first local chain passed 14/14 in 1,028.315 s. Fresh discovery
confirmed 2,726 unit cases in 189 files and 88 browser cases in
11 exactly once. Batch A 11.898 s, outlook fan 9.603 s, national
plan 13.7 s. Replay 272.65 ms mean, 592 ms maximum quarter,
136 / 159 ms medians. The independent expiry probe and isolated
development checks overlapped parts of that first chain. W13 ran alone.

A separate review found an invariant failure at month 10. File at
1, allow consent to lapse at 9, renew at 10 on the expiry date
of the dealer mandate. The engine refused the business. The save
validator had checked expiry only on the earliest launch date. It
now checks the actual renewal date too, keeping a pending renewal
distinct from a completed decision. Checkpoint before and after.
Kept the original pins, W8 bands, all tests and the refusal.

A signed one-turn price override restores standing policy. Restart
before initial funding checks the original mandate expiry. A separate
test exercised a cash-starved subsidiary. With only setup capital the office missed
payroll and suspended. A signed $200,000 capital order at 15 passed
the common funding checks. Next payroll pays the backlog. Separate
restart at 18. No support is automatic. During runoff only prior
unpaid bills can justify a cure payment.

Separate integration check with two signed contracts at 18 and a
holding company formed at 21. RC and HC 5 equal $504.30, 15 equals
$504.81 and the 1645 contribution to 11 is $25,288.93 each. From
$8,627.98 before the trading result deduct $0.02 and the $30,090
office loss picked up by the bank for −$21,462.04 in RI 5.l.
On consolidation remove the pickup and keep $8,627.96 in HI 5.l
with the office cost separately expensed. Bank NI −$180,493.75,
group −$184,706.10. All spans, both methods and three dimensions
tie to each scope with zero FTP and net allocation. No fee in the
subsidiary. The first typecheck of this test needed a guard for
standalone subsidiary statements. Focused lint, typecheck and all
16 focused tests passed after review.

Recreated the detached baseline at the same SHA, installed offline
with the same lockfile and repeated all six strict commands alone
on the same machine. Hashes, versions, data, budgets and units as
above. Save sizes from checkpoint runs, B 25,372,717 bytes and C
25,372,781 (+64). Removed the comparison worktree again.

| Run | Mean | Max quarter | F | P | Exit | Throttled periods |
|---|---:|---:|---:|---:|---:|---:|
| B1 | 225.99 | 392 | 110.25 | 140.33 | 0 | 0 |
| C1 | 225.67 | 533 | 114.67 | 141.34 | 0 | 0 |
| B2 | 228.93 | 509 | 111.42 | 135.66 | 0 | 0 |
| C2 | 222.25 | 621 | 115.64 | 145.61 | 0 | 1 |
| B3 | 220.76 | 424 | 117.88 | 140.87 | 0 | 1 |
| C3 | 224.56 | 471 | 117.69 | 143.03 | 0 | 0 |

Forecast 111.42 → 115.64 ms (+3.79%).

Preview 140.33 → 143.03 ms (+1.92%).

```text
B1 F 132.30, 134.07, 120.20, 110.25, 119.97, 106.44, 117.61, 107.07, 102.21, 107.54, 102.41, 100.64, 103.37, 187.54, 114.73
B1 P 140.33, 152.29, 131.39, 131.28, 137.00, 124.07, 133.90, 143.25, 138.86, 182.92, 150.31, 150.30, 152.00, 145.85, 135.91
C1 F 138.43, 139.88, 121.15, 115.60, 122.70, 117.16, 115.79, 113.23, 104.58, 114.67, 104.58, 105.33, 106.18, 108.55, 111.01
C1 P 150.66, 151.34, 141.34, 145.88, 139.59, 132.22, 141.65, 138.96, 138.42, 137.17, 136.87, 176.50, 139.05, 173.31, 148.73
B2 F 143.13, 143.49, 119.99, 118.38, 116.07, 111.42, 110.81, 108.00, 106.20, 107.85, 104.73, 108.45, 109.33, 115.04, 115.50
B2 P 153.24, 135.66, 151.16, 136.64, 134.92, 126.70, 126.56, 143.97, 130.80, 133.47, 182.94, 152.08, 134.54, 135.13, 162.60
C2 F 131.57, 123.13, 120.41, 115.64, 116.75, 115.94, 123.34, 117.47, 106.41, 112.37, 104.52, 111.50, 107.23, 109.01, 110.99
C2 P 145.61, 151.89, 152.29, 148.49, 145.05, 139.70, 133.58, 134.69, 162.47, 178.60, 160.11, 152.19, 140.25, 139.07, 141.98
B3 F 141.41, 139.06, 171.46, 119.42, 116.25, 113.39, 117.88, 118.23, 113.95, 119.86, 114.54, 112.43, 112.06, 111.83, 118.05
B3 P 139.53, 159.56, 141.06, 143.86, 168.74, 137.27, 137.65, 141.30, 134.31, 130.01, 133.75, 132.43, 176.72, 150.54, 140.87
C3 F 133.51, 126.25, 129.68, 124.08, 132.33, 125.09, 117.69, 117.40, 109.70, 110.04, 106.39, 107.09, 118.35, 111.77, 116.07
C3 P 136.05, 153.53, 148.96, 148.13, 162.10, 143.31, 132.24, 137.64, 137.68, 157.32, 190.74, 136.28, 143.03, 138.97, 136.02
```

#### Final local verification

On the W13 machine, `VITEST_MAX_WORKERS=2 pnpm verify` passed
14/14 in 1,008.941 s. Reviewed summary.json, each step log, the
two historical backtests, eight calibration layers and all nine
portable requirements including the ordered ten-year replay.
Steps overlap. The lower-priority inherited example comparisons,
worked JSON and separate inactive check overlapped parts of lint,
typecheck, calibration and Vitest. Timed replay and browser ran
alone. Batch A 16.196 s, fan 13.148 s and national plan 10.8 s.

| Step | Seconds | Evidence |
|---|---:|---|
| Lint | 35.752 | Passed |
| Typecheck | 57.935 | All six packages |
| Vitest | 636.116 | 2,730 in 189 files including 16 new cases |
| Agents | 13.990 | 3,973 matched banks June 2024 to June 2026. Every figure and total met the rule |
| Industry | 5.560 | All / community margin 3.26% / 3.74%, ROA 1.31% simulated |
| Stress | 16.325 | 3.12% annualized peak net charge-offs |
| Credit | 29.449 | 1985–2026 historical and adverse bands held |
| Deposits | 18.783 | Median rising / falling 0.39 / 0.24 versus filed 0.36 / 0.20 |
| Runs | 51.960 | 19 banks with $565B. Pattern bank ran out of liquidity |
| Failures | 103.828 | 51 failures. Mean 2.0 in 13 quiet years |
| Operations | 118.100 | Default bank within efficiency and cost quartiles all seven years |
| Replay | 36.682 | 238.30 ms mean, 501 ms maximum quarter, five-sample forecast / preview 123 / 147 ms |
| Web | 2.525 | Index 2,114.08 kB. Retain 1,200 kB chunk warning |
| Playwright | 275.668 | 88 in 11 files. FORCE_COLOR overrides NO_COLOR |

Fresh Vitest runtime listing with `--no-static-parse`, Playwright
JSON listing and `node tools/partitions.ts --local` proved exactly
one pass per case. All 34 inherited examples again exited zero and
matched the comparison above, including the four sets of empty
report rows. Worked CLI output identical after review. No timeout
increase, retry, reduced history, weaker assertion or excluded case.

Retain twelve flagged lines. Filed community margin 3.66% versus
3.81% and adjusted ROA 1.27% versus 1.37%. Five ROAs of 1.56–1.65%,
78.5% efficiency and five operations marks on four rows. Checking
quote betas 0.53 / 0.42 versus filed 0.11 / 0.02. Keep the 463
unresolved fiduciary-income filings totaling $328,276,000, known
fee concentrations, high returns, liquidity failures and warnings.

The independent
`pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints`
reproduced both ordered identities and prior controls. Consumer
$83,967.34 quarter, $418,219.50 release, $9,100,942.66 cumulative
NI, $383,329,667.81 assets and $37,600,942.66 CET1. Trailing
$3,746,087.53 pretax, $325,662.03 tax, $3,420,425.50 net,
$1,256,953.28 provision and $647,503.74 expected production loss.
FTP zero, 20.94% RAROC versus 10.90% cost. Whole-bank peer group
1,549 through 116 published at 117. Both 24-month plans survived.
The severe $23,097,682.30 shortfall at 141 is a planning gap.
Neither path had statutory failure.

Stop after Stage 25 under CLAUDE §§8.2 and 8.10. Check the pushed
commit's consolidated GitHub result at handoff. The registration
source check remains open. Stage 26 Syndications requires separate
owner authorization and a fresh session. Keep industry reconciliation
at 34, screens at 35, acceptance at 36, transactions in Phase 10,
wider automation and reporting in 11 and general calibration in 12.
Phase 8 acceptance stays conditional. Windows Edge, production tours,
accelerated Chrome and reference forecast checks remain outstanding.
No release, launch, deployment or merge.

## Customer derivatives corrective pass

21 December 2026. [Defaults 9.25.18–24](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-25--customer-derivatives-corrective-pass)
and [design record](../docs/spec/24_design_decisions_and_realism_notes.md#2026-12-21--phase-9-stage-25--customer-derivatives-corrective-pass).
These results supersede the original partial-sale treatment, desk-local
admission, default after disposition, replacement restriction and
conditional economics above. Other historical findings stand.

From `denovo/` run `pnpm sim:run --customer-derivatives-corrections`
for paired controls, two offices, disposition, failures, recoveries
and repair. Use `pnpm sim:run --customer-derivatives-example` for
the funded installations, statements, portfolio and both studies.
These are invented fixtures. The second office places bank contracts
and incurs its own operating costs. There is no affiliate cash sweep.

### Ownership and credit

* At 17, file 3 has $859,107.48 retained. Only retained performing
  principal can support a **new** confirmation. Both $687,285.98
  legs carry 6.8993758043% against initially 6.75% prime. Credit
  trading $2,405.50 for the fee. Debit $774.91 for execution and
  $0.34 for CVA. Income $1,630.25. Gross marks ±$336.53. Debit
  $14,082.25 margin (IM $13,745.72 plus VM $336.53). Net cash
  −$12,451.66. No change to principal, ALM hedge volume or OCI.
* At 18, selling 50% leaves $429,553.74 held. The old code cut the
  outstanding swaps to that amount, closed −$131.14 on the dealer
  and left $8,809.66 posted. Instead, divide held cents by the actual
  remaining fraction and round once. The material book adjusts the
  fraction for uneven sale cents. Two more halvings leave $214,776.87
  and $107,388.43. In all three months the reconstructed balance
  is $859,107.48. Only repayment on the same loan and vintage can
  amortize a live pair. Never increase notional on a draw.
* At 18 the sale and no-sale runs now agree. Coupons +$85.55 and
  −$85.55, no partial termination, marks ±$349.72. Assets $349.37
  after $0.35 CVA, liabilities $349.72, trading −$0.01, margin
  $14,095.44, cash −$13.19. RWA $349.37 + 20% × $14,095.44 =
  $3,168.458 before rounding. No term add-on inside twelve months.
* In a separate early payoff, set the chance of leaving on a request
  for security to one. The loan engine removes $859,107.48. Both
  swaps remain in force until signed mutual close at 19. Opposite
  closeouts cancel and margin returns in full. File 7 separately
  demonstrates the term cap. Refuse four months, sign $378,967.32
  for three, settle at 20 and release margin. At 21 the $473,709.16
  file in cohort 4 refinances to $402,652.79 in cohort 8. An
  indicative $322,122.23 requires fresh approval. No second fee.
* For two offices, assign existing files 3 and 12 one invented
  borrower. Reprice and service all old pairs before admissions,
  without posting. Replace each desk's slice with the settled book
  in desk order. Retained principal $1,549,007.49 plus current
  exposure $336.53 and $203.68 = $1,549,547.70. Both previously
  passed one cent below this. Now refuse the second at $1,549,547.69
  and admit at equality and a cent above. Same result for the
  derivative-only credit cap $540.20 / $540.21 / $540.22 and both
  submission orders. Refusal posts no fee or cost. If office 2
  signs first in the preceding month, use its refreshed $205.36
  exposure exactly once. Current positive values and applicable
  add-ons enter the limit before the RWA credit adjustment.

### Sale, default and replacement

Retain the original borrower when the loan disappears. Serious
delinquency on another observed material facility still applies.
When the borrower is no longer observed, one draw per name in sorted
order uses the highest last observed monthly cohort hazard. This
W8 approximation cannot observe external servicing or subsequent
rating changes. The separate credit stream (17) runs only in
undriven stochastic play. A forecast carries the claim without new
draws. In the full-sale fixture the saved game reproduces the
same failures and recoveries.

| Case | Hand reconciliation |
|---|---|
| Sale at 18, seed SWAP-SALE-685 | File 11 leaves the book. $628,162.48 on each leg survives. $573.06 positive less $0.57 CVA, $573.06 payable. IM $12,563.25 plus VM $573.06. RWA $572.49 + $3,140.81 + 20% × ($13,136.31 + $3,140.81) = $6,968.724. |
| Borrower fails at 19 | Last monthly hazard about 0.04621524%. Unpaid $129.54 coupon + $673.26 closeout = $802.80 loss. Pay the performing dealer $802.80, release $13,136.31, cash +$12,333.51. Remove assets, liabilities, RWA and margin. Release $0.57 CVA for trading −$802.23. Recover $321.12 once at 22. |
| Same borrower and dealer fail together | Stress dealer default probability to 0.99999999. Enforceable setoff leaves $13,136.31 − $802.80 = $12,333.51 dealer claim plus $802.80 customer claim. Cash $0. Loss $13,136.31, trading −$13,135.74. Recover $4,933.40 and $321.12 at 22, then zero. |
| File 3 in runoff or conversion | At 18 the dealer fails. $14,082.25 less $85.55 coupon and $349.72 closeout leaves $13,646.98 lost. Collect the client coupon. The surviving $349.37 asset is unoffset. Recover $5,458.79 once at 21. |
| Fresh signed offset at 19 | Original client ends at 29. New monthly dealer to the same date adds $687,285.98 gross, no intake and no customer fee. IM $13,745.72 plus VM $281.36. $85.55 collected less $774.91 execution and $14,027.08 posted gives −$14,716.44 cash. Assets $355.24, liabilities $281.36. Mark −$275.49, trading −$964.85. RWA $3,160.656. One cent less opening cash refuses. |
| Suspended after missed review | Restore monitoring at 19. Dealer loss $13,654.29. Signed replacement at 20 posts $13,999.35. Receive $5,461.72 once at 22. The desk remains suspended. |

A missing offset can be replaced under suspension or runoff only
with a new mandate, monthly resets, remaining amount and term, active
review, powers, capital, counterparty room and cash. No intake,
implicit restart, extension or substitute customer. Refuse a
quarterly replacement there. A stopped office retains its duties
until settlement. Conversion leaves the old positions in runoff.
Tests continue to maturity and verify discharge where applicable.

An independent sum over 42 corrective desk-months rebuilt balances
1345, 2375 and 1645, cash 1120 and income 7186 from the actual
journal. Recomputed IM, VM, both add-ons and credit-weighted exposure.
For the ordinary example, rebuilt Treasury discount factors, prime
forwards, par, gross marks, offsetting coupons and collateral across
27 live contract-months. Reported statement closes and entries agree.
Positive cash coverage never includes FTP, collateral held for others
or an anticipated recovery. See the unchanged scopes and eliminations
in the original review above.

### Corrected economics

The dealer's running ask is already in both fixed coupons. Remove
the second flat deduction used by the former study. Keep execution
and documents. On the frozen signing curve, revalue each remaining
one-year strip monthly. Carry posted IM and VM at 4.5%, recognize CVA
changes in earnings, model cash separately, and charge capital on
current exposure and posted cash. Stress triples IM and assumed loss.
CVA reverses across a complete life. Study taxes charge positive
monthly earnings at 21% and 6% without assumed loss benefits.
The funded engine retains all ordinary tax and entity rules.

Use the same two overhead methods, scales, grid, staff, demand,
120 months and frozen $100–250M annual / 24–72 month W8 bands as
above. A separate calculation using the printed curve, inputs
and cohort start dates reconciled **972 curves, 32,076 annual
points and 116,640 months**. In-tree independent arithmetic covers
486 curves and 58,320 months. No crossings, reversals, sustained
recoveries or funded paybacks. Keep both calibration misses.

* Policy binds throughout at 12 / 25 / 38 against physical 16 / 32 /
  48 slots. Conditional demand $100M / $200M / $400M. 540 curves
  have nonpositive unit contribution before monitoring, 594 after
  monitoring. The best annual result improves from −$524,557.32 to
  −$518,912.52 by revenue allocation, or from −$524,649.84 to
  −$519,005.04 by RWA.
* At one seat, 60 bp fee, $2.5M, 2 bp running ask and base stress,
  matched fixed 6.8693758043%. $15,000 less $1,000 execution, $500
  documents and $2,779.64 total carry and expected loss leaves
  $10,720.36. Deduct $540 annual monitoring per contract. Eleven,
  twelve and thirteen contracts lose $529,092.88, $518,912.52 and
  $508,732.16. Thirteen exceeds policy. At sixteen still lose
  $478,191.08. The optimistic lower bound is 51 more than twelve,
  ignoring added steps and hires. Distance is null for nonpositive
  marginal contribution. At 3.5 and 5 bp ask the twelve-contract
  losses are $519,020.52 and $519,128.52 through higher margin carry.
* Best ten-year deficit $5,180,871.98 after setup. Gross loss months
  $5,170,879.87. Peak funding $5,803,765.85, posted $607,893.87,
  capital need $5,196,415.65. Across the grid peak funding reaches
  $18,122,918.32, margin $5,740,492.25, capital $12,510,152.21,
  gross loss months $12,357,536.21 and final deficit $12,367,495.78.
  No cash or capital gap against the stipulated $18,981,303.99 and
  $22,306,683.95. These are conditional resources.
* Actual funded installations at $529.36M / $1,046.03M / $2,081.45M
  still sign $911,955.02 each and lose $724,482.94 through discharge
  at 37. Size alone cannot create eligible borrowers. Keep the $1B
  advice and genuine misses. No recalibration.

### Corrective verification and W13

The clean `de-novo` baseline matched live
[c43a3dc6](https://github.com/CHarrisInvest/Bank-Analyzer/commit/c43a3dc6e0d73437653556590c186eff2269a28b)
over bec3e12c. [Stage 25 GitHub](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50717287750)
passed all six on attempt one. [Exactly once](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50717287750/job/156502997176)
1,399 + 1,331 Vitest in 189 files and 44 + 44 Playwright in 11.
Batch A 16.641 s, outlook fan 12.084 s, national plan 9.0 s.
Keep all earlier timings including the two original local chains,
1,028.315 and 1,008.941 s, and final +3.79% / +1.92% W13 comparison.
Four complete Batch A save/load cycles, full history, validation,
optimizations and 20 seconds unchanged.

Save 107 → 108, rule 50 → 51, swaps 1 → 2 for retained fractions,
hazards, credit events, joint admission and study semantics. No
migration. Securitization, ABL, warehouse 2. Merchant, BaaS, NDFI 1.
Data 2026-06-30-ba8e91da0b. No changed pins. Development checks caught
an undefined fixture seed (nine failures) and loose null equality
(lint). Fixed both. Focused lint, config, data-schema and simulation
typechecks, 173 cases in eight unit files and 17 cases across corporate,
forecast and treasury browser suites passed. Negative tests include
one-cent relationship corruption, changed share, hazard and principal.

W13 on 21 December 2026, cloud 1314fd10f9d7, Debian 13, Linux 6.18.64,
AMD EPYC 9V74, CPUs 0–4 available, quota 400000/100000, 16 GiB cgroup,
no swap. Node 24.22.3, pnpm 12.26.0. Detached c43a3dc6 outside the
repository (B), locked dependencies, same data and candidate (C).
Alternated `pnpm sim:run --months 120 --budgets --strict` alone.
No other local build, browser or simulation. Removed the worktree.
All runs ended at 16f33bb978fb6977, 25.4 MB. Checkpoints confirm
25,372,781 bytes for both. Milliseconds, F forecast, P preview.
Compare medians of run medians. Limits 1,500 mean, 3,000 quarter,
150 forecast, 300 preview, 40,000,000 bytes, under 20% regression.

First comparison

| Run | Mean | Max quarter | F | P | Exit | Throttled periods |
|---|---:|---:|---:|---:|---:|---:|
| B1 | 239.04 | 495 | 135.46 | 154.77 | 0 | 0 |
| C1 | 237.69 | 458 | 152.74 | 178.58 | 1 | 0 |
| B2 | 226.12 | 413 | 133.12 | 182.13 | 0 | 0 |
| C2 | 229.64 | 457 | 121.14 | 154.66 | 0 | 0 |
| B3 | 227.09 | 454 | 124.21 | 143.15 | 0 | 0 |
| C3 | 226.38 | 436 | 125.26 | 142.91 | 0 | 0 |

Forecast 133.12 → 125.26 ms (−5.90%). Preview 154.77 → 154.66 ms (−0.07%).
C1 exceeded 150 ms. All other budgets passed. No cgroup throttling
in that series. B2 preview was also elevated. Later C2 and C3 forecasts
fell to 121.14 and 125.26 ms. The inactive book never enters settlement.
No repeatable code regression identified. The precise timing cause
remains uncertain. Reran the entire series without changes.
An archive directory name collided with an earlier test log. The
rerun overwrote the first series' raw files. All six summaries and
exits survive, along with the following individual samples from C1
and B2. I could not verify the C3 transcription. Only summaries are retained for B1, C2, B3 and C3.

```text
C1 F 168.91, 173.69, 152.74, 137.06, 274.16, 148.02, 177.66, 153.86, 158.30, 133.40, 133.30, 149.76, 144.20, 135.04, 153.39
C1 P 178.58, 194.25, 182.07, 171.71, 199.87, 156.55, 161.39, 184.03, 180.36, 202.87, 174.85, 184.94, 152.56, 171.70, 160.16
B2 F 151.32, 144.28, 138.65, 125.61, 139.41, 129.00, 136.54, 133.12, 116.62, 130.68, 118.13, 113.49, 115.74, 142.72, 183.03
B2 P 201.43, 238.69, 245.68, 195.14, 208.70, 163.43, 147.88, 148.33, 155.63, 154.56, 165.96, 166.85, 213.05, 182.13, 198.08
```

Full repeat with the same implementation and limits. All six passed.

| Run | Mean | Max quarter | F | P | Exit | Throttled periods |
|---|---:|---:|---:|---:|---:|---:|
| B1 | 226.42 | 405 | 108.28 | 141.15 | 0 | 1 |
| C1 | 221.05 | 419 | 125.04 | 144.85 | 0 | 0 |
| B2 | 220.55 | 403 | 124.25 | 141.34 | 0 | 0 |
| C2 | 220.65 | 476 | 107.54 | 138.02 | 0 | 0 |
| B3 | 229.67 | 406 | 123.0 | 136.14 | 0 | 0 |
| C3 | 231.27 | 424 | 131.45 | 141.14 | 0 | 0 |

Forecast 123.00 → 125.04 ms (+1.66%).

Preview 141.15 → 141.14 ms (-0.01%).

```text
B1 F 123.87, 118.97, 113.56, 108.28, 112.95, 106.89, 114.52, 108.00, 104.36, 104.79, 115.43, 100.34, 101.63, 105.98, 113.59
B1 P 141.80, 149.20, 142.24, 142.14, 152.11, 135.32, 130.64, 131.37, 135.31, 131.87, 130.91, 172.85, 159.18, 141.15, 139.88
C1 F 134.75, 127.23, 125.04, 133.82, 136.67, 129.17, 121.97, 117.23, 124.45, 125.38, 118.95, 110.02, 109.16, 113.63, 159.71
C1 P 157.36, 143.96, 150.53, 160.67, 161.67, 155.14, 132.67, 137.70, 134.97, 196.38, 150.68, 144.09, 144.85, 134.47, 139.40
B2 F 144.09, 127.19, 123.82, 126.17, 127.54, 138.39, 137.97, 123.45, 112.72, 117.64, 124.25, 117.24, 112.69, 154.63, 116.77
B2 P 165.73, 143.03, 154.61, 141.34, 155.24, 128.53, 133.13, 137.49, 134.65, 130.94, 134.49, 135.57, 180.16, 152.08, 147.38
C2 F 153.11, 127.54, 121.01, 115.16, 120.10, 107.53, 107.00, 106.69, 107.54, 106.44, 105.50, 104.17, 107.90, 104.62, 108.86
C2 P 142.99, 146.28, 139.28, 142.58, 147.45, 132.92, 139.58, 133.50, 131.41, 141.88, 129.71, 138.02, 125.66, 135.83, 128.80
B3 F 129.89, 146.37, 128.26, 126.78, 137.47, 132.51, 126.69, 116.21, 114.69, 123.00, 113.59, 105.92, 107.52, 108.45, 110.71
B3 P 149.41, 161.41, 140.93, 134.95, 154.17, 130.51, 127.88, 127.88, 130.62, 128.01, 138.30, 128.52, 136.14, 185.70, 145.15
C3 F 157.34, 152.26, 142.06, 136.00, 131.45, 120.69, 147.59, 125.43, 118.84, 120.59, 118.00, 128.61, 145.83, 112.68, 143.25
C3 P 155.05, 143.50, 165.76, 156.46, 153.45, 141.00, 131.68, 136.03, 132.19, 136.25, 133.23, 194.88, 147.13, 137.86, 141.14
```

### Corrective local chain

Same machine, frozen implementation. `VITEST_MAX_WORKERS=2 pnpm verify`
passed 14/14 in 1,048.320 s. The low-priority example comparison
overlapped parts of lint, typecheck, calibrations and unit tests.
Timed replay and browser tests ran separately. Checked summary.json,
all step logs, both historical backtests, all eight calibration layers
and all nine portable requirements. The eight layers and replay match
the earlier logs apart from timings.

| Step | Seconds | Evidence |
|---|---:|---|
| Lint | 36.411 | Passed |
| Typecheck | 64.323 | Six packages |
| Unit and property | 660.494 | 2,740 in 190 files. Batch A 17.336 s, fan 13.058 s |
| Agents | 14.445 | 3,973 matched banks, June 2024 to June 2026, all figures and totals passed |
| Industry | 6.570 | First quarter all / community margin 3.26% / 3.74%, ROA 1.31% |
| Stress | 17.396 | Annualized peak net charge-offs 3.12% |
| Credit | 30.119 | 1985–2026 record and adverse bands held |
| Deposits | 20.697 | Median rising / falling 0.39 / 0.24, filed 0.36 / 0.20 |
| Runs | 54.609 | 19 banks, $565B. Pattern bank ran out of liquidity |
| Failures | 114.703 | 51 failures, 2.0 annual average over 13 quiet years |
| Operations | 116.528 | Default bank inside efficiency quartiles in seven of seven years |
| Replay | 38.407 | 249.29 ms mean, 421 maximum quarter, five-run forecast 138 and preview 157 ms |
| Web | 3.160 | Index 2,114.22 kB, forecast and engine workers 2,447.73 / 2,496.59 kB |
| Browser | 281.916 | 88 passed, national plan 10.5 s |

The 12 marked lines are unchanged. Two industry misses (community
margin 3.66% vs 3.81%, recurring ROA 1.27% vs 1.37%), five high
returns and one efficiency observation in failures, four operating
outliers. Preserve checking-beta differences, fee concentrations,
uncapped returns, liquidity failures, 463 unresolved fiduciary-income
filings totaling $328,276,000, the 1,200 kB warning and browser
NO_COLOR / FORCE_COLOR warning.

All 35 inherited CLI examples exited zero. All 34 through Stage 24
matched c43a3dc6 byte for byte including merchant and securitization.
The original customer example adds retained principal, ownership,
share, hazard and per-name failure observations. Excluding those
fields and the corrected study, the entire result matches, including
all statements, the original dealer incident, funded installations
and journals. Inputs and bounds for every study match. Both runs of
the new corrective example matched byte for byte.

The separate `--months 120 --industry --planning --profitability
--span trailing --checkpoints` output changed only in elapsed time.
Ordered at 24 / 120 e43cf81c3f408aa1 / 16f33bb978fb6977, or
7452c2fef6fe42fe / db257385cb492268 without the four empty accounts.
Quarter $83,967.34, release $418,219.50, cumulative NI $9,100,942.66,
assets $383,329,667.81 and CET1 $37,600,942.66. Trailing pretax
$3,746,087.53, tax $325,662.03, NI $3,420,425.50, provision
$1,256,953.28, expected production loss $647,503.74, net FTP zero,
RAROC 20.94% versus 10.90% equity cost. Both 24-month paths survive.
The severe $23,097,682.30 peak at 141 is a capital planning shortfall.
Neither path records statutory failure.

Fresh Vitest runtime discovery with static parsing disabled, the
Playwright JSON list and `node tools/partitions.ts --local` passed.
Exactly one success per discovered case, 2,740 Vitest in 190 files
and 88 Playwright in 11. The test count increased by ten.

Stop after the Stage 25 correction under CLAUDE §§8.2 and 8.10.
Check the pushed commit's six jobs and consolidation at handoff.
The conservative registration screen still needs independent
July 1, 2026 source verification. No relief inferred. Leave
Stage 26 Syndications to separate authorization and a fresh session.
Preserve 34–36, Phases 10–12 and conditional Phase 8 acceptance
including Windows Edge, production tours, accelerated Chrome and
reference forecasts. No release, deployment, launch or merge.

## Syndications

Phase 9 Stage 26, 21 December 2026. Run
`pnpm sim:run --syndications-example` in `denovo/`. The JSON uses
cents, annual decimal rates and zero-based months, on an invented
bank through the real month runner with every invariant checked.
`timing` follows the launch, `led` a credit and its journal,
`boundary` the legal limit at the cent, `servicing` and `default` the
participants' parts through payoff and loss, `workout` an A/B note
shared with them, `purchases` the rule in each mode, `windDown` the
exit, `profitability` the line's rows and `study` the break-even
study beside funded installations. Nothing reads the shipped data.
After round 1 two runs matched byte for byte (2,864,041 bytes).

The first whole-stage review found three engine defects and errors
in these records. [Corrective round 1](#corrective-round-1) addressed
them. Two portions of the re-review passed. The third found that
the desk rejected a monthly close with negative reported capital.
[Corrective round 2](#corrective-round-2) addressed that defect.

### Authority and timing

The [owner decisions](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-26--syndications)
apply confirmed 9.P1 row 26, 12 ID 20, 07 §§10–11 and 15, 4.9.7,
4.10.1 and 9.P1d. The desk is the bank's own in every route: the
agent keeps its piece of each credit inside the bank's legal lending
limit. No law locks it. The $3B size and the arrow from customer
derivatives are advice; the invented bank has $40M of assets.

| Route | Filed | Review | Turns | Last commitment refused | First accepted | Funded at 11a | Producer |
|---|---|---|---|---|---|---|---|
| Build | 1 | 2 months | 6 | 10 | 11 | 11 | 15 |
| Partner | 1 | 2 months | 3 | 6 | 7 | 7 | 8 |

On the build route the board's consent lapses as the six turns end
(month 9) and is renewed in month 10, as in every Phase 9 fixture.
Renewed in month 9 instead, the business is effective in month 9,
exactly six turns after its review and not a turn sooner. No desk
exists before its commitment is funded. Lift-out joins on the
same hiring lag and brings no book. Buy and a sale are proposals with
terms and valuation only (9.P1a).

At the monthly decision lock, an expired agreement, weak compliance
or the continuing effects of an operational incident suspend leading.
Restart requires the player's instruction, a current agreement, no
finding at the last close and no continuing incident (9.26.10).
A deposit run or a bank below the well-capitalized category also
stops new leads in every mode, including Manual. This precaution
follows the customer derivatives and securitization desks (9.26.33,
9.26.41). Servicing continues throughout.

### The worked credit

The example prints the month-15 legal limit of $3,937,864.56.
The opening capital figure comes from a separate reading of the
same invented bank. Reproduce it from `denovo/` with
`pnpm exec tsx -e "import { openDesk } from './packages/sim/bin/syndications'; console.log(openDesk().bank.capital?.totalCapital)"`.
The reported 2,625,243,043 cents × 15% rounds down to 393,786,456
cents. The house limit equals the legal limit. The bank retains half
that limit and charges 50 bp on the amount placed.

| Item | Cents | By hand |
|---|---|---|
| Asked | 1,575,145,831 | four legal limits and seven cents |
| Kept | 196,893,228 | floor of half the legal limit |
| Placed | 1,378,252,603 | asked less kept, in three parts of 459,417,535 / 459,417,534 / 459,417,534 |
| Agent fee | 6,891,263 | 50 bp of what was placed. Nothing on the piece kept |

```text
syndications.office    opex       8110 +1,600,000   8390 +900,000   1120 -2,500,000
syndications.funded    corporate  1120 +1,378,252,603   2377 -1,378,252,603
syndications.advanced  corporate  2377 +1,378,252,603   1120 -1,378,252,603
syndications.agentFee  corporate  1120 +6,891,263   7187 -6,891,263
```

Custody 2377 closes at zero. The piece kept is a loan of the bank:
balance $1,968,932.28, its share of the product's allowance
$27,644.14, risk weight 100%, 50.2% of the next month's legal limit.

**Legal limit.** At a hold of 1 a credit of ten legal limits,
$39,378,645.60, is led: $3,937,864.56 kept, exactly the limit,
$35,440,781.04 placed, fee $177,203.91. One cent more and the
agent's tenth is a cent over the limit: nothing is led, no fee is
earned, and the bank makes the old overline, $3,937,864.56 kept and
$35,440,781.05 sold at closing. Nothing above the limit is kept
either way, and what is placed never counts against it.

### Servicing, payoff and default

Since 29 December 2026 (STATUS item 155) the borrower pays the servicing
fee on top of the loan's rate, so what is collected and what is remitted
are higher by it than in the tables below, which are Stage 26's. In month 16
the example now prints $77,582.16 of interest and fee where it last printed
$74,743.86, and $380,469.15 remitted for $377,630.85. The fee, the principal, the losses
and the desk's income did not move. With real banks a part of a loan made
under the market's rate is worth less than its face. What is missing is paid
to that bank out of the arrangement fee (`syndications.passed`, Dr 7187,
Cr 1120), never beyond the fee on its part, and the bank does not lead the
loan where that is too little. The same rate on the piece the bank keeps
is then no pay for arranging the loan (ASC 310-20): it is put off
(`syndications.putOff`, Dr 7187, Cr 1480), joins the fees not yet earned on
that loan's product, and is earned into its interest as those loans are
repaid. Each loan by itself: what went to the banks x kept / placed, to the
nearest cent, and no more than the bank has left of that loan's fee once a
partner has its share. With $4M kept, $6M placed at 50 bp and $3,000 to the
banks, $2,000 is put off and $25,000 is income of the month. The invented panel of this example takes
every part at face.

Each month's journal is `collected` (Dr 1120, Cr 2377), `remitted`
(Dr 2377, Cr 1120) and `servicing` (Dr 2377, Cr 7160). What the
participants hold is floor(placed × piece kept ÷ kept at closing),
so the parts cannot drift from the bank's own loan.

| Month | Principal | Interest | Servicing fee | Remitted | Still held | 2377 |
|---|---|---|---|---|---|---|
| 16 | $305,227.10 | $74,777.11 | $2,839.57 | $377,164.64 | $13,477,298.93 | 0 |
| 17 | $302,283.10 | $73,110.63 | $2,776.28 | $372,617.45 | $13,175,015.83 | 0 |
| 18 | $299,355.77 | $71,460.26 | $2,713.61 | $368,102.42 | $12,875,660.06 | 0 |
| 19 | $296,445.03 | $69,825.90 | $2,651.55 | $363,619.38 | $12,579,215.03 | 0 |
| 20 | $293,552.35 | $68,207.47 | $2,590.09 | $359,169.73 | $12,285,662.68 | 0 |
| 21 | $290,677.10 | $66,604.85 | $2,529.23 | $354,752.72 | $11,994,985.58 | 0 |
| 22 payoff | $11,994,985.58 | $32,903.74 | $1,249.48 | $12,026,639.84 | 0 | 0 |

The servicing fee is a quarter point a year on the average held at
the open and the close. The payoff is an invented certainty (a
borrower asked for more collateral leaves). Nothing is collected for
the credit afterwards.

**Default.** The same credit with an invented borrower in certain
trouble resolves in 46 months: one write-down and 42 sales of
collateral. Of $13,782,526.03 placed, $305,227.10 was repaid,
$7,412,514.44 came from collateral and $6,064,784.49 was lost: every
cent once. The bank wrote $866,397.78 off its own piece, and
$866,397.78 × placed ÷ kept is $6,064,784.49 to the cent. It paid no
interest from the month it fell behind, so no servicing fee was
kept. 2377 was zero at all 46 closes.

**Workout.** An A/B note (07 §8.4; the shipped program forgives 25%
and expects 30% of that back, collected in months 6–24) is shared pro
rata as every other loss is. The stand-in lends on no property, so
this part of the example plays an invented county that also asks for
office loans: `cre_nonowner_office`, led in month 18 with
$15,476,963.16 asked, $1,934,620.39 kept and $13,542,342.77 placed.
Sixty days late in month 21, on a piece of $1,924,803.52, the player
orders the split.

| | Bank's piece | Participants' parts |
|---|---|---|
| Written off in month 21 | $481,200.88 | $3,368,406.17 |
| Still to be collected | $144,360.26 | $1,010,521.82, a claim and no loss |
| Lost for good | $336,840.62 | $2,357,884.35 |
| Collected, ages 6–23 | $7,597.90 a month | $53,185.30 a month |
| Collected, age 24 | $7,598.06 | $53,186.42 |

The participants' loss is $336,840.62 × placed ÷ kept, $2,357,884.34,
and one cent of rounding. No cash moves in the month of the split.
Each later collection is `collected` and `remitted` through 2377,
which is zero at every close, and what they are paid is always
floor(placed × what has come due of the bank's share ÷ kept). The
nineteen collections come to $1,010,521.82, the note closes, and
every cent of the $13,542,342.77 placed is accounted for once:
repaid, lost, collected or still held in the first note. A
credit stays on the desk's book until its note is collected, even
after its piece is gone (9.26.36).

### Buying under the rule

Adverse selection (07 §15) is the existing marketplace's: 12 parts
in 100 offered by a stranger are bad, 3 in 100 from a lead dealt
with five times. A cohort bought without looking carries
ln(1 + 0.12(e^1.5 − 1)) = 0.3491 on its default logit, 0.0993 from
the known lead. A standard look ($6,000) finds half and leaves
0.2007; a thorough one ($18,000) finds 85% and leaves 0.0675.
A signed $300,000.00 part after a standard look posts
`loans.diligence` Dr 8330 600,000, Cr 1120 600,000 once and is bought.

With the player's own rule at its widest (all of the legal limit,
any tier, no look, twice capital) and five parts on offer, legal
limit $3,913,832.97:

| Mode | Rule in force | Proposed | Unsigned | Signed: a tier-4 part with no look, and a tier-1 part after a thorough look |
|---|---|---|---|---|
| Manual | the player's own | all five, at most $3,913,832.97 each | nothing bought | inside its own rule. Both bought, $4,413,832.97, after an $18,000.00 look |
| Policy | 0.5 of the limit, tier 3, standard look, 0.5 of capital | four, at most $1,956,916.48; the tier-4 part not proposed | nothing bought | outside: `Grade`, and `Amount` at $1,956,916.49, one cent over. Both bought as signed, $2,456,916.49, after the same look |
| Delegated | 0.25, tier 2, standard look, 0.25 of capital | three, at most $978,458.24; tiers 3 and 4 not proposed | nothing bought | outside: `Grade`, and `Amount` at $978,458.25, one cent over. Both bought as signed, $1,478,458.25, after the same look |

The rule advises (4.10.1, 9.P1d). It orders nothing in any mode, and
no style, set-all, forecast, preview or earlier decision signs for
the player. It stops nothing either: an order the player signs
outside the rule in force is carried out as signed. The view
(`purchase.judged`) and the business log name the limit it lies
outside, and the change list counts such orders. A bank with a desk, in each mode and with the
desk effective, suspended or running off, buys exactly what a bank
that never had a desk buys, under the marketplace's own checks: the
part on offer that month, the bank's limit on one borrower and the
month's lending room.

The rule proposes nothing while the desk is suspended or running
off, and under a department head while the bank is not well
capitalized, held by an order or run on (9.26.19–20, 9.26.32). None
of those stops a signed order: a bank that is not well capitalized
can still buy by the player's own order, as it could before this
stage. The record of a month's buying keeps total capital as it was
reported, below nothing where it is: every limit on it is then
nothing, the rule proposes nothing of any part, and a signed order
meets the bank's own limit of nothing in the marketplace, as it does
with no desk (9.26.40). Where the player never set a rule the house's figures are the
rule in every mode. A desk takes the staffing area's mode, which the
Balanced style a bank opens in hands to a department head. After a
conversion the partner desk governs and starts with the player's own
rule of the desk it replaces. An order for a part not on offer is
passed over by the marketplace and is not said to be outside the
rule (9.26.39).

### Leaving, and the line's rows

A runoff signed in month 16 stops intake at once. The credit is
serviced for months 16–18 at $25,150 a month, paid off in month 19
($12,910,982.97 collected and remitted less the fee), notice and
termination are paid once in month 20 ($32,000 of pay and $9,000 of
platform), month 21 costs nothing and discharges the desk. No entry
follows.

The line's row holds fees and the desk's costs. The piece kept, its
interest, allowance and capital stay with the loan product, and FTP
is zero. Quarter of months 15–17: fees $74,528.48 (the agent fee and
two months' servicing), direct $75,300.00, allocated $76,402.97,
overhead $9,455.77 by revenue and nothing by risk weight, pretax
−$86,630.26 and −$77,174.49. Each of the four spans and both
allocations ties to the desk's closes and the ledger.

### Break-even study

`syndications.json` froze the study's figures and two bands before
any result: break-even at $30–120M placed a year and two to six
years to recover setup and ramp. Fully allocated, the bracket 9.P1
asks for, the study misses the annual band. At the house's hold 54
of 102 break-evens by revenue and 42 of 102 by risk weight are above
$120M a year; at the least hold, 60 of 108 and 54 of 114. That is
the result to read. The misses are kept, and nothing here was tuned.
Appendix B gives no syndication fee, team, volume or break-even
range. Spec 12 gives the $3B size recommendation and the fee line,
RI 5.l. Both bands are judgment figures under W8 (9.26.29).

**How the reading came about (9.26.28–29).** The run's saved
snapshots and scratch evidence of 21 December 2026, in UTC, show:
the config with both bands at 05:46, and no figure moved after it;
the study's semantics in the docstring of `syndication-economics.ts`
at 07:13; a first probe of the sweep at 07:15, with shared costs of
nothing and of $26,000 a month; the first run of the study in this
example at 07:19, tallying the two fully allocated bases only, with
the misses above; and the desk's own costs added to the example as a
third basis at 07:21, because the config's `source` sets the band on
about $300,000 of direct cost. On
that basis all 108 break-evens at the house's hold are within the
band, which is close to a restatement of its premise: $300,000 over
the fee range of 100 to 25 bp is $30–120M. This section first said
the reading was written down before the study was run. The snapshots
do not bear that out, and the review failed it.

`bin/syndications-study.ts` works every case credit by credit from
figures written out by hand and stops the example on any difference
from `src/businesses/syndication-economics.ts`. All 2,916 cases
agree (486 a hold and basis: three banks, three credits, three fees,
three paces, three seat counts, calm and strained). The worksheet is
the same model by the same author: it checks the arithmetic, not the
assumptions. One of them is that other banks find every part worth its
face, as they do of a loan at the day's market rate (STATUS items 9 and 155).

One credit by hand, the $1B bank ($120M capital, $18M legal limit,
$9M hold) and a $25M credit at 50 bp: $16M placed, fee $80,000.
Sixty equal steps hold 30 months' worth on average, so a quarter
point a year is $100,000 before loss and $99,316.53 after 0.4% a
year stops paying. One seat is $300,000 a year, $150 a credit a
month and $4,000 at 25 credits, and carries five new credits a year
(25 at once, five years each).

| Credits a year | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Year, own costs | −$300,000.00 | −$129,683.47 | $40,633.06 | $210,949.59 | $381,266.12 | $503,582.65 |

Of that credit's $179,316.53 a year, $99,316.53 is the servicing
fee. The old overline already earns that fee on what it sells, with
no desk, and at the legal limit it keeps $18M of this credit where
the desk at the house's hold keeps $9M. The study is the line's own
row (9.26.23), not what the desk adds to the bank.

Base case (50 bp, twelve credits offered, one seat, calm markets),
by bank and credit at the house's hold of 0.5. Shared costs are a
month's allocation as a funded installation's rows carried it:
$41,250.48 / $36,563.36 at the first bank by revenue / risk weight,
$68,669.87 / $57,714.20 at the second, $94,657.32 at the third.

| Bank, credit | Kept / placed | By revenue | By risk weight | Own costs |
|---|---|---|---|---|
| $1B, $10M | $9M / $1M | no break-even | none | none |
| $1B, $25M | $9M / $16M | 5 credits, $80M, none in 120 months | 5, $80M, none in 120 | 2, $32M, 20 months |
| $1B, $75M | panel: $66M over its $60M | | | |
| $3B, $10M and $25M | within the hold of $27M | | | |
| $3B, $75M | $27M / $48M | 3, $144M, 25 months | 2, $96M, 23 months | 1, $48M, 11 months |
| $10B, all three | within the hold of $90M | | | |

At the least hold of 0.1 five of the nine pairs are led. $10B and
$75M keeps $18M and places $57M: one credit and 8 months on its own
costs, three credits ($171M) and 28 months fully allocated.

| Hold, basis | Led | Break-even | Attainable | None | Sign changes | Paid back | Annual band: below / within / above | Months band: below / within / above |
|---|---|---|---|---|---|---|---|---|
| 0.5, revenue | 162 | 102 | 84 | 384 | 102 | 77 | 0 / 48 / 54 | 33 / 38 / 6 |
| 0.5, risk weight | 162 | 102 | 88 | 384 | 102 | 78 | 0 / 60 / 42 | 41 / 30 / 7 |
| 0.5, own costs | 162 | 108 | 105 | 378 | 108 | 101 | 0 / 108 / 0 | 78 / 22 / 1 |
| 0.1, revenue | 270 | 108 | 85 | 378 | 108 | 79 | 0 / 48 / 60 | 33 / 41 / 5 |
| 0.1, risk weight | 270 | 114 | 92 | 372 | 114 | 82 | 0 / 60 / 54 | 34 / 42 / 6 |
| 0.1, own costs | 270 | 198 | 162 | 288 | 198 | 152 | 18 / 180 / 0 | 102 / 45 / 5 |

Every case with a break-even changes sign once: no step undoes it.
Every path that pays back had the cash and capital the installation
showed, so funded equals paid back. Distance is credits a year short
of break-even, negative where the pace on offer is past it.

**Misses against the frozen bands, kept as measured.** Fully
allocated, 54 of 102 (revenue) and 42 of 102 (risk weight)
break-evens at the house's hold are above $120M: shared costs of
$41,000 to $95,000 a month stand on the desk's own $25,000, which is
what the band was set on. At the $1B bank the base case then earns
$8,576.89 a year by revenue ($64,822.33 by risk weight) at the most
one seat can carry and does not recover setup and ramp in 120
months. Fully allocated paybacks at the house's hold run from 7 to
118 months, and 33 of 77 (revenue) and 41 of 78 (risk weight) are
sooner than the frozen two years.

On the desk's own costs every break-even at the house's hold is
inside $30–120M, as the band's premise all but ensures, and 78 of
101 paybacks are sooner than two years (5 to 98 months): the band
allowed for a dearer setup than the $37,000 an installation spent
($10,000 of platform commitment and three months of the platform
before the producer joined), and one seat's five credits a year is
two to five times break-even. One loaded producer at $192,000 and a
platform at $108,000 a year is also a light floor beside 12 §4.6's
"MD + associates + analysts", and the likely cause of paybacks under
two years. No figure was changed. The misses are preserved for Stage
36 and Phase 12 (STATUS open item 9).

### Funded installations

Three invented banks with twelve cents of capital on the dollar of
$1B, $3B and $10B open the desk and are offered one credit a month
for a year, then service for a second year.

| Bank | Credit | Led | Agent fees | Servicing fees | Desk costs | Own costs, after two years | Allocated, revenue / risk weight |
|---|---|---|---|---|---|---|---|
| $1B | $25M | 12 of 12 | $958,417.77 | $556,673.99 | $631,500.00 | $846,591.76 | −$143,419.71 / −$30,928.90 |
| $3B | $75M | 12 of 12 | $2,834,756.09 | $1,639,172.56 | $631,500.00 | $3,805,428.65 | $2,157,351.81 / $2,420,287.88 |
| $10B | none above its hold | 0 | 0 | 0 | $600,000.00 | −$637,000.00 | −$2,908,775.63 |

Every led credit's terms, every fee and every month's cost equal the
frozen figures worked by hand, to the cent, and 2377 was zero at
every close. On each bank's own capital the study leads the same
first credit to the cent. Its fees for the twelve credits are
$962,862.72 and $2,854,071.60: the installations' are 0.5% and 0.7%
lower as the limit rose with capital month by month. Its servicing
fees are $593,933.21 and $1,760,508.69: the installations' are 6.3%
and 6.9% lower, since the loans repaid faster than sixty equal steps.
The study allows one seat five credits a year; a year of twelve is
inside the seat's 25 at once and is not a pace it can hold.

**What the bank's own lending offers.** Left unprompted for two
years, none of the three led a credit: the stand-in lends business
term loans about a median of $350,000. Credit sizes are drawn about
fixed medians whatever the bank's size (`credit/material.json`), so
the share of a product's credits the desk would lead falls with size:

| Bank | Hold 0.5: hotels / offices | Hold 0.1: hotels / offices |
|---|---|---|
| $1B | 11.9% / 4.7% | 77.7% / 53.9% |
| $3B | 0.5% / 0.2% | 29.4% / 13.5% |
| $10B | 0.002% / 0.001% | 2.0% / 0.7% |

Hotels are the largest of the eight led products. So at the house's
hold the desk would lead at most 0.53% of a product's credits at the
advised $3B and next to none at $10B, and at the least hold 29.4%
and 2.0%. The line as built favours small banks with frequent
overlines, the reverse of 12's advice of $3B and above; at that size
its volume rests on a low hold or on larger credits than the funnel
draws. The study's paces (6, 12 and 24 credits a year of $10–75M)
are therefore conditional offers, not what the funnel delivers, and
its "attainable" is conditional on them.

The three installations' nothing in two years is as much the fixture
as the engine: they hold $120M to $1.2B of capital mostly in cash and lend
as the stand-in does. At the stand-in's own size the desk does lead
unprompted: the example's bank of $26M of capital, left alone for 24
months after the worked credit, led one of its own in month 23
($3,800,589.12 asked, $1,888,418.06 kept, $1,912,171.06 placed, fee
$9,560.86; a probe on the example's `lead()`, not printed by the
example). No bank of $3B of lending has yet been played with a desk.
Not tuned here, and the advice is no profit target (12 §1): Stage 34
measures volumes, Stage 36 the strategies, Phase 12 the calibration
(STATUS open item 10).

### Stage 26 verification

Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm sim:run --syndications-example
pnpm exec vitest run packages/sim/test/syndications.test.ts packages/sim/test/syndication-desk.test.ts \
  packages/sim/test/syndication-purchases.test.ts packages/sim/test/syndication-lifecycle.test.ts \
  packages/sim/test/syndication-reconciliation.test.ts packages/sim/test/syndication-study.test.ts \
  packages/sim/test/syndication-example.test.ts packages/sim/test/syndication-conditions.test.ts \
  packages/sim/test/syndication-held.test.ts packages/sim/test/syndication-property.test.ts \
  packages/sim/test/syndication-capital.test.ts
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints
```

The eleven files hold 195 tests covering arithmetic and properties (26),
the desk through the month runner (20), the purchase rule and each
mode (26), routes and lifecycle (26), reconciliation and saves (13),
the study beside its worksheet (12), the example section by section
(12), the desk under a run on deposits, at its span, and in
projections through a wind-down's six earnings effects, a closing
month, a fan of 50 economies and the board's removal of the player
(10), a led piece in each of six standings through months that draw
nothing (23), a led office loan through an A/B note, a foreclosure
and a balloon (10), and reported capital near or below zero (17).

After round 1, 1,090 tests in 86 files passed in one batch, including
178 in ten syndication files. The ten Corporate browser cases passed,
as did lint on the 48 changed TypeScript files and typechecks for
config, sim, data-schema and web.

The round 2 batch adds only the 17 capital cases, bringing its
scope to 1,107 tests in 87 files. All 17 failed with the expected
`Invalid syndication close` on the round 1 code. Lint passed on all
49 changed TypeScript files. CPU contention interrupted the new
batch after 56 passes in two files. This gives no full batch result.

Save 109, rule 52, syndications schema 1, no migration; a save of an
earlier build is refused. Accounts 2377 and 7187 are the last two
leaves. Ordered at 24 / 120: 5d1e9fd025c5efcc / 1eaf2d0de9a80fc6, or
e43cf81c3f408aa1 / 16f33bb978fb6977 without the two accounts and
7452c2fef6fe42fe / db257385cb492268 without the swap accounts
besides. Compressed save 25,372,829 bytes.

**Inherited examples.** After round 1, all 36
exited zero. 32 match the base da1398c5 byte for byte: 28 of the 32
business examples and `--business-profit`, `--business-demand`,
`--entity-books` and `--business-authority`, each set beside its
output from a clean worktree of the base. `--abl-example`,
`--ndfi-example`, `--warehouse-example` and `--correspondent-example`
differ only by 24, 24, 24 and 16 rows of the two new accounts with
amount zero in their statements; nothing else is added and nothing
is removed.

**Default game.** Data 2026-06-30-ba8e91da0b, no desk. Quarter to
month 36 $83,967.34, month-45 release $418,219.50, cumulative NI
$9,100,942.66, assets $383,329,667.81 and CET1 $37,600,942.66.
Trailing NI $3,420,425.50, RAROC 20.94% against a 10.90% cost of
equity. The severe plan's gap peaks at $23,097,682.30 in month 141
and neither path records a failure. 256.41 ms a month on the cloud
machine with every invariant checked. It is the one supplied-data
game the stage played: twice, first with `--checkpoints` alone and
then with the flags above, both before the first corrective round.
The pinned fixture games in `save.test.ts` and `economy-game.test.ts`
passed after round 1. The full verification chain includes another
run of the default game.

**Limits to keep in mind.** The panel is invented and always funds;
real participants, sellers and their failure are Stage 27's. Separate
led credits to one borrower are not added together. A led credit
cannot be sold down. A forecast or a replay leads nothing and buys
only what is already signed; a led piece that pays is projected
repaid with its cohort, and one that is behind is held, with neither
its cure nor its loss projected: thirty days in trouble becomes
sixty, and collateral already awaiting sale is sold (9.26.34). The rule's
view of a signed order is recorded at the month's lock, and the
order goes to the marketplace either way. Proposals ignore available
cash, and the marketplace still pays for a look at a part it then
cuts to nothing for want of cash, as since Phase 4. A workout's note
is tested where the player orders it on one loan; `engine.playAlong`
is not tested on a led property loan, since the economy fixture
lends on no property. A desk's history keeps a whole close a month.
The funded installations are invented banks that hold their capital
mostly in cash, so their shared costs are a small bank's. STATUS
open items 9–23 say where each lands.

### Corrective round 1

The independent whole-stage review, 21 December 2026, failed the
first candidate. Each finding, what changed and how to see it:

| Finding | As first built | Now | Evidence |
|---|---|---|---|
| A late led piece in a month that draws nothing | The record stayed as it stood while its cohort's late balance rolled on: `bank.books-tie-to-ledger` failed in `engine.playAlong`, and the game left could not be saved | The piece is kept apart from its cohort and takes only what needs no draw (9.26.34) | `syndication-held.test.ts`, 23 tests: six standings through three driven months with and without failures, invariants on, reload and equal continuation; forecasts and packets; a paying piece within 0.1% of the game for 12 months and 0.5% for 24 |
| An A/B note on a led piece | The participants bore the whole write-down and the bank alone collected on the second note | Their share of what is still to be collected is a claim, collected through 2377 on the loan's schedule (9.26.6, 9.26.35–36) | `workout` in the example; `syndication-property.test.ts`, 10 tests, with foreclosure in kind and a balloon on a led office loan |
| The purchase rule | Under Policy and Delegated, and by hand where no rule was set, it refused the player's own signed order outside its bounds. Buying was closed in suspension and runoff in every mode, and under a department head in a run or while capital was thin | It advises only (9.26.18, against 4.10.1 and 9.P1d) | `purchases.modes[].outsideTheRule` in the example: $2,456,916.49 and $1,478,458.25 bought as signed where nothing was bought before; `syndication-purchases.test.ts`, the test that a signed order is treated exactly as by a bank with no desk |
| These records | Said the study's reading was written down before it was run, led with the basis that passes, and described the three points above as sound | Rewritten from the code and the saved snapshots (9.26.28–29) | The study section above; STATUS; the design log |

Smaller corrections in the same round. A build is shown effective at
exactly six turns where the board's consent is renewed in time
(`syndication-desk.test.ts`). Registration refuses levels of looking
not listed from the lightest to the hardest (9.26.37). A desk
converted to a partner keeps the player's own rule (9.26.20). The
study's servicing schedule is reckoned in whole numbers (9.26.38):
in 162 of 2,916 cases, all the $10B bank's $75M credit at the least
hold, a credit's servicing fee moved by one cent and the totals built
on it by 90 cents at most. No decision, band tally, crossing or
payback month changed, and a reviewer's recomputation of every case
in exact fractions, written from the config alone, differs in none.

What did not move in the round: save 109 and rule 52 (a desk's
credit gained its `notes` inside the stage's one raise), every
config figure, every pin and every inherited test. Of the example,
`timing`, `led`, `boundary`, `servicing`, `default`, `windDown`,
`profitability` and the study's bands, installations, funnels and
every tally are equal to the first candidate's output; `purchases`
changed, `workout` is new, and the example grew from 2,860,155 to
2,864,041 bytes.

### Corrective round 2

A bank can report negative total regulatory capital while retaining
positive tangible equity and remaining open (10 §§2, 4, 10). The
purchase record stored that signed figure. Its validator expected
a nonnegative amount, so the next month failed the tick invariant
with `Invalid syndication close`. With invariants disabled, the game
continued but a full save containing that close could never reload,
even after capital recovered. Forecast packets were affected while
they retained that close (up to 36 desk closes under the shipped
rules). A bank without a desk passed the same checks.

`invalidPurchases` now accepts total capital in safe integer cents of
either sign. At or below zero the legal and house limits must both
be zero. The existing limits on a single part and overall concentration
then allow no proposal. Signed orders still reach the marketplace,
which charges for diligence and buys nothing on a zero lending limit.
The desk keeps servicing its book. The correction changes no limit,
policy, config, pin, save version or rule version (9.26.40).

The 17 tests in `syndication-capital.test.ts` use invented banks.
An entry moves retained earnings to accumulated other comprehensive
income. The bank opts out of including these gains in regulatory
capital, so its own report reaches −$5,000,000, −$0.01, $0 or $0.01
without changing book equity. Each case compares signed orders with
a bank without a desk, checks fees and custody, saves and reloads,
compares forecasts from the game and a packet, and restores capital.
Other cases cover corrupt closes, new leads, a forecast crossing
zero and `engine.playAlong` with and without failures enabled.

The shipped rules suspend this fixture's effective desk when its
capital falls. They cover suspension and runoff. To exercise the
effective desk too, the test moves both `restrictedFrom` and
`prevailingRatesFrom` to `criticallyUndercapitalized` in a fixture
only. A separate lending test sets the reported figure directly
under shipped rules and saves only after the engine reports again.
These are controlled stress cases. Their frequency in ordinary
play is unknown.

### Stage 26 final verification

After the interruption the coordinator restored checkpoint 108 and verified its 56 changed paths.
The final reviewer checked all 57 paths including the [Codex runbook](../docs/spec/CODEX_PHASE_9.md).
The reviewer independently reproduced all 2,916 study cases, the journal, collections, default,
workout and eight profit rows. The example matched across three runs at 2,864,041 bytes,
SHA-256 `cb9250e834edac214ff82e2e122dfb52ec79d8714b982fb825405d0bf76d547a`.
The allocation misses and the held delinquent credit remain open in STATUS items 9, 10 and 23.

On Codex the capital suite passed 16/17, then 14/17 twice. Only the 20 s deadline failed.
Host CPU steal averaged 33.26% and 24.99% during the independent runs. The owner approved
an isolated verification branch. [First setup](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50865559680)
stopped before tests because the runner exposed no root cgroup limit files.
[The next job](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50865867083/job/156999639672)
reported available resources and checked the reviewed Git tree `fc534b210266101a8f58c03e0d1eb2cc161ecfcb`
from checkpoint 116 against parent `da1398c5` before running the unmodified commands.
Only reporting was added after that check. The hosted run used Linux x64, AMD EPYC 9V45,
four CPUs, 16,759,390,208 bytes of memory, Node 24.24.0, pnpm 12.26.0, frozen dependencies
and data `2026-06-30-ba8e91da0b`.

All 195 tests in eleven syndication files passed in a single run, including all 17 capital cases.
The ten Corporate cases passed in 45.8 s. Both workspaces ran all 36 inherited examples
with the same 32 identical outputs and 88 extra zero rows as after round 1. The full default
replay and both planning paths confirmed the figures above, including the peak gap at 141.

**W13.** Three alternating pairs of `pnpm sim:run --months 120 --budgets --strict` ran alone
on the same runner. B is the detached baseline and C the reviewed candidate. Every exit was zero.
Hashes were `16f33bb978fb6977` and `1eaf2d0de9a80fc6`, respectively. Each printed 25.4 MB.
The median of the three forecast medians rose from 78.54 to 80.26 ms (+2.19%).
Preview rose from 91.13 to 96.20 ms (+5.56%). Both changes were below 20%.

| Run | Mean month (ms) | Max quarter (ms) | Forecast (ms) | Preview (ms) |
|---|---:|---:|---:|---:|
| B1 | 152 | 413 | 79.96 | 94.77 |
| C1 | 157 | 428 | 83.15 | 96.20 |
| B2 | 152 | 309 | 78.54 | 90.42 |
| C2 | 151 | 389 | 80.26 | 90.90 |
| B3 | 151 | 284 | 75.65 | 91.13 |
| C3 | 147 | 282 | 76.68 | 96.91 |

All fifteen samples per measurement in milliseconds

```text
B1 forecast 94.59, 93.24, 84.13, 80.31, 81.80, 78.13, 79.96, 77.34, 75.13, 80.42, 114.77, 75.45, 75.43, 77.65, 75.14
B1 preview 94.77, 99.21, 114.00, 99.61, 102.94, 91.78, 87.65, 88.64, 138.06, 92.77, 88.50, 90.26, 87.61, 95.22, 125.25
C1 forecast 105.51, 98.43, 85.42, 83.15, 85.64, 80.39, 87.50, 84.79, 76.56, 77.77, 77.14, 75.05, 76.19, 76.44, 115.15
C1 preview 101.58, 112.55, 107.86, 104.25, 107.21, 96.20, 95.45, 93.32, 95.96, 93.81, 94.34, 97.42, 94.74, 97.93, 91.17
B2 forecast 96.77, 89.95, 81.79, 83.90, 80.58, 79.69, 78.62, 74.67, 78.54, 76.03, 74.50, 74.14, 73.46, 75.61, 73.75
B2 preview 93.85, 97.93, 97.65, 99.90, 99.06, 92.26, 90.42, 87.50, 90.04, 91.75, 87.00, 88.51, 86.82, 90.42, 87.18
C2 forecast 134.90, 96.86, 84.82, 80.65, 86.58, 83.31, 80.02, 76.62, 76.59, 84.68, 77.64, 74.14, 78.94, 80.26, 80.09
C2 preview 99.02, 99.12, 96.46, 98.44, 103.31, 93.00, 88.57, 89.42, 90.78, 90.94, 89.46, 89.08, 86.55, 90.90, 88.05
B3 forecast 90.72, 90.63, 82.62, 78.96, 86.63, 82.01, 78.50, 75.65, 72.80, 75.18, 74.58, 72.01, 71.60, 73.82, 73.69
B3 preview 101.90, 103.95, 100.16, 100.75, 103.60, 96.55, 88.80, 90.40, 88.40, 90.85, 87.26, 91.13, 103.49, 88.44, 89.57
C3 forecast 98.94, 90.63, 81.23, 80.15, 89.72, 83.08, 80.43, 76.68, 72.93, 73.71, 74.56, 73.48, 73.06, 74.98, 75.60
C3 preview 97.07, 117.31, 96.91, 98.54, 101.09, 89.66, 87.79, 87.61, 87.98, 91.63, 88.65, 87.42, 100.57, 102.30, 133.60
```

**Full chain.** `VITEST_MAX_WORKERS=2 pnpm verify` passed all 14 steps in 839.530 s.
Independent discovery and `node tools/partitions.ts --local` confirmed one pass per case
for 2,935 Vitest cases in 201 files and 88 Playwright cases. Batch A took 9.294 s.
Mean month 159 ms, slowest quarter 287 ms, forecast 91 ms, preview 107 ms.
The two ordered replay pins and all eight calibration layers passed. Prior to publication
the recovery evidence file `s26-verification.json` records the step times, all twelve diagnostic
rows and the hashes of each CLI comparison. Keep the following observations for acceptance.

- Industry diagnostics showed community margin 3.66% versus 3.81% and adjusted ROA
  1.27% versus 1.37%. The first simulated quarter met its tolerances.
- The failure panel flagged five earnings observations and one size row. Operations flagged
  four annual rows. The calibration gates passed without changing the bands.
- npm reported install scripts for pnpm. Vite warned about chunks above 1,200 kB.
  The production index bundle was 2,118.54 kB before compression. Stage 26 adds no screen.

## Loan market

`pnpm sim:run --loan-market-example` follows one loan bought from another invented bank, from the
tape to its discharge: the orders signed and what became of each, the trade on both books, then the
principal and cash of every month until nothing is owed. Cents, months from zero; every invariant
is checked and `ties` says that the bank's books agreed with the title every month.
`pnpm sim:run --loan-market-history 50` plays the same banks for fifty years (about half a minute)
and prints how many titles there are and their bytes in the save. `--industry` ends with the
market's titles, the last month's trades and what became of the bank's own orders in it.

### Stage 27 verification

Phase 9 Stage 27, 23 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm sim:run --loan-market-example
pnpm exec vitest run packages/sim/test/loan- packages/sim/test/matched- packages/sim/test/retained- \
  packages/sim/test/led- packages/sim/test/primary-loans packages/sim/test/sale- packages/sim/test/syndication
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints
```

**Independent reviews.** At `773438d5` a fresh reviewer passed each side with no finding of the
stage's own. The other banks: over 6,000 random months, 82 closures in the main games and 254 in the
edge cases, over 440 settlements after a refusal, 2,746 altered saves. The player's bank: 376 games and
15,964 months, 6,982 purchases and 52,595 sales filled, and about 3,750 variants of months in which the
bank led a credit. All used invented banks. Neither tried swaps on a loan being sold, or a credit led
during a run on deposits (the bank leads none then).

**Inherited examples.** All 37 ran beside a clean worktree of `c5c44b2d`, every exit zero. 31 match byte
for byte. `abl-example` (14 figures), `batch-a` (1,134), `ndfi-example` (14), `trust-example` (47),
`warehouse-corrections` (16) and `wealth-example` (19) differ. With `smallestCents` in
`industry/loan-market.json` set above any slice, so that no bank lists a loan, all six are byte for byte
Stage 26's again. In the trust, warehouse and wealth examples nothing moves by more than $10. In the ABL
example the bank's CET1 at the end is $12,398,986.33 against $13,047,659.33.

**W13.** Three alternating pairs of `--months 120 --budgets --strict` ran alone on a cloud machine
(Linux x64, Intel Xeon 2.10 GHz, four CPUs, Node 24.22.3). B is `c5c44b2d`, C this stage. Hashes
`1eaf2d0de9a80fc6` and `d4e85be4d48a7fac` in every run. The median of the three medians rose from 141.26
to 147.78 ms for the forecast (+4.6%) and fell from 176.55 to 170.89 ms for the preview (−3.2%). B2 and
C2 ended with exit 1, over the strict 150 ms by 0.87 and 1.86 ms; a stage is allowed 225 ms.

| Run | Mean month (ms) | Max quarter (ms) | Forecast (ms) | Preview (ms) | Save (MB) |
|---|---:|---:|---:|---:|---:|
| B1 | 239 | 456 | 135.12 | 164.23 | 25.4 |
| C1 | 778 | 1,104 | 147.78 | 178.94 | 26.5 |
| B2 | 241 | 448 | 150.87 | 176.55 | 25.4 |
| C2 | 826 | 1,204 | 151.86 | 170.89 | 26.5 |
| B3 | 248 | 428 | 141.26 | 185.32 | 25.4 |
| C3 | 803 | 1,058 | 144.88 | 164.28 | 26.5 |

The month takes 3.3 times as long, because some 4,250 banks now have a loan market to clear and every
title is serviced and checked. It is 54% of its budget.

All fifteen samples per measurement in milliseconds

```text
B1 forecast 150.71, 127.39, 124.18, 142.22, 147.33, 135.12, 139.90, 139.19, 137.85, 136.53, 124.82, 119.32, 124.21, 127.28, 119.41
B1 preview 172.25, 169.01, 162.10, 164.28, 169.12, 161.28, 164.84, 167.46, 162.73, 164.23, 160.50, 163.42, 159.78, 159.04, 167.63
C1 forecast 173.97, 182.54, 156.53, 145.92, 151.27, 151.28, 148.11, 147.40, 145.07, 150.66, 144.30, 147.78, 141.77, 142.00, 139.26
C1 preview 178.94, 182.85, 182.09, 168.31, 176.02, 164.23, 192.72, 170.31, 197.53, 167.43, 182.25, 177.29, 229.84, 211.73, 167.36
B2 forecast 170.89, 170.11, 167.48, 159.67, 200.14, 227.02, 139.64, 137.49, 163.73, 139.81, 136.83, 132.20, 132.98, 150.87, 142.41
B2 preview 184.10, 165.84, 174.77, 178.18, 191.23, 213.53, 176.19, 195.80, 201.47, 149.23, 171.45, 176.56, 149.92, 163.93, 176.55
C2 forecast 174.68, 160.41, 152.48, 152.37, 163.99, 150.65, 146.89, 151.86, 147.39, 152.02, 131.95, 137.86, 145.77, 146.05, 153.80
C2 preview 183.09, 187.13, 219.46, 185.22, 181.61, 176.28, 167.71, 163.73, 156.73, 171.57, 170.89, 169.33, 166.21, 167.23, 164.50
B3 forecast 181.12, 168.06, 150.28, 155.47, 161.26, 135.55, 128.70, 133.74, 130.44, 138.95, 143.42, 141.26, 136.10, 146.80, 138.65
B3 preview 172.67, 195.68, 185.32, 178.58, 195.33, 171.96, 167.12, 173.71, 188.39, 172.40, 189.60, 212.91, 231.61, 247.28, 170.45
C3 forecast 173.01, 166.72, 150.44, 156.99, 155.24, 153.04, 147.47, 143.52, 140.45, 143.67, 139.39, 143.48, 136.12, 144.06, 144.88
C3 preview 164.74, 168.39, 174.25, 175.95, 173.13, 166.85, 160.54, 150.34, 160.44, 151.85, 153.85, 166.16, 164.28, 137.17, 149.13
```

**Full chain, first run.** `VITEST_MAX_WORKERS=2 pnpm verify` passed 11 of 12 steps in 1,196 s and stopped.
Lint, types, 3,529 Vitest cases in 261 files, both backtests and all eight layers passed. The ten-year game
kept every invariant and budget (mean month 796 ms, forecast 159 ms and preview 188 ms over five runs, held to
225 and 450 ms at a stage, 26,517,167 bytes) but not the two ordered pins of `tools/verification/pins.ts`:

| | 24 months | 120 months |
|---|---|---|
| Pinned at Stage 26 | `5d1e9fd025c5efcc` | `1eaf2d0de9a80fc6` |
| Stage 27 | `e5b95f701d1799dd` | `d4e85be4d48a7fac` |
| Stage 27, no bank listing a loan | `ae444d67185f7a31` | `43ee9c086387acd4` |

With no bank listing a loan, every financial figure the game prints is Stage 26's to the cent; the hash still
differs, since the state holds the market's records and one ratio differs in its last digit. The owner
approved the two pins and a second run. The steps after the stop were run by themselves: `pnpm web:build` passed (index bundle
2,122.75 kB) and all 88 Playwright cases passed in 5.5 minutes. Diagnostics: two industry rows, six
failure-panel rows and four operations rows, no layer failing.

**Second run.** 14 of 14 steps passed in 1,393.7 s: 3,529 Vitest cases in 261 files, 88 Playwright cases, both
backtests, all eight layers and the ordered replay. Mean month 841 ms, slowest quarter 1,276 ms, forecast
191 ms and preview 196 ms over five runs. The forecast is slower here than in the three W13 pairs (145 to
152 ms) and within the stage's 225 ms. Batch A took 14.0 s and the outlook fan 11.1 s of 20. The exactly-once
count then refused five cases of `sale-delivery.test.ts` that shared two names; they are numbered now, and
nothing else in them changed.

### Stage 27 correction

23 December 2026, over `94f8b437`. From `denovo/` with Node 24:

```sh
pnpm exec vitest run packages/sim/test/correspondent.test.ts packages/sim/test/equipment.test.ts
node --test ../.claude/phase-9/recovery.test.mjs
```

Batch A's three cases are consecutive parts of one game. Run by itself with `-t`, a later part first
plays the months before it. The chain passed 14 of 14 on its first run: 3,532 unit and 88 browser cases
exactly once, the ten-year game's hash unchanged, Batch A 4.6, 6.8 and 5.6 s and the outlook fan 13.1 s of 20.

## Capital markets

`pnpm sim:run --capital-markets-example` (about 20 seconds) follows three desks through the real month
runner, on invented banks with every invariant checked: a municipal department of a bank, a municipal
company under a holding company (catalog 33), and an investment bank under a financial holding company
(catalog 32). For each it prints a deal signed by hand figures, two years of months, the last twelve
months in the management accounts, what the business might fetch, three ordinary years beside a recession
the game draws itself, a loss, and the exit; for the department and the investment bank also the
break-even study. Amounts are cents, rates annual decimals, months counted from zero. Nothing reads the
shipped data, and clients are numbers, never names.

| | Department of the bank | Company of the holding company | Investment bank |
|---|---|---|---|
| Deals in | General obligations; revenue bonds while well capitalized | The same | Corporate bonds and shares; placements; advice on sales of companies |
| Permission | Municipal registration, 3 months, $25,000 | The same (9.28.4) | Financial holding company, license, FINRA membership (6 months, $5,000), the board's vote |
| Turns to open, after its reviews | 6, or 3 with a partner | The same | The same |
| Holds its risk to | A quarter of the bank's capital in one issue, half in all | The same shares of its own equity | The same, and net capital of $250,000 after haircuts |
| Money from and to the bank | Is the bank's | An advance against collateral; pays out earnings | None while it works (9.28.18) |

The advised sizes of $5B and $10B lock nothing.

### Capital markets worked examples

**A department's issue.** A municipal issuer's $3,000,000 of ten-year general obligations at a spread of 60 bp is
signed at the lock with a coupon of 3.97%. At 11a the desk pays $3,000,000, earns $18,000 once, spends
$9,000 to close, sells $2,470,000 at par and keeps $530,000, worth $535,137.61 at a bid because yields have
fallen since: a gain of $5,137.61.

**A company's issue.** $1,500,000 at 60 bp: $9,000 earned, $8,250 spent, $1,480,000 sold and $20,000 kept
at $20,070.47, all on the subsidiary's books and out of its cash.

**One client of each kind at the investment bank.**

| Mandate | Fee | To close | What happened |
|---|---:|---:|---|
| $6,000,000 of bonds at 1% | $60,000 | $76,200 | $5,094,000 sold for $5,035,382.94, the rest kept |
| $6,000,000 of shares at 6% | $360,000 | $150,000 | $5,059,000 sold for $4,813,843.29, the rest kept |
| $30,000,000 placed at 1.5% | $0 | $30,000 | Investors offered under half, so nothing was placed |
| A company of $25,000,000 at 2.6% | none yet | $25,000 | In hand until month 44: $650,000 if it closes, nothing if not |

**A loss.** Yields two points up and spreads doubled, on what is left of an issue: the department's
$635,000 at $633,412.50 becomes $178,850.55 from a sale and $375,149.94 still held, a loss of $79,412.01
beside a coupon of $1,803.29. The investment bank's bonds and shares lose $139,252.16.

**The cycle.** The same bank for three years as its economy goes, and with an expansion that ends at once:

| | Clients, ordinary | Clients, recession | Fees, ordinary | Fees, recession | Quarters without work |
|---|---:|---:|---:|---:|---:|
| Department | 184 | 153 | $1,209,391.00 | $1,095,348.76 | 0 and 0 |
| Company | 186 | 99 | $80,987.04 | $75,061.70 | 7 and 8 |
| Investment bank | 21 | 12 | $6,473,172.54 | $600,545.27 | 5 and 8 |

All three lose money in both: these banks are far under the advised sizes, and the team is paid either way
($280,500 a quarter at a municipal desk and $396,000 at the investment bank).

**The exit.** Intake stops, what is held is sold, sales of companies in hand are seen out, and severance
of three months is paid once. A vote then sends home what is left: $5,182,419.36 from the company and
$29,182,459.65 from the investment bank, with nothing left behind.

### Capital markets break-even study

The study's points and its two bands for each line were frozen in `capital-markets.json` and `investment-bank.json` before any result. `src/businesses/capital-markets-economics.ts` follows a mandate through the desk's own month in a market that stands still and in which no issuer fails: failures would cost the base cases about $1,100 and $6,500 a year, and change none of their counts. `bin/capital-markets-study.ts` works every case again from figures typed by hand and stops on a difference of more than a dollar in an amount or of any in a count: all 2,916 cases of the tests agree (486 for each line, on the desk's own costs and with $15,000 and $40,000 a month of shared costs), and so does every case the example prints. A desk opened in the month runner earns the same flows to the cent on a municipal issue, and to two cents on bonds, shares and a placement worked separately.

**Read the results with shared costs in them.** The municipal desk studied is the bank's department; the municipal company has no study of its own. The management accounts charge a department a share of the bank's common costs, by revenue or by risk weight.

The accounts charge the investment bank and the municipal company none of those costs. Only rows of the bank's own books share them (`allocate` in `businesses/profit.ts`). `allocate` makes one exception for a subsidiary of the holding company: the people and work of catalog 27's broker-dealer are weighed too, and its line's row at the bank carries the charge (9.17.9). To charge these two nothing is this stage's own choice (9.28.39), and Stage 34 reads all subsidiaries together.

So the investment bank's own costs are not its fully allocated ones. Its other two columns are **what it would carry, and not what the accounts charge**: its people and work weighed in the bank's pools as those of catalog 27 are.

*Since Stage 34* it is what the accounts charge both companies (9.34.49). The figures below did not move.

Each line's shares are the ones its own desk in the example was given, or would have carried, a month over its last twelve, beside an invented bank that ends with $61M of deposits (municipal) or $97M (investment bank). The same sums are used at every bank size below; what a bank of $1B to $30B would share out is not known. The study is before tax.

| 486 cases a line | Municipal department, own costs | Shared by revenue | Shared by risk weight | Investment bank, own costs | Would carry, by revenue | Would carry, by risk weight |
|---|---:|---:|---:|---:|---:|---:|
| Shared costs a month | none | $70,647.76 | $68,710.44 | none | $109,077.66 | $103,354.82 |
| Fixed cost a year, one banker | $1,410,000 | $2,257,773 | $2,234,525 | $2,400,000 | $3,708,932 | $3,640,258 |
| Base case: mandates needed a year / the fewer of those one team can close and those that come | 39 / 36 | 62 / 36 | 61 / 36 | 9 / 9 | 14 / 9 | 13 / 9 |
| Base case, a year | $79,641 short | $927,414 short | $904,167 short | $163,141 earned | $1,145,791 short | $1,077,117 short |
| Base case paid back within ten years | no | no | no | no | no | no |
| Cases that break even within what the team could close | 246 | 189 | 192 | 486 | 486 | 486 |
| Of those, inside the band / above it | 132 / 114 | 51 / 138 | 54 / 138 | 288 / 198 | 153 / 333 | 153 / 333 |
| Cases in which enough clients also come, and the limits on capital let the desk take them | 88 | 56 | 56 | 123 | 81 | 81 |
| Cases paid back within ten years | 77 | 56 | 56 | 108 | 72 | 72 |
| Of those, sooner than 24 months / in 24–84 / later | 60 / 16 / 1 | 41 / 11 / 4 | 43 / 9 / 4 | 54 / 54 / 0 | 15 / 48 / 9 | 18 / 48 / 6 |
| Of those, cases there is the money for | 34 | 24 | 24 | 36 | 24 | 24 |
| Paid back, and with the money for it, at $1B or $3B | 13, 0 | 4, 0 | 4, 0 | 36, 0 | 24, 0 | 24, 0 |
| At the advised $5B or $10B | 32, 5 | 26, 0 | 26, 0 | 36, 0 | 24, 0 | 24, 0 |
| At $15B or $30B | 32, 29 | 26, 24 | 26, 24 | 36, 36 | 24, 24 | 24, 24 |
| Adverse cases paid back, of 243 | 0 | 0 | 0 | 0 | 0 | 0 |

**With shared costs neither base case breaks even.** On its own costs the investment bank's does, at the nine mandates its market brings, and the municipal desk's does not.

- **The base cases.** The municipal one is issues of $10M at 70 bp with 15% unsold, at a bank of $5B with one banker. An issue leaves $36,954, and one team closes 36 a year. The investment bank's is nine mandates of the flow's mix with 10% unsold, at a bank of $10B with one banker. A mandate leaves $284,793. Nine are $4.50M of fees; 14 and 13 would be $7.00M and $6.50M, inside the band, but only nine come.
- **The bands** are $200M to $600M of issues and $3M to $8M of fees a year to break even, and 24 to 84 months to be paid back.
- **The team** is the case's own one, two or three bankers. What it could close is counted whether or not so many clients come or the capital may carry their issues.

Every miss on a line's own costs has one of these reasons. Shared costs add to them, and are the whole reason why the investment bank's base case falls short of a break-even:
- **A thin margin, in the municipal base case.** At their closing 36 issues leave $1,431,000, over the desk's own fixed cost. The 15% left unsold then costs $2,796 an issue more to finance, watch and clear than its coupons pay, $100,641 a year, and turns that into the $79,641 short. The coupons are exempt from federal income tax, which the study leaves out: to a bank that pays tax that is worth about $97,000 a year before tax, and would put the case at about $18,000 a year to the good on the desk's own costs. That is far from covering the shared costs too.
- **Issue size.** Closing an issue costs $7,500 whatever its size: $3M issues never pay ($4,550 left at 70 bp). Issues of $30M that are paid back take 6 to 107 months, most of them under two years.
- **Second and third bankers.** One costs $1,122,000 a year at a municipal desk and $1,584,000 at the investment bank, with the associates and analysts who come too, and hears of one more client a month, or of six tenths as many mandates again at the investment bank: the break-even passes the band's top while the volume does not follow. Hiring as work grows undoes the first profit: at $10M and 90 bp the year turns at 27, 37 and 48 issues.
- **A ramp too long to repay.** The investment bank's base case earns $163,141 a year, against a ramp of over $2M.
- **Payback sooner than 24 months** is a steady desk's: where it covers its fixed cost by a wide margin the setup and the ramp are small beside the year. Where the margin is thin it is never paid back. Little lies between.
- **Adverse.** A fifth of the municipal clients come, at a quarter more a deal, and about a sixth of the investment bank's mandates, where bonds and placements pay a quarter more, shares a tenth and advice nothing. Fewer placements find investors and fewer sales close.

The advised sizes lock nothing: the same desk breaks even at the same volume at $1B or $3B as at $15B or $30B. What a smaller bank lacks is room. At $1B the house limit, half its capital, leaves a desk of $30M issues 20, 16 or 11 a year as 5%, 15% or 35% of each stays unsold. Just under $1B a $30M issue passes a quarter of its capital and cannot be signed.
Fewer can be funded than are paid back. The study gives a municipal desk cash of 2% of the bank's assets for its ramp, its purchases and what it holds, and on its own costs the other 43 cases want more. The investment bank's $60M issues want $240M in the subsidiary, four times the largest, and it is given 2% of assets: $200M at the advised $10B.
One kind alone at the investment bank, on its own costs: 35 bond issues, 5 share issues, 12 placements or 6 sales a year cover one team; its clients ask for about 3, 1.2, 2.4 and 2.4, and one team can see to seven sales a year.

### Stage 28 verification

Phase 9 Stage 28, 24 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm sim:run --capital-markets-example
pnpm exec vitest run packages/config/test/capital-markets packages/config/test/investment-bank \
  packages/sim/test/capital-markets packages/sim/test/investment-bank packages/sim/test/fhc-standing \
  packages/sim/test/desk-orders
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints
```

| Check | Result |
|---|---|
| Two pinned games of invented banks, each at 24 and 120 months | Four new hashes; without the five empty accounts 1350, 4227, 4228, 7188 and 7189 the four earlier ones return, and every older one (`beforeUnderwriting`) |
| 38 inherited examples beside `5baa4604` | All exit 0. 33 match byte for byte; `abl`, `brokerage`, `correspondent`, `ndfi` and `warehouse` gain only rows of the new accounts and lines, all zero |
| Hand figures outside the engine | Unit A's reviews 158 and 104 comparisons, unit B's review about 1,200, unit C's builder 21, no difference |
| Five lines in one group (`bin/capital-markets-group.ts`) | Seven random games, 518 bank-months, no fault; each client, fee, cost and holding counted once. They reached no month in which one subsidiary signed while another owed part of its bill: see the next row |
| Correction round 2 | Two faults mended. A desk converted after its clearing agreement was renewed now gives the partner's application the renewed date (`capital-markets-authority.test.ts`, `investment-bank-authority.test.ts`). The test of the group's capital after a subsidiary's closing weighed another subsidiary's shares at 100%, and stopped the game where another one, or the swaps office, owed part of its month's bill or the bank kept a trust's servicing rights (three tests in `capital-markets-together.test.ts`) |
| Independent reviews | Unit A: failed, corrected in one round, passed. Unit B: passed. Unit C: passed, with eight findings that block nothing, closed or recorded. The whole stage, two reviewers: the engine passed with six findings that block nothing; the records failed for want of the study's fully allocated result. Correction round 2 of 2 gave it and closed or recorded the rest. Two fresh reviewers then read the whole stage again: the engine passed with four findings that block nothing, and the records failed, for calling the investment bank's own costs its full ones on the strength of 9.17.9, which in fact charges the broker-dealer of catalog 27 its share of the bank's. Correction round 3, by the owner's word of 24 December 2026, is in the next row. After it the records passed, and the engine passed but for one check of a saved merchant renewal, made too lax in that round. The owner approved its repair with two tests and a recheck of the changes alone. A fresh reviewer passed the whole stage on 24 December 2026, over 1,008 further bank-months on the repaired lines |
| Correction round 3 | The study shows both lines on all three bases, and 9.28.39 records who is charged. `capital-markets-study.test.ts` holds the counts of the new columns, and holds what the investment bank would carry to a sum of its own. `capital-markets-edges.test.ts` holds five single lines of the engine that no test held. The table's counts and base cases came out the same by a further worksheet that shares no code with the engine or with the example's. Inherited faults, on the owner's word: a save after two orders in one month and a renewal lost in a conversion, on customer swaps and syndications; an entity order while the swaps office owes or a trust's rights are kept; and an office unpaid for years. By the coordinator's order to look for the same faults elsewhere: a renewal lost in a trust desk's conversion, and two orders in one month on merchant services. Each was reproduced on `5baa4604` first; `desk-orders.test.ts` (36 cases) and `capital-markets-together.test.ts` hold the repairs. 831 bank-months of random play on those lines had no fault; the engine before the round stopped on all three seeds tried |
| W13, three alternating pairs | Passed. The median of the three medians fell from 186.77 to 169.83 ms for the forecast (−9.1%) and rose from 203.13 to 218.23 ms for the preview (+7.4%). [Every run](#stage-28-w13) |
| `pnpm verify` | One run, 24 December 2026, two Vitest workers: 14 of 14 steps in 1,770 s. 3,776 Vitest cases in 278 files and 88 Playwright cases, each once, none skipped. Both backtests and all eight layers passed. Mean month 841 ms, slowest quarter 1,274 ms, forecast 157 ms and preview 241 ms over five runs (held to 225 and 450 at a stage), save 26,517,322 bytes. Both ordered hashes held on this code. The three Batch A cases took 4.9, 5.9 and 6.7 s and the outlook fan 11.9 s; the slowest case, `economy-game`’s ten years under each setting, 12.7 s. Diagnostics are Stage 27’s: two industry rows, the failure and operations marks and the build’s chunk-size warning (index bundle 2,144.92 kB) |
| Default game over ten years, no desk open | `c289618f4252b11b` at 24 months, `4ca22b92c2ac768f` at 120. Without the five empty accounts, `e5b95f701d1799dd` / `d4e85be4d48a7fac`, Stage 27's. Net income $9,215,924.10, assets $383,685,392.32, CET1 $37,715,924.10, the quarter to month 36 $83,920.47 and the release in month 45 $417,758.22, each as in Stage 27 |
| Checks on GitHub | They run on the pushed commit, so the result is in the DONE record on `phase-9-checkpoints` and in STATUS with the next stage |

#### Stage 28 W13

Alone on a cloud machine (Linux x64, Intel Xeon 2.30 GHz, four CPUs, Node 24.24.0), 24 December 2026, turn about.
B is `5baa4604`, C this stage. Hash `d4e85be4d48a7fac` in every B run and `4ca22b92c2ac768f` in every C run. B2, B3 and all
three C runs ended with exit 1, over the strict 150 ms forecast. The machine ran unevenly: the unchanged B went from 132.64 ms in its
first run to 186.85 in its last. A stage is held to 20% beside the commit before, and to 225 ms.

| Run | Mean month (ms) | Max quarter (ms) | Forecast (ms) | Preview (ms) | Save (MB) |
|---|---:|---:|---:|---:|---:|
| B1 | 786 | 1,296 | 132.64 | 155.06 | 26.5 |
| C1 | 897 | 1,315 | 152.97 | 163.79 | 26.5 |
| B2 | 923 | 1,334 | 186.77 | 240.98 | 26.5 |
| C2 | 997 | 1,545 | 191.85 | 231.94 | 26.5 |
| B3 | 971 | 1,384 | 186.85 | 203.13 | 26.5 |
| C3 | 955 | 1,241 | 169.83 | 218.23 | 26.5 |

All fifteen samples per measurement in milliseconds

```text
B1 forecast 162.75, 143.34, 138.49, 137.56, 140.41, 130.85, 132.64, 136.43, 129.59, 137.74, 128.82, 123.76, 122.70, 118.30, 125.02
B1 preview 159.50, 155.06, 159.11, 168.69, 162.33, 163.21, 147.15, 150.17, 160.42, 143.85, 159.25, 154.88, 153.28, 151.01, 146.98
C1 forecast 169.89, 167.32, 152.97, 159.42, 145.11, 134.83, 162.19, 166.50, 136.64, 157.38, 168.32, 137.65, 141.50, 142.12, 139.24
C1 preview 182.63, 178.48, 187.57, 169.73, 175.31, 163.79, 167.30, 199.02, 159.97, 145.54, 151.53, 157.51, 150.08, 158.40, 153.50
B2 forecast 207.00, 197.73, 204.98, 210.78, 209.23, 201.55, 202.06, 163.35, 151.23, 174.82, 180.24, 186.77, 142.52, 143.30, 173.17
B2 preview 252.67, 226.99, 257.83, 261.34, 253.58, 233.99, 236.02, 238.17, 222.81, 220.31, 240.94, 253.74, 240.98, 253.72, 269.69
C2 forecast 222.46, 194.04, 219.53, 219.92, 227.74, 194.23, 179.31, 165.45, 191.85, 174.33, 161.62, 164.05, 172.77, 186.58, 199.42
C2 preview 247.29, 232.97, 243.83, 239.71, 234.75, 237.94, 169.02, 219.30, 225.16, 232.09, 231.94, 226.83, 223.71, 227.18, 224.81
B3 forecast 198.08, 195.74, 187.73, 172.12, 164.02, 178.13, 177.10, 210.35, 200.24, 189.99, 184.24, 181.84, 180.13, 186.85, 190.04
B3 preview 223.63, 242.01, 205.27, 199.58, 227.41, 223.27, 184.17, 215.82, 203.13, 227.82, 185.92, 186.76, 180.98, 185.33, 178.86
C3 forecast 218.46, 200.79, 214.28, 206.83, 207.64, 207.24, 181.38, 169.83, 159.79, 158.28, 158.47, 158.09, 156.37, 155.45, 155.60
C3 preview 195.99, 197.66, 223.59, 204.09, 202.28, 224.66, 218.23, 222.69, 233.31, 223.52, 220.12, 219.20, 179.69, 171.98, 178.29
```

`--checkpoints` prints the default game's hash with and without the five accounts. Without them it is
Stage 27's: `e5b95f701d1799dd` at 24 months and `d4e85be4d48a7fac` at 120.

## Underwriting

`pnpm sim:run --insurer-example` (about 25 seconds) follows an insurer of a financial holding company
(catalog 31) through the real month runner, on invented banks and invented counties with every invariant
checked. It forms, licenses and funds the company, takes it under its required capital and back, and closes
it; writes three years of policies and pays the last claim; buys cover against storms and puts the float in
bonds; plays one shore with cover and without; and ends with the break-even study on its own costs and
with the bank's shared by either method. Amounts are cents, rates annual decimals, months counted from
zero. Nothing reads the shipped data, and reinsurers are numbers, never names.

| | |
|---|---|
| Owner | A subsidiary of a financial holding company, and no other entity |
| Covers | Property and casualty in the bank's home state. Life and health are explained as unavailable |
| Permission | The board's vote, notice, a plan review while the bank is new, and a state license: 6 months, $25,000 |
| Turns to open, after its reviews | 6 to build or to hire a rival's team, 3 with a partner. A purchase is a proposal only |
| Capital a state asks | Half the root of the squares of asset, credit, reserve, premium and storm risk, and never under $5,000,000 |
| Under it | Nobody new until capital comes and the player restarts it. The levels above it warn and lock nothing |
| Under 70% of the authorized control level, which is that half | Its state takes it over for good: claims are paid out and no money comes home |
| In the group's capital | The required minimum is deducted, half from Tier 1 and half from Tier 2, on a line of its own |
| Short of cash | Claims are paid first, then income tax, then its people. What it cannot pay waits, without interest, and nobody new is covered until it is paid |
| Money from and to the bank | A secured advance inside the limits on affiliates. Premiums and reserves are no deposits and no liquidity |

**The least group that can form one.** The first payment is the minimum surplus and the setup, in one sum,
and the board turns down a payment over a tenth of the holding company's equity. On the example's terms
that is $5.5M and $55.0M of equity to build, $5.4M and $54.0M to hire a team, and $5.1M and $51.0M with a
partner; more while the board's confidence is under 65. It is the board's own rule and no condition of the
license (9.29.7). To carry the study's base case out of spare cash and capital takes a group of about $0.5
billion with 12% of capital. 12 §3 advises "very large".

### Underwriting worked examples

**The company.** Filed in month 14, licensed in 20, in force in 27, formed in 28 with $8,000,000 and set up in
29 for $500,000. It then has $7,500,000 against a required $5,000,000. The group's own capital gives up those
$5,000,000: $300,972.12 is all its Tier 2 has, and $4,699,027.88 comes from Tier 1. With nobody covered its
people and systems cost $128,600 a month, and $147,300 once its first team is there. In month 47 it stands at
$4,904,700, which is $95,300 short, and stops. The parent pays in $3,095,300 in month 48, the player restarts it in 49 and
ends it in 50. Severance and the last vendor's bill are paid once, and $7,290,200 goes home by a vote, with nothing left behind.

**One policy**, by hand: $2,000 for a year. Claims take 58% of the 45% that is property and 74% of the 55%
that is casualty, $1,336; commission of 14% takes $280 and premium tax of 2% takes $40. That leaves $344 before storms,
cover and interest, and $363 a year with them in the study's base case.

**Three years of policies** on an invented market of two counties, with outside agents and an agency of the group. No
storm, cover or bond is in them.

| | First year | Second | Third |
|---|---:|---:|---:|
| Written | $10,094,721.80 | $10,094,676.08 | $2,110,359.09 |
| Earned | $8,551,649.59 | $9,981,682.47 | $6,288,472.88 |
| Claims as first estimated | $3,841,668.76 | $6,918,249.65 | $3,718,850.36 |
| Corrections of earlier estimates | $119,434.28 | $194,652.84 | $122,666.41 |
| Claims paid | $2,513,859.03 | $4,619,354.53 | $5,198,613.73 |
| Losses / expenses / both, of premium earned | 46.3% / 39.4% / 85.7% | 71.3% / 33.7% / 105.0% | 61.1% / 33.3% / 94.4% |
| Commission between the two companies, eliminated | $28,806.26 | $63,280.68 | $16,378.29 |

Its one team is full from the first year. In month 71 an incident at the bank stops new policies, and nobody
restarts the company. It ends in month 80 and pays $4,050,643.41 of claims from then to month 118.

**One storm under cover.** It comes to $3,000,000, is first put at $3,300,000, and the company keeps $2,000,000 of
it. The claim stays whole; what the reinsurer bears stands beside it.

| Months after | Claims paid | Still reserved | Reinsurer bears | Reinsurer pays | Reinsurer owes |
|---|---:|---:|---:|---:|---:|
| 0 | $1,050,000 | $2,055,000 | $1,105,000 | none | $1,105,000 |
| 1 | $555,000 | $1,459,500 | $40,500 less | none | $1,064,500 |
| 3 | $200,000 | $658,000 | $6,000 less | $160,000 | $858,000 |
| 6 | $40,000 | $200,000 | $6,000 less | $200,000 | $240,000 |
| 12 | none | none | none | $40,000 | none |

**Bonds and cover.** For $500,000 kept and $5,000,000 borne, three reinsurers ask $75,000, $100,000 and $125,000
a year, the dearer the sounder. Over the two years that follow the bonds pay $99,264.79 and $228,492.68.
At the end $5,730,000 of them are worth $5,762,051.16, and the group's capital leaves the gain out, $23,397.35 after tax, as the bank's own marks are left out.

**One shore, with cover and without.** The same group for three years where a hurricane strikes each county once in five years
and takes a twentieth of its buildings at the least.

| | No cover | With cover, $1,000,000 kept and $8,000,000 borne |
|---|---:|---:|
| Month 38: the storm costs / the reinsurer bears | $2,458,322.36 / none | $3,835,868.84 / $3,167,541.86 |
| Month 49: the storm costs / the reinsurer bears | $5,753,889.62 / none | $9,947,932.47 / $7,333,858.05 |
| Surplus after the second | $4,315,604.69, under its minimum | $6,820,781.01 |
| Afterwards | Taken over in month 53, at $3,071,149.40 where the floor is $3,219,620.35 | Suspended in month 54, not taken over |
| Paid for cover / collected in all | none | $5,569,614.71 / $10,835,868.84 |
| Surplus at the end | $1,288,938.67 | $1,092,511.51 |
| The bank's common equity | $23,060,044.65 | $23,060,044.65 |

Cover does not save this company. It writes near $1M of premium a year, far under what pays for its people, and on
such a shore cover costs over $2M a year. The storms cost more on its side because its capital lets it cover more.
What cover does is carry it through the second storm above its minimum, and keep its state away.

*Since Stage 33* the nation's storms are drawn once for everybody, and the same two are centered in the third county, over the border. Without cover they cost
$634,748.42 and $1,744,904.44, and the company is not taken over: it ends with $7,089,220.66. With cover they cost $982,384.48 and $2,315,520.61, of which the reinsurer bears $67,327.54 and $939,822.18 at the close of each month.

**The way out.** After 20 months a company's last twelve point to a price of $5,737,568.08 ($4,016,297.65 in a bad market), beside a
surplus of $9,098,445.39 that is its own. It is offered, nobody buys and nothing is paid. The end is signed in month 52,
the last claim is paid by 99, and $5,129,132.08 goes home.

### Underwriting break-even study

The study's points and its two bands, $8 to $25 million of premium a year to break even and 24 to 84 months to be earned back,
were frozen in `insurer.json` before it was run. Two things were known when they were written: the shipped hazard figures of the states,
which chose the three storm points, and a rough sum in the builder's head that put the base case near $12 million. The bands are meant to
come from like companies and not from that sum, but the reader should know of it (9.29.49).

`src/businesses/insurer-economics.ts` follows a policy through the engine's own month to its last claim, then the year at every fifty
policies and the path from the setup. `bin/insurer-study.ts` works each case again by hand, and stops the example on a difference of more than a dollar in an
amount or of any in a count: 486 cases on three bases, 1,458, agree. The cases are groups of $1, $3 and $10 billion, three prices, half, the
usual and twice the customers, three climates of storms, one to three teams, and an ordinary and an adverse market. It follows Build.

**What the accounts charge.** The management accounts charge an insurer none of the bank's common costs, by either method (`allocate` in
`businesses/profit.ts`; 9.29.47, after 9.28.39). So its own costs are what it is charged. The other two columns are **what it would carry, and not
what the accounts charge**: its people and work weighed in the bank's pools as those of catalog 27's broker-dealer are (9.17.9). The study is before tax but for the return on capital.
*Since Stage 34* the accounts charge an insurer that share (9.34.49), and the two columns are what it is charged. The figures below did not move.

The two sums a month are the average of twelve months of a company at work beside the example's small invented bank, and are used at every size: two
teams, run by hand at standard rates, no storm, the first twelve closes in a row with nine tenths of what its teams can look after in force and the company open in all of them.
**The first figures for these two bases were wrong.** They were taken from the covered company of the shore example, which had been suspended and had no premium in most of
those months. The stage's review found it, the rule above was fixed in words before it was run, and every figure of the two columns was replaced. The own-cost column did not change.

The base case has two teams, standard rates, the usual customers and storms, and cover over a tenth of property premium up to the storm of a hundred years.

| 486 cases | Own costs, as charged | Would carry, by revenue | Would carry, by risk weight |
|---|---:|---:|---:|
| Shared costs a month | none | $172,130.27 | $130,596.44 |
| Fixed cost a year, two teams | $1,992,000 | $4,057,563.24 | $3,559,157.28 |
| Base case breaks even at, policies / premium | 5,500 / $11.0M | at no size two teams can see to | 9,650 / $19.3M |
| Base case, a year at the 10,000 policies two teams can see to | $1,711,385 | $354,178.24 short | $144,227.72 |
| That year after tax, on the capital it needs | 18.8% | −3.9% | 1.6% |
| Lost on the way / put in by its owner at the most | $3.3M / $9.8M | $10.1M / $16.7M | $6.2M / $12.8M |
| Base case earned back | in 47 months | not in ten years | not in ten years |
| Cases that break even within what the teams can do | 297 | 126 | 153 |
| Of those, below the premium band / in it / above | 27 / 261 / 9 | 0 / 108 / 18 | 0 / 135 / 18 |
| Cases earned back in ten years / with the money for it | 204 / 204 | 66 / 65 | 81 / 81 |
| Of those, sooner than 24 months / in 24–84 / later | 6 / 171 / 27 | 0 / 42 / 24 | 0 / 60 / 21 |
| Of 243 ordinary cases, break even / earned back | 180 / 141 | 81 / 54 | 99 / 66 |
| Of 243 adverse cases, break even / earned back | 117 / 63 | 45 / 12 | 54 / 15 |
| With one team / two / three, break even | 63 / 108 / 126 | 0 / 45 / 81 | 0 / 63 / 90 |
| Changes of sign with the teams fixed / with teams hired as it grows | 297 / 486 | 126 / 297 | 153 / 324 |

The three sizes give the same counts, since the $20M a group of $1 billion can spare is enough for every case that is earned back but one, at that size and by revenue. So the larger two test nothing more.

**Corners of the base case**, one thing changed at a time:

| | Own costs: breaks even at / earned back in months | Would carry, by revenue | By risk weight |
|---|---|---|---|
| One team | $9.8M / never | never / never | never / never |
| Three teams | $12.3M / 34 | $23.0M / 84 | $20.5M / 62 |
| A tenth cheaper | never / never | never / never | never / never |
| A tenth dearer | $8.25M / 40 | $16.7M / 100 | $14.7M / 74 |
| Half the customers; twice | $11.0M / 66; 39 | never / never; never | $19.3M / never; never |
| Quiet storms | $10.3M / 41 | never / never | $18.2M / never |
| An exposed shore | $13.9M / 72 | never / never | never / never |
| The adverse market | $16.9M / never | never / never | never / never |
| No cover | $10.9M / 45 | never / never | $19.1M / never |
| All the worst together | never / never | never / never | never / never |
| All the best together | $8.8M / 23 | $16.8M / 34 | $15.0M / 30 |

"Never" means at no size its teams can see to, or not in ten years.

**With shared costs one team never breaks even, and nor does any company that sells a tenth cheaper.** On its own costs an insurer pays its way from
about $11 million of premium. With the bank's common costs the base case would need $19.3 million by risk weight and could not do it with two teams by revenue. Every miss, counted in the 162 cases of one group size:

- **No break-even on own costs, 63.** 45 of the 54 cheap ones: a tenth off the price for the same claims leaves $192 of a policy
  where standard rates leave $363. 15 at standard rates: one team in the adverse market or on an exposed shore, since 5,000 policies cannot
  carry three officers there, and two teams under both at once. 3 dear ones: one team under both.
- **No break-even with shared costs, 120 by revenue and 111 by risk weight.** On both, all 54 cheap ones and the 36 others with one team. By revenue 30 more: 27 at standard rates, which are
  every company of two teams and those of three in the adverse market, and 3 dear ones, two teams in the adverse market on an exposed shore. By risk weight 21 more: the same but for
  two teams in ordinary markets with quiet or usual storms, and three in the adverse market with quiet ones.
- **Breaks even and is not earned back in ten years, 31 on own costs, 20 by revenue and 24 by risk weight.** A year that just covers its costs cannot make up a start that costs several million.
- **Below $8 million, 9, on own costs alone.** Dear policies in quiet or usual storms with one or two teams.
- **Above $25 million, 3 on own costs and 6 on each of the others.** All with three teams: at standard rates in the adverse market on an exposed shore on own costs; on an exposed shore, ordinary market at standard
  rates and adverse at dear ones, by revenue; at standard rates on an exposed shore, or in the adverse market with quiet storms, by risk weight.
- **Sooner than 24 months, 2, on own costs alone.** Dear policies, twice the customers and three teams.
- **Later than 84 months, 9, 8 and 7.** Thin margins, or half the customers.
- **A profit undone, 54 of all 486 on own costs, the base case among them.** With teams hired as the book grows it pays from 4,900 policies, loses with its second
  team at 5,050 and pays again from 5,500. With shared costs 27, by either method: by risk weight the base case is one, paying from 9,650, losing at 10,050 with a third team and paying again from 10,250.

Storms that take under a quarter of a percent of a county's buildings are never drawn, in the game or here. In the states' shipped figures they come to a median 8.2 points of property premium a year, up to 17, against 5.1 for those
that are drawn, and are meant to be in the 58% that usual claims take. The study's storms are averages but for one storm of a hundred years in the adverse case, and its capital keeps premium within three times surplus, though a player may pass that by hand.
No judgment figure was changed after the study was run.

### Stage 29 verification

Phase 9 Stage 29, 24 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm sim:run --insurer-example
pnpm exec vitest run packages/config/test/insurer packages/sim/test/insurer
pnpm exec vitest run packages/sim/test/save.test.ts packages/sim/test/economy-game.test.ts
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints
```

| Check | Result |
|---|---|
| Two pinned games of invented banks, each at 24 and 120 months | Four new hashes, set once. Without the eleven empty accounts 1660, 1662, 1664, 2380, 2382, 2384, 7192, 7193, 8396, 8397 and 8398 the four of Stage 28 return, and every older one (`beforeInsurance`) |
| 39 inherited examples beside `cff85516`, on GitHub, first candidate | All exit 0. 34 match byte for byte; `abl`, `brokerage`, `correspondent`, `ndfi` and `warehouse` gain only empty rows of the new accounts and lines |
| Every test, lint and types on GitHub, first candidate, before the re-pin | Only the two golden-hash cases failed, as they had to |
| Sums outside the engine | One company through three storms, cover, bonds and tax, 35 months and 945 figures: no difference of a cent. The review's of policies written for two years, to the last claim, 75 months and 2,200 figures: none either. The last review's own books of the company, and of the group beside an agency: none |
| The tail of the storms, by a recursion of its own | Two counties struck twice in five years each. Struck apart, a year in a hundred takes 15.8% of a county's buildings; with nine storms in ten shared, 18.0%, on the same average of 1.46% |
| Breaking the code on purpose, on GitHub, first candidate | 72 lines of cover, bonds, storms, takeover and the second correction, 68 caught. Four live: three are proved first by another check, and one hides a figure that is nothing by then |
| Early reviews | Units A and B, each failed on two points and mended in one round. Units C and D were reviewed with the whole stage, by the owner's word of 24 December |
| Save | 2.01 MB after twenty years with cover, bonds and storms on an invented bank, 1.1 s to load |
| Whole-stage review, first candidate | Failed by both reviewers, on three findings between them. In a runoff a parent could pay a solvent insurer's unpaid bills and not its claims, which a slow reinsurer can leave due with surplus to spare. The study's shared costs came from a suspended company. And no test held that a company under its state ends once it has paid everything, which it does. No book was a cent out in 780 and 336 bank-months of the reviewers' own play |
| Correction round 1 | One batch: the three findings, support without the standing where the bank itself is short of capital, and an assertion for each of seven lines no test held. `insurer-support.test.ts` is new. Each of the 16 repairs taken out again fails a test |
| Recheck, second candidate | Failed on two findings. The game stopped, and its saves were refused, when a state took over a company that was already winding down with a bill unpaid: 30 of 48 invented games on a hard shore. And with a consent order and an undercapitalized bank at once, support went in where the consent order alone had stopped it. Everything else rechecked held, the two shared-cost bases to the cent |
| Correction round 2 | Both mended, with the owner's three blocks of 24 December (9.29.41). The builder's own search found one more stop: a tax grown past the cash in the month a state ends a company. The guaranty fund's part now covers it. What the last record of an ended company holds is proved. 334 games and 5,528 months of ends, bills and takeovers in many orders: that one fault, mended and played again. Each repair taken out again fails a test |
| Full review, third candidate | Money, capital, storms and study passed: about 85,000 figures of the company and 193,000 of the group, worked again in 2,320 months from decisions and draws alone, with no difference of a cent. Failed on two findings of the other half. The game stopped, and its saves were refused, when a quarter's tax fell due while a solvent insurer's cash was out on claims. And support settled although the bank had become undercapitalized in the month itself |
| Correction round 3, the last, by the owner's leave | Every payment out of an insurer's cash was listed and tried with none. Tax waits for cash (9.29.63), the bank is measured again as the money moves, and a state takes a tax refund due too (9.29.39). `insurer-tax.test.ts` is new. 425 games with a storm placed month by month, none bad; each of 16 repairs taken out again fails a test. No figure of another subsidiary, of a pinned game or of the example moved |
| Full review by fresh reviewers, final verdict | Passed by both. Money: 42 games of 3,170 months worked again outside the engine, 131,818 figures of the company and 267,521 of the group, no difference of a cent. Authority, life and saves: some 400 games of about 6,000 months with storms, none stopped; 27,886 altered fields, of which only harmless ones and inherited tax fields load. Nothing blocking. Three tests were added afterwards, no line of the engine |
| The corrected version on GitHub: every test, the examples, long random games, order pairs, altered saves and deliberate errors | Run 51684046175, on the version the review passed: 4,141 tests, lint, types and 39 examples passed. 2,608 pairs of orders, 980 months of random games and every altered save, none bad. A storm in each month to 60, ten runs clean; two more began before anyone was insured and tested nothing. 111 of 116 deliberate errors caught: four known since unit D, the fifth a cent on tax still owed in an old month, for which a test was added |
| W13, three alternating pairs | Passed. Forecast 151, 153 and 154 ms before, 149, 174 and 140 after: median 153 → 149 (−2.6%). Preview 182, 171 and 182 before, 165, 185 and 160 after: 182 → 165 (−9.3%). Mean month 897 → 898 ms. All three runs before and one of three after missed the strict 150 ms |
| `pnpm verify` | One run, 25 December 2026, two Vitest workers: 14 of 14 steps in 1,735 s. 4,141 Vitest cases in 300 files and 88 Playwright cases, each passed. Both backtests and all eight layers passed. Mean month 729 ms, slowest quarter 929 ms, forecast 147 ms and preview 172 ms over five runs (held to 225 and 450 at a stage), save 26.5 MB. The ordered hash of ten years held on this code. Slowest file `desk-orders`, 139.5 s. Marked lines: two at the start of the industry, six of the failure layer and four of the operations layer |
| Default game over ten years, no insurer | `e9df0be84706ffab` at 24 months, `122d8105035a9bd9` at 120. Without the eleven empty accounts, `c289618f4252b11b` / `4ca22b92c2ac768f`, Stage 28's. Net income $9,215,924.10, assets $383,685,392.32, CET1 $37,715,924.10, the quarter to month 36 $83,920.47 and the release in month 45 $417,758.22, each as in Stage 28 |
| Checks on GitHub | They run on the pushed commit, so the result is in the DONE record on `phase-9-checkpoints` and in STATUS with the next stage |

## Community development

`pnpm sim:run --community-example` (about 10 seconds) follows a community development desk (catalog 37)
through the real month runner, on invented banks with every invariant checked: a year and a runoff at the bank,
in a corporation of the bank and in one of its holding company; then a bank with tax to pay that holds tax
credit funds through a failure; and last the break-even study beside its worksheet. Amounts are cents, rates annual
decimals, months counted from zero (July 2026). Nothing reads the shipped data, and funds and banks are numbers, never names.

| | |
|---|---|
| Owner | The bank itself, a corporation of the bank, or a corporation of the holding company. No financial holding company and no license |
| Holds | Loans to community development funds and deposits at community development banks. At the bank alone, shares of housing (LIHTC) and new markets (NMTC) tax credit funds |
| Turns to open, after its reviews | 6 to build or to hire a rival's team, 3 with a partner. A purchase is a proposal only |
| Limit | 15% of the bank's total capital at the last close, over all the bank and its own corporations hold and have promised. Nothing is refused to a holding company's corporation for it. Money that only pays a corporation's bills, tax and draws is outside it in a month with nothing new, and counts in a month with something new |
| Offers | Two a month on average and four at most for the whole group, and a fund every three months. An offer stands one month |
| Who signs | A policy or a department head may take loans and deposits inside the player's bounds. Only the player signs for a fund |
| Credits | On the bank's own federal return, at most three quarters of the year's tax, the rest carried 20 years. Reserved until next year's tax supports them; the supported part leaves CET1 in full |
| Short of cash | A draw or an installment waits whole and nothing new is taken. A month that opens with a fund's installment overdue loses its credits. An owner may bring a suspended corporation any sum, and one winding down what it is lacking |

**The rules of tax credits are from memory.** Nothing was looked up. They stand in one file, `packages/config/data/tax/credits.json`, and
the owner's source check is owed on every figure in it ([STATUS](../docs/spec/STATUS.md#open-items), item 51).

### Community development worked examples

**A year at three owners**, a team of two each, on banks of about $26 million of capital:

| | The bank | Its corporation | The holding company's |
|---|---:|---:|---:|
| Months | 17–28 | 18–29 | 25–36 |
| 15% limit at the start | $3,884,220.16 | $3,859,115.24 | does not bind |
| Taken / paid out | 5 / $3,625,000.00 | 3 / $2,250,000.00 | 6 / $2,200,000.00 |
| Interest / repaid | $100,748.99 / $175,675.71 | $79,336.39 / $201,351.39 | $66,485.94 / $23,809.52 |
| Held at the end | $3,449,324.29 | $2,048,648.61 | $2,176,190.48 |
| Counts to the limit then / the limit | $3,574,324.29 / $3,659,071.23 | $2,133,937.17 / $3,638,318.13 | none / $3,645,262.22 |
| Desk's costs in the year | $270,000.00 | $269,000.00 | $270,250.00 |
| Result in the management accounts | −$891,712.57 | −$213,962.83 | −$206,620.13 |
| First month of the runoff: costs | $81,418.61 | $81,126.80 | $81,153.37 |

The bank's desk counts $125,000 more than it holds, which it has still to pay out. Its corporation counts at the bank's money in it, $2,133,937.17, which
is more than it holds. The bank's row is so much worse because it alone is charged the bank's common costs. A corporation
is charged none (9.30.42). None of the three comes near paying its way: the rates are low by design, and a desk needs far more than banks this small may hold.

**One new markets fund by hand.** $500,000 is paid at 84 cents for each dollar of credits, so $595,238.10 of them are due: 5 parts
of 39 in each of the first three years, $76,312.58, then 6 parts in each of four, $91,575.09. The cost runs off in the same proportions, $64,102.57
in month 25, which leaves $435,897.43. With the fourth credit in month 61 it is down to $230,769.22. In month 71 the fund fails:

| | |
|---|---:|
| Written off, not deductible | $230,769.22 |
| Credits taken back | $320,512.83 |
| Of them still unused, of 2031, lost without tax | $91,575.09 |
| The rest, added to the year's federal tax | $228,937.74 |

**The bank's table of credits in June 2033**, with a fund signed in each of four summers, 2028 to 2031. To have tax to pay and a failure to
show, this bank's people are paid far less than usual, and a new markets fund fails with odds of 25% a year instead of 0.5%.

| Year earned | Earned | Used | Lost unused | Of what was used, taken back |
|---|---:|---:|---:|---:|
| 2028 | $76,312.58 | $76,312.58 | none | $76,312.58 |
| 2029 | $76,312.58 | $76,312.58 | none | $76,312.58 |
| 2030 | $182,387.08 | $182,387.08 | none | $76,312.58 |
| 2031 | $227,411.51 | $135,836.42 | $91,575.09 | none |
| 2032 | $165,598.34 | $165,598.34 | none | none |
| 2033, to June | $59,523.84 | $59,523.84 | none | none |

*Three quarters of the tax.* In the half year to June 2031 the bank had $1,096,769.91 of taxable income and $4,811.27 of old losses to set against it.
21% of the rest is $229,311.31. Credits pay $171,983.48 of it, and $57,327.83 is left to pay. $100,763.82 of credits is carried on.
All of it is supported by then, so there is no reserve, and all of it leaves CET1. Two years before, in June 2029, $57,845.43 was carried and all of it reserved.

*The act.* At the end the bank holds $1,120,017.06 where the standard expects $1,710,993.24. So it pays $11,819.52 a year for the rest,
where the whole level would cost $34,219.86.

*What the desk might fetch.* Nothing: it lost money over its last twelve months. The three shares beside it are carried at $1,120,017.06 and
stay the bank's.

### Community development break-even study

The study's points and its bands were frozen in `community.json` before it was run: an after-tax yield of 4–7% on housing funds and 5–9% on
new markets funds at the middle price, a break-even of $6–25 million paid into funds, and 24 to 120 months to be earned back.
**One thing was known first.** The builder had made a rough sum of the break-even in the head before the band of $6–25 million was
written: a desk of some $250,000 a year against two to three points of margin on half of what was paid (9.30.41). The base case came out inside that band on its own costs. Read
that as weak evidence.

`src/businesses/community-economics.ts` follows a share of each fund through the engine's own month. `bin/community-study.ts` works each case again
by a sheet that uses none of its formulas, and stops the example where they differ: 108 cases on three bases, 324, agree. The cases are banks of $1, $3 and $10 billion, three prices, half, the usual and
twice the offers, an own desk and a partner's, and ordinary and bad times, in which failures double and income halves.

**What the accounts charge.** The bank's own desk carries its share of the bank's common costs, by revenue or by risk weight. The two sums are those of twelve working months of the example's small invented bank, and are used at every size.
What the desk holds is charged half a point over the Treasury curve for its funding, as the accounts have it. The first figures left that half point out, and took common costs from months of a desk winding down.

The base case is an own desk, middle prices, the usual offers and ordinary times at a bank of $3 billion.
*Since Stage 34* a share of a fund and a deposit are not charged for a right to repay early that they have not (9.34.53). On its own costs the base case then breaks even at $20.85M and is earned back in month 89; with common costs it needs $65.75M and $69.54M, and 77, 25 and 23 of the 108 cases break even within what can be held. The table is Stage 30's.

| | Own costs | With common costs, by revenue | By risk weight |
|---|---:|---:|---:|
| Common costs a month | none | $48,029.84 | $52,076.27 |
| Costs a year, after tax | $195,348.00 | $616,089.40 | $651,536.13 |
| Breaks even at, paid into funds | $21.9M | $69.1M | $73.1M |
| The most it can hold: its tax takes no more credits | $54.8M | $54.8M | $54.8M |
| A year at that | $292,702.26 | $128,039.14 short | $163,485.87 short |
| Lost on the way at the most | $2.0M | $4.5M, and not made up | $5.2M, and not made up |
| Earned back | in month 94 | never | never |
| In bad times: breaks even at, where it can hold $27.4M | $29.8M | $94.0M | $99.4M |
| A partner's desk: breaks even at / earned back | $9.7M / month 85 | $60.1M / never | $64.4M / never |
| Of 108 cases, break even within what can be held | 77 | 23 | 23 |
| Of 54 ordinary / 54 bad ones | 48 / 29 | 16 / 7 | 16 / 7 |
| Earned back in 240 months | 68 | 16 | 14 |
| Break-even below the $6–25M band / in it / above | 0 / 72 / 36 | 0 / 0 / 108 | 0 / 0 / 108 |
| Earned back in 24–120 months / later / never | 44 / 24 / 40 | 8 / 8 / 92 | 8 / 6 / 94 |
| At banks of $1 / $3 / $10 billion, of 36 each | 15 / 27 / 35 | 0 / 6 / 17 | 0 / 6 / 17 |
| By an own desk / a partner's, of 54 each | 32 / 45 | 10 / 13 | 10 / 13 |

With the costs the accounts share out, no desk at a $3 billion bank covers itself at middle prices, its own or a partner's.

What each kind of fund yields after tax, with every credit used, the usual failures taken, and no funding or cost of the desk's:

| | Cheapest | Middle | Dearest |
|---|---:|---:|---:|
| Housing, ordinary / bad times | 5.98% / 5.85% | 5.33% / 5.19% | 4.72% / 4.58% |
| New markets, ordinary / bad times | 6.14% / 5.03% | 4.90% / 3.78% | 3.72% / 2.61% |

Every miss, of the 108 cases of each basis:

- **New markets funds under their 5% band, 72 cases on every basis**, all but those at the cheapest price. Half of them, at the dearest price, miss by the price: it yields 4.81% with no
  failure at all. The other half, at the middle price, miss by failures: 5.99% without them, 4.90% with them, and more than half of that loss is what a failure takes back. No housing fund misses its band.
- **Above $25 million, 36 on own costs and all 108 with common costs charged.** On own costs, every own desk at the dearest price, and in bad times own desks at the middle price and
  partners' at the dearest. With common costs the least break-even is $39.7M by revenue and $42.5M by risk weight. None is under $6 million.
- **No break-even within what can be held, 31, 85 and 85.** On own costs 21 are banks of $1 billion, 9 of $3 billion in bad times and one of $10 billion in bad times, all but the last for want of tax. With common
  costs, by either method, no bank of $1 billion, no bank of $3 billion in bad times and 12 cases of one in ordinary times, and 19 cases of one of $10 billion.
- **Breaks even and is not earned back in 240 months, 9, 7 and 9.** A year that just covers its costs does not make up the start. On own costs all are banks of $1 billion.
- **Later than 120 months, 24, 8 and 6.** Thin margins: on own costs dear prices or bad times for the most part, with common costs banks of $3 and $10 billion.
- **A profit undone by hiring, 2, 3 and 5.** At $10 billion, where a second team comes before there is enough to pay for it.
- **Loans alone cover no desk at the middle price.** Three quarters of a point over the Treasury curve, less 0.4 of losses and half a point of funding, is 0.15 points short. Only at the most a fund offers to pay is there a
  margin, and then $76.5 million would have to be lent. Deposits alone never cover one.

**One failure never writes a housing fund down** at the frozen figures: its cost is some seven tenths of its benefits, and a failure takes a tenth of it. A bad paper does, or about 29% of it
lost. So the example shows a new markets fund fail. No figure was changed after the study was run.

### Stage 30 verification

Phase 9 Stage 30, 25 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm sim:run --community-example
pnpm exec vitest run packages/config/test/community packages/config/test/tax-credits packages/sim/test/community packages/sim/test/tax-credits
pnpm exec vitest run packages/sim/test/save.test.ts packages/sim/test/economy-game.test.ts
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints
```

| Check | Result |
|---|---|
| Two pinned games of invented banks, each at 24 and 120 months | Four new hashes, set once. Without the seven empty accounts 1132, 1476, 1478, 8391, 9030, 4142 and 4216 the four of Stage 29 return, and every older one (`beforeCommunity`) |
| Unit A on GitHub, run 51706216919 | 4,218 tests, all passed but the two golden-hash cases, as they had to before the re-pin. Lint, types and every inherited example passed; `abl`, `ndfi`, `warehouse` and `correspondent` gain only empty rows. 6,284 orders alone and in pairs and 2,700 months of random games, none bad. 27 of 30 deliberate errors caught, and a test added for each of the other three |
| Early review of the tax design and the pure functions | Failed on two small faults, mended with a test each, and passed on the recheck. Its own sums: every cent of credit followed through 432,000 months, and 4,000 funds through 541,000, no difference |
| Builder's own play of unit B, on invented banks | Pairs of 76 orders and 180 months of random games, none bad. All 42 deliberate errors of the unit caught, before the last edits |
| Whole-stage review, first candidate | Failed on the findings of both reviewers and of the integration. After a conversion the new desk was shown the credits of the old one's funds. The owner of a corporation winding down could not bring all it lacked. No test held the community's view of the bank, or that a given economy draws nothing, though both were right. The study's common costs were mismeasured. The reviewers' own sums found no cent out in 4,320 months of invented returns, 392 months of played games and the 324 cases of the study, and nothing stopped in some 2,500 months of random and long play |
| Correction round 1 | All findings in one batch. Late community loans are in every past-due figure and in the group's stress loss, and the figures beside each close are proved when a save is loaded. 27 deliberate errors, for the repairs and for guards that had no test, all caught. No pinned hash moved. |
| Full review, second candidate | Failed on the findings of two fresh reviewers. The statements' allowance ratios and Texas ratio left out this line's allowance, and Home its recoveries. Capital for a corporation short of cash was accepted and then refused in the first month after an unpaid bill, could never be enough for a restart, and was refused while the bank stood at its 15%. The trial merge with Stage 31 found the same of a waiting draw. The reviewers' own sums, some 243,000 in 27 games of 2,582 months, found no cent out in the books, the return, capital or the study's arithmetic, and some 2,400 months of random play stopped nowhere |
| Correction round 2 | Every reader of loans, losses, allowance, promises and deposits listed, and what left this line out mended (9.30.47). Every state of a corporation set against every sum its owner may bring or take, in one table and one test, played through the month, saved and loaded (9.30.14). The study counts the funding the accounts charge. 30 deliberate errors caught. No pinned hash moved |
| Full review, third candidate | Failed on one finding of each of two more reviewers. Workouts and the draws on Credit quality left this line out. And no test held what stops a new holding because of the bank's own state: its capital before the order and once funded, a run, a supervisory hold; the code was right in each. Their own sums, some 88,000 in 9 games of 870 months and 27,620 on the readers, found no cent out |
| Correction round 3, allowed by the owner | Those two, and Loans kept one by one and Concentrations. One test sets every loan total on a screen against the ledger for 24 months, and one holds each of the four guards. In a month with something new, money for a corporation's bills counts to the 15% (9.30.48). A corporation's tax record in a save is checked against its last return. 21 deliberate errors caught. No pinned hash moved |
| Recheck of round 3, by the same two reviewers, first part | Passed by both on its four points and what they touch. 2,232 totals against the ledger and 90,155 sums in 9 games of 840 months, none out; 575,369 figures beside the last candidate, none moved. The 15% filled to the cent in 6 games of 60 months, never over. No good save refused. The check of a save the owner decided on 25 December (9.30.50) came after it |
| The corrected version on GitHub: every test, the examples, long play, deliberate errors | Run 51795044260, on tree 0518cc72, the version both reviewers passed: 4,390 tests, lint, types and every example passed. 106 runs of order pairs, random games and altered saves, none bad. All 149 deliberate errors caught. The one test case added after it is in the chain below |
| Recheck, second part, and final verdict | PASS on the whole stage by both reviewers, on tree 0518cc72. The check of a save was worked out again apart from the engine: 21 games with up to six companies of the bank's own and 9,156 checks, where Treasury's row stood exactly on the bound in 230 months, and 14 more games of 613 months with the companies run badly. No good save was refused, and a cent below the bound was refused each time. Only one test case, of a corporation with loans, and records were added afterwards. Reports: `evidence/s30-s1-report-p5.md` and `evidence/s30-s2-report-p5.md` on `phase-9-checkpoints` |
| W13, three alternating pairs | Passed. Forecast 163, 158 and 159 ms before, 183, 168 and 154 after: median 159 → 168 (+5.7%). Preview 178, 182 and 184 before, 201, 195 and 183 after: 182 → 195 (+7.1%). Mean month 821 → 818 ms, slowest quarter-end 1,078 → 1,098. All six runs missed the strict 150 ms, before the stage as after it (STATUS open item 6). Measured on the version the recheck passed, before the check of a save was mended |
| `pnpm verify` | One run, 25 December 2026, two Vitest workers, a reviewer of the next stage working beside it: 14 of 14 steps in 2,480 s. 4,391 Vitest cases in 316 files and 88 Playwright cases, each passed. Both backtests and all eight layers passed. Mean month 943 ms, slowest quarter 1,366 ms, forecast 207 ms and preview 246 ms over five runs (held to 225 and 450 at a stage), slower than W13’s because of that; save 26.5 MB. The ordered hash of ten years held on this code. Slowest file `desk-orders`, 153.9 s; slowest case 13.8 s of 20. Marked lines as in Stage 29: two at the start of the industry, six of the failure layer and four of the operations layer |
| Default game over ten years, no desk | `f83a3d6d581c357b` at 24 months, `993d6f234de26eb9` at 120. Without the seven empty accounts, `e9df0be84706ffab` / `122d8105035a9bd9`, Stage 29's. Net income $9,215,924.10, assets $383,685,392.32, CET1 $37,715,924.10, the quarter to month 36 $83,920.47 and the release in month 45 $417,758.22, each as in Stage 29. Save 26,517,749 bytes |
| Checks on GitHub | They run on the pushed commit, so the result is in the DONE record on `phase-9-checkpoints` and in STATUS with the next stage |

## Title

`pnpm sim:run --title-example` (about 15 seconds) follows a company that closes its bank's own home loans (catalog 38)
through the real month runner, on invented banks with every invariant checked: one that sells an outside title insurer's
policies and one that only closes, a year at work each; one left short of cash and paid in; one wound down to nothing; one taken
through a fall and a rise in rates beside a mortgage desk; and last the break-even study beside its worksheet. Amounts
are cents, rates annual decimals, months counted from zero. Nothing reads the shipped data, and the title insurer is a number, never a name.

| | |
|---|---|
| Owner | A holding company, for closings alone (`settlement`). A financial holding company in good standing, for closings and policies (`title`). One at work for a group |
| Files | The bank's own first-lien home loans that it closes itself, one for each $400,000. A file opens with the application, closes with the loan and is cancelled with it |
| Turns to open, after its reviews | 6 to build or to hire a rival's team, 3 with a partner. A purchase is a proposal only |
| License | The home state's at launch: 3 months, $2,500. Another state's or territory's, where the bank has an office, on the player's order: the same, for two years |
| Earns | $900 a closing at the standard fee. With policies also 80% of a premium of $5.00 a thousand on a purchase and $2.50 on a refinancing. The rest is the title insurer's |
| Costs | $62,000 a year for a closer, before the 32% on top, for each 25 files a month; $7,500 a month of systems and audits; $300 a file |
| Mistakes | One closing in 250, $15,000 on average. The company bears the first $10,000 where it sold the policy and all of it where it sold none, six months after |
| Short of cash | Mistakes first, then bills, then tax. What waits stops new files. The title insurer's money is never touched |
| Without financial standing | A company that sells policies stops, finishes what is open, and its owner may pay nothing in until the standing is back |

That a holding company without financial standing may offer settlement services is **from memory**, and the owner's source check
is owed ([STATUS](../docs/spec/STATUS.md#open-items), item 74).

### Title worked examples

**One file by hand**, $400,000 at the standard fee:

| | Purchase | Refinancing |
|---|---:|---:|
| Fee | $900.00 | $900.00 |
| Premium / the company's 80% / the title insurer's | $2,000 / $1,600 / $400 | $1,000 / $800 / $200 |
| Search and closing | $300.00 | $300.00 |
| Mistakes, on average, with a policy sold | $29.19 | $29.19 |
| Left before people and systems | $2,170.81 | $1,370.81 |

Where it sells no policy a file leaves $540: $900 less $300 and $60 of mistakes. With one file in three a refinancing, a company with policies has $1,907.

**Ten months at work** for each kind, on a bank that makes ten times a small bank's home loans, with three closers:

| | With policies, months 31–40 | Closings alone, months 29–38 |
|---|---:|---:|
| Files opened / closed | 139 / 137 | 135 / 131 |
| Fees | $123,300.00 | $117,900.00 |
| Premiums / its part / the title insurer's | $221,000.00 / $176,800.00 / $44,200.00 | none |
| Costs | $321,100.00 | $319,700.00 |
| Result | −$21,000.00 | −$201,800.00 |
| The last twelve months, with the wait for its closers | −$59,060.00 | −$239,060.00 |

Both lose money, since three closers wait on 13 to 15 files a month where one would do. Setup was $75,000 of the $600,000 paid in. No mistake was found in either. The bank's ledger
is the same to the cent as with a company that takes no file, or the example stops.

**Short of cash.** With $120,000 paid in, its bills outrun it in month 30 by $8,060. It stops in 31 and owes $64,740 after 33. Its owner pays in $264,740
in 34, and it is restarted in 36. Had this one's owner lost its financial standing, nothing could have gone in.

**The way out**, with one closing in five made to go wrong. The end is signed in month 37 and the last file closes in it. Its three closers are paid off in 38, $87,840 with the last vendor's bill.
The last mistake is paid in 43, and $1,169,887.38 goes home by a vote, with nothing left behind.

**A fall in rates and a rise**, by half-years, run by a policy beside the bank's mortgage desk. A loan is $100,000 here, so that a small bank's lending is work for more than one closer:

| | Rates fall, 6.32% to 4.32% | Low | Rates rise, to 7.32% | High |
|---|---:|---:|---:|---:|
| Months | 42–47 | 48–53 | 54–59 | 60–65 |
| Files opened / refinancings among them | 423 / 198 | 372 / 199 | 237 / 67 | 192 / 2 |
| Closed / cancelled | 162 / 186 | 335 / 60 | 223 / 39 | 155 / 28 |
| Closers at the end | 3 | 3 | 2 | 2 |
| Pay, notice included | $122,760.00 | $122,760.00 | $136,400.00 | $81,840.00 |
| Result | −$45,489.57 | $127,859.70 | $16,089.53 | $30,034.78 |

Refinancings go from 199 to 67 to 2, and the third closer leaves only in the last month of the rise, with three months' pay. The result falls by seven eighths. Two of the six months of the rise lose money.

### Title break-even study

The study's points and its bands were frozen in `title-company.json` before it was run: 8–16 files a month to break even with policies and 20–45 for closings alone,
and 6 to 36 months to be earned back. `src/businesses/title-company-economics.ts` works each case. `bin/title-company-study.ts` works it again by a sheet that uses none of its
formulas and stops the example where they differ: 72 cases on three bases, 216, agree. The cases are both kinds of company, three fees, 10, 25 and 60 files a month, one and two
refinancings in three, and ordinary and bad times, in which files halve and mistakes double.

**What the accounts charge.** The management accounts charge this company none of the bank's common costs (9.31.16), so its own costs are what it is charged. The other two bases are **what it would carry, and not what the accounts charge**: its
people and work weighed in the bank's pools as those of catalog 27's broker-dealer are (9.17.9). They are measured on the example's company, over twelve months at work that a rule fixed beforehand, for one closer and for three. Each case bears the share of a
company of its kind and staff, one closer for 25 files.
**The first study charged a flat $5,000 a month, which had no source.** The stage's second full review found it, and every figure of the two shared bases was replaced. The own-cost figures did not change.
*Since Stage 34* the accounts charge a title company that share (9.34.49). The figures below did not move.

| Common costs a month | By revenue | By risk weight |
|---|---:|---:|
| With policies, one closer / three | $32,767.30 / $74,751.69 | $30,277.53 / $72,261.91 |
| Closings alone, one closer / three | $31,159.50 / $72,754.63 | $30,095.30 / $71,690.42 |

The base case has 25 files a month, one in three of them a refinancing, the standard fee and ordinary times.

| | Own costs, as charged | Would carry, by revenue | Would carry, by risk weight |
|---|---:|---:|---:|
| With policies: files to break even | 8 | 25 | 24 |
| A year at 25 files, before tax | $400,202 | $6,994 | $36,871 |
| Put in by its owner at the most | $81,375 | $191,261 | $178,812 |
| Earned back | in month 7 | not in ten years | in month 73 |
| The same with the share of three closers: files / earned back | the same | 54 / never | 49 / never |
| Closings alone: files to break even | 40 | 148 | 146 |
| A year at 25 files, before tax | $9,840 short | $383,754 short | $370,984 short |
| Earned back | never | never | never |
| The same with the share of three closers: files | the same | none up to 200; 313 beyond it | none up to 200; 299 beyond it |
| Of 72 cases: files below the band / in it / above / never | 6 / 54 / 12 / 0 | 0 / 0 / 56 / 16 | 0 / 0 / 56 / 16 |
| Earned back sooner than 6 months / in 6–36 / later / never | 6 / 25 / 4 / 37 | 0 / 2 / 3 / 67 | 0 / 4 / 2 / 66 |
| With policies, of 36: least and most files / earned back | 7–10 / 29 | 23–71 / 5 | 22–69 / 6 |
| Closings alone, of 36: least and most files / earned back | 20–147 / 6 | 90–199, 16 never / none | 88–197, 16 never / none |

"Never" for files means at no size up to 200 a month, and for money not in ten years. **With the bank's common costs no case is inside its band of files**, and no company that only closes is ever earned back. Every miss:

- **Below 8 files, 6, on own costs alone.** Policies at the dearest fee with one refinancing in three: 7 files.
- **Above the band, 12 on own costs.** Closings alone at the cheapest fee: 72 files in ordinary times and 147 in bad ones. With common costs, all 36 with policies and 20 of the 36 without.
- **Never within 200 files, 16 on each shared basis.** Closings alone at the cheapest fee, and at the standard fee with three closers' share.
- **Sooner than 6 months, 6, on own costs alone.** Policies at 60 files in ordinary times.
- **Later than 36 months, 4, 3 and 2.** With policies: small or cheap ones on own costs, and with common costs at 25 or 60 files in ordinary times.
- **Not earned back in ten years, 37, 67 and 66.** On own costs 30 of the 36 that only close, and 7 with policies at 10 files a month, six of them in bad times. With common costs every case in bad times, every one of 10 files and every one that only closes.
- **A profit undone by one closer more.** The curve crosses more than once, and the least size is the first crossing: the base case that only closes pays from 40 files, loses with its second closer at 51 and pays again from 52.

**Two limits of these results.** The share of the bank's common costs stays fixed while closers are added along a case's curve, so sizes far over 25 files look better than they would be. And the curve ends at 200 files:
"none" for closings alone on the share of three closers is a crossing further out, at 313 files by revenue and 299 by risk weight, as a reviewer's sheet has it. Also, the example's bank gives it 13 to 15 files a month however many closers wait, so the share of three closers is that of an idle team.
The study sets losses against tax in full, where 17 §1 allows 80% a year; a reviewer worked it both ways and no month moves. No figure was changed after the study was run.

### Stage 31 verification

Phase 9 Stage 31, 25 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm sim:run --title-example
pnpm exec vitest run packages/sim/test/title-company
pnpm exec vitest run packages/sim/test/save.test.ts packages/sim/test/economy-game.test.ts
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints
```

| Check | Result |
|---|---|
| Two pinned games of invented banks, each at 24 and 120 months | No new account, no re-pin: the four hashes Stage 30 left hold with the stage on top |
| First full review, on its own base | Failed on two findings. A hiring freeze given while a closer was on the way stopped the game in the month the hire fell due; no test gave a freeze, and GitHub's random play found the same. And an order on the closers of a stopped company was accepted and never carried out. Its own sums, 258 months of six games from the bank's loans to the group, found no cent out |
| Correction round 1, and its recheck | Both mended, eleven rules that no test held given one each, and a hire, a layoff and a freeze proved when a save is loaded. Passed by the same reviewer: 100 games of freezes and 118 of stops, none bad |
| Joined onto Stage 30 | Line by line in the shared files, with every word of both changes counted. Six tests of one group with an insurer, a title company, two community development corporations and an agency |
| Small batch before the second full review | A restart, an advance and a dividend that could be signed and then came to nothing are refused at the signature, and so are two more found on the way (9.31.23). Eleven states of the company against five orders, played, saved and loaded |
| On GitHub before round 2, run 51795575796, tree 984e4259 | 4,549 tests, lint, types and every inherited example passed. 201 runs of order pairs, random games and altered saves, none bad. All 93 deliberate errors caught. None had an office in a Pacific territory |
| Second full review, of the joined tree, by two fresh reviewers | Failed on two findings. The study's common costs were a flat figure with no source. And an office in one of five Pacific territories stopped the game of a bank with a title company; in the player's build, which runs without the monthly checks, its save was refused when opened again. The money: 20 games of 850 months and 2,384 figures of the reports worked again, no difference of a cent. At the dividend ceiling 515 orders settled or were refused at once, and a cent more was refused each of 57 times |
| Correction round 2, the last | The two shares measured and every case worked on them. A place is read from the bank's own counties, and all five territories were licensed and worked in on invented counties. The rules the review found untested given a test each, a partner's people out of the management accounts, and three sentences of guidance. 18 deliberate errors caught. No saved field, config figure or pin changed |
| The corrected version on GitHub: every test, the examples, long play, deliberate errors | Run 51810931789, on tree e418c63a, the version the final review passed: 4,563 tests, lint, types and every example passed. 202 runs of order pairs, random games and altered saves, none bad. All 110 deliberate errors caught |
| Recheck of round 2, first half: the study, the guidance, a partner's office | Passed. All eight shares worked again to the cent from the company's own monthly record and the bank's pools; 216 cases, none differs. Moving the year measured between months 16 and 24 moves a one-closer share by $831 at most. A partner's office moved nothing but its people and floor space in 1,552,981 recorded values. `evidence/s31-t1-recheck.md` on `phase-9-checkpoints` |
| Recheck of round 2, second half: the Pacific places and the new tests | Passed. A company's whole life in each of the five places, office first and company first, and from a bank at home in Guam, saved and loaded every month: none bad. An invented place is refused in every field of a company at work or winding down; one that has closed may still name one in an altered save (STATUS open item 83). 15 of 16 rules taken out alone fail their own test. `evidence/s31-t2-recheck.md` on `phase-9-checkpoints` |
| Final verdict | PASS on the whole stage by a fresh third reviewer, on tree e418c63a: every row of the checklist met but the coordinator's own, which it did not judge, and nothing blocking. Three games of 60 to 66 months with a mortgage desk, 32 months on the supplied data, a forecast beside the same months played (108 months, every figure the same), and the group's capital by hand over 299 months. Four small findings: capital of all the owner has free, less than its bills of the month, is signed and then refused (item 76), and three rules without a test. Four tests were added afterwards, no line of the engine: a license in a place without a county of the bank's, the carry of a closing rounded down, late tax alone stopping new files, and money refused in the month the home license ends. It also found that home construction loans stop the game, on Stage 30's commit and not by this stage (item 82). `evidence/s31-u1-report.md` on `phase-9-checkpoints` |
| W13, three alternating pairs | Passed. Forecast 181, 177 and 166 ms before, 185, 168 and 166 after: median 177 → 168 (−5.1%). Preview 196, 188 and 190 before, 203, 187 and 191 after: 190 → 191. Mean month 906 → 838 ms, slowest quarter-end 1,307 → 1,239. All six runs missed the strict 150 ms, before the stage as after it (STATUS open item 6) |
| `pnpm verify` | 25 December 2026, two Vitest workers, two reviewers of later stages working beside it: 14 of 14 steps in 2,998 s. 4,567 Vitest cases in 325 files and 88 Playwright cases, each passed. Both backtests and all eight layers passed. Mean month 947 ms, slowest quarter 1,373 ms, forecast 188 ms and preview 218 ms over five runs (held to 225 and 450 at a stage); save 26.5 MB. The ordered hash of ten years held on this code. Slowest file `desk-orders`, 226.4 s. Marked lines as in Stage 30. It is the second run: a restart of the machine cut the first off after its last step and before its verdict, so it does not count, though every step of it had passed |
| Default game over ten years, no title company | `f83a3d6d581c357b` at 24 months, `993d6f234de26eb9` at 120: Stage 30's own hashes, so no pin moves. Net income $9,215,924.10, assets $383,685,392.32, CET1 $37,715,924.10, the quarter to month 36 $83,920.47 and the release in month 45 $417,758.22, each as in Stage 30. Save 26,517,749 bytes |
| Checks on GitHub | They run on the pushed commit, so the result is in the DONE record on `phase-9-checkpoints` and in STATUS with the next stage |

## Processing

`pnpm sim:run --processing-example` (about 10 seconds) follows a company that runs other banks' accounts (catalog 40) through
the real month runner, on invented banks with every invariant checked: its opening, two contracts, their conversion and first bills, too few
people, the way out to the last dollar, a rough world of outages and late payers, and the break-even study beside its worksheet. Amounts are
cents, rates annual decimals, months counted from zero. Nothing reads the shipped data, and clients are numbers, never names.

| | |
|---|---|
| Owner | A holding company. No financial standing and no license. With no services agreement signed the line does nothing, as before |
| Turns to open, after its reviews | 6, to build or to hire a rival's team. A purchase is a proposal only, and a partner is explained as unavailable |
| Opening | $2,000,000: licence, security review and the first step of the platform, which stands four months later |
| Clients | Banks under $10 billion, some seven requests a year, one month to answer. The player signs each contract |
| Price | About $3.00 an account a month, with a minimum of three quarters of the opening bill and never under $10,000. 3% more each year |
| Conversion | 6 months and one more for each 25,000 accounts, $25,000 and $8 an account, in cash as it is signed. One month in ten slips |
| Capacity | Steps of 100,000 accounts: $500,000 once, $40,000 a month, four months to come. One person for 20,000 accounts |
| Outage | 4% a year, 24 to 72 hours. 1% of the month's bill for each hour over four, 35% at most, and $150,000 and 50 cents an account of repair |
| From the bank | The time of its operations and technology people and its platforms. A person's time is billed at the highest of three prices: the market's that month, the market's as the game opened raised 3% for each full year since the signing, and what the person costs the bank. It is never billed over the signed price, raised the same way, nor in all over what the bank pays those people. After many years the second can stand well over the market's: 22% to 29% around year 20. The platform is billed at its signed price, up to its fees |
| Short of cash | Deposits are given back whole; then outside suppliers, then the bank, then tax as cash comes. No new client until it is paid |

### Processing worked examples

**The opening.** Filed in month 8, granted in 10, in force in 17 after a consent asked again. Its parent pays in $9,000,000 over three months, and the opening is paid in 21.
With no client it costs $177,319.00 in month 26, and pays the bank $23,836.37 more.

**Two contracts** at $3.00, for 60,000 and 40,000 accounts of 16 transactions:

| | Client 2 | Client 3 |
|---|---:|---:|
| Monthly minimum, three quarters of the bill | $135,000.00 | $90,000.00 |
| Deposit, two minimums | $270,000.00 | $180,000.00 |
| First month live | 35 | 36 |

They fill the first step to the account, and a third contract is refused.

**A month of service**, month 37, with seven people:

| | |
|---|---:|
| Accounts / of them waiting for want of room | 100,266 / 266 |
| Billed to clients | $300,000.00 |
| People, platform, licence and networks | $301,036.49 |
| Margin on outside clients | −$1,036.49 |
| Charge from the bank, on both books and in none of the group's | $27,329.76 |
| The company's result | −$28,366.25 |
| Margin without client 2, which is 60.2% of the bills | −$135,282.49 |

One full step just fails to pay for itself. **By hand**, a conversion of 30,000 accounts takes seven months and $265,000, or $37,857.14 a month; its deposit of
$135,000 covers the first bill of $90,000 and $45,000 of the second.

**Too few people.** Cut from seven to three in month 38, the company costs $411,203.02 that month with their notice. In month 39 the work of 40,600 accounts waits, the bill
falls to $180,000.00, and client 3, which nobody serves, has cause to leave.

**A rough world**, with outages, failures and late payers made many times as likely. Client 3 fails before it is live. Client 2 goes live in month 37, after two slips, in a month with an outage of 42 hours: 38 over the four its contract allows,
which the cap holds to 35%, $63,000.00 of a $180,000.00 bill, and $180,000.00 of repair. An outage of 25 hours in month 44 credits 21%, $38,241.00. By then four months' bills are unpaid, $688,359.00 in all. $6,109.62 of its suppliers' bills wait, and none of the bank's charge of $30,042.35
is paid. That stands covered by the clients' bills, and both are paid the month after, when the clients pay.

**The way out.** The end is signed after month 37. Both clients are served through their six months of notice, to month 43. In 44 the team and the platform are paid off once, for $680,825.31, and $2,414,014.18 goes home by a vote, with nothing left.

### Processing break-even study

The study's points and its two bands, 75,000 to 250,000 accounts to break even and 36 to 120 months to be earned back, were frozen in `data-services.json` before it was run, from an estimate by hand. **That estimate put opening costs and early losses at
$2.5 million. It was wrong, by about four times:** the study's deepest hole is $10.31 million. The band was not moved.

`src/businesses/data-services-economics.ts` works each case, and `bin/data-services-study.ts` solves it again by a sheet of its own and stops the example where they differ: 18 cases on five bases, 90, agree. The cases are three prices, 15% apart, 4, 7 and 14 requests a year, all won, and
ordinary times or a downturn that never ends.

**What the accounts charge.** The bank's row of the line bears the bank's common costs by the people it lends (9.32.27): the two bases "as kept". The other two are what the business would carry if the company's own people and work weighed the bank's pools too, as catalog 27's broker-dealer does (9.17.9).
*Since Stage 34* that is what the accounts charge (9.34.49), and the two bases "as kept" are gone: 251,837 accounts by revenue and 238,396 by risk weight.
*Since 29 December 2026* (Stage 36, item 156) what the company hosts for other banks weighs nothing in the bank's pools: 197,853 accounts by revenue, recovered in month 94, and 188,254 by risk weight, in 90. The bank's row bears $128,531.51 and
$106,889.55 a month over the charge, where it bore $184,256.86 and $162,614.91. The base case is inside the band on every basis; of 54 cases 12 are above it, six on each shared basis at the low price, and 29 are never recovered in ten years. The table and the misses below are Stage 32's.
They are measured over twelve months of a company that serves the accounts at which the usual price breaks even, with four clients, two steps and seven people, nobody converting and nobody idle, by a rule fixed beforehand.
**The first figures of the last two bases counted some shared costs twice**, some $25,000 a month, and all set a year at work beside the charge of the opening month. The full review found both. One charge, of the twelve months measured, $30,428.45, now stands on all five bases, so that the first column moved too.
Over that charge the bank's row bears $26,450.21 a month by revenue and $23,382.76 by risk weight as kept, and both rows $184,337.10 and $162,651.34 if the company weighed.

| Usual price and pace | Own costs | Kept, by revenue | Kept, by risk weight | Would carry, by revenue | Would carry, by risk weight |
|---|---:|---:|---:|---:|---:|
| Accounts to break even | 129,321 | 144,895 | 139,693 | **251,877** | 238,417 |
| Recovered in month | 75 | 78 | 78 | 105 | 101 |
| Deepest hole | $10.31M | $11.35M | $11.22M | $18.70M | $17.51M |
| Of 18 cases: in the band of accounts / above it | 18 / 0 | 18 / 0 | 18 / 0 | 6 / 12 | 12 / 6 |
| Recovered in ten years, of 18 | 11 | 10 | 10 | 6 | 6 |

On its own costs the price decides: 170,465 accounts at 15% less, 129,321 at the usual price and 86,848 at 15% more. A new step may undo a profit: the second from 100,001 accounts to 104,890 at the high price, the third from 200,001 to 202,099 at the low one. Misses, kept:

- **The base case itself, if the company's own people and work bear common costs by revenue: 251,877 accounts, 1,877 over the band.** By risk weight it is inside, at 238,417. Since Stage 33 a supplier's failure in the game they are measured in makes the first 251,854, and since Stage 34, part 1, it is 251,837.
- **Above the band, 18 of 90, all on the two bases as they would weigh.** By revenue every case at the usual price and the low one, twelve; by risk weight every case at the low one, six. The band's estimate did not count such costs.
- **Never recovered in ten years, 7 of 18 on own costs.** One in ordinary times, at the lowest price and the fewest requests. Six in the downturn: the lowest price at every pace, the usual price at 4 and 7 requests and the high one at 4. Six of the seven pay their way by the end, too late to recover the opening and early losses.
  In the other, the lowest price and pace in a downturn, too few clients come in ten years to fill the platform to its break-even.
- **8 of 18 on each of the two bases as kept.** The same seven, and the high price at 7 requests in a downturn.
- **12 of 18 on each of the two bases as they would weigh.** Every downturn but the high price at 14 requests, the lowest price at every pace, and by either method the usual price at 4 requests. At this scale the business is about as large as the example's small bank, which is why common costs weigh so much.

No case is under a band on any basis, and no figure was changed after the study was run. At the usual price it takes seven or eight clients of the average size. 12 §3's $10 billion stays advice and locks nothing.

### Stage 32 verification

Phase 9 Stage 32, 25 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm sim:run --processing-example
pnpm exec vitest run packages/config/test/data-services packages/sim/test/data-services
pnpm exec vitest run packages/sim/test/save.test.ts packages/sim/test/economy-game.test.ts
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints
```

| Check | Result |
|---|---|
| Two pinned games of invented banks, each at 24 and 120 months | No new account, no re-pin: the four hashes hold with the stage on top |
| Early review, in a side copy on `cff85516` | Failed on five findings. The bank could bill its processor for 200 people where it had eleven, and in six months of unpaid bills its capital rose from $28.77M to $44.79M while the company lost money. A client leaving after its term's end was asked for a fee of a term it never signed. A lift-out brought any number of clients for a cent. A weak compliance program was a hard gate. Two rules had no test. Its own books of 475 months agreed to the cent |
| Its correction | All five mended with the kinds of fault they stood for. 920 and 360 bank-months of random play, 454 orders and pairs in ten states and 905 altered saves, none bad. 47 deliberate errors caught |
| Joined onto Stage 31, and searched for the faults of Stages 29 to 31 | 43 places in 17 files, line by line. Seven states by twelve orders: a dividend, a commitment, an advance, a contract, a step and capital that were signed and came to nothing are refused at the signature (9.32.33). A cure that did not cure, tax without cash, deposits spent in a wind-down and 23 altered tax fields that loaded were mended. The study had been measured on an idle team, and was measured again at work |
| On GitHub before the correction, run 51819444924, tree fd40256b | 4,706 tests, lint, types and every inherited example passed. All 100 deliberate errors caught. Of 183 runs of long play five failed: altered saves in which support figures of a closed month's tax still loaded |
| Full review, by two reviewers | Failed on four small findings. The bank's quotes for people and platform stayed at 2026 prices, so that a processor opened in year 22 paid 36% under the market. Two bases of the study counted shared costs twice. A processor that had paid all it owed was refused its restart for an opening paid long ago, where its parent had under $20M of equity. And staffing taken back by hand let go two of four people a policy had hired. The money held to the cent in 34 games of 2,628 bank-months and some 600 more, and 12 games of 60 to 90 months, a failing bank, a parent in default and thirteen years unrescued stopped nowhere |
| Correction round 1 of 2 | All four mended. The market's prices for the bank's people and platform follow the price level, in the launch, the month's bill, the guidance and the check of a save, played for launches in months 8, 117 and 262 and a renewal in 100. The study reads both rows from one split. A parent under $20M restarts its processor. Staffing taken back by hand keeps the team in force. Beside them, tests for five rules that had none, and every figure of a closed month's tax proved on load. Of 442 related tests 438 passed; four met the time limit on a loaded machine and passed when run again. 18 new deliberate errors caught. No pinned hash, saved field or config figure moved |
| The corrected version on GitHub: every test, the examples, long play, deliberate errors | Run 51841653141, on tree 26a39761, the version the final review passed: 4,723 tests, lint, types and every example passed. 195 runs of long play, none bad. All 118 deliberate errors caught. `evidence/s32-suite-d.md` on `phase-9-checkpoints` |
| Recheck of round 1, first half: the market's price, the study, tax figures | Passed. 50 agreements signed at the least and at twice it in 25 months, a cent outside refused each time, every save loaded. The study's 64 printed rows worked again on a sheet of the reviewer's own, with the same 49 misses. 8 more random games, 614 months, tied to the cent. 108 changes to old tax figures, none loads. One finding, not blocking: the guidance said the bill is at the market's price, and an agreement of the first years is billed 22% to 29% over it around year 20. The words were mended, not the bill (9.32.35). `evidence/s32-p1-recheck.md` on `phase-9-checkpoints` |
| Recheck of round 1, second half: the restart, staffing by hand, the new tests | Passed. The game refused its restart before now opens again. Staffing taken back by hand in 14 ways from 8 states: 108 of 112 played, four not measured by a slip of the script, and nobody let go unless the player gave another figure. Of 12 rules taken out nine were caught; the other three have had a test each since. `evidence/s32-p2-recheck.md` on `phase-9-checkpoints` |
| Final verdict | PASS on the whole stage by a fresh third reviewer, on tree 26a39761: every row of the checklist met but the coordinator's own, and nothing blocking. A game of ten years on the supplied data, 44 contracts signed and 29 clients at work at its end: 1,885 bills and 119 margins worked again, and the group's capital by hand over 40 months, no difference. A forecast beside 12 months played, three games: 744 of 756 figures the same to the cent, the rest within a millionth, or 0.002% on an unpaid bill. Of 15 rules taken out ten were caught; the other five are right in the code and have had a test each since. Three small findings are STATUS open items 84, 92 and 97. After the verdict: one sentence of the guidance and those eight tests. `evidence/s32-v1-report.md` on `phase-9-checkpoints` |
| W13, three alternating pairs, on the coordinator's machine alone | Passed. Forecast 176, 189 and 169 ms before, 174, 177 and 173 after: median 176 → 174 (−1.1%). Preview 197, 200 and 189 before, 179, 207 and 204 after: 197 → 204 (+3.6%). Mean month 884 → 926 ms (+4.8%), slowest quarter-end 1,268 → 1,316. All six runs missed the strict 150 ms, before the stage as after it (STATUS open item 6) |
| The final version on GitHub, with the chain: from this stage its fourteen steps run there, on several machines, by the same commands and the same judgment (the owner, 25 December 2026; 9.32.41) | Passed, run 51847980199 on tree a65d0be6, in 22 minutes: 4,731 tests in 334 files and 88 browser tests, each exactly once, lint, types and every example; 195 runs of long play, none bad; all 126 deliberate errors caught; all fourteen steps. A run before it, 51845879727, passed the same on the version without the last five tests |
| The timed ten-year game, by itself on the coordinator's machine | Passed. A forecast of 24 months 192 ms (a stage may take 225), a preview 238 (450), mean month 917 (2,250), slowest quarter-end 1,233 (4,500), the save 26.5 MB (40) |
| Default game over ten years, no processor | `f83a3d6d581c357b` at 24 months, `993d6f234de26eb9` at 120: Stage 31's own hashes, so no pin moves and every figure is as there, $83,920.47 in the quarter to month 36 among them. Save 26,517,749 bytes |
| Checks on GitHub | They run on the pushed commit, so the result is in the DONE record on `phase-9-checkpoints` and in STATUS with the next stage |

## Shared shocks

`pnpm sim:run --shocks-example` (about 7 seconds) puts one storm by hand on an invented bank's home county beside the same game without it,
then a storm and a failed supplier in one month, each alone and both, and then plays two years of a stormy coast as the seed draws it. Three invented
counties and four banks; nothing reads the shipped data. Dollars are in millions where the output says so, months counted from zero.

| | |
|---|---|
| A storm | Drawn once a month for the nation, by the odds and sizes shipped for each county. One event may strike several counties, across a state line too |
| Jobs and income | Half a point of unemployment and 1% of income for each 1% of buildings destroyed, at most 5 points and 10%. They fade as any swing of a county does |
| Money | Half of what insurers pay and federal aid of a tenth of the damage come to accounts in the county over months 1 to 9, and leave over 10 to 36 |
| Rebuilding | A quarter of the damage is borrowed over months 3 to 36 |
| Loans on real property | Lose 40% of what was destroyed off their collateral. 3% fall behind for each 1% destroyed, other loans half that, a quarter at most; nine in ten catch up |
| The bank's offices | Shut for one month from 2% destroyed and three from 20%. Repairs insurers do not pay, and $25,000 each to clear up |
| A company that fails | One in a hundred a year. Down for one to three months from the month after. Three months of a platform's fees, or a quarter of what was paid to open with it, and $10,000 at the least |
| Who takes nothing | Servicing, trusts' loans, community holdings, trusts and wealth, swaps; leases, title and mortgages feel it through jobs and closings |

### Shared shocks worked examples

Since 30 December 2026 the bank of this example is held to its board's limits (Phase 9 review, 2.5): it lends less in some months from the sixth after the storm on, which moves its loans and deposits, and a
little of its county's, in the first table, and the year's net income in the second. The storms and the repairs are as they were; three cents on the failure are an older change.

**One storm.** A tenth of the home county's buildings, in month 6. The struck game less the same without the storm:

| Months after | Unemployment | Income | County deposits | County business loans | The bank's deposits | The bank's loans | Other banks' loans behind |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 0 | +5.0 points | −10.0% | −$1.62M | +$7.70M | −$1.10M | −$0.19M | +$437.12M |
| 3 | +4.4 | −8.1% | +$61.41M | +$0.13M | +$1.28M | −$8.60M | +$55.46M |
| 9 | +3.4 | −5.3% | +$189.56M | +$5.87M | +$2.79M | −$6.65M | +$11.65M |
| 24 | +1.8 | −1.8% | +$68.13M | +$11.22M | −$7.90M | −$4.14M | +$5.04M |
| 36 | +1.1 | −0.8% | −$27.39M | +$26.74M | −$7.79M | −$1.25M | +$3.44M |

The money comes for nine months and is gone by month 36. What stays under the calm game then is the people who left for want of jobs.

**A storm and a supplier in one month.** A twentieth of the home county, and the provider of the bank's core, beside the game with neither:

| Month 6 | Repairs and clearing up | The failure | Retail satisfaction | Marks against vendor risk | Net income of the year |
|---|---:|---:|---:|---:|---:|
| The storm | $45,670.01 | — | −2.98 | 0 | −$15,904 |
| The supplier | — | $22,402.44 | −2.98 | 1 | −$13,865 |
| Both | $45,670.01 | $22,402.44 | −5.96 | 1 | −$22,660 |

Each is paid once, and the lines stop for one month and not two.

**As drawn.** On the stormy coast six storms strike in 24 months, in months 1, 14 and 15, each taking 0.4% to 0.8% of the buildings of one to three counties. None is large enough to shut an office.

### Shared shocks in the standard game

The standard ten-year game's results move for the first time since Stage 27, on the owner's word (9.33.2). Storms strike a county of the bank in five months, and no company it relies on fails, so that
switching suppliers on moves nothing in it.

| | Before | With storms and suppliers |
|---|---:|---:|
| Hash at 24 months | `f83a3d6d581c357b` | `8e3a52ae74803e89` |
| Hash at 120 months | `993d6f234de26eb9` | `be67fe331b72f21d` |
| Net income, quarter to month 36 | $83,920.47 | $53,287.59 |
| Release of the tax reserve, month 45 | $417,758.22 | $415,221.57 |
| Net income of year 5 | $1,946,862.90 | $1,987,472.15 |
| Provisions, ten years | $13,959,384.45 | $15,208,415.76 |
| Net income, ten years | $9,215,924.10 | $8,093,531.53 |
| Assets at the end | $383,685,392.32 | $391,990,116.34 |
| Loans at the end | $205,978,040.85 | $208,840,824.05 |
| CET1 at the end | $37,715,924.10 | $36,593,531.53 |
| Alerts | 122 | 133 |

Neither correction round moved any of them, and the final code with both switched off gives the column before to the last digit. `evidence/s33-standard-off.md` on `phase-9-checkpoints`.

**The older examples.** Nearly every `--*-example` run prints other figures than its section of this file, since these games share a seed in which a supplier fails in the first month. Those that do not are
`--business-example`, `--group-example`, `--loan-market-example`, `--mortgage-example` and `--abl-example`, which plays with no company failing. The sections keep the figures of their own stages. With `suppliers.drawn` false all but the insurer's print them again.

### Stage 33 verification

Phase 9 Stage 33, 25 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm sim:run --shocks-example
pnpm exec vitest run packages/config/test/shocks packages/sim/test/shocks
pnpm exec vitest run packages/sim/test/save.test.ts packages/sim/test/economy-game.test.ts
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints
```

| Check | Result |
|---|---|
| Switched off, the game before | The final code with both off: the standard game's two hashes of Stage 32 at 24 and 120 months, and every figure of its table. On the joined version, both off: three seeds of 60 months on a stormy coast, a group with an insurer and an agency for 36, ten months on the supplied data, and their forecasts, all the same to the last bit |
| Early review of units 1 and 2 | Failed on two findings, and found no wrong cent. No test struck a loan of which others hold a part: with a led credit's storm taken out all 46 tests passed. And interest missed was not all paid, 53% of it, which nobody had said. By hand: 300 years of storms at the shipped odds (295.2 county strikes a year against 298.8), 208 plays of orders on offices around a storm, the allowance rebuilt within 0.01%, and half the home county destroyed for 48 months. `evidence/s33-e1-report.md` on `phase-9-checkpoints` |
| Its correction and recheck | Passed. Led, titled and SBA loans struck and followed to their end, the interest test exact, and a month marked as given refused where the journal shows a storm. 192 good saves opened, none refused. `evidence/s33-e1-recheck.md` on `phase-9-checkpoints` |
| Joined onto Stage 32, on GitHub: run 51850523822, tree d41fdb67 | 4,843 tests in 349 files, 4,766 passed; the other 77 are figures moved by a supplier in the first month, and pass with suppliers off (run 51851674379, where 15 cases about suppliers themselves fail, as they must). 87 of 88 browser tests: one looked for the old sentence of the Disasters screen. 65 runs of long play, 44 of them lines whose companies fail at 60% a year, none bad. All 85 deliberate errors caught. Every fixed check passes, the profit by month 36 among them. `evidence/s33-suite-e.md` and `evidence/s33-suite-off.md` on `phase-9-checkpoints` |
| Older tests set again, on the owner's word | 17 files, one cause, no assertion dropped. Beside them the asset-based lending bench plays with no company failing, one credit is asked at 4.99 times the bank's limit in place of 5, one test takes the size of a sum that rounded to −0, and the browser test looks for the new sentence. `evidence/s33-older-tests.md` on `phase-9-checkpoints` |
| Full review, money, capital and "once" | Failed on two findings. A partner's line approved and never opened paid $20,000 for its company's failure. And the joint table had no row for the reinsurer, other banks, satisfaction, sold and led parts, the processor and rebuilding loans: a processor given an outage in every storm failed no test. By hand to the cent: a group's storm month on two seeds and three storms, the insurer's $253,270.64 and two storms of $419,352.08, three platforms' failures, the processor's credits and repair, and 70 months of a group with half its home county or more destroyed three times. `evidence/s33-q1-report.md` on `phase-9-checkpoints` |
| Full review, who relies on whom, saves, forecasts, tests | Failed on four findings, none of which corrupts a book. An agency's second carrier was in no register. A failure that cost the bank nothing could be cut from a save. A merchant line stopped in the month of the failure, one month early. And the rule that stops a line could be taken out of 13 lines with no test failing. 18 kinds of line played through failures with every general order, and 576 good saves opened, none refused. `evidence/s33-q2-report.md` on `phase-9-checkpoints` |
| Correction round 1 of 2 | All six mended. A line relies on nobody until its opening is paid. The joint table has 18 rows of owners and 30 desk files that take nothing, each with its part or its reason, and traces five games to the cent: the group, a reinsurer that bears something, a processor at work, a credit led, and the same with a part sold by title. Both of an agency's carriers are in the register. A save proves each failure by its draw, played for 40 months at 70% a year in four games, saved and loaded every month. The month of a failure is worked in the five lines that lost it. Thirteen more desks are stopped beside a twin that goes on. 24 new deliberate errors, 109 in all; these and eight whose lines changed were caught, two of them once a test was made stronger. Both switches off, the game is Stage 32's to the last bit still. No figure of `shocks.json` changed. `evidence/s33-u3-handoff-b.md` on `phase-9-checkpoints` |
| Recheck of round 1, first half: money, the joint table, older tests | Passed, after one more change. Both findings mended: a reinsurer's storms of $1,524,612.80 and $1,731,960.91, a processor through three storm months, a led credit and a part sold by title, each to the cent by the reviewer's own reckoning. But an agency's second carrier now fails in month 35 of the older tests' game and stopped three of its scenes and moved a fourth: the invented carrier was renamed, no expected figure changed, and the test that needs the failure keeps it (9.33.8). By script over the 17 files, figures alone differ. `evidence/s33-q1-recheck-b.md` on `phase-9-checkpoints` |
| Recheck of round 1, second half: the register, saves, the month of a failure, the new tests | Passed. Some 2,240 good saves of random games in 15 kinds of line, 314 failures among them, none refused; 307 standing failures taken out one by one, all refused. The merchant line earns $10,568.05 in the month of the failure, as its twin. The 13 errors that no test had caught are all caught. `evidence/s33-q2-recheck.md` on `phase-9-checkpoints` |
| The corrected version on GitHub: run 51859310517, tree 1c62d6b6, the version the last review read | 4,881 of 4,886 tests: four were the scenes of the renamed carrier, one the golden game still to be set. Long play none bad, all 109 deliberate errors caught. `evidence/s33-suite-g.md` on `phase-9-checkpoints` |
| Last review of the whole, by a fresh session | Failed on missing tests alone: no wrong cent, save or rule. What a projection goes on with after a storm, and offices shut in the very month the seed strikes, could be taken out with no test failing, and so could four smaller rules. Its own play: county money over 48 months to a millionth of a dollar, three games of about ten years on the supplied data with a group, 9 storms at home, one of them shutting the office, 7 random games of 273 months with everything together, 114 altered fields and 25 missing rows refused, and no good save refused. `evidence/s33-final-review-1.md` on `phase-9-checkpoints` and `evidence/s33-final-review-1-correction.md` on `phase-9-checkpoints` |
| Correction round 2 of 2, tests alone | No source, config or figure changed. The eight points each have a test, the projection's in `shocks-projection.test.ts`. Then every line changed outside `src/shocks` was taken out alone, 84 errors: ten got through and have a test now. Four lines no test can tell apart are named. 99 new deliberate errors, 208 in all; 98 caught at once, the last by a case added on GitHub's result. `evidence/s33-u3-handoff-c.md` on `phase-9-checkpoints` |
| Final verdict | PASS for the whole stage by the same fresh reviewer, on 054e0f5a. Source and config the same as in the version it had reviewed whole. Its thirteen rules, taken out alone, and nine together: each caught by the test meant for it. Ten sampled from the sweep and five of its own in no list: caught. The expected figures are the tests' own reckoning; those of a projection are held within bands, a single month from 0.4 to 1.4 of the hand figure and the nine together from 0.75 to 1.25. `evidence/s33-final-review-2.md` on `phase-9-checkpoints` |
| W13, three alternating pairs, on the coordinator's machine alone | Passed. Forecast 192, 177 and 184 ms before, 181, 192 and 186 after: median 184 → 186 (+1.1%). Preview 209, 198 and 199 before, 198, 201 and 207 after: 199 → 201 (+1.0%). Mean month 837 → 864 ms (+3.3%), slowest quarter-end 1,142 → 1,205 (+5.5%). All six runs missed the strict 150 ms, before the stage as after it (STATUS open item 6). `evidence/s33-w13.md` on `phase-9-checkpoints` |
| The version with the pins set, on GitHub with the chain | Passed, run 51861739507 on tree e79988e9: 4,887 tests in 350 files and 88 browser tests, each exactly once, lint and types; 43 runs of long play, 22 of them lines whose companies fail at 60% a year, none bad; all 109 deliberate errors; all fourteen steps. All 43 older examples ran: 9 print what they did, 34 differ by the cause named above, the insurer's by its storms. `evidence/s33-suite-i.md` on `phase-9-checkpoints` |
| The final version on GitHub: tests alone added since, so that the chain is not run again (the owner, 9.33.48). Every unit test, types, lint, 208 deliberate errors | Passed, run 51867382257 on tree e015e2ff: 4,906 tests in 351 files, each exactly once, types, lint, and all 208 deliberate errors caught. The run before it, 51866274249, passed 4,905 tests and let one error through, a list of neighbours kept when the map is another; `shocks-draw.test.ts` has a case for it. A script shows that nothing but tests and records changed since the chain |
| The timed ten-year game, by itself on the coordinator's machine | Passed. A forecast of 24 months 202 ms (a stage may take 225), a preview 233 (450), mean month 866 (2,250), slowest quarter-end 1,234 (4,500), the save 26.8 MB (40). The nation's table of storms costs 36 to 79 ms once for each calendar month, in the first year alone. `evidence/s33-timed.md` on `phase-9-checkpoints` |
| Checks on GitHub | They run on the pushed commit, so the result is in the DONE record on `phase-9-checkpoints` and in STATUS with the next stage |

## Four repairs of losses and capital

Stage 34, part 1. No command is new. The rules are the bank's in every game: what a loan that falls behind costs and pays, how a home being built is lent on, and what the bank's own companies owe.

| | Before | Now |
|---|---|---|
| A loan one payment behind | No reserve | The lifetime reserve of a paying loan |
| A borrower who catches up | One month's interest, however long behind | All of it, half a month at each end, at each month's rate |
| Those who hold a part (led, sold by title, SBA) | The same one month | Their share of all of it, once |
| A home construction loan kept one by one | Recorded whole, with a twelfth lent | Recorded at what is lent, beside its commitment |
| What the bank's own companies owe, and their allowance | Out of the bank's risk-weighted assets and average assets | In them |

**A home being built, on the supplied data.** A bank in California told to offer such loans stopped in month 19, with $1,118,756.91 on record of a cohort that had $93,229.74 lent, twelve times as much. Three banks opened in three ways did so; all three now play their 36 months with every check on.
In the player's build, without the checks, an invented bank played on: over 36 months its record had $1,251,342.59 too much of loans behind, its charge-offs came out $602.39 too low, and it lent $224,844.73 less in all.

**What the bank's companies owe.** With one team and a first bill unpaid, a community development corporation now lowers its bank's total ratio by 0.11 of a point. With twenty teams and four months of bills the ratio is 160.4% where 182.8% was shown.

### Each repair apart

The standard ten-year game. Repairs 3 and 4 give the hashes and every figure of the third column again.

| | Stage 33 | The reserve | And the interest |
|---|---:|---:|---:|
| Hash at 24 months | `8e3a52ae74803e89` | `9d39e5b86fd4fcc1` | `9aaa62698bcc7af5` |
| Hash at 120 months | `be67fe331b72f21d` | `26ef2cc29c5892f4` | `82fa7f8c5c0cf6d1` |
| Net income, quarter to month 36 | $53,287.59 | $53,382.82 | $60,437.16 |
| Release of the tax reserve, month 45 | $415,221.57 | $415,471.13 | $415,839.27 |
| Net income of year 5 | $1,987,472.15 | $1,996,120.00 | $2,009,625.57 |
| Provisions, ten years | $15,208,415.76 | $15,280,422.38 | $15,280,705.01 |
| Net income, ten years | $8,093,531.53 | $8,025,148.28 | $8,352,598.90 |
| Assets at the end | $391,990,116.34 | $392,000,120.13 | $392,134,009.63 |
| Loans at the end | $208,840,824.05 | $208,840,795.66 | $208,847,367.46 |
| CET1 at the end | $36,593,531.53 | $36,525,148.28 | $36,852,598.90 |

Invented games, each figure the change from the step before; repairs 3 and 4 change nothing but in the last two:

| | Before | The reserve | The interest | Construction |
|---|---:|---:|---:|---:|
| Fixed economy, 120 months: allowance | $1,387,089.31 | +$17,698.68 | +$199.55 | 0 |
| Paid on catching up, all months | $335,708.62 | −$15.40 | +$295,596.39 | 0 |
| Net income, all months | −$4,487,719.90 | +$63,623.38 | +$88,630.33 | 0 |
| Moving economy, 120 months: allowance | $2,200,868.98 | +$19,307.37 | −$43.26 | 0 |
| Paid on catching up, all months | $287,695.70 | +$0.11 | +$163,661.33 | 0 |
| Net income, all months | −$7,131,590.42 | −$17,551.70 | +$177,944.08 | 0 |
| Three counties, 60 months: allowance | $2,213,259.73 | +$122,282.40 | +$114.40 | 0 |
| Home construction, 36 months: loans behind | $1,829,321.45 | 0 | +$0.01 | −$1,251,342.59 |
| A bank with a community company, 40 months: net income | −$2,677,789.17 | −$11,445.18 | +$14,345.70 | 0 |

The reserve costs the fixed economy about $9,000 to month 92. It then comes out ahead because a yearly test for lean staffing and the release of the tax reserve fall in other months, which is not the rule's doing.

### Which holdings collect all they missed

| Holding | Now |
|---|---|
| Loans in the pool; loans kept one by one, led, sold by title, SBA, bought | All, once, and the holders for the same months |
| Loans sold whole and collected by others | All their months, at the rate of the month they catch up |
| Own cards and leases | They already did |
| Community development loans | They never catch up |
| Asset-based, fund and bank lending | All up to three months; not once a loan has stopped accruing. The rest of Stage 34 |
| Warehouse parcels, securitized pools | Not. The rest of Stage 34 |
| Home loans serviced for others | The investors' own; the bank earns no fee for the months missed. The rest of Stage 34 |

*Since the rest of Stage 34* the last three rows collect all they missed too (9.34.28), and the companies' allowance is out of the leverage ratio's assets again (9.34.54).

### Stage 34, part 1 verification

26 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm exec vitest run packages/sim/test/reserve-missed packages/sim/test/interest packages/sim/test/construction-draws packages/sim/test/owned-company
pnpm exec vitest run packages/sim/test/save.test.ts packages/sim/test/economy-game.test.ts
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints
```

| Check | Result |
|---|---|
| Early review, by an independent session | Construction and capital passed. The reserve failed on tests alone: no home loan, card or title worked by hand. Interest failed: investors in SBA loans were paid one month, or two from 60 days, however long the loan had been behind. By its own ledgers: seven games of 45 to 48 months loan by loan, five kinds of owned company for 48 months, no cent out; each repair apart to 120 months. `evidence/s34-p1-review.md` on `phase-9-checkpoints` |
| Its correction, first round | Both mended: a 30-year home loan, a second lien and a card by hand, a title beside the same title all paying, and SBA investors at 30, 60 and 90 days, one to five months behind |
| First recheck | The repairs passed. A new check of saves failed: it refused good saves after another loan of the cohort had its rate cut, in 12 of 16 seeds of a made case and in none of 2,736 ordinary months. `evidence/s34-p1-recheck.md` on `phase-9-checkpoints` |
| Its correction, second round, and recheck | The check taken out, the case tested, and the same mistake looked for elsewhere and not found. Passed: 168 monthly saves of that case and 360 of three ten-year games load. `evidence/s34-rechecks-2.md` on `phase-9-checkpoints` |
| Last look, on Stage 33 as committed | Passed on the version to be committed. A storm's late loans by the reviewer's own ledger over 54 months, to the cent; 16 older test files read whole, expected figures alone changed; the 86 hashes right; Stage 33's 16 files of storms and suppliers pass with the repairs. It played the standard game itself, with the hash above. `evidence/s34-p1-last-look.md` on `phase-9-checkpoints` |
| The long games of the repairs, on GitHub | Five standard games, Stage 33's and one after each repair: the table above. With all four every fixed check passed: both backtests, failures, operations, runs, stress, credit and the opening quarter |
| Older tests set again, on the owner's word | 17 files, each figure with its old one and its cause. The largest: `warehouse-corrections`, cash +$4,973, interest that late borrowers now pay; `trading`, −$3,010, a bank valued 0.02% lower; `customer-derivatives`, −$619, a provision less the interest. The 86 hashes of the two reference files beside them, kept with the old ones in `golden-on-stage-33.json` |
| On GitHub with the chain: run 51869011887, tree c0ecfedc | All fourteen steps passed. 4,997 of 4,999 tests; the two others are figures of `data-services-study` and `syndication-lifecycle`, moved by the repairs and set since. 88 browser tests, lint and types. 18 runs of long play: twelve seeds of 60 months with sales, workouts and rate cuts, five kinds of owned company for 60 months, and the steps apart, none bad. All 45 deliberate errors caught. 44 examples ran, 8 print what they did. `evidence/s34-suite-p1b.md` on `phase-9-checkpoints` |
| W13, three alternating pairs, on the coordinator's machine alone | Passed. Forecast 158, 169 and 163 ms before, 163, 174 and 180 after: median 163 → 174 (+6.7%). Preview 179, 190 and 180 before, 185, 193 and 189 after: 180 → 189 (+5.0%). Mean month 823 → 828 ms, slowest quarter-end 1,103 → 1,156 (+4.8%). All six runs missed the strict 150 ms, before as after (STATUS open item 6) |
| The timed ten-year game, by itself on the coordinator's machine | Passed. A forecast of 24 months 194 ms (a stage may take 225), a preview 220 (450), mean month 836 (2,250), slowest quarter-end 1,131 (4,500), the save 26.8 MB (40) |
| The final version on GitHub | Passed. Chain, run 51869011887: 14 of 14 steps, 88 browser tests, 18 runs of long play, none bad, 45 of 45 deliberate errors, 4,997 of 4,999 tests. The two: a study's figure that repair 2 moves (251,854 accounts to 251,837), and a price the test had rounded twice, held since to what rounding can explain (9.34.6). Then, tests and records alone changed, run 51870770804: 4,999 of 4,999 tests in 356 files, types, lint, 45 of 45 errors |
| Checks on GitHub | They run on the pushed commit, so the result is in the DONE record on `phase-9-checkpoints` and in STATUS with the next commit |

## Industry and group reconciliation

Stage 34 but for its [first part](#four-repairs-of-losses-and-capital). `pnpm sim:run --industry-lines-example` (about 15 seconds) follows five invented banks in three invented counties:
where every fee dollar they filed stands, two years by business beside the same game with the switch off, a boom and a bust, a start, a wind-down and an agency of the player's taking from the same clients.
`pnpm exec tsx bin/loan-market-filings.ts --years 10 --seed FAILURES-1`, from `packages/sim`, sets the loan market's volume, prices and gains beside the mortgage banking income the banks filed.

### The other banks' businesses

Before, a bank's fee income was one filed share of its assets. A bank that kept its profits earned ever more fees without one new customer.

| Business | Banks with it at the opening | What moves it | Paid away of each dollar / for people |
|---|---:|---|---|
| Account charges | 4,132 filed some | Its domestic deposits, which the deposit markets clear | none / none: offices and tellers carry it |
| Trust | 411 | Client assets, won in one national contest | 15% / 35% |
| Brokerage and insurance | 1,832 | The wealth and premiums of the households of its counties | 35% / 25% |
| Mortgage banking | 2,247 | Home lending in its counties and in the nation, and how brisk it is | 30% / 35% |
| Trading | 95 | Its trading assets, which stand still | 20% / 15% |

What no column of the filings tells apart stays a share of assets, with its reason. The banks' own counts of trust are of those that also filed their client assets.
Clients choose each month by each bank's standing and by how it is liked. What the player's desks win comes off the banks and the outside providers once, and goes back the same way.

**A boom and a bust**, one invented home lender, dollars a month. Requests go to half as much again for a year and then to half the usual:

| Month | Asked for | Earned | Paid away | People | Of them severance |
|---:|---:|---:|---:|---:|---:|
| 0 | $7,687,338 | $5,893,749 | $684,859 | $694,784 | — |
| 5 | $7,686,574 | $6,483,124 | $753,344 | $764,262 | — |
| 11 | $7,685,739 | $7,685,739 | $893,089 | $924,758 | — |
| 12 | $2,561,869 | $2,561,869 | $297,691 | $1,017,233 | — |
| 14 | $2,561,784 | $2,561,784 | $297,681 | $1,322,403 | $305,170 |
| 23 | $2,561,434 | $2,561,434 | $297,641 | $964,032 | $222,469 |

People can do 15% over their usual work, and a tenth more are hired each quarter. What they cannot do goes to others. When it halves the people stay to the quarter's end, then go a tenth a quarter.

**A start and an end.** Brokerage and insurance started at the same bank earns $739 in its first month, $8,720 in its twelfth and $13,575 in its last of two years, with half its people from the first day. A trust business of $8 billion of clients
wound down loses a twelfth of them each month. Its income goes from $3,156,499 to nothing in twelve months, and $903,907 of severance falls in each quarter's last.

**Four economies of twenty years**, the owner's one long comparison (9.34.26), run 51881717495 on GitHub: each played without the change and with it. The group is the banks that opened at $1B to $3B, and the five are the banks both older findings name.

| Year 20, before → now | FAILURES-1 | FAILURES-2 | FAILURES-3 | FAILURES-4 |
|---|---:|---:|---:|---:|
| Five banks' share of the group's fees | 75.399% → 20.077% | 80.412% → 33.210% | 76.622% → 23.421% | 82.319% → 32.520% |
| The group's fees | $103.0B → $29.8B | $92.5B → $29.4B | $108.4B → $32.4B | $97.8B → $28.3B |
| The group's return on assets | 2.794% → 1.618% | 2.643% → 1.193% | 2.889% → 1.636% | 3.463% → 1.802% |
| All banks' return on assets | 1.646% → 1.551% | 1.195% → 1.108% | 1.570% → 1.493% | 1.593% → 1.508% |
| Banks that earn over 3% | 86 → 94 | 54 → 67 | 86 → 94 | 92 → 114 |

In year 1 the five hold 29.8% to 30.2% now, and 30.8% to 31.0% before. It then stays between 20% and 34%, where it had grown in every five years to three quarters and more. More banks earn over 3% at the end than before, on all four. By year they were:

| Banks that earn over 3%, before → now | Year 1 | 5 | 10 | 15 | 20 |
|---|---:|---:|---:|---:|---:|
| FAILURES-1 | 77 → 76 | 59 → 58 | 85 → 87 | 72 → 78 | 86 → 94 |
| FAILURES-2 | 69 → 69 | 72 → 78 | 61 → 69 | 59 → 75 | 54 → 67 |
| FAILURES-3 | 70 → 70 | 83 → 92 | 64 → 66 | 68 → 68 | 86 → 94 |
| FAILURES-4 | 85 → 85 | 53 → 55 | 79 → 93 | 99 → 112 | 92 → 114 |

They are counted and not tuned: no figure was changed for them.

**The two rules by which clients choose**, on FAILURES-4 at year 20, before people, starts and ends were built. By what each bank holds now, the first rule, the five had 40.438% of $34.8B and the group returned 1.932%; by standing, the second, 34.356% of $28.5B and 1.814%.
The run of the first is what drew attention to it, and the owner decided for the second (9.34.27).

**Both older findings reconciled.** Phase 7.5 found 82.94% and Phase 8 83.032% of $100.879B, on the code of their day. This stage's base gives 82.319% of $97.8B: the same five banks and the same cause.

- **Volume and yield.** Bank 4152 earned $65.9B of it. It lives on home lending and pays no dividend, so that its fees, a share of assets, were fed by its own profits: its assets had come to $191.9B. They come to $16.3B now, and its fees to $0.17B. It earned $695M on homes in year 1 and $130M in year 20, since it spends less on
  marketing than it filed and is chosen less.
- **Costs and payouts.** Its costs go from $20.3B to $0.66B. What is paid away now moves with income at once, and people follow by the quarter.
- **What is left.** Bank 2931 earns $6.9B where it earned $12.3B. Its home lending grows with homes' value and its own marketing, and $3.1B of the $6.9B is "other" income, which still grows with its assets, as does $0.67B of the $0.81B of a third bank.

**Starts and ends on the supplied banks**, ten years of one seed: trust from 411 banks to 458, brokerage and insurance from 1,832 to 1,948, mortgage banking from 2,247 to 2,341. None closed one for its losses. In the full review's two longer games two wind-downs had begun by year 9, and the first of the other in year 19 (STATUS open item 112).

**The loan market beside the filings**, ten years of FAILURES-1, what the other banks sold, a year:

| | Sold | Of it to buyers outside the banks | Over face | Gained | Lost |
|---|---:|---:|---:|---:|---:|
| Car loans | $27,847.1M | $24,414.6M | −0.36% | $248.8M | $348.7M |
| Personal and other consumer loans | $22,874.5M | $20,553.5M | −6.22% | $30.1M | $1,453.6M |
| Business loans | $2,604.3M | — | −2.30% | $10.9M | $70.7M |
| Home loans | $2,586.3M | — | −4.52% | $21.7M | $138.5M |
| Of them under 4% / 4% to 6% / 6% and over | $338.7M / $1,775.3M / $472.2M | — | −8.64% / −5.80% / +3.25% | — / $4.7M / $16.9M | $29.3M / $107.7M / $1.6M |
| All kinds | $56,240.2M | $44,968.1M | −3.08% | $311.7M | $2,043.9M |

The banks filed $14,731.2M of mortgage banking income over the latest year. **The market's gains are nowhere near that, and are not the same thing:** the filing is the whole business of loans made, sold to investors and serviced, and the market is what the banks sell of the loans they hold.
It grows from $0.5B in the first year to $181B in the tenth, nearly all of it car and consumer loans, and it loses money on them as a whole. Its price and its volume are Phase 12's (STATUS open item 27).

### The group

**Common costs.** The accounts now charge each company's line what its people and work weigh in the bank's pools. The studies print what they printed; what "a company would carry" is what it is charged:

| Study, base case | On its own costs | Charged, by revenue | Charged, by risk weight |
|---|---|---|---|
| Investment bank: mandates to break even | 9 | 14 | 13 |
| Insurer: premium | $11.0M | none two teams can see to | $19.3M |
| Title, with policies: files a month / earned back | 8 / month 7 | 25 / never | 24 / month 73 |
| Processing: accounts / earned back | 129,318 / month 75 | 251,837 / month 105 | 238,396 / month 101 |
| Community desk, paid into funds / earned back | $20.85M / month 89 | $65.75M / never | $69.54M / never |

Every miss of a band is kept. Processing had two kinds of shared basis and has one: of its 54 cases 45 pay their way by the end of ten years, 23 are earned back and 18 need more accounts than the band.
The community desk's figures moved from $21.9M and month 94, $69.1M and $73.1M, since a share of a fund is no longer charged for a right to repay early that it has not.
The worked examples of older stages move for the same one cause, and keep their stage's figures in their sections. The municipal company's line loses $2,230,895 a year where it lost $1,369,084, with $856,322 of common costs; the investment bank's $645,102 earned becomes $661,464 lost with $1,240,159; the title company's valuation reads a loss of $868,722 where it read $59,060; the processing line loses $190,821 by revenue where it lost $49,337.
Of the 44 examples 13 print what they did, and the others differ for the most part by the other banks' fees.

**Capital**, invented banks a year after each line opened:

| Line | Owed | Set aside on loans | Tangible equity ratio, before | Now |
|---|---:|---:|---:|---:|
| Merchant services | $93,881.55 | — | 30.0372% | 30.0039% |
| Leasing | $30,934.82 | $1,695.00 | 46.9426% | 46.9168% |
| Community development | — | $1,619.55 | 38.4445% | 38.4445% |
| Securitization and swap offices | — | — | 39.7230% and 36.3818% | the same |

Where the 1.25% limit does not bind, the community corporation's allowance lifts Tier 2 from $466,688.40 to $468,310.75. The leverage ratio's assets no longer hold that allowance, which part 1 had put there.

**Orders, tax and exits.** All 21 kinds of company were played with every order in every state. What is signed settles, but for news of the month. Each pays tax only from its cash, restarts without paying its opening again, lets go only whom its cash covers, and sends home its last cent.

**A promised payment.** An invented bank with $48,695 less than nothing after its bills had $250,000 due to a fund in month 23. It waited, and the desk was suspended the month after. Now it is paid from the bank's lines in its month, and the bank ends the game owing $1,070,983 where it owed $820,594.

### Stage 34 in the standard game

The second time in the stage that its results are set (9.34.24). Its bank has no company and no desk, so all of it is the other banks'.

| | After part 1 | Now |
|---|---:|---:|
| Hash at 24 months | `9aaa62698bcc7af5` | `a6683bd91722f854` |
| Hash at 120 months | `82fa7f8c5c0cf6d1` | `51a5881f26086403` |
| Net income, quarter to month 36 | $60,437.16 | $60,404.54 |
| Release of the tax reserve, month 45 | $415,839.27 | $415,643.11 |
| Net income of year 5 | $2,009,625.57 | $2,009,179.90 |
| Provisions, ten years | $15,280,705.01 | $15,269,934.62 |
| Net income, ten years | $8,352,598.90 | $8,343,308.38 |
| Assets at the end | $392,134,009.63 | $391,766,367.65 |
| Loans at the end | $208,847,367.46 | $208,667,162.36 |
| CET1 at the end | $36,852,598.90 | $36,843,308.38 |

### Stage 34 verification

Phase 9 Stage 34, the rest, 26 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm sim:run --industry-lines-example
pnpm exec vitest run packages/config/test/industry-businesses packages/sim/test/industry-lines packages/sim/test/industry-catalog
pnpm exec vitest run packages/sim/test/orders packages/sim/test/office-cured packages/sim/test/exits-all-lines packages/sim/test/common-costs
pnpm exec vitest run packages/sim/test/group-totals packages/sim/test/interest-desks packages/sim/test/owned-company packages/sim/test/promised-lines
pnpm sim:run --months 120 --industry --planning --profitability --span trailing --checkpoints
```

| Check | Result |
|---|---|
| Switched off | The final code gives part 1's two hashes of the standard game, at 24 and 120 months. At the unit, the game before to the same hash at 1, 12 and on to 120 months. In the full review, part 1's game over 48 and 40 months. Both backtests and the severe recession print the same but for the time a month took |
| The other banks' fees | 4,249 banks: every filed dollar in one place, exactly. The first month of a game is the filed one to the last bit |
| Early review of the businesses | Failed on three findings: what an agency won came off nobody in counties where the banks filed little, the link to the engine had no test (19 of 22 deliberate errors survived), and 21 of 23 altered records loaded. Mended and passed. `evidence/s34-u3-review.md` on `phase-9-checkpoints` |
| Early review of their people, starts and ends | Failed on three findings: the second year of growth was judged, trust started at half the frozen odds, and three rules had no test. Mended; then failed once more on a good save refused after a growing business met a bought one. Mended and passed. `evidence/s34-u37-review.md`, `evidence/s34-rechecks-2.md` and `evidence/s34-u37-pass.md` on `phase-9-checkpoints` |
| Early reviews of missed interest, capital and promised payments | Passed, each with small additions made since. Missed interest: 16 games by borrower, charged = paid + owed + never owed to the cent, 80 pools, 221 altered cents refused. Capital: five lines for 30 months by hand from both ledgers. `evidence/s34-u5-interest-review.md`, `evidence/s34-u6-capital-review.md` and `evidence/s34-u6-promises-review.md` on `phase-9-checkpoints` |
| Joined | Five units on part 1. One fault that only the join had was mended: a good save refused where a swap desk's dealer had failed that another line names too. Some forty files that two units changed were read for one rule written twice, and none was found |
| Full review, money, the other banks, costs and capital | Passed. 20 years of FAILURES-4 and 12 of FAILURES-2, 1.6 million bank-months, none bad; 8,700 family lines at the opening; 82 forced failures and 464 in a turbulent game, no income lost or doubled; four groups of five companies of 18 kinds for 144 months by its own sums. `evidence/s34-full-review.md` on `phase-9-checkpoints` |
| Full review, orders, exits, who decides, saves | Failed on one finding, inherited: a restart was accepted as signed and stopped at the same month's lock on five kinds of line (broker-dealer, adviser, agent cards, own cards, trust), a month lost and no money. Right: 7,284 pairs of state and order, 3,170 saves, 20 random groups for 1,218 months, 1,410 changes of who runs staffing. The same evidence |
| On GitHub: run 51877973594, tree 36733b50 | 5,431 of 5,461 tests in 383 files. Of the other 30, 28 hold figures to be set again and two are scenes of asset-based lending. 88 browser tests; every fixed check; 119 runs of long play, none bad; all 332 deliberate errors caught. The ten-year game waits for its new pins alone. `evidence/s34-suite-n1.md` on `phase-9-checkpoints` |
| Older tests set again, on the owner's word (9.34.33) | 89 figures and one list in 12 files, each with its old figure and its cause: 70 for the other banks' fees alone, the rest for common costs, missed interest, the right to repay early and layoffs. Two scenes of asset-based lending: its owners put in $850,000 in month 56, since the bank no longer had the capital to renew a file, and the board lowers its floor on liquid assets in month 33 of the 36-month test, with a second run where it does not and every refusal gives its reason. A script shows that nothing else differs, and that no expectation was removed or loosened. `evidence/s34-rest-older-tests.md` on `phase-9-checkpoints` |
| The long games, on GitHub: run 51881717495 | The four economies and the loan market above, each to its end. `evidence/s34-four-economies.txt` on `phase-9-checkpoints` |
| Correction round 1 of 2 | One list of bars for a restart or a renewal at the signature and at the lock. The test over every line found two more that had needed it: a line that settles for others, restarted while an outage lasts, and a lessor whose vendor has left. The view of a stopped company shows what its bank can spare over the floor on liquid assets, and a refusal carries its reason. A setup within the last cent of tax owed was signed and would have been refused: mended. `evidence/s34-u4-handoff-c.md` on `phase-9-checkpoints` |
| Recheck of round 1 | Passed: restarts on the five kinds of line and in 18 random groups for 731 months, 260 orders settled and none failed; the view, the reasons and the 36-month test. Failed on one line: at a quarter's end the tax due on a company's setup is taken from cash and not from liquid assets, rare and no money lost. `evidence/s34-rest-recheck-1.md` on `phase-9-checkpoints` |
| On GitHub after round 1 and the older tests: run 51888722974 | All 5,523 tests in 385 files, each exactly once; types and lint; 349 of 349 deliberate errors caught. Before round 2's mends. `evidence/s34-suite-n4.md` on `phase-9-checkpoints` |
| Correction round 2 of 2, first half | The 20-year game stopped in month 73 of its second seed: an agency suspended by an examiners' report after the month was locked, with policies up for renewal, counted its customers by one rule and its policies by another, and its books were refused. Older than the stage. Its standing is settled first now, and 41 lines, 20 at the bank and 21 companies, are played through a month with the worst report after the lock |
| Correction round 2 of 2, second half | Tax due at a quarter's end comes off the bank's liquid assets as well as its cash before a company's setup is judged. An add-on's restart or renewal is asked the bars of the desk it is part of, down the chain, and a desk may not be told to close in the month its add-on restarts (9.34.96). Save 118 and rule 61 stand, and the pinned games are the same |
| Recheck of round 2 | Passed. Eight quarter ends: with no room left after the tax none of 8 setups is signed, with room all 8, a cent under it accepted and a cent over refused in 16 of 16. 14 of 14 pairs of add-on and desk, each order first; no refused restart would have run on. One small thing is STATUS open item 122. `evidence/s34-rest-recheck-2.md` on `phase-9-checkpoints` |
| One group under every shock | 16 tests: an insurer, a title company, a processor, an agency and a community corporation, with swaps and leasing at the bank. Seven shocks, each for a month beside a twin: a storm at home, a storm next door that ruins the insurer, the core's provider, a recession, a run, a fraud, a consent order. Every entry the twin lacks has its cause named, and a company not named is its twin's to the cent. All seven in one month come to the same sums once each, and no entry to more than 1.1 times its parts and $100, a bound chosen after the figures were seen. A bank fails and a branch is sold in a storm's month. Three companies send all home with the core down and the insurer seized. `evidence/s34-u8-handoff.md` on `phase-9-checkpoints` |
| Four games of 20 years, a bank that opens nine lines on the supplied data, on GitHub: run 51893466206, tree 7c11ef06 | 240 of 240 months in all four, none bad: every invariant each month, a save and a load each year and each quarter of the last two, and two forecasts beside the year played. **They do not show nine lines at work for twenty years**: see the table below. `evidence/s34-long-games-summary.md` on `phase-9-checkpoints` |
| Fresh last review of the whole | Failed on one finding, older than the stage: while the opening payment of an agency, a municipal desk or a community corporation was signed beside an insurer at work, with no service desk, the forecast's copy was refused until the month was played. The game, its months and its full save were sound. Right: 27 random groups for 1,327 months, over 6,000 sums of its own ledger, 78 games of staffing handed over, two long games of 108 months, 41 older files written anew, some 1,750 combinations of orders on the trust and treasury desks. `evidence/s34-rest-final-review-1.md`, `evidence/s34-rest-final-review-2.md` on `phase-9-checkpoints` |
| Correction round 3, by the owner's word (9.34.97) | One line in `game/loop.ts`. Two test files, for the fault and for two older rules that had no test, and one more case for the cash half of the tax. Each rule taken out is caught |
| Final verdict | PASS by the same reviewer at cd5fee0b, subject to a green run of the whole chain, which it has (the final version, below). The bench of all four openings, a bank in Texas on the supplied data and the random game that had shown the fault all load. One commit of tests alone came after it. `evidence/s34-rest-final-verdict.md` on `phase-9-checkpoints` |
| W13 against part 1, three alternating pairs, on the coordinator's machine alone | Passed. Mean month 938, 955 and 899 ms before, 1,033, 945 and 939 after: median 938 → 945 (+0.8%). Slowest quarter-end 1,355 → 1,370 (+1.1%), preview 219 → 218. Forecast 209, 212 and 205 before, 197, 187 and 184 after: median 209 → 187, which is inside the machine's variation, and no gain is claimed. All six runs missed the strict 150 ms, before as after (STATUS open item 6). `evidence/s34-rest-w13.md` on `phase-9-checkpoints` |
| W13 against part 1 again, on the finished code | Passed. Mean month 856, 845 and 863 ms before, 902, 889 and 900 after: median 856 → 900 (+5.1%). Slowest quarter-end 1,223 → 1,329 (+8.7%), forecast 184 → 186 (+1.1%), preview 209 → 207. Both measurements stand: the second is the worse in the month and the quarter's end. Both came before round 3's line, which only an opening signed beside an insurer reaches. `evidence/s34-rest-w13-final.md` on `phase-9-checkpoints` |
| The timed ten-year game, by itself on the coordinator's machine | Passed. A forecast of 24 months 200 ms (a stage may take 225), a preview 231 (450), mean month 923 (2,250), slowest quarter-end 1,358 (4,500), the save 27.3 MB (40). `evidence/s34-rest-timed.md` on `phase-9-checkpoints` |
| The timed game again, on the finished code | Passed. Forecast 205 ms, preview 229, mean month 899, slowest quarter-end 1,343, the save 27.3 MB. The same evidence as its W13 |
| A bank with nine lines at work, month 60 | A forecast 485 ms and a month 1,822, over the budgets, with part 1 at 475 and 1,831 on the same game. The owner accepts it (9.34.94; STATUS open item 120). `evidence/s34-nine-lines-speed.md` on `phase-9-checkpoints` |
| The version before round 3 on GitHub, with the chain: run 51892112541, tree 7c11ef06 | All 5,579 tests in 386 files and 88 browser tests, each exactly once; lint and types; all 355 deliberate errors caught; long play passed; all fourteen steps, with the marks part 1 had. `evidence/s34-suite-q1.md`, `evidence/s34-rest-examples.md` on `phase-9-checkpoints` |
| The final version on GitHub, with the stage's one final chain | Passed, run 51895423132 on tree d405d7dc: 5,585 tests in 388 files and 88 browser tests, each exactly once; lint and types; all fourteen steps, with the marks of part 1 and no other; 129 runs of long play, none bad, four games of 20 years and five cases of the forecast beside an insurer among them; all 359 deliberate errors caught. GitHub shows the run as failed for the worked examples alone, whose figures differ from part 1 by design, as on the version before. `evidence/s34-rest-final-chain.md` on `phase-9-checkpoints` |
| Checks on GitHub | They run on the pushed commit, so the result is in the DONE record on `phase-9-checkpoints` |

**The four long games**, lines at work of nine, by month. What is not at work is suspended or has run off:

| Seed | 48 | 72 | 96 | 120 | 144 | 168 | 192 | 240 | A month at 120 / at 240 | Save at 240 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 9 | 9 | 7 | 6 | 6 | 0 | 0 | 0 | 1,484 / 1,571 ms | 30.1 MB |
| 2 | 9 | 9 | 7 | 6 | 0 | 6 | 0 | 0 | 2,077 / 5,217 ms | 38.6 MB |
| 3 | 7 | 9 | 0 | 0 | 0 | 5 | 5 | 6 | 1,743 / 5,288 ms | 37.4 MB |
| 4 | 7 | 9 | 9 | 6 | 0 | 5 | 5 | 5 | 1,027 / 3,671 ms | 37.5 MB |

All nine work about years 5 to 6. The insurer and the agency are then suspended nearly always, once the financial holding company standing is lost, and every line while an enforcement action stands; the leasing contract runs off. The times are GitHub's machine's. In three of the four a month at year 20 is far over its budget of 1,500 ms and the save near its own of 40 MB (STATUS open item 120).

### Dedicated screens

Stage 35, parts A to D. No command is new. The section Businesses stands after Treasury in the game, with the tabs Catalog, Active businesses, Add-ons, Partnerships,
Performance and Business health, a page for each business (`/play/businesses/line/<number>`) and the launch (`/play/businesses/start/<line>`).

| What a screen shows | Where it comes from |
|---|---|
| Every line, its ways, bars, months and costs | `engine.businessCatalog`, `businessStudies` |
| Proposed terms, reviews with their odds, what a launch comes to | `engine.launchProposal`, `launchReview`, `previewLaunch` |
| What opens a business, what is open to it, its terms | `engine.openingMoney`, `ordersOpen`, `deskTerms`, `termsAfter` |
| What is signed this month, and taking it back | `engine.signedOrders`, `withdraw` |
| Trees, agreements, results, health, break-even | `engine.addonTrees`, `partnerships`, `performance`, `businessHealth`, `breakEvens` |

- **Words, proposed terms and the figures of the screens** are in `packages/config/data/ui/`: `businesses`, `business-catalog`, `business-orders`, `launch-terms`,
  `launch-fields`, `add-ons`, `partnerships`, `performance`, `business-health` and `guidance`. No save digests them. A figure another file holds is named by its place,
  as `{months:authority.newMonths}`, and a name that is none stops the start.
- **Bounds of the launch form.** `fieldsOf` and `beyondUsual` in `packages/config/src/launch-fields.ts` hold a draft to what is usual. The engine takes what it took.
- **Browser games with businesses at work.** `openBusinesses(page, name)` in `apps/web/e2e/business-saves.ts` opens one of `apps/web/test/business-games.ts`,
  made by the engine in the test's own worker.
- **Kept rows.** Between months `state.changes` may hold rows `kept.*`: what an order signed this month replaced. Whoever wants what a month changed reads
  `monthChanges(state)`.

### Stage 35, parts A to D verification

Phase 9 Stage 35, parts A to D, 26 December 2026. Reproduce from `denovo/` with Node 24 and pnpm 12.26.0:

```sh
pnpm exec vitest run packages/sim/test/withdraw.test.ts packages/sim/test/withdraw-kept.test.ts packages/sim/test/withdraw-hosts.test.ts packages/sim/test/withdraw-random.test.ts
pnpm exec vitest run packages/sim/test/line-catalog.test.ts packages/sim/test/launch-ahead.test.ts packages/sim/test/line-history.test.ts packages/sim/test/restart.test.ts packages/sim/test/performance.test.ts packages/sim/test/break-even.test.ts
pnpm --filter @denovo/web exec playwright test e2e/businesses.spec.ts e2e/launch.spec.ts e2e/active-businesses.spec.ts e2e/add-ons.spec.ts e2e/partnerships.spec.ts e2e/performance.spec.ts e2e/health.spec.ts
```

| Check | Result |
|---|---|
| The whole chain, on GitHub | Run 51994371721, tree cfdcf86a: all 9,190 unit tests of 433 files and 148 browser tests, each once, all fourteen steps, 45 examples; both pins of the standard game |
| Rounds before it | Runs 51969267897 (8,021 unit tests passed; one browser test pressed a key before a list had moved), 51970559319 (a button of the launch lost a press while terms were drawn up: a fault of the screen, mended), 51971527351 (every browser test twice, on six machines, passed), 51984156389 (six shared test names, and a version taken between two edits), 51986651922 (passed, before round 2) |
| W13, machine idle, three runs each in turn | Mean month 1,171.03 → 1,053.97 ms; slowest quarter-end 1,802 → 1,632; forecast 214 → 195; preview 272 → 226. The save of the standard game 27.3 MB |
| Deliberate errors | Reviewer 1: 31 made, 19 caught; tests were written for what passed and had none. The builder of Business health: 63 made, 61 caught, the two others changing no answer |
| Looked at | Every new screen in both themes, at 1280 and 1440 wide and at 200% text; by keyboard alone |

### Stage 35, part E verification

Phase 9 Stage 35, part E, 26 December 2026. No command is new. Each family's words and judgments are in `packages/config/data/ui/families/`; its view is a file of
`packages/sim/src/businesses/` named in `family-views.ts`; its screen a file of `apps/web/src/screens/businesses/family/` named in `families.ts`.
`openBusinesses(page, name)` opens the games of `apps/web/test/business-games.ts`; those in `WITH_CLIENTS` have counties with clients, and `apps/web/test/loan-games.ts` makes games with more banks, floating loans and leases.

```sh
pnpm exec vitest run apps/web/test/family-accounts.test.ts apps/web/test/desk-accounts.test.ts apps/web/test/desk-states.test.tsx apps/web/test/business-frame.test.tsx
pnpm exec vitest run apps/web/test/closing-money.test.ts apps/web/test/closing-clients.test.ts packages/sim/test/holds.test.ts packages/sim/test/lending-holds.test.ts
pnpm --filter @denovo/web exec playwright test e2e/capital-markets.spec.ts e2e/treasury-desk.spec.ts e2e/cards.spec.ts e2e/sponsor.spec.ts e2e/files.spec.ts e2e/pools.spec.ts e2e/swaps.spec.ts e2e/syndications.spec.ts e2e/trust-wealth.spec.ts e2e/dealer-agency.spec.ts e2e/lending.spec.ts e2e/community-processing.spec.ts e2e/insurer.spec.ts e2e/touched-screens.spec.ts e2e/family-corrections.spec.ts
```

| Check | Result |
|---|---|
| The whole chain, on GitHub | Run 52033637515, tree 59b11454: 10,127 unit tests in 474 files, 224 browser tests, each once, all fourteen steps, both pins of the standard game. Its comparison of the 45 recorded examples named one figure as unknown to it, what an owned company still holds, which this part adds; compared by hand, and again with all 45 in run 52034965253 with that figure named: passed, nothing else moved |
| Runs before it | One for each joined version: 51996397052, 51998065421, 51999121829, 52005973674, 52008939156, 52010229784, 52011551534, 52022616097 and 52025185477 passed; 52001027033, 52002387513, 52003583360 and 52004799063 found two tests the join had made untrue, one that pressed a key too soon, a cell of a table out of view as the text grows (an older fault, mended) and a new figure in an example |
| Looked at | Every family's page in one theme at least, most in both, at 1280 and 1440 wide and at 200% text; two pages of each half by keyboard alone |
| Known and not mended here | The way told to end a company closing in debt with clients: 57 of 63 closings as told. By the owner's decision it is mended in part F (9.35.56) |

### Stage 35, parts F to H verification

Phase 9 Stage 35, parts F to H, 27 December 2026. No command is new. The browser holds one test for each kind of thing and one journey for each part of the families: `e2e/journeys.spec.ts`, `e2e/interrupted.spec.ts` (the engine stopped in the middle of a signing, a save that fails, a late answer), and `e2e/looks.spec.ts`, which measures every new or changed screen: no page wider than the window, no broken word, no figure cut off, at 1280 and 1440, at 200% text, in three densities and forced colors.

```sh
pnpm exec vitest run apps/web/test/closing-clients.test.ts apps/web/test/business-frame.test.tsx apps/web/test/group-money.test.tsx
pnpm exec vitest run packages/sim/test/over-in-views.test.ts packages/sim/test/answer-stop.test.ts apps/web/test/risk-lines.test.tsx apps/web/test/lines-beyond.test.tsx apps/web/test/reports.test.ts apps/web/test/home-words.test.tsx apps/web/test/family-news.test.ts
pnpm exec vitest run apps/web/test/figures- apps/web/test/record-figures apps/web/test/limits-held.test.tsx apps/web/test/board-words.test.ts apps/web/test/owner-asks.test.tsx apps/web/test/owner-debts.test.ts apps/web/test/forecast-paid.test.ts apps/web/test/storm-truth.test.tsx
pnpm --filter @denovo/web exec playwright test e2e/journeys.spec.ts e2e/interrupted.spec.ts e2e/looks.spec.ts e2e/group-money.spec.ts e2e/risk-lines.spec.ts e2e/lines-beyond.spec.ts e2e/reports.spec.ts e2e/home-delegation.spec.ts e2e/answer-stop.spec.ts
```

| Check | Result |
|---|---|
| The whole chain, on GitHub | Run 52141707679, tree cf26db13: 10,750 unit tests in 502 files, 353 browser tests, each once, all fourteen steps, 45 examples; both pins of the standard game |
| Runs before it | 52069347252 (before the corrections) and 52139034757 (tree fa13d5ec) passed all but two browser tests each; 52126226427 passed whole; 52124107888, 52112225717, 52101411435 and 52096529425 ran the tests of the joined versions between. Causes found and mended: tests that pressed a key or read the page before it had moved (`journeys.spec.ts`, `performance.spec.ts`, `trust-wealth.spec.ts`: repeated on GitHub, 2 of 40 failed as the last two were, and 80 of 80 passed as they are), and a closed window that took the focus back late, a fault of the screen (`Dialog.tsx`) |
| W13, machine idle, three runs each in turn, against Stage 34 | Mean month 796 → 806 ms; slowest quarter-end 1,152 → 1,175; forecast 153.5 → 153.7; preview 169.4 → 169.1. The save of the standard game 27.3 MB |
| With F and G joined | Run 52050073304: 10,370 unit tests of 481 files and 239 browser tests, each once. Its comparison of the recorded examples named two figures as unknown to it, both added here; set beside Stage 34 by hand: nothing changed or lost |
| Looked at | 72 screens outside Businesses and 90 pages of businesses in 38 games, both themes; Windows Edge is the owner's |
| Reviews | The closing form by itself; three fresh reviewers over F to H; rechecks of each correction by fresh reviewers; a last one over the joined whole, PASS. Reports in the evidence of `phase-9-checkpoints` |

### Stage 36, first part, verification

Phase 9 Stage 36, first part, 28 December 2026: what was built before the acceptance. The acceptance's own evidence follows it. No command is new.

```sh
pnpm exec vitest run packages/sim/test/agreement-renewals.test.ts packages/sim/test/starting-again.test.ts packages/sim/test/line-history.test.ts apps/web/test/two-lives.test.ts apps/web/test/left-services.test.tsx apps/web/test/line-names.test.ts
pnpm exec vitest run packages/sim/test/terms-by-hand.test.ts packages/sim/test/rule-and-back.test.ts packages/sim/test/one-term.test.ts packages/sim/test/exits-all-lines.test.ts packages/sim/test/leaving-pay.test.ts packages/sim/test/outlook.test.ts
pnpm exec vitest run packages/ui/test/table-focus.test.tsx apps/web/test/record-tables.test.ts apps/web/test/held-choices.test.tsx apps/web/test/alert-names.test.ts apps/web/test/corporate-words.test.ts apps/web/test/word-lists.test.ts apps/web/test/change-reasons.test.ts apps/web/test/percent-fields.test.ts apps/web/test/had-again.test.ts
pnpm --filter @denovo/web exec playwright test e2e/starting-again.spec.ts e2e/every-screen.spec.ts e2e/focus-kept.spec.ts e2e/percent-fields.spec.ts e2e/corporate-words.spec.ts e2e/taken-back.spec.ts e2e/just-signed.spec.ts
pnpm sim:run --batch-a
pnpm sim:run --dealer-example
```

| Check | Result |
|---|---|
| The whole chain, on GitHub | Run 52324225264, tree `6b0cf530`: 11,134 unit tests in 521 files, 394 browser tests, each once, 14 of 14 steps, 45 examples; both pins of the standard game |
| Runs before it | Eleven, on the joined versions between: 52171490598 (one test named the save's version), 52184273803 (passed whole), 52185806895 and 52203948816 (the focus of a long table, a fault of the screen, traced and mended), 52195732463 (passed whole), 52202080273 (a test that read a list before it was drawn anew), 52209033031, 52214776440 and 52222665990 (every test passed), 52229493055 (one failure of 388, `pools.spec.ts`: a race after signing, 40 of 40 repeats passed in run 52231639608; then traced to the screen and mended, held by `just-signed.spec.ts`) |
| Random play on GitHub | 24 games with renewals, closings, handovers and second lives, 130 to 200 months each or to the bank's end, saved and loaded each month: run 52171903947 on the first joined version, and again in 52229493055. After that only two screens' words and warnings changed (`apps/web`), so neither these nor W13 were run again |
| W13, machine idle, three runs each in turn, against Stage 35 | Mean month 657 → 665 ms (medians), slowest quarter-end 954 → 959, forecast 122 → 122, preview 141 → 138. The save of the standard game 27.3 MB |
| Batch A and the owned broker-dealer | Moved by incidents that stop four more lines (9.36.15). With that rule taken out Batch A's whole output is as at Stage 35, and the broker-dealer's but for two new fields of a view |
| Looked at | 296 states before and after at 1280 and 1440, 100%: place, size and color of every text the same but for columns widened on purpose. Every screen with a table at 200% in both themes. Windows Edge is the owner's |
| Reviews | Every report, by fresh reviewers, in the evidence of `phase-9-checkpoints` (`s36-…`) |

### Stage 36 verification

Phase 9 Stage 36, the acceptance, 28 December 2026. What it judged is in the [record](../docs/spec/phase_9_acceptance.md). Commands from `denovo/`, in the order of its checklist:

```sh
pnpm exec vitest run packages/sim/test/acceptance-lines.test.ts                      # A1: every line of 12 §3
pnpm exec vitest run packages/sim/test/reserved-acts.test.ts packages/sim/test/parted-loans-all-shocks.test.ts packages/sim/test/capital-under-nothing.test.ts   # B1, B2
pnpm --filter @denovo/sim exec tsx bin/long-play.ts packets-1                         # B3, B4: <game>-<seed> [months], see below
pnpm sim:run --title-example                                                         # A2: one study; the record names each line's command
pnpm --filter @denovo/web exec playwright test e2e/all-screens.spec.ts e2e/on-its-way.spec.ts e2e/after-signing.spec.ts   # C1, C2
pnpm sim:calibrate --layer operations --markets --strategies                         # D1: six strategies, ten years
pnpm sim:calibrate --layer failures --markets --seeds 30 --years 20 --earnings --detail   # E: over two hours
pnpm sim:run --group-example                                                         # D2
node --expose-gc --import tsx packages/sim/bin/history-profile.ts                    # D2: books of 10, 30 and 50 years
pnpm sim:run --months 120 --budgets --strict                                         # S1, alone on its machine
pnpm verify --acceptance                                                             # the strict chain, whole on one GitHub machine (9.36.24)
```

The volume, credit and profitability experiments and the four history profiles run as in [Phase 8's acceptance](#phase-8-stage-15-acceptance).

`bin/long-play.ts <game>-<seed> [months]` plays long games with businesses at work and reckons their books apart from the engine (`bin/own-books.ts`). The games are `desk` and `coast` (supplied data, about half an hour), `insurers`, `processor`, `agent`, `packets`, `kept`, `economy` and `shocks` (invented, one to five minutes). It prints lines that begin with PLAY or BAD and fails on a BAD.

| Check | Result |
|---|---|
| First joined version on GitHub | Run [52362854115](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52362854115), tree `d672d063`: 11,313 unit tests in 522 files and 409 browser tests, each exactly once; lint, types, web build; 45 examples as at a1ee7088; the 15 browser tests new by then five times over, 75 of 75 |
| Joined version after review round 1 and with unit B | Run [52379070271](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52379070271), tree `06977a19`: 11,354 unit tests in 525 files and 412 browser tests, each exactly once; lint, types and web build; the 45 examples as at a1ee7088; `on-its-way`, `after-signing` and `just-signed` eight times over, 112 of 112. Round 2 changed five files after it: correspondent banking's lock, put back as it was, and its page, one tool and two tests. |
| Strategies and the panel's thirty seeds, in ten parts, played again on it | Run [52379085449](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52379085449), the same tree: the same to the byte as on the first part's commit, but for the seconds printed |
| Long diagnostics | Run [52336872793](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52336872793), tree `53f00bdf`: all exit 0. The panel whole and in ten parts gives the same rows to the byte |
| Strategies at Stages 32, 33 and 34 part 1 | Run [52340068387](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52340068387): 180 years, all tie |
| Six games with businesses; three again | Runs [52342673674](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52342673674) and [52347820597](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52347820597): 972 months, no fault; the replays the same to the line |
| Screens measured | Runs [52353919424](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52353919424) and [52355507722](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52355507722). One of the six jobs of the first failed: its script asked for a group in debt that never came about on the supplied data. That group was left out and the job run again in the second |
| Long games and combined shocks | Run [52358455185](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52358455185), tree `2f70534e`: 15 games, all exit 0, no BAD line. A month at year 20 on the supplied data with a syndications desk 8,198 ms, where 1,500 are allowed; in the coast games 5,466 and 4,378, and their forecasts 222 to 288 ms, where 150 are allowed. Saves 32.4 to 35.3 MB. Six invented ones played again on the joined version: the same to the line |
| Strict ten-year game, this session's machine (Xeon at 2.10 GHz, four CPUs, idle) | Exit 1. Mean month 1,209 ms, slowest quarter-end 1,924, **forecast 210 where 150 are allowed**, preview 275, save 27.3 MB. The forecast took 179 to 185 ms later that day |
| The same on GitHub, run [52362594624](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52362594624) | Exit 0 three times. Forecast 146, 141 and 116 ms; preview 172, 168 and 132; mean month 879, 905 and 662; slowest quarter-end 1,254, 1,229 and 918 (Xeon Platinum 8370C, EPYC 7763, Xeon 6975P-C) |
| W13, machine idle, three runs each in turn, against the first part | Passed. Medians of three runs each in turn on this idle machine, 28 December, 21:47 UTC: mean month 968 → 936 ms, slowest quarter-end 1,404 → 1,338, forecast 169.4 → 171.7 (+1.3%), preview 198.7 → 197.1. Hash `51a5881f26086403` and 27.3 MB in all six. All six runs end 1 on the strict 150 ms alone, before as after |
| Looked at | 302 of the 462 pictures of the visual tests, both tours on the supplied data (116 pictures each) in whole or in part, 114 whole pages. Windows Edge is the owner's |
| Final strict chain, `pnpm verify --acceptance`, whole on one machine of GitHub | **Failed**, exit 1 after 89.3 minutes. Run [52392527989](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52392527989), tree `00e22c98`, Xeon Platinum 8573C, four CPUs. 11 of the 12 steps it reached passed: lint, types, 11,355 unit tests in 525 files, each exactly once, both backtests, industry, stress, credit, runs, failures, operations. The twelfth, the ten-year game: mean month 889 ms, slowest quarter-end 1,231, **forecast 163 where 150 are allowed** (samples 152 to 199), preview 193, save 27.3 MB, hash `51a5881f26086403`, the profit of month 36 held. It was not run again. Accepted by the owner as a listed exception: [9.36.42](../docs/spec/OWNER_DECISIONS.md#phase-9-stage-36--acceptance) |
| `--planning --profitability --span trailing --checkpoints` after it | Exit 0 |
| Every unit test and the 45 examples on the same tree | Run [52392543739](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52392543739): passed |
| Web build and browser tests, which the chain did not reach | Passed on the same code, run [52408944667](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52408944667): the build, and 412 of 412 browser tests, each once |

### Stage 36 repairs, verification

Phase 9 Stage 36, the three repairs of 29 December 2026 (STATUS items 155 to 157). No command is new. The recovery record of Phase 9 ended with the acceptance, so the evidence is here and in GitHub's runs (9.36.54).

```sh
pnpm exec vitest run packages/sim/test/led-at-market.test.ts packages/sim/test/loan-subscriptions.test.ts packages/sim/test/hosted-accounts.test.ts packages/sim/test/office-work.test.ts apps/web/test/office-work.test.tsx
pnpm --filter @denovo/web exec playwright test e2e/office-work.spec.ts
pnpm sim:run --syndications-example
pnpm sim:run --processing-example
```

| Check | Result |
|---|---|
| The syndications repair alone | Run [52442580775](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52442580775), tree `ce1245c3`: 11,366 unit tests in 526 files, each once; lint and types; game 2 played again (seed ACCEPT-2, 144 months) and 111 seeds on invented banks, 2,529 loans led, no fault. Before it, on this session's machine, 23 seeds and 491 loans |
| The three joined | Run [52444431483](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52444431483), tree `206c52ff`: 11,391 unit tests in 529 files and 413 browser tests, each once; web build, both backtests, every calibration, both pins; game 5 again (ACCEPT-5); the six strategies and three seeds of the panel the same as in the acceptance's run [52379085449](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52379085449), but for the seconds printed |
| Worked examples | Two moved, as meant: `--syndications-example` by the 0.25% on top, `--processing-example` by the share. The rest as at 7782041e |
| After the review's small points | Run [52447939067](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52447939067), tree `4b269a8b`: 11,396 unit tests in 529 files and 413 browser tests, each once; lint, types, web build, both backtests, every calibration, both pins; three more seeds of the panel as in the acceptance's run; the same two worked examples moved, 42 the same there and the insurer's, run on this session's machine, the same too. After it only documents changed |
| W13, machine idle, three runs each in turn, against 7782041e | Passed. Medians of three: mean month 904 → 910 ms, slowest quarter-end 1,301 → 1,385, forecast 162 → 165 (+1.9%), preview 189 → 191; save 27.3 MB, hash `51a5881f26086403` six times. All six are over the strict 150 ms of a forecast, as at the acceptance (9.36.42), and so is one machine of GitHub, at 152 |

### Stage 36, the fee put off, verification

Phase 9 Stage 36, 29 December 2026: the part of a syndications fee that belongs to the piece the bank keeps (9.36.55). No command is new.

```sh
pnpm exec vitest run packages/sim/test/led-fee-put-off.test.ts packages/sim/test/led-at-market.test.ts
```

| Check | Result |
|---|---|
| Joined version on GitHub | Run [52538250978](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/52538250978), tree `0140987e`: 11,405 unit tests in 530 files and 413 browser tests, each once; lint, types, web build, both backtests, every calibration, both pins. The 44 worked examples it runs are as at 1bb31c15. After it only two assertions in one test and the documents changed |
| Seeds on invented banks | 74 games, 8,880 months, 1,705 loans led, 665 with a bank short of face; $5.65M of $32.84M of fees passed on and $1.47M put off; no fault |
| Speed | Not timed again: the change runs only where a desk leads a loan, and the standard game, which has none, is the same |
