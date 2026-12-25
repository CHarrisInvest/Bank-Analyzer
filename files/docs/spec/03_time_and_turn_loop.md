# 03 — Time, Turn Loop, and Forecasting

P75.5 preserves phase order. Before dividing county flows, preview CD settlement
on private ladder arrays using the decision survey. Post once at runoff. The
projection uses the same eligibility, contraction and office rules against its
held field (05 §5.1, 08 §3.4).

## 1. Calendar

- One turn = one calendar month. Turn 1 = July 2026. The player makes decisions for the month,
  presses **Continue**, the month resolves, and month-end results appear.
- Quarter ends: March, June, September, December (first quarter end = September 30, 2026).
- Fiscal year = calendar year.
- Fixed calendar items:
  - FOMC meetings: 8 per year in Jan, Mar, Apr/May, Jun, Jul, Sep, Oct/Nov, Dec (config table of
    months; policy rate can change only in those months, except emergency intermeeting cuts in
    crisis regimes).
  - Call reports / Y-9C: generated at each quarter end; "filed" at month +1 (published data that
    AI banks and the player see about competitors lags one month).
  - Earnings releases for public companies: month after quarter end.
  - Summary of Deposits snapshot: June 30 each year (official market-share tables refresh in
    the July turn; live estimates update monthly).
  - FDIC assessment invoices: quarterly, paid in the last month of the following quarter.
  - Tax (P75.4): settle the prior quarter in Jan, Apr, Jul and Oct before funding.
    Refund prior-year overpayments in April. See 17 §1.
  - Exams: scheduled per exam cycle; preceded by a "first-day letter" one month ahead.
  - Annual events: budget/plan (Dec), proxy/annual meeting (Apr–May for public), ETF/index
    reconstitution (June), CRA exam cycle, comp/hiring cycle (Jan merit increases).

## 2. Monthly tick order

Decisions from all actors are locked before resolution and resolved simultaneously (no actor sees
another's same-month decisions).

| # | Phase | Summary |
|---|---|---|
| 0 | Lock decisions | Standing orders evaluated; manual, policy, and delegated settings merged into the player decision set and validated; AI agents compute decisions from end-of-last-month state and lagged public data |
| 1 | Macro | Advance national state (regime, shocks, variables); FOMC decision if meeting month; regional variables (state → MSA → county) |
| 2 | Regulatory calendar | Scheduled exams start/finish; size thresholds re-evaluated; scheduled statutory dates take effect |
| 3 | Market sizing | County × product TAM flows for the month (seasonality, macro, disasters) |
| 4 | Clearing | Marketing auctions (channel prices), deposit and loan share clearing per market and segment (`05_markets_and_geography.md` §5) |
| 5 | Originations & acquisitions | Applications → approvals by tier → bookings → new cohorts; new deposit accounts and balances; fee-business new clients/AUM |
| 6 | Runoff & repricing | Amortization, prepayments, maturities, line utilization, deposit attrition/drift, CD maturities & rollovers, floating-rate resets |
| 7 | Securities | Coupons, MBS paydowns, maturities, executed trades, mark-to-market, hedge MTM |
| 8 | Credit | Delinquency migration, defaults, charge-offs, recoveries, OREO transfers/sales, modifications; CECL ACL re-measurement → provision |
| 9 | Fee businesses & customers | Volumes, revenues, payouts; satisfaction update; brand equity update; churn |
| 10 | Interest accrual | Income/expense from average balances (beginning + end)/2, day-count by product |
| 11 | Operating expenses | Staffing (hire/fire lags), occupancy, tech, marketing, professional fees, FDIC assessment accrual, regulatory step costs, M&A costs |
| 11a | Corporate settlement | Post due and approved actions on open books, including distributions and downstream capital (8.1.1) |
| 12 | Funding & liquidity | Cash position; contingency waterfall to cover shortfalls; auto-invest excess per policy; collateral encumbrance |
| 13 | Tax | Reconcile closing county holdings, accrue on YTD actuals and remeasure deferred taxes by return (17 §§1–4) |
| 14 | Posting & capital | Ledger posting; consolidation; regulatory capital and ratios (monthly internal; official at quarter end) |
| 15 | Risk checks | Liquidity stress, run triggers, PCA category, CBLR status, limit breaches, failure determination |
| 16 | Corporate information (events and reports) | Observe the completed close for monthly prices, earnings releases at quarter end + 1, analyst revisions and rating reviews. No posting. |
| 17 | M&A & resolutions | Deal stage progress, approvals, closings, integrations, FDIC failed-bank resolutions, marketplace refresh |
| 18 | Agents (strategic) | Quarterly/annual strategic decisions for AI banks (branches, businesses, capital actions, M&A intent) take effect next month |
| 19 | Events | Event generation (inbox items, log entries), board sentiment update |
| 20 | Reports | Month-end summary; quarter-end statements, call report/Y-9C, peer refresh; annual report |
| 21 | Invariants & autosave | Assertions (dev/test); autosave |

Notes:
- Phase 1 draws the month's storms for the whole nation, before the regional variables move, and then the outside
  companies that fail (9.33.9, 9.33.20, 25 December 2026). A forecast and a game on a given economy draw neither.
- Average-balance accrual: phases 5–8 change balances; accrual in phase 10 uses
  `(begin + end) / 2` per account class, which is accurate enough monthly.
- Day count: actual/365 for consumer and most commercial; 30/360 for securities where
  conventional; display APY vs rate distinctions only in UI.

P75.7.5. At loan-book opening, set aside the existing schedule's due
recoveries and shift future slots before scheduling any individual
workout. The credit phase posts due cash and the ACL credit once, then
measures provision. The current month's actions first become collectible
at the same future lag as pooled actions (07 §17).

### 2.1 Corporate settlement and finality (8.1.1, 16 December 2026)

Keep the existing schedule numbers for other phases. Move the single
`corporate` step from 16 to 11a. Phase 16 describes information
processing only. As of Stage 2 the regulator decides pending filings at
lock. A player filing authorizes the exchange subject to approval. At 11a
charge preparation once and recheck eligibility for due exchanges and
notices after the regulatory calendar. Close the parent from the funded
bank close. Review continuing FHC powers after bank capital and failure.
See 06 §4.2. Forecasts use the same dates and likely discretionary outcome.
Compare the resulting organization at the last common month of a preview.

1. Lock authorized instructions in order. Authorization expresses intent.
   Obtain the applicable board consent and regulatory approvals separately.
   A dated approval in the fixture represents all required consents for the
   specified terms. An application, indication or approval supplies no cash.
   Use the regulatory calendar's effective restrictions before execution.
   Keep the prior close as the basis for the plan, exams and applicable holds.
2. At 11a present only instructions due this month. Require authorization
   ≤ approval ≤ execution = open month, active status and matching books.
   Settle tax agency cash and any earlier dividend due first. Process locked
   instructions once in order. Test cash at each leg, including fees. An
   invalid batch publishes no entries. Future schedules and approvals belong
   to later stages. No action can depend on results first known at close.
3. Recognize a dividend obligation at declaration. Transfer cash on its
   payment date. For immediate deliveries execution and settlement coincide.
   See 06 §4.1. Late news can initiate a future instruction only.
4. Fund from actual bank resources. Accrue tax, close the bank, recognize
   the parent's share and close the parent. Reconcile the group, measure
   capital on the relevant scope, then apply liquidity, PCA and failure tests
   (10 §10). No parent cash counts without a settled contribution. Negative
   cash after the waterfall, exhausted tangible equity or the critical-month
   deadline ends play under existing rules. No reopening, even during events,
   reporting, forecasts or reload. Use the same dates in expectation mode.

**8.3.1–2, 16 December 2026.** After tax agency settlement at 11a, accrue
the parent's bills and settle only from available parent funds. The parent
computes its own tax before equity pickup. Preserve both return schedules
before December reset. Capture cash and regulatory detail at reporting.
Parent payment distress leaves bank funding and failure deadlines intact.

**8.4, 16 December 2026.** Lock the player's response like other manual
filings. Review a pending authorization on its own date. Recheck funds
at 11a before posting surplus and investment. Evaluate support needs and
parent orders after the bank's final failure determination, for future
action only. Keep previous size measurements in force through the closing
month, then roll the window for the next turn. Project the same transitions
on detached records without using live CBLR grace or regulatory draws.

**8.5, 16 December 2026.** Deliberate on explicit submissions using the
last available information. Revalidate filing and entry mandates at lock
and corporate authority at 11a. January payroll may pay the previous
December's conditional award. After failure determination and both
closes, update capital alerts monthly and issue board packages quarterly.
December evaluates the year just closed before approving next year's
internal targets. No decision at reporting can settle against closed
books. Forecasts advance private copies only (18 §6.4).

**Live distributions (8.6, 16 December 2026).** Keep the existing standalone
tax payment and formation window. In a group remit agency cash and settle
already committed support first. Retry due dividends in order, reserving
parent invoices and current mandatory costs. Process bank instructions,
pay parent bills oldest first, then process parent instructions. An
immediate upstream receipt can therefore pay bills that month. Each
instruction stands alone. An earlier legal obligation survives a refusal
of a later one. Settle each leg in full once. Recheck after review and
again before deferred delivery. An unfunded payable remains in arrears
while the game is active. A projection changes only its own schedules.

**8.7, 17 December 2026.** Observe filed quarterly ratings in the
information portion of close reporting after failure and legal books.
A quarter ending at m publishes at the close of m+1. First use by
lenders, municipalities and run draws is the opening of m+2.
Immediate default information affects the next opening only. Never
post at publication. See 15 §7 and 08 §8.1.

**8.8.1, 17 December 2026.** File an explicit instruction against
observed terms. Reserve its identifier even on a later denial. In 11a,
after formation and any tax agency and previously mandated support,
settle named security cash flows and mandatory service. Process due
instructions in acceptance order subject to continued consent, the
one-month review and closing conditions. Record skips before common
declarations. Rate fixings apply prospectively. Continue the existing
bill, payment, funding, tax and close sequence. A new instruction creates
no immediate liquidity. A failed or dismissed game cannot settle another
ticket. News of an issuer resolution after the books close belongs to the
next open 11a. Keep §5 and 5.9.14 intact.

**8.9, 17 December 2026.** At decision lock immediately following a
quarter close, capture the fictional filing comparison before advancing
any bank. In reports after group, governance and failure processing,
value the closing common claim and record an appraisal on each twelfth
close. See 15 §8. Forecast the same calculation along the scenario,
holding the last published comparison until expiry. Never run a forecast
from valuation or introduce a deposit run, approval or RNG draw.

## 3. Cadence of decisions

| Cadence | Player | AI banks |
|---|---|---|
| Monthly | Deposit rates, loan pricing/standards, tier allocations, marketing budgets, securities trades, funding actions, hedges, hiring targets, fees, branch actions, deal actions | Rates, pricing, standards, marketing (partial adjustment) |
| Quarterly | Dividends, capital actions, budget revisions (any time allowed; quarterly is natural) | Dividends, buybacks, branch plans, securities strategy, hiring plans |
| Annual | Plan/budget, guidance (if public), board risk-appetite review | Strategic posture, market entry/exit, business launches, M&A appetite, sell decision |

The player can change anything any month; some actions have lead times (branch build, licenses,
approvals, system conversions, new businesses: 1–2 quarters per `12_business_lines.md`).

## 4. Turn flow (UI)

1. Month opens with the **Month briefing** (inbox highlights, items requiring a decision, key
   changes since last month).
2. Player works in screens; every change marks the plan "modified" and enables impact previews.
3. **Continue** runs pre-flight checks: blocking inbox items (e.g., regulator letter needing a
   response), projected liquidity shortfall without a funding plan, limit breaches, unconfirmed
   large transactions. Player can resolve or proceed (some items are non-blocking warnings).
4. Processing overlay with phase progress (no artificial delays).
5. **Month-end summary**: KPIs vs plan and last month, notable events, quarter-end report link
   when applicable. Dismiss to start the next month.
6. Auto-advance with player-selected stop conditions, and per-area Manual / Policy / Delegated
   control modes (`26_automation_and_delegation.md`).

## 5. Forecast engine

Purpose: "You get a forecast based on current selections, then move forward." The forecast is
the main teaching tool and must be accurate in expectation for the player's own decisions.

### 5.1 Mechanics

- Runs the same engine for the player organization in expectation mode
  (`01_architecture.md` §4.4) using:
  - Macro path: consensus outlook (default) or a selected scenario.
  - Competitor behavior: continuation of each local competitor's current pricing posture with
    the AI policy's expected reaction to the macro path; competitor shocks off.
  - Player decisions: the current plan held constant, or a saved multi-period plan (e.g., planned
    branch openings, capital raises, dividend path).
- Horizon: 24 months default; 60 max; monthly granularity with quarterly roll-ups.
- Outputs: full projected financial statements, regulatory ratios, liquidity metrics, NIM
  decomposition, credit (provision, NCOs, ACL), EPS, valuation estimate, board sentiment drift.

### 5.2 Scenario set

| Scenario | Definition |
|---|---|
| Consensus | The in-game consensus survey path (`04_macro_economy.md` §8) |
| Baseline (model) | Model's own conditional expectation (slightly better informed than consensus) — visible only after buying "economic research" (tech/advisory spend) |
| Rates +200 / −200 | Parallel shocks layered on consensus (also used for IRR) |
| Adverse | Mild recession: UR +2.5 pp, HPI −10%, CRE −15%, equity −25% |
| Severely adverse | Calibrated to the Fed's 2026 severely adverse shape: UR to ~10%, HPI −30%, CRE −39%, equity −45% |
| Custom | Player-defined shocks to any macro variable with a shape (instant/ramp) |

### 5.3 Impact preview

In the single-bank game the guidance panel compares the draft with the applied
plan, including automatic rules. Report the six signed **effects on earnings**
and the actual change in book net income in dollars and cents (20 §3).
Explain a fee or allowance release inside its line. Give end balances separately.
Use percentage points for changes in ratios. Cash to deposits needs a positive
deposit base on both paths. Use the common period in §5.5 throughout.

Every control that changes economics shows an inline preview: Δ next 12 months NI, Δ NIM,
Δ provision, Δ CET1/leverage, Δ liquidity ratio, and a one-line explanation of the main driver.
Previews update after a 200 ms debounce using the forecast worker. Include this
wait in end-to-end measurements. A retry targets only the current draft and
revision. The 300 ms headless budget covers the paired projection calculation.

**Phase 8 Stage 14.** Key a decision preview to the game, revision
and proposed terms. Invalidate it immediately on edit or replacement
and stop projection at terminal status. The baseline includes outstanding
instructions. A comparison never supplies a vote or writes an instruction.
Show both failure dates where applicable and identify any conditional
single subscription book. The paired change uses the shared horizon.

### 5.4 Forecast honesty

Plan describes the approximation and a draft links the same qualifications to
its preview (P75.9). Competitors make no new decisions. The projection uses a
frozen local view with rate assumptions for deposit quotes, omits marketing
reviews and automatic hedge adjustments, and draws no new runs, operational
incidents or exam findings. The bank can still fail. Scenario choices carry no
probabilities. Forecast versus actual attribution below remains future reporting.

- Forecast error grows with horizon because the macro path will differ; the UI shows a fan
  (P10–P90) from a quick Monte Carlo (50 paths, player-only, macro stochastic) on demand.
- After each quarter, a **forecast vs actual** variance table attributes the miss to macro,
  competition, credit, and decisions changed (see `20_reports_metrics_analytics.md` §4).

### 5.5 Closure and comparison (Phase 7.5 stage 2)

A forecast reports the requested months, months played and the engine's failure record
(absolute month index, capital or liquidity). No failure means survival through the horizon.
Keep the closing month's statement and ratios, even in the first or last month. No later
month has operating results. A displayed forecast month counts from one, relative to the
start of the projection. A shorter window excludes failures beyond it.

Compare the plan in force with the proposed settings on the same consensus path. Show
both outcomes and their timing. Sum changes over the common months including the first
closure, and compare balances and ratios at the same cutoff. Never annualize partial
income to fill a missing period. A full year or rate-risk span ending in closure is a
complete observation with a closure warning. An incomplete span has no full-span value.
The expansion table separately compares the listed offices against opening none. Its
decision preview includes any queue already in force in the baseline.

For the preview and projection statements, select calendar spans and operating periods
as in 20 §2.1. Compare the two annualized TE margins over the common months. A missing
margin leaves the change unavailable. Sum each signed book line for the earnings
comparison (20 §3). Derive the reporting detail in the private projection at each
close, without adding it to the saved history.

The fan samples separate random economies, independent of the selected scenario. Count
each path closed from its failure month inclusive. At each month end the denominator for
closure is all paths. The population for financial P10, P50 and P90 is the paths still
open then, including for accumulated income. Use the existing sorted sample at zero-based
index floor(p × open count). With no open banks the band is unavailable. The scenario
line and the band can end in different months.

**§2 and §5, 8.10, 17 December 2026.** Private common requires an explicit
instruction on a closed valuation. At 11a after formation, support and
instrument service, recheck the issuer, consent, demand, distribution or
growth room before common payments and the waterfall. A parent may pay
bills out of settled proceeds. Reforecast both alternatives from the same
information date, observing existing macro and run restrictions.

**8.11, 17 December 2026, §§2 and 5.** At 11a review a public order
one month before its authorized effective date. At settlement recheck
consent and financial conditions after earlier corporate actions. Apply
the effective register, venue, regulatory obligations and bank service
charges before ordinary funding. Accrue parent work in its independent
expense sweep. Pair forecasts with the same dated valuation inputs.

**8.12, 17 December 2026, §§2 and 5.** A disclosure is an explicit
current-month decision. After failure assessment and rating publication,
before board evaluation and replacement of the valuation window,
release the preceding quarter in January, April, July or October.
Compare it to the estimate locked before the quarter's final month
closed. Only then revise public research from published information.
Record the current trading result, index changes and shareholder events.
The next 11a may use this quote. Keep forecast comparisons on the same
conditional path. No random market draws, future filings from the full
game or executed trades in projection. An indication assumes the modeled
news and conditional economy. It provides no liquidity. Retain 5.9.14.

**8.13, §§2 and 5, 17 December 2026.** Apply public orders under 15
at 11a using the immediately preceding independent trade month. A
partial program schedules at most the signed remainder for the next
month. Never assume new volume in an ordinary projection. A decision
comparison may explicitly illustrate one installment from the filing
book. It cannot become a print or a float observation. AI annual
marketing and quarterly settlements read only information available
before the next month's shocks. See 14.
