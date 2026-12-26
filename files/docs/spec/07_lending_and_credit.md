# 07 — Lending and Credit

## 1. Loan product catalog

Each product is a config entry (`packages/config/products/loans/*.json`). Call report mapping
follows RC-C Part I. Starting parameter values in `appendix_B_parameter_tables.md` §2–3.

| Product ID | Call report line (RC-C) | Rate type options | Typical term / amortization | Collateral | Std. risk weight | Default channel |
|---|---|---|---|---|---|---|
| `res_1st_fixed30` | 1.c.(2)(a) first liens | Fixed | 30y / 30y | 1–4 family | 50% (qualifying) | Branch, LO, digital, broker |
| `res_1st_fixed15` | 1.c.(2)(a) | Fixed | 15y | 1–4 family | 50% | same |
| `res_1st_arm` | 1.c.(2)(a) | Hybrid ARM 5/1, 7/1, 10/1 | 30y | 1–4 family | 50% | same |
| `res_jumbo` | 1.c.(2)(a) | Fixed / ARM | 30y | 1–4 family | 50% | Private banking, LO |
| `heloc` | 1.c.(1) revolving | Floating (prime) | 10y draw + 20y repay | 1–4 family junior/1st | 100% | Branch, digital |
| `home_equity_closed` | 1.c.(2)(b) junior liens | Fixed | 10–20y | 1–4 family junior | 100% | Branch |
| `construction_1to4` | 1.a.(1) | Floating | 12–18m | Lot + improvements | 100% (150% if HVCRE) | Builder relationships |
| `land_development` | 1.a.(2) | Floating | 12–36m | Land | 150% HVCRE typical | RM |
| `multifamily` | 1.d | Fixed 5/7/10 or floating | 5–10y, 25–30y amort | 5+ unit residential | 100% (50% if qualifying) | RM, broker |
| `cre_owner_occ` | 1.e.(1) | Fixed reset 5y / floating | 5–10y, 20–25y amort | Owner-occupied nonfarm nonres | 100% | RM, SBA 504 |
| `cre_nonowner_office/retail/industrial/hotel/other` | 1.e.(2) | Fixed reset / floating | 3–10y, 25y amort | Income property by type | 100% | RM, broker |
| `farmland` | 1.b | Fixed / ARM | 10–30y | Farm real estate | 100% | Ag lender |
| `ag_production` | 3 | Floating, seasonal | 1y revolving/ operating | Crops, livestock, equipment | 100% | Ag lender |
| `ci_line` | 4 | Floating (prime/SOFR) | 1y revolving, renewals | Receivables, inventory (ABL), blanket lien | 100% | RM |
| `ci_term` | 4 | Fixed / floating | 3–7y amortizing | Equipment, blanket lien | 100% | RM |
| `sba_7a` | 4 or 1.e (flag) | Floating (prime + capped spread) | 10y (WC/equipment), 25y (RE) | Business assets, RE; 75–85% guaranteed | 20% on guaranteed portion | SBA lenders, BDOs |
| `sba_504_first` | 1.e.(1) | Fixed / floating | 10–25y | 1st lien 50% LTV | 100% | RM, CDCs |
| `abl` | 4 | Floating | Revolving | Borrowing base | 100% | Specialty team |
| `equipment_lease` | 10 (lease financing) | Fixed | 3–7y | Equipment (owned by bank) | 100% | Vendor programs, RM |
| `credit_card_consumer` | 6.a | Variable (prime + margin) | Revolving | Unsecured | 100% | Direct mail, digital, branch, co-brand |
| `credit_card_business` | 4 (or 6.a for some) | Variable | Revolving | Unsecured/guaranty | 100% | RM, branch |
| `auto_direct` | 6.c | Fixed | 36–84m | Vehicle | 100% | Branch, digital, refi |
| `auto_indirect` | 6.c | Fixed | 36–84m | Vehicle | 100% | Dealer network |
| `personal_installment` | 6.d | Fixed | 24–60m | Unsecured | 100% | Digital, branch, fintech partner |
| `student_private` | 6.d | Fixed/variable | 10–15y | Unsecured, cosigner | 100% | Partner |
| `securities_based` | 9.b (other) | Floating (SOFR) | Revolving | Marketable securities (LTV 50–70%) | 0–20% effective with qualifying collateral | Wealth/brokerage |
| `margin_loans` | via broker-dealer sub | Floating | Callable | Securities (Reg T) | n/a at bank | Brokerage sub |
| `municipal_loans` | 8 | Fixed / floating | 1–20y | GO / revenue pledge | 20% (GO) / 50% (revenue) | Public finance RM |
| `ndfi_warehouse` | 9.a (loans to NDFIs) | Floating | Revolving | Closed mortgages held for sale | 100% | Specialty |
| `ndfi_fund_finance` | 9.a | Floating | Revolving 1–3y | LP capital commitments | 100% | Specialty |
| `loans_to_depositories` | 2 | Floating | Lines | Varies | 20% (U.S. banks) | Correspondent |
| `participation_purchased_*` | per underlying | per underlying | per underlying | per underlying | per underlying | Network/syndication desk |

Off-balance-sheet: unfunded commitments (RC-L), standby letters of credit, commercial LCs.
Utilization dynamics per product (line usage rises before default and in downturns for C&I).

## 2. Credit tiers

### 2.1 Consumer (credit score at origination)

| Tier | Score band | Label |
|---|---|---|
| T1 | 780+ | Super-prime |
| T2 | 720–779 | Prime plus |
| T3 | 660–719 | Prime |
| T4 | 620–659 | Near-prime |
| T5 | < 620 | Subprime |

### 2.2 Commercial and ag (internal risk rating at origination, agency-equivalent)

| Tier | Internal grade | Agency-like | Label |
|---|---|---|---|
| T1 | 1–2 | A and above | Strong |
| T2 | 3 | BBB | Good |
| T3 | 4 | BB | Acceptable |
| T4 | 5 | B+ | Watch-eligible |
| T5 | 6 | B/B− | Higher risk |

After origination, loans migrate through a risk-rating scale: Pass (1–6), Special Mention (7),
Substandard (8), Doubtful (9), Loss (10). Classified = Substandard + Doubtful + Loss.

## 3. Pricing and credit standards

### 3.1 Two independent dials per product (simple mode)

| Level | Pricing posture | Credit standards |
|---|---|---|
| 1 | Aggressive: 25th percentile of market rates (lowest) | Very loose |
| 2 | Competitive: ~40th pct | Loose |
| 3 | Market: median | Standard |
| 4 | Premium: ~65th pct | Tight |
| 5 | High: 80th pct+ | Very tight |

A "set all" control applies a level to every product; per-product overrides remain visible.

### 3.2 What the dials do (no free lunch)

- **Pricing** sets the offered rate = benchmark index + product spread + tier spread + posture
  adjustment. Higher pricing lowers the bank's attraction for applications (logit price term)
  and shifts applicant mix toward borrowers with fewer options (mild adverse selection: within
  each tier, PD multiplier rises with price premium, default +6% PD per +50 bps above median).
- **Standards** change approval rates within each tier and the risk inside each tier:
  - Looser standards approve more applicants in each tier (higher DTI/LTV, weaker DSCR) and
    raise PD and LGD multipliers for that cohort.
  - Tighter standards cut approval rates and lower PD/LGD; very tight + high pricing collapses
    volume because approved applicants find better offers elsewhere.
- Both affect the exam view (management/asset quality) and the board's risk appetite metrics.

| Combination | Typical outcome |
|---|---|
| Low price + loose standards | High volume, thin margin, high future losses (worst risk-adjusted) |
| Low price + tight standards | Moderate volume of best borrowers, thin margin, low losses (a defensible "quality share" strategy) |
| High price + loose standards | Moderate volume skewed to weaker credits, high yield, high losses |
| High price + tight standards | Very low volume; only relationship/captive borrowers |
| Market + standard | Baseline |

### 3.3 Advanced mode (term sheet)

Per product: max LTV, min DSCR, max DTI (or max payment-to-income for consumer installment),
credit-line assignment policy for cards and HELOCs (initial line as a multiple of income by
tier, line-increase and line-decrease rules), max term, amortization, rate type mix (fixed share),
prepayment penalty structure, personal guarantee requirement, covenant package (light/standard/
heavy), appraisal requirement thresholds, max loan size (≤ legal lending limit), required deposit
relationship (compensating balances / relationship pricing), and rate floors on floating loans.
Each setting maps to the same internal parameters (approval rate by tier, PD/LGD multipliers,
yield, prepayment, deposit capture) and the UI shows the mapping.

### 3.4 Guidance shown with every pricing/standards control

For the current single-bank table keep the borrower standard, market rate,
quote, loss and return bases visible with the controls. Compare the draft
with the applied plan including the earnings effect of provision (20 §3).
Keep the modification terms beside their loan type in Workouts (19 §5).
The fuller pricing breakdown below remains a design target.

Expected monthly applications, approvals and booked volume by tier; average yield; expected
lifetime loss rate; risk-adjusted margin after FTP, expected loss, servicing cost and capital
charge (RAROC); 12-month Δ NI and Δ provision from the impact preview; peer median levels.

## 4. Origination funnel

```
apps_c,p,tier = flow_c,p × share_apps_bank,c,p × applicant_mix_c,p,tier(macro)
approved      = apps × approval_rate_p,tier(standards, macro tightening) × tier_allocation_p,tier
booked        = approved × pull_through_p(price competitiveness, speed/tech tier)
```

- **Tier allocation sliders** (per product, 0–100% per tier): the maximum share of approvable
  applications in that tier the bank will book. Example: Subprime 0% excludes the tier
  entirely (and removes price attraction for those applicants).
- **Capacity**: producer headcount caps volume (LO capacity, RM capacity, underwriting
  throughput). If demand exceeds capacity, the pipeline lengthens and pull-through falls.
- **Applicant mix** shifts with the macro: in downturns T1/T2 applications fall more than
  proportionally for discretionary credit, and commercial applicants skew toward weaker grades.
  In strong expansions, prime applicants rise.
- **Pipeline**: products with lag (mortgage 1–2 months lock-to-close; commercial 1–3 months;
  construction draws over the term) carry a pipeline state. Rate locks create pipeline
  interest-rate risk for HFS mortgages (hedgeable with forward sales).

## 5. Balance runoff

- Scheduled amortization per cohort (level payment or interest-only periods).
- Prepayment speeds (CPR) by product: base seasoning ramp × refi incentive S-curve (mortgage,
  multifamily with penalties dampening) × turnover (home sales) × burnout. Auto/personal
  prepay 1.5–2.5%/month ABS-like; C&I lines utilization dynamics; card revolve/payment rates.
- Floating loans reprice on index reset dates (monthly prime/SOFR; ARMs at reset with caps).
- Maturing balloon loans (CRE): refinance in-house (retention probability depends on pricing
  vs market and relationship) or leave; refinance stress if DSCR at new rates < 1.0 →
  extension/modification or default (key mechanic for rate-shock CRE stress).

## 6. Cohorts and vintages

- **Player banks**: one cohort per product × tier × origination quarter (vintage), tracked for
  up to 40 quarters; older vintages merge into a seasoned cohort. Each cohort stores balance,
  original balance, weighted coupon, fixed/floating split, weighted LTV/DSCR proxy, seasoning age,
  standards level at origination, channel, county mix (top counties + rest), delinquency
  buckets, nonaccrual, ACL, and cumulative losses.
- **AI banks**: product × tier × six seasoning buckets (0–1Q, 2–3Q, 4–7Q, 8–11Q, 12–19Q, 20Q+)
  with Markov aging; same fields aggregated. Configurable; the engine is generic over the bucket
  definition.
- Vintage analytics (player): cumulative loss curves by vintage vs expected; static pool tables.

## 7. Credit risk model

### 7.1 Probability of default (monthly hazard)

```
logit(PD_annual) = a_p,tier
                 + b_p · ΔUR_local(12m)            + b2_p · (UR_local − NAIRU)
                 + c_p · HPI_growth_local(12m)     (residential, HELOC, construction)
                 + d_p · CRE_price_growth_type(12m)(CRE by property type)
                 + e_p · GDP_gap                   + f_p · rate_shock_term (floating & refi risk)
                 + g_p · farm_income_index         (ag)
                 + u_standards + u_price_adverse + u_channel + u_concentration
                 + seasoning_p(age)                (hump-shaped: peaks 12–30 months for consumer)
                 + ε_systematic,t (shared industry factor) + ε_bank,t (idiosyncratic)
hazard_monthly = 1 − (1 − PD_annual)^(1/12)
```

- Systematic factor correlation: all banks share a national credit factor per product family
  and regional factors per county/MSA so losses cluster.
- Idiosyncratic bank-level noise is larger for small portfolios (few loans → lumpy losses):
  for player and small AI banks, CRE/C&I defaults are drawn as **discrete loan events** from the
  material-loan list (§10) rather than smooth rates.

### 7.2 Loss given default

```
LGD = max(floor_p, 1 − recovery)
recovery (secured RE) = min(1, (collateral_value_at_default × (1 − liquidation_cost)) / EAD)
collateral_value_at_default = original_value × HPI/CRE index path (local) × distress_discount
```
Unsecured LGD 75–90%; auto via used-vehicle index; ag via farmland values; C&I via collateral
type. Recoveries for unsecured arrive over 6–24 months post charge-off.

**9.33.11 and 34, 25 December 2026.** A storm takes 40% of the share destroyed off the collateral of loans on
real property, a pool by the share of its loans in the county and a loan kept one by one in its own county.

### 7.3 Exposure at default

Term loans: amortized balance. Revolvers: `drawn + CCF × undrawn` with CCF rising in stress
(C&I 50–75%, HELOC 30–50%, cards 70–90%).

### 7.4 Concentration effects

CRE concentration (CRE / total capital) and sector concentration (largest NAICS share, ag share,
single-property-type share) raise the cohort's sensitivity to its sector factor (fatter tails),
and raise exam scrutiny. Supervisory thresholds: construction & land ≥ 100% of total capital,
or total non-owner-occupied CRE ≥ 300% of capital with ≥ 50% growth in 36 months → heightened
risk-management expectations (step-up cost, exam focus).

## 8. Delinquency, nonaccrual, charge-off, workout

### 8.1 Migration

States: Current → 30–59 DPD → 60–89 DPD → 90+ DPD (accruing or nonaccrual) → Charge-off /
Foreclosure / OREO, with cure transitions back to current. Monthly roll rates derive from PD
so that cumulative defaults match the hazard, with product-specific cure rates (higher for
mortgages with forbearance; low for cards past 60 days).

**9.33.13–14, 25 December 2026.** Of the loans still paying in a struck county some miss a payment: 3% of
those on real property for each 1% destroyed, half that of others, a quarter at most. A tenth of them are in
trouble; the rest catch up.

**9.34.3, 12, 15 and 16, 26 December 2026.** A loan behind earns nothing. What it would have earned is kept, month
by month at that month's rate, and paid in full when its borrower catches up: income then, and shared with
whoever holds a part. A loan charged off, sold, foreclosed or put on new terms never pays it. Cards pay the
whole months they missed.

### 8.2 Charge-off timing (FFIEC retail policy, simplified)

- Closed-end consumer: charge off at 120 DPD.
- Open-end consumer (cards, unsecured lines): 180 DPD.
- Residential RE: write down to collateral value less cost to sell at 180 DPD; remainder moves
  through foreclosure → OREO.
- Commercial: charge off when loss is confirmed (model: at default, write down to collateral
  value less cost; partial charge-offs allowed).

### 8.3 Foreclosure and OREO

- Foreclosure timeline by state: judicial-foreclosure states take longer (config table of
  states with judicial process; default 12–24 months vs 4–9 months non-judicial).
- At foreclosure, the property moves to OREO at fair value less cost to sell; holding costs
  (taxes, insurance, maintenance) 6–10% of value per year; subsequent write-downs as values
  fall; sale in 6–24 months (absorption depends on local HPI/CRE and liquidity); gain/loss on
  sale to RI 5.j.
- Player choices for OREO: list at market (slower, higher price), price to sell (fast, discount),
  bulk sale to investor (fastest, deepest discount), lease out (rental income for CRE).

### 8.4 Modifications and workouts

Programs: payment deferral/forbearance, term extension, rate reduction, principal forgiveness
(rare), A/B note restructures for CRE, loan sale (note sale). Modified loans to borrowers in
financial difficulty are disclosed; re-default probabilities by type. Workout strategy is a
policy per product (simple mode) and a per-loan choice for material loans.

## 9. CECL allowance

The fixed model carries both log seasoning and its deterministic exponential.
Compute the constant long-run multiplier once per product and scenario after
reversion. Retain every cohort, schedule, quarter and annual tail step and the
same operation order within the loss calculation.

```
ACL = Σ_cohorts  balance × remaining_lifetime_PD(R&S forecast + reversion) × LGD × (1 + Q-factor)
      + unfunded_commitment_reserve
      + individually evaluated loans (collateral-dependent: shortfall to collateral value)
Provision = ACL_t − ACL_{t−1} + net charge-offs_t
```

- Reasonable-and-supportable period: 8 quarters using the consensus macro path (player may
  choose the bank's "economic forecast" source: consensus, internal baseline, or a weighted
  scenario blend), then straight-line reversion to long-run loss rates over 4 quarters.
- A loan that has only missed a payment is reserved like one that pays, for its remaining life (9.34.2, 26
  December 2026). One in trouble carries what a default loses now, times its stage's odds of charge-off.
- Day-1 effect: new originations immediately add lifetime expected losses, so fast growth
  raises provision now, especially in lower tiers and longer-lived products.
- Q-factor overlay: player slider −20% to +50%; examiners review: if ACL coverage falls below
  peer and model-implied ranges, exam findings require a build (forced provision) and the
  management component suffers.
- Disclosure: ACL by product, coverage ratios, roll-forward.

For the funded loan roll-forward, ending ACL = opening ACL + funded provision −
gross charge-offs + actual recoveries. Exclude the separate unfunded provision
and reserve. Include principal forgiven and the loss on a note sold in default
with ordinary write-downs. Retain a product with loss or recovery activity even
if no balance remains. The expected loss on today's performing book and the
through-cycle benchmark are prospective annual rates. Keep them separate from
realized net losses and the vintage's cumulative experience (20 §2.1).

## 10. Material loan review

For commercial products (CRE, construction, C&I, ag, multifamily, SBA) and jumbo mortgages,
the engine generates **individual loan records** above a materiality threshold
(default: ≥ 0.5% of the bank's total capital or ≥ $1M, whichever is lower, capped at the top 500
loans). Each record: borrower (fictional name, industry/property type, county), amount,
commitment, rate/type, maturity, LTV/DSCR/leverage at origination and current, guarantor
strength, risk rating, payment status, covenant status, relationship deposits, profitability.

**9.34.3 and 14, 26 December 2026.** A home construction loan's record holds what is lent beside its commitment, of
which it draws a twelfth in each month it pays. Limits, this threshold and the sale of a part read the
commitment; losses, the allowance and late loans read what is lent.

Player actions: review (reveals updated financials; may trigger rating change), require
additional collateral/guarantee (risk down, attrition risk up), restructure, place on watch,
sell the loan/participation, exit at maturity, pursue workout. Loan review spend (internal or
outsourced) improves early detection of migration (fewer surprise downgrades, better exam
outcomes).

**Tax basis (P75.4).** Municipal loans earn federal-exempt interest in 4141,
including interest collected on cure. The product carries no bank-qualified
designation. Loan location has no tax weight (P75.10.17). Sales are ordinary. See 17
for carry costs, tax timing of actual credit losses and eligibility limits.

## 11. Held-for-sale, loan sales, and secondary marketing

- Mortgages can be originated for sale (HFS) or held (HFI) by policy (e.g., "sell all
  conforming fixed; hold ARMs and jumbos"). HFS loans sold monthly to agencies (GSE cash window
  or MBS swap) or aggregators. Gain-on-sale = (market price − par) + SRP − hedge cost, priced
  from current rates, note-rate pricing, and agency guarantee fees. Option: servicing retained
  (creates MSR asset; servicing fee ~25 bps) or released (SRP premium).
- Other loan sales: whole loans or pools of auto, personal, student, CRE notes, C&I
  participations, nonperforming notes. Buyer demand from AI banks and outside investors;
  price = present value at market yield for the pool's credit (spread grid by tier and product)
  minus liquidity discount; worse when credit spreads are wide.
- Participations sold (to other banks) to stay under the legal lending limit or concentration
  targets; servicing retained; fee spread.

## 12. Securitization (scale-gated by suitability, not law)

Available products: auto, card (master trust), private-label mortgage, equipment, student,
personal. The UI shows eligible loans by tier and seasoning; the player picks amounts per tier,
structure (senior/mezz/residual), and retention (≥ 5% risk retention required). Pricing comes
from the ABS spread curve by asset class and rating (wider in stress) plus a management-quality
execution noise term. Benefits: funding, capital relief (if significant risk transfer),
gain/loss on sale; costs: legal, rating, trustee, structuring (fixed costs make it uneconomic
below ~$250–500M issuance).

## 13. Government-guaranteed lending

- **SBA 7(a)**: requires SBA lender approval (then Preferred Lender status after track record
  for faster delegated approvals). Guarantee 85% (≤ $150k) / 75% (above), max guaranteed $3.75M;
  upfront guarantee fee tiers and an annual lender service fee on the guaranteed portion
  (FY2026 0.55%); max rate spreads over prime by loan size. Guaranteed portion can be sold in
  the secondary market at a premium (historically 105–112% of par depending on spread and
  maturity) with servicing retained (minimum 1%); premium gains in RI 5.i. Unguaranteed
  portion retained; SBA purchase on default reduces LGD to the unguaranteed share.
- **SBA 504**: first-lien bank loan (≈ 50% LTV) alongside a CDC debenture (40%); lower risk.
- **USDA B&I, FSA guaranteed farm loans**: similar guarantee mechanics for rural/ag.
- **FHA/VA/USDA mortgages**: require HUD/VA approval; sold into Ginnie Mae pools (requires
  issuer approval) or to aggregators; higher-yield, lower-score borrowers with government
  insurance; buyout risk on delinquent pool loans.

## 14. Indirect and third-party origination programs

- Program types: auto dealer networks (indirect auto), RV/marine dealers, home-improvement
  contractors, medical/elective financing, fintech marketplace partners (personal loans, BNPL
  installment), student loan partners, equipment vendor programs.
- Discovery is quarter by quarter: the player funds partner development (cost per quarter) and
  receives offers with characteristics: volume range, product, term, tier distribution, dealer
  reserve/fee economics, fraud and early-payment-default history, concentration, exclusivity,
  data quality, and required onboarding (1 quarter). Program performance varies around the
  advertised profile; bad partners show up via early delinquencies.
- Economics: dealer reserve (rate markup share) or flat fee paid upfront and amortized; higher
  volumes with less control; credit flagged as third-party channel (`u_channel` PD uplift) and
  third-party risk management cost; regulators scrutinize fintech partnerships (BaaS-like).

## 15. Participations and syndications purchased

Marketplace of participations (from AI banks): shared national credits, local overline loans,
CRE participations. Due diligence spend reduces hidden-risk probability; purchased credits carry
an `u_channel` uplift (adverse selection: sellers keep their best credits) unless relationship
with the lead bank is strong.

## 16. Hedging

Fixed-rate loan hedging (pay-fixed swaps, portfolio-layer approach) is in
`09_securities_alm_irr.md` §6; mortgage pipeline hedging (forward TBA sales) in §11 above.

## 17. As built through P75.7 (clarifications to §§6–10)

A new loan has no missed payment at closing. Among eligible payers,
troubled entry is monthly hazard divided by the conditional chance of
eventual charge-off from trouble, bounded by the paying balance. Apply
simple misses to the remainder. Simple misses cure over time unless a
workout induces migration. Troubled entrants reach 60 next month. At 60
and 90, roll and cure compete and the rest stay. Recovered borrowers can
miss again. The engine tracks aggregate stages and separate material
records, not identities within a pool. The configured roll rates approximate
§8.2 timing. They are not individual statutory countdowns.

In the reports the product determines whether 90+ is still accruing.
Pending liquidation is always nonaccrual. For interest income the player
uses the average paying balance, leaving out all arrears and recognizing
catch-up interest on cure. These conventions make the reported 90+
accruing balance unsuitable as a measure of current interest receipts.

Lines draw toward stressed utilization and construction draws in stages.
Exclude fresh and past-due principal from incremental draws. The
allowance distinguishes exposure on the funded balance and the converted
undrawn amount. For guaranteed products use the product's loss severity
once. Fees and the blend of guaranteed and residual risk weights are
separate. No second recovery is due on the insured share.

Collateral proceeds pay down principal. A foreclosure transfers property at
the recoverable value with further shortfalls charged off. Subsequent OREO
results are separate from loan losses. For whole charge-offs and the
collectible share of A/B write-offs, age zero is the write-off month.
Collect in months 6–24 inclusive, even when the individual action precedes
the credit pass. Vintage loss nets scheduled collections at recognition.
Use actual cash in the funded roll-forward, including on extinguished books.
A modification can redefault. Its extra risk and the foreclosure shortfall
enter the allowance separately. The pooled projection uses the configured
forecast, reversion, amortization, prepayment and seasoning over remaining
life and separates future draws. Individual rating and collateral actions
affect realized outcomes. The cohort allowance is not a new appraisal of
each material borrower. See 14 §4.6 for AI approximations and 22 §5.2
for matched evidence and limitations.
