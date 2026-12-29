# 20 — Reports, Metrics, and Analytics

## 1. Report cadence

| Report | When | Contents |
|---|---|---|
| Month-end summary | Every turn | KPIs vs plan and prior month, notable events, alerts |
| Monthly management package | Every turn (Reports) | Statements, NIM, loan/deposit flows, credit, liquidity, capital, IRR, businesses |
| Quarterly report | Quarter end | Cover with seal, narrative (generated from results), statements, call report/Y-9C views, KPIs, NI and EPS walks, segment results, credit and capital, market share, peer comparison, forecast vs actual |
| Earnings release (public) | Month after quarter end | Results vs consensus, guidance, stock reaction |
| Annual report | December close (published in Feb/Mar game time) | Year in review, 5-year history, strategy, statements, notes summary, shareholder letter (generated, editable by player) |
| Board package | Quarterly | Risk appetite dashboard, limits, exam status, capital plan, strategic items |
| ALCO package | Monthly | Gap, NII/EVE, liquidity, funding, hedges, securities |
| SOD-style deposit report | June 30 | Branch deposits; official market shares |

## 2. KPI dictionary (all with "Why?" drill-down)

| KPI | Definition |
|---|---|
| ROA / core ROA | NI / average assets (annualized); core excludes one-timers (securities G/L, merger costs, VA release, bargain gains) |
| ROE / ROTCE | NI / average equity; NI to common (+ after-tax intangible amortization) / average tangible common equity |
| NIM | Tax-equivalent NII / average earning assets (annualized) |
| Yield on loans, earning assets; cost of IB deposits, total deposits, funds | Interest / average balance |
| Efficiency ratio | Noninterest expense / (NII (TE) + noninterest income) |
| Operating expense ratio | Noninterest expense / average assets |
| Fee income ratio | Noninterest income / total revenue |
| Loan-to-deposit | Loans / deposits |
| NCO rate | Net charge-offs / average loans (annualized) |
| NPA ratio; Texas ratio | (Nonaccrual + 90+ accruing + restructured-on-nonaccrual + OREO) / (loans + OREO); NPAs / (tangible common equity + ACL) |
| ACL coverage | ACL / loans; ACL / nonaccrual |
| Capital ratios | CET1, Tier 1, Total RBC, leverage, CBLR, TCE/TA, all-in CET1 |
| Liquidity | Liquidity ratio, wholesale %, brokered %, uninsured %, survival days, LCR/NSFR estimates |
| Deposit beta | Cumulative and projected |
| Rate sensitivity | ΔNII ±100/±200 (12m), ΔEVE ±200 |
| Growth | Loans, deposits, assets, customers, AUM y/y and annualized m/m |
| Per share | EPS (basic/diluted), TBVPS, BVPS, DPS, payout ratio |
| Valuation | Price, P/E, P/TBV, market cap, dividend yield, TSR |
| Productivity | Revenue/FTE, assets/FTE, deposits/branch, cost per account |
| Satisfaction | Retail and commercial scores, NPS-like, complaint rate |
| Market | Deposit share by county/MSA/state; origination share; rank |

### 2.1 Operating reports in the single-bank game (P75.3)

Use the same trailing net income sum in cents and count for the plan quarter,
automated decisions and run risk. Only the last annualizes a short year. In
attribution show the deferred benefit when the valuation allowance releases,
distinct from the gross reduction of the allowance.

Use the same inclusive set of closed operating months for every flow and its balance
base. Keep the opening column separate. Home and Credit Quality show the last month.
KPIs use the latest 12 closes or all available if fewer. YTD begins in January or at
opening if later. Statements and Plan group by calendar boundaries and identify short
periods, including a short first year. Balance sheets show the last close. Decision
comparisons use the common span through the first closure (03 §5.5).

Let **A** be 12 divided by the number of included months. Sum flows in cents, multiply
by A only where shown and use the arithmetic mean of all included closing balances,
including zeros. An individual month has one closing balance. Never average monthly
ratios. No observations or a nonpositive denominator leaves the reported ratio
unavailable. A zero numerator with a positive base gives zero. Retain signed reversals
and net recoveries. Round for display only. The accrual conventions of 03 are separate.

| Management figure | Numerator for the period | Denominator |
|---|---|---|
| Gross charge-offs, recoveries, net | Loan ACL debits for losses, credits for collections, debits less credits respectively (06 §3, 07 §9) | Dollar totals, no scaling |
| Net charge-off rate | A × net charge-offs | Average gross loans held for investment, before fees and allowance |
| Net interest margin | A × tax-equivalent net interest income | Average earning assets |
| Efficiency | All RI 7 noninterest expense | Tax-equivalent net interest income + RI 5 noninterest income |
| Operating expense ratio | A × RI 7 | Average balance sheet assets |
| Return on assets | A × book net income including realizations, provision and taxes | Average balance sheet assets |
| Noncurrent share, loan ACL coverage | 90+ days still accruing plus nonaccrual, or funded allowance respectively | Closing gross loans |
| Equity/assets, loans/deposits | Closing book equity or gross loans | Closing assets or total deposits respectively |

**Tax equivalent (TE).** Start from RI 1 less RI 2. Add recognized federally exempt
municipal securities and municipal loan interest × r / (1 − r), with r the
configured federal rate (21% under P75.4). Count 4224 and 4141 once each.
Treasury interest is taxable on both returns and adds nothing to this adjustment. Keep any
fractional cent until presentation. The adjustment is independent of profitability,
effective tax, state taxes and carry disallowance. Never post it or add it to the
earnings walk. RI 5 includes fees and signed gains on loans sold, other real estate,
discontinued hedges and premises (7110–7190). Keep RI 6 securities gains
and losses out of efficiency in either direction. Include all RI 7 expenses, including
assessments, commissions and one-time operating charges. Provision, tax and OCI are separate.
See 06 §3 for ledger sources and 13 §8 for the book comparison.

**Earning assets.** Include positive reserve balances (1120), federal funds sold (1210),
gross investment loans, securities at closing carrying amounts (1310, 1315, 1320,
1325), bank stocks (1630, 1632), interest-bearing collateral (1640) and loans held
for sale (1810). Nonaccruals remain in gross principal. Exclude vault cash, negative
cash on closure, accrued interest, loan fee and hedge basis adjustments, derivative
marks and notionals. Securities valuation affects carrying amounts, never interest
income by itself. Use the total assets of the statement for returns and costs.
23 December 2026: also count underwriting inventory (1350) here and its exempt coupons (4227) in the TE adjustment. Its taxable coupons (4228) are ordinary interest.

**Comparable column.** Match both sides to the available peer records. Use ordinary
book NII in margin and efficiency, and annualized net losses over ending loans. Use
this column for ranking, including Industry. Report the player's observed span and
the peers' 12 months separately. See 14 §2.1 for the industry history, 13 §8 for the
cost sample and 10 §6.1 for the separate supervisory scores.

### 2.2 Deposit comparisons (P75.5)

Compare quotes, installed rates and accrued costs separately. Weight monthly
rates by closing balances. For the actual cost divide interest expense net of
early withdrawal penalties by the sum of monthly closing balances over the same
window and multiply by twelve. Include noninterest balances for total deposit
cost, exclude them for interest-bearing beta. Report zero denominators as
unavailable. For the historical acceptance calculation keep 22 §3.1's fixed
ending mix. Identify the benefit on release as the net deferred tax credit in
the release month after remeasurement (17 §4). Use pretax results as a separate
comparison when the allowance switches more than once.

### 2.3 Historical entity and company reports (8.3.3–4, 16 December 2026)

Company history continues from the bank through the exchange. A parent or
HC series starts in the effective month. Clip a crossing quarter or year
to actual months for that issuer. Keep the opening reference separate.
Return the period span and a partial flag. At quarter ends include YTD
filing lines starting at the later of January and the issuer's first
month. Bank reports always follow the original charter. Use §2.1 for
averaging, ratios, signed income and annualization. The projected earnings
comparison follows company results on the common operating span while
bank capital, liquidity and failure stay legal-bank measures.

Use the cash role in each ledger. Begin operating cash with net income.
Reverse provision, depreciation, deferred tax, equity pickup, disposal
gains and noncash operating accruals using the actual posting lines.
Separate lease termination and severance from sale proceeds, and CD
penalties from principal. Treat held-for-sale turnover as operating,
investment loan and security principal, bank stock, placements, property
and software as investing, and deposit flows, borrowings and capital
transactions as financing. Exclude the noncash exchange. Eliminate the
pickup adjustment, upstream payments and downstream transfers in the
combined flows. Gross remittance and refund memos never add to cash.
Require opening cash plus the three flows to equal closing cash exactly.

**8.4, 16 December 2026.** Retain end-of-period RC-R and HC-R positions
separately, including eligible allowance, recognized DTA deductions, RWA
exposures and leverage base. Use the last observation even for a YTD
filing. Keep supervisory history with the parent close. Include the active
size basis and next measurements, target misses, capital plan and stress
dates, liquidity, independent funding capacity, affiliate room, orders and
responses. See 06 §4.4 and 10 §§4.6, 7.2 and 9.1. Use the actual bank failure
month for the post-mortem and show remaining parent capacity separately.

### 2.4 Board package (8.5, 16 December 2026)

`engine.governance(state)` returns a detached record for the CEO. Compare
dated quarter targets and actual assets, expenses, reported and recurring
earnings, owner book and shares, capital gaps and peer count. Inspect
contributions, reported actions, Management, findings, breaches, group
standing and review history together. The current package adds limits,
committee assignments, costs, outstanding applications, minutes, ballots,
conditional pay and prompts for exceptions. Preserve all closed quarters,
plans and minutes in saves. A forecast reports projected confidence,
capital warning, review and paid incentive separately from actual history.

### 2.5 Common distributions (8.6, 16 December 2026)

Report declared, special and paid cents, declared cents per common,
declared payout over positive NI (otherwise null), and NI less
declarations for the same span and scope. For the company eliminate
upstream transfers. In the distribution selector retain original terms,
approval and payment dates, holder cents, reasons and annual ordinary
and special series. Report preliminary and trial limits independently.
Use 15 §4.1 for event classification, 18 §6 for quarter return.

**8.7, 17 December 2026.** Report effective credit opinions by
issuer with input period, factors, migration, watch, fee and outlook.
Separate private comparisons, conditional forecast opinions and public
history. Industry history carries only published grade and signal per
bank. Preserve regulatory and CRA reporting separately (10 §6, 15 §7).

### 2.6 Financing (8.8, 17 December 2026)

Use the issuer register for terms, placement, eligibility, next fixing,
available line and remaining face. Statements include movements for the
requested span and issuer. Report earnings available to common after
preferred dividends and retirement charges. Use that denominator when
positive for common payout. Exclude net preferred from common book in
each scope. Inspect bank notes by issuer for credit and market exposure,
separating accrued interest and clean value. See 06 §4.7 and 09 §2.

### 2.7 Private common (8.9, 17 December 2026)

Use the dated valuation view of 15 §8. Show reporting entity, common
bridge, shares, earnings normalization and claims, all-in capital,
franchise and risk inputs, binding growth constraints, comparison
date and sample, both multiples, total and per-share results, P/E
difference and fee sensitivity. Distinguish a missing multiple from
zero. Label the residual sensitivity separately. Show last anniversary,
historical issuer, age, discount and availability beside the live
indication. A thin book can trigger an organization alert. Neither
estimate is a trade. Forecast and preview values are conditional at
the last common horizon.

**8.14.2, 18 December 2026.** Reports > Financial statements offers
month, quarter, year to date and year, with the start and final close
shown. Compare to the span ending immediately before the selected one.
Label partial periods. Keep continuing company, bank, parent only and
consolidated distinct, including unavailable pre-formation periods.
Use the selected close as the latest share basis for both periods,
with bank units fixed at exchange. Retain original filings and releases.
Under Guidance & analysts compare released EPS, recurring EPS, prior
consensus and surprise in current share units. Use the release month
as the basis of the published per-share amounts. Original amounts,
trades and entitlements remain dated.

Tie the cash roll-forward, equity movement, comprehensive income and
separate returns to the selected ledger. Distinguish quarter-end filings
with year-to-date income from management schedules for a selected span.
The parent schedule and the consolidated Y-9C answer different questions.

## 3. Net income and EPS walks

The existing decision preview supplies signed changes in book line amounts on the same
months (P75.3). Reconcile ΔNI = ΔNII − Δprovision + ΔRI 5 + ΔRI 6 − ΔRI 7 − Δtax,
including tax benefits. Retain offsets even when ΔNI is zero. The short explanation names
the largest absolute line change, or no driver for unchanged NI.

**Decision preview (P75.9).** Subtract applied from proposed in cents for each
line. Show the effect on book profit in dollars to the cent. Reverse the sign
of the provision, RI 7 and tax deltas exactly once, including reversals. Name
the largest absolute effect for a nonzero change, using the existing selector's
tie order. Distinguish exact offsets from six unchanged lines. Keep the same
operating cutoff for all lines, even on a first-month closure (03 §5.5).

Plan identifies two included amounts and guidance explains their changes when
nonzero. Deposit service charges are the credit net of debits on 7110 within
RI 5. Realized securities results remain in RI 6. The net deferred benefit
on a valuation allowance release reduces tax (17 §6). Neither memo adds a
seventh contribution. Keep TE adjustments and annualization outside the walk.

The following describes the eventual report.

Walks between any two periods (month, quarter, year) and versus plan/forecast/consensus:

```
NI_prior
 + NII volume effect      Σ_i (avg_bal_i,new − avg_bal_i,old) × rate_i,old
 + NII rate effect        Σ_i avg_bal_i,new × (rate_i,new − rate_i,old)
 + NII mix/day-count      residual
 + Δ provision (split: growth/day-1, credit migration, macro forecast change, NCO true-up)
 + Δ fee income by line
 − Δ noninterest expense by category (comp, occupancy, tech, marketing, FDIC, regulatory, M&A, other)
 + Δ securities G/L and other one-timers
 − Δ taxes (rate effect, VA release, credits)
 = NI_current
EPS walk adds: preferred dividends, share count changes (issuance, buybacks, dilution)
```
Rendered as a waterfall chart plus a table; each bar drills into its components.

### 3.1 Realized earnings bridge for validation (P75.6)

Use 2.1 and 2.2 with equal observed spans. Report annualized NI over
average equity for ROE. Match each interest flow to its closing balance
series. Include HFS in the loan line, collateral, earning stocks and funds
sold in other, and the customer's repo sweep in the player's product book.
Separate CD, other paying product, noninterest and borrowing balances.
Show interest before hedge settlements, funding cost on the interest
and noninterest funding base and funding expense over earning assets
separately. Asset yield less that last drag plus net hedge contribution
equals book NIM. TE stays in the separate management column.

For a line's signed interest F and average balance B, scale the old book
by s = new average earning assets / old average earning assets.

- Volume = (s − 1) × old F. Mix = (new B − s × old B) × old F / old B.
  Together these give §3's balance effect. Liability interest is negative.
- Rate = new B × change in realized F/B. This includes day count, accrual
  timing, within-line mix, fee amortization and changes in coupons. It
  does not estimate a causal elasticity. Keep flows without a positive
  base separate, with no invented rate. Sum line effects and the change
  in net hedge settlements. There is no hedge notional in earning assets.
- Divide annualized mix, rate and unbased effects by new earning assets
  and add the change in hedge contribution to explain the NIM change.
  Scale cancels. Add the signed RI changes in §3 to explain NI. Report
  expense, provision and tax increases as reductions. Keep any buyer's
  direct bargain gain separate. Retained flow is NI less dividends.
- Show recurring pretax as a diagnostic. Remove RI 6, branch and premises
  gains, discontinued hedge marks and direct buyer gains. Add back tail
  incidents, civil penalties and special FDIC levies. Keep ordinary losses,
  credit costs, ordinary loan sales, assessments and conversion costs.
  Also show NI excluding only the signed deferred tax expense or benefit
  in allowance switch months (17 §4). No synthetic tax on unusual entries
  or adjustment to the ledger, capital or profit test. This is not a
  counterfactual tax return or a complete after-tax core ROA.

Use the calibration trace for earnings detail unavailable in saved
histories. AI records use operating closes before resolution, including
the failed bank's last result. Count changes to buyer NI at the precision
of the rolling results. Compare the other lines individually after Float32
conversion, keeping unrounded dollar accruals for decomposition. The
player's component sums must tie in cents before conversion to dollars.

**Credit detail (P75.7).** For each player product check signed provision
against gross write-offs less actual collections plus the separate changes
in funded ACL and commitment liability. Include zero-balance exits. Sum to
the month's recorded NCO and provision in cents. For each AI operating
close check the unrounded provision against the movement in balance-sheet
ACL and immediate net loss before resolution. Compare stored NCO at its
own precision. Resolution transfers, including the buyer's loan discount,
are outside operating provision. Report the highest uncapped outlook each
month with book and denominator. Do not infer delinquency or realized
losses from a provision or confuse releases with tax valuation changes.

## 4. Forecast vs actual

Quarterly variance table: each major line's miss attributed to (a) macro deviation from the
forecast path, (b) competitor behavior (share/price), (c) credit outcomes vs expected, (d)
decisions changed after the forecast, (e) events, (f) residual.

## 5. Profitability: FTP and allocations

### 5.1 Funds transfer pricing

- FTP curve = Treasury/SOFR swap-equivalent curve + liquidity premium (term-based, from the
  bank's marginal wholesale funding spread) + optional option-cost adjustments (prepayable
  loans, NMD).
- Loans charged at matched-maturity FTP (repricing term; amortizing loans by duration).
- Deposits credited at matched-maturity FTP using behavioral life (NMD decay) and a liquidity
  value credit (stable deposits earn more).
- Treasury/ALM segment holds the mismatch (earns/loses the residual), making interest-rate
  risk decisions visible.

### 5.2 Cost allocation

Direct costs assigned to products/businesses/branches; shared costs allocated by drivers
(accounts, transactions, FTE, loans originated, square footage); corporate overhead allocated
by revenue or RWA (player can switch method; results show sensitivity).

**9.34.49–53, 26 December 2026.** Every company of the group at work, whoever owns it, weighs each shared pool by its
own people and work, and its line's row at the bank carries the share. Its own row, books, tax and capital do
not move. A right to repay early is charged on what can be repaid early alone. Since 29 December 2026 the accounts
and transactions a processor hosts for other banks weigh nothing (9.36.49).

### 5.3 Capital allocation and RAROC

Capital = RWA × target CET1 ratio (+ operational risk capital proxy for fee businesses;
statutory capital for broker-dealer/insurance subs). RAROC = after-tax risk-adjusted income /
allocated capital; compared to COE.

### 5.4 Views

By segment, product, business line, branch, county/MSA, customer segment, vintage (for loans),
channel (marketing), and partner program. Each shows revenue, FTP, direct and allocated costs,
provision (expected loss for new business, actual for book), pre-tax, capital, RAROC, trend,
and peer reference where available.

## 6. Peer group

The current Industry view shows simulated open banks by size (14 §2.1), with undefined
observations omitted per metric. For a sorted series of n observations pick index
floor(q × n), counting from zero, for q = 0.25, 0.50, 0.75. The following describes
the future published peer reports.

- Default peers: 8–10 institutions selected by similarity score: total assets (log distance),
  loan mix vector (cosine), deposit mix, fee orientation, geography (same/adjacent states,
  urban/rural), ownership (public/private), structure (bank/BHC/FHC), age (de novo peers for the
  first years: other banks < 7 years old).
- Player can edit the list (add/remove any bank) and save multiple peer sets.
- Peer screens: metric table with percentiles, scatter plots (e.g., NIM vs cost of deposits),
  trend comparisons, and **insight cards** generated from differences ("Peers earn 0.42% of
  assets in noninterest income versus your 0.18%; the gap is mostly treasury management and
  wealth fees").
- Peer data uses their published (lagged) call reports.

## 7. Market share and industry reports

County/MSA/state/national deposit share tables (official vs live, as-reported vs adjusted),
origination share by product, league tables (assets, deposits, loans, market cap, efficiency,
ROA), deal tables, failures, de novo entrants, credit unions summary.

## 8. Exports

CSV for any table; PDF-like print view for quarterly and annual reports; save-game export.

### Private transactions under §2 (8.10.7, 17 December 2026)

Compute basic EPS from reported income available to common over average
monthly shares, including the settlement month. Also present closing-share
EPS and common book per closing share. Preserve dated votes, cash claims
and prior appraisals. Immediate pro formas hold forward income constant.
Pair monthly EPS and TBVPS with the same scenario absent the instruction.
Use signed cent differences even through losses. Earn-back is months from
settlement to sustained parity through the last paired month, zero for
continuous accretion. Return null without execution, after failure or
without recovery in the supported horizon. Compare negotiated price with
the first closing estimate when available. This indicated return is
unrealized and includes operating changes.

**§2, 8.11, 17 December 2026.** Read dated public status and its cost
bridge in common.access for each relevant statement period. Use current
indicated value per share for scenario comparisons and keep prior appraisals
dated. For a cash sale, reconcile aggregate seller proceeds to whole
shares at the transaction price. No traded return series yet.

**§§1–2, 8.12, 17 December 2026.** Use engine.trading for the dated
series, forecast.trading for conditional closes, announcements, ballots
and campaigns, and previewDisclosure for the paired projection. Keep
indications separate from prints. State whole-share volume, independent
supply, expected turnover, bid-ask spread, observation count, TSR,
volatility of observed returns, P/E, P/TBV, yield and price gap. Annual
traded volume divided by modeled sessions is a capacity input only.
No capacity on a missing current print. Accumulate paid distributions
across missed observations. Do not treat a skipped month as zero return.
Report prior EPS, exact gap, exceptional items, recurring and forward
income, filing and formation dates, credibility and scoring by vintage.

**8.13, 17 December 2026.** See 15 §9 for the capital plan and dated
scope bridges. Keep original publications. Normalize comparative units
after a split, including reported share months, price ratios and cash
returns. Show the independent tape separately from corporate blocks.
Earn-back uses matched forecast months and a sustained crossover to the
end of the measured window. Missing or failed paths have no recovery date.
