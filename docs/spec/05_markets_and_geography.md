# 05 — Markets and Geography

Banking is local first. The county is the atomic market; MSAs and states aggregate counties and
carry their own brand and density effects. Digital and national channels overlay the local map.

## 1. Market units

| Level | Count | Role |
|---|---|---|
| County (county equivalent) | 3,235 + 6 point markets | Atomic market; TAM, shares, branches, demographics |
| MSA (metro/micro) | 393 metro + micro areas | Density/brand spillover, media markets for marketing, competitive analysis |
| CSA | ~185 | Optional grouping for very large regions |
| State/territory | 56 + freely associated | Legal/regulatory unit, multi-state overhead |
| National | 1 | Digital, corporate, card, custodial pools |

P75.10.17 retains county reconciliation for market shares, customers and
operations. Player income tax is uniform across locations (17 §1).

## 2. Market state per county × product

For each product family `p` (deposit segments, loan products, fee pools):
- `stock_c,p`: outstanding balances/AUM/accounts in the market (all providers).
- `flow_c,p,t`: new demand this month (new loans requested, new deposit dollars seeking a home,
  new AUM in motion, new merchant accounts, etc.).
- `shares_c,p,i`: share of stock held by each provider `i` (banks, CUs, non-bank aggregate,
  digital aggregate).
- `rates_c,p`: offered-rate distribution (P10, median, P90) from providers present.
- Derived: HHI, provider count, deposits per branch, deposits per capita, growth rates,
  underserved score (§7).

## 3. TAM dynamics (monthly)

### 3.1 Deposits

```
stock_dep_c,t = stock_dep_c,t-1 * (1 + g_sys_t * w_c + g_local_c,t) + disaster_inflows − outflows_to_MMF
g_sys  = system deposit growth (national macro, incl. QT/QE, MMF competition)
g_local = county income/population growth deviation from national (regional factor model)
```
`disaster_inflows` (9.33.16, 25 December 2026): half of what insurers pay and federal aid of a tenth of the
damage, in equal parts over months 1 to 9 after a storm, then out in equal parts over months 10 to 36, by
what each kind of account holds. Every holder of deposits in the county gets its part.

Monthly "deposit dollars in motion" (the contestable flow) =
`stock × churn_rate_segment` (accounts closing/moving, CD maturities shopping, new households,
new businesses) + net growth. Default annual contestable fraction: consumer transaction 8%,
savings/MMDA 15%, time deposits = maturing balances × 35% shopping propensity (higher when the
rate gap is large), small business 10%, commercial 12%, public funds = annual RFP cycles.

### 3.2 Loans

```
flow_loans_c,p,t = base_rate_p × driver_c,p,t × macro_multiplier_p,t × seasonal_p,month
```
| Product | County driver | Macro multiplier inputs |
|---|---|---|
| Purchase mortgage | Home sales (HMDA purchase originations share) | Home sales, mortgage rate, HPI |
| Refinance mortgage | Outstanding mortgage stock × refi incentive | Rate gap of outstanding coupon vs current (S-curve) |
| HELOC / home equity | Homeowner equity (HPI × owner households) | HPI, prime rate, consumer confidence |
| Auto | Households × vehicles × income | Vehicle sales, used-vehicle prices, auto rates |
| Credit card | Households × income | Consumer spending, unemployment, sentiment |
| Personal/installment | Households | Unemployment, consumer credit growth |
| C&I | Establishments by size × GDP | Business investment, GDP, credit spreads |
| Small business / SBA | CRA small business originations | GDP, prime, sentiment |
| OO-CRE, NOO-CRE by property type | County GDP × CRE stock proxy | CRE prices, vacancy, 5y/10y rates |
| Multifamily | Renter households × rent growth proxy | CRE (multifamily), rates |
| Construction & land | Building permits | Housing starts, rates, HPI |
| Farmland, ag production | Farm income, CRA small farm | Farm commodity index, rates |
| Lease financing | Business investment proxy | Business investment |
| Municipal loans | Population, local government | Rates |
| NDFI, warehouse, fund finance, securities-based | National pools (not county) | Mortgage volume (warehouse), equity markets |

### 3.3 Fee pools

Wealth/trust AUM in motion (proxy: investable assets × annual adviser-switch rate 4–7% + new
wealth), insurance premiums (households, businesses, property values), treasury management
clients (establishments 20+ employees), merchant processing volume (retail/food establishments ×
spend), payments volume (transaction accounts × spend).

### 3.4 Non-bank and other providers (aggregate shares, not agents)

| Product | Non-bank competitor(s) | Share behavior |
|---|---|---|
| Mortgage | Independent mortgage companies | Base ~60–65% of originations; rises in refi booms |
| Auto | Captive finance, finance companies | ~45–55%; rises with manufacturer incentives |
| Card | Large national issuers (represented by AI money-center banks) + fintech | n/a (banks) |
| Personal loans | Fintech lenders | ~30–40%; falls when credit spreads widen |
| Ag | Farm Credit System | ~40–45% of ag credit; stable |
| C&I / CRE | Private credit, life insurers, CMBS | CRE: 35–50% depending on spreads; C&I middle market private credit 10–25% |
| Deposits | Money market funds, Treasury bills (disintermediation), fintech accounts | Flow outward when MMF yield − bank deposit rate gap > ~150 bps |
| Wealth | Independent RIAs, wirehouses, robo | Large majority of AUM; banks compete for a slice |

Parameters in `appendix_B_parameter_tables.md` §7.

## 4. Presence, proximity, and scale

### 4.1 Presence vector per bank × county

- `branches_full`: full-service branches in county.
- `offices_limited`: LPOs, drive-throughs, limited service.
- `neighbor_presence`: Σ over other counties `branches × decay(distance)`, decay = exp(−d/25 mi),
  capped; same-MSA neighbors get a 1.5× multiplier.
- `msa_presence`: branch share in the MSA.
- `state_presence`: branch share in the state.
- `digital_reach`: quality of digital channel (tech tier) × national brand.
- `relationship_stock`: existing customers in the county (for cross-sell and retention).

### 4.2 Convenience (branch) attractiveness

```
convenience_i,c = (branches_i,c + 0.35·limited_i,c + 0.5·neighbor_presence_i,c)^θ
                  / Σ_j(...)^θ          θ ≈ 0.7 (diminishing returns to density)
```

### 4.3 Brand equity

Brand is a stock at three levels: county, MSA, national. Builds with presence, marketing
(brand channels), satisfaction, size, and tenure; decays without investment (≈3–5%/quarter).
New entrants start near zero locally; an MSA where the bank has presence in adjacent counties
gives a head start (spillover 30–50%). Brand multiplies response to performance marketing and
lowers CAC (`11_customers_satisfaction_marketing.md`).

### 4.4 Scale and reputation (replaces a single "level")

Scale matters through specific, visible channels:
- Fixed-cost absorption (tech, compliance, HQ) → efficiency ratio.
- Brand at MSA/national level → acquisition cost and share.
- Product breadth → cross-sell and relationship stickiness.
- Balance-sheet capacity → larger loans (legal lending limit = 15% of capital + surplus, +10%
  if fully secured by readily marketable collateral), larger relationships, public funds
  eligibility, corporate clients.
- Credit rating and listing tier → funding cost, M&A currency.
- Regulatory tiers → step costs and constraints (cuts the other way).

### 4.5 Entering a market

- A new county starts with zero share; the bank must win flow.
- Faster ramp when: same MSA as existing branches, adjacent counties, brand spillover, buying a
  branch or bank there (instant customers and share), hiring a lift-out team (relationship
  stock transfers partially), or targeting an underserved market.
- Out-of-state entry adds a one-time setup cost and ongoing state overhead (see
  `10_capital_and_regulation.md` §11); it is not legally blocked.

## 5. Competition clearing

Each month, for each county × product segment, contestable flow is split among providers with a
multinomial-logit (MCI) attraction model. Clearing is simultaneous for all banks.

```
A_i = exp( β_price · price_score_i
         + β_conv  · ln(convenience_i)
         + β_brand · ln(brand_i)
         + β_mkt   · ln(1 + response_i)          # marketing Hill response after channel auctions
         + β_sat   · (satisfaction_i − 65)/10
         + β_rel   · relationship_i              # existing customers / cross-sell
         + β_feat  · features_i                  # product features, digital tier
         + β_cap   · capability_i,p              # e.g., treasury mgmt for commercial deposits
         + β_inc   · incumbency_i )              # inertia/tenure
share_flow_i = A_i / (Σ_j A_j + A_outside)
```

- `price_score`: for deposits, (offered rate − market median)/market dispersion; for loans,
  (market median rate − offered rate)/dispersion, adjusted for credit standards (a lender that
  approves a tier competes for it; one that excludes it has no attraction there).
- Coefficients differ by segment (rate-sensitive segments have large `β_price`; small business
  and commercial weight relationship/capability/convenience; wealth weights brand and
  relationship).
- `A_outside` = credit unions, non-banks, MMFs, etc. (credit unions get their own attraction from
  their pricing posture and branches; non-banks from config shares).
- Partial adjustment: realized share of flow moves toward logit share with speed 0.6 to avoid
  jumps; per-month share change capped (config) for stability.

**Retention of existing stock** is handled in deposit/loan modules (attrition depends on
satisfaction, rate gap, convenience changes, integration disruption, and segment stickiness).

Loans add an approval stage: the share computed above is the share of **applications**; booking
depends on the bank's credit standards and tier allocations (`07_lending_and_credit.md` §4).

### 5.1 County deposits in the simulation (P75.5)

The historical clearing uses the balance-weighted county mean. For incumbents
the score measures a premium relative to their accustomed pricing path, net of
national movement. For the player it measures the perceived level against local
bank offers, with a national fallback. Use the dispersion of relative moves
with the floor and gap bounds in `markets/dynamics.json`. Partial adjustment is
on perceived offers. Policy survey percentiles are separate (08 §3.2).

For the player's county let E be condition-adjusted deposit counters raised
to the density exponent. Let w be the segment's share of other branch deposits
(including credit unions, excluding national pools). The segment's distribution
allowance C is E × maxStanding.depositsPerBranch × w. Only the **increment**
from positive pricing faces diminishing conversion. Here β is the segment’s
price sensitivity, distinct from the repricing beta in 08. With standing B (larger of
own balance and office floor), raw extra pull X = B × (exp(β × gap) − 1).
Keep X through C. Above C use C × (1 + ln(X/C)). Marginal conversion starts
at one and declines as C/X. This is a judgment about office reach using the
existing scale, with no ceiling on stock or share. Keep the market-rate pull,
satisfaction and below-market response. Apply the effective premium multiplier
to customer and marketing leads too. No deposit counter means no new wins.
A county with no local segment base gives no additional branch allowance.

Clear against all rivals simultaneously. Apply eligible mix before spending
growth room and return refusals in proportion to competing pulls. Keep
unbroken, unmatured certificates out of the player's mobile balances, including
during contraction. At close reconcile to actual books by segment. Interest
credits, money-fund leakage, runs, treasury and collateral actions are separate
book adjustments. See 08 §3.4 and 22 §3.2.

## 6. Market share reporting

- Deposit share by county/MSA/state/national: official (June SOD-style snapshot) and live
  estimate (monthly). Toggle as-reported vs adjusted TAM.
- Loan origination share by product (HMDA-like for mortgage; CRA-like for small business/farm).
- Fee businesses: AUM share (wealth/trust), premium share (insurance), client counts (treasury).
- Rank tables with movers, HHI and change, entrants/exits, competitor detail drill-down.

## 7. Opportunity scoring (map and list)

Each county gets scores (0–100) recomputed monthly:

| Score | Inputs |
|---|---|
| Underserved (deposits) | TAM per branch vs state median, population per branch, growth, HHI, CU share |
| Underserved (credit, by product) | Flow vs local bank capacity (local banks' lending relative to TAM), approval-rate proxies, non-bank share |
| Growth | Population, income, employment, permits trends |
| Competitive intensity | Rate dispersion, marketing CPC pressure, number of aggressive agents present |
| Cost to enter | CRE cost index, wage index, out-of-state overhead, disaster risk |
| Fit to you | Proximity to footprint, product capability match, brand spillover |
| Composite | Weighted (player-adjustable weights) |

## 8. Map and list (Markets section)

Deck retains the camera, controls and office/selection outlines. On software
renderers, rasterize the original rings once per shading and redraw the visible
detail after zoom. Resolve pointer hits against the original polygons including
holes. Hardware continues to draw and pick the polygon layer directly.

- Choropleth by any metric (TAM, growth, share, HHI, deposits per branch, income, unemployment,
  HPI, opportunity scores, your share, competitor's share, disaster risk). Quantile, equal
  interval, or diverging bins; colorblind-safe palettes.
- Levels: national → state → MSA → county. Click selects; side panel shows county card:
  demographics, TAM by product, top providers and shares, rates in market, your presence,
  scores, branches for sale, deals in market, recent events.
- Overlays: your branches, competitor branches (filter by bank), branches for sale, LPOs, CU
  branches, disaster footprints, MSA outlines.
- **List view**: virtualized table of counties (or MSAs/states) with column chooser, saved
  views, and presets: "Underserved deposits near me", "Fast-growing metros", "Low competition ag
  counties", "Mortgage opportunity", "SBA demand", "Wealth pools", "Distance ≤ 100 mi".
  Proximity columns: distance to nearest own branch, adjacent-to-footprint flag, same-MSA flag.
- Actions from map/list: open branch/LPO planner, view for-sale assets, set marketing target,
  compare counties (up to 4 side by side).

## 9. Branch and office network

Office types: full-service branch (owned/leased/built), in-store/retail branch, drive-through,
limited-service, loan production office (LPO; no deposits), ATM-only sites, digital (no office).
Branch economics, opening timelines and costs in `13_costs_staffing_operations.md` §7. LPOs can
be converted to branches (application + build-out, 1–2 quarters).

Branch-level data table: deposits by segment, accounts, loans originated, fee income,
contribution margin (FTP), staffing, cost, owned/leased, lease expiry, age, satisfaction,
market share in county, and actions (close, sell, relocate, convert, remodel).
