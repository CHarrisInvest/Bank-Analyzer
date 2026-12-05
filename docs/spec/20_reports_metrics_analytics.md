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

## 3. Net income and EPS walks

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
