# Appendix B — Starting Parameter Tables

All values are **initial estimates** for config defaults, chosen to be plausible for mid-2026.
Every value is tunable and must be validated by the calibration suite
(`22_calibration_and_validation.md`) against the supplied call report and FRED data. Ranges show
the plausible band; the single value is the default.

## 1. Global

| Parameter | Default | Range |
|---|---|---|
| Comp loading factor (benefits, payroll tax) | 1.35 | 1.25–1.45 |
| Annual merit/wage inflation | CPI + 0.5 pp | — |
| Federal tax rate | 21% | statutory |
| Long-term tax-exempt rate (§382) | 3.5% | 3–4.5% |
| Cost of equity (base, small bank) | 11.5% | 9.5–14% |

## 2. Loan products (market-median pricing for tier T3; through-the-cycle credit)

| Product | Rate benchmark + spread | Upfront fee | TTC annual NCO | Severe-recession peak NCO | LGD (TTC) | Prepay / utilization |
|---|---|---|---|---|---|---|
| 30y fixed 1st lien | Market mortgage rate | 0.5–1.0% | 0.15% | 2.5% | 25% | CPR 6% base + refi S-curve |
| Hybrid ARM | 5y UST + 2.10% | 0.5% | 0.20% | 3.0% | 25% | CPR 9% + reset incentive |
| Jumbo | Mortgage rate − 0.10% | 0.25% | 0.10% | 1.8% | 25% | CPR 7% |
| HELOC | Prime + 0.50% | 0–$500 | 0.30% | 3.0% | 60% | Utilization 45% (stress 55%) |
| Closed-end home equity | 5y UST + 3.00% | 0.5% | 0.40% | 3.5% | 60% | CPR 10% |
| 1–4 construction | Prime + 1.00% | 1.0% | 0.80% | 8.0% | 35% | Draw over 12 months |
| Land & development | Prime + 1.50% | 1.0% | 1.20% | 10.0% | 50% | — |
| Multifamily | 5y UST + 2.00% | 0.5% | 0.10% | 1.5% | 25% | Prepay penalty step-down |
| Owner-occupied CRE | 5y UST + 2.50% | 0.5% | 0.25% | 2.0% | 30% | CPR 8% |
| NOO CRE office / retail / industrial / hotel | 5y UST + 2.75 / 2.60 / 2.30 / 3.25% | 0.5–1.0% | 0.40 / 0.35 / 0.15 / 0.50% | 5.0 / 3.5 / 2.0 / 6.0% | 40 / 35 / 30 / 45% | Balloon refi at maturity |
| Farmland | 5y UST + 2.00% | 0.5% | 0.10% | 2.5% | 20% | CPR 6% |
| Ag production | Prime + 0.75% | 0.25% | 0.30% | 3.0% | 40% | Seasonal draw/paydown |
| C&I line | Prime + 0.50% (or SOFR + 2.50%) | 0.25% + unused 0.25% | 0.50% | 2.8% | 40% | Utilization 42% (rises pre-default) |
| C&I term | 5y UST + 2.75% | 0.5% | 0.60% | 3.0% | 45% | CPR 10% |
| SBA 7(a) | Prime + 2.75% (capped) | Per SBA fee rules | PD 3.0%/yr on loan | PD 8% | 60% on unguaranteed portion | CPR 10% |
| ABL | SOFR + 2.25% | 0.75% | 0.40% | 2.0% | 25% | Borrowing base |
| Equipment lease | 3y UST + 2.75% | 0.5% | 0.40% | 2.0% | 40% | Scheduled |
| Credit card (consumer) | Prime + 13.0% | Annual fee 0 | 4.0% | 10.5% | 90% | Payment rate 30%/mo; revolve 55% |
| Auto direct | 3y UST + 2.00% | 0 | 0.60% | 2.0% | 50% | 1.8%/mo ABS |
| Auto indirect | 3y UST + 2.50% (dealer reserve 1–2%) | Dealer flat fee 0.75% | 0.90% | 3.0% | 55% | 1.8%/mo ABS |
| Personal installment | 3y UST + 7.00% | 1–5% | 3.0% | 7.0% | 85% | 2.5%/mo |
| Securities-based lending | SOFR + 2.00% | 0 | 0.01% | 0.10% | 10% | Utilization 50% |
| Municipal loans | Muni curve + 0.25% | 0 | 0.01% | 0.10% | 20% | — |
| Mortgage warehouse | SOFR + 2.25% | 0.125% | 0.05% | 0.5% | 10% | Turnover 15–25 days |
| Fund finance (subscription lines) | SOFR + 2.00% | 0.25% | 0.01% | 0.10% | 10% | Utilization 55% |

## 3. Credit tiers

### 3.1 PD multipliers (relative to T3) and price adds

| Tier | Consumer PD × | Consumer rate add | Commercial PD × | Commercial rate add |
|---|---|---|---|---|
| T1 | 0.15 | −0.75% | 0.30 | −0.50% |
| T2 | 0.35 | −0.35% | 0.60 | −0.25% |
| T3 | 1.00 | 0 | 1.00 | 0 |
| T4 | 2.60 | +2.00% | 1.90 | +0.75% |
| T5 | 6.00 | +5.50% | 3.50 | +1.75% |

### 3.2 Applicant mix (baseline; recession shifts 8–12 pts from T1–T2 to T4–T5 at peak)

| | T1 | T2 | T3 | T4 | T5 |
|---|---|---|---|---|---|
| Consumer | 22% | 26% | 24% | 14% | 14% |
| Commercial | 12% | 28% | 32% | 18% | 10% |

### 3.3 Approval rates by credit-standards level (consumer; commercial similar shape)

| Level | T1 | T2 | T3 | T4 | T5 | Within-tier PD × | LGD × |
|---|---|---|---|---|---|---|---|
| 1 Very loose | 0.97 | 0.93 | 0.85 | 0.70 | 0.50 | 1.35 | 1.15 |
| 2 Loose | 0.96 | 0.91 | 0.79 | 0.58 | 0.35 | 1.15 | 1.07 |
| 3 Standard | 0.95 | 0.88 | 0.72 | 0.45 | 0.20 | 1.00 | 1.00 |
| 4 Tight | 0.93 | 0.82 | 0.61 | 0.30 | 0.08 | 0.87 | 0.92 |
| 5 Very tight | 0.90 | 0.75 | 0.50 | 0.15 | 0.02 | 0.75 | 0.85 |

Pricing adverse selection: +6% PD per +50 bps above market median (cap +30%).

## 4. Deposit segments

These indicative repricing and attrition figures do not identify the volume
won at a premium. See 05 §5.1 for the office allowance and 22 §3.2 for the
separate volume experiment. P75.5 adds no coefficient to the table.

| Segment | Beta rising / falling | Base attrition (monthly) | Rate-gap sensitivity κ | Insured share | Avg balance |
|---|---|---|---|---|---|
| Primary consumer | 0.15 / 0.10 | 0.6% | 0.3 | 95% | $9K |
| Secondary consumer | 0.35 / 0.25 | 1.0% | 0.8 | 92% | $15K |
| Rate shopper | 0.90 / 0.85 | 2.5% | 3.0 | 85% | $60K |
| Mass affluent / wealth | 0.55 / 0.45 | 0.8% | 1.2 | 65% | $180K |
| Small business | 0.25 / 0.20 | 0.8% | 0.6 | 70% | $45K |
| Commercial | 0.60 / 0.50 (via ECR/rates) | 0.7% | 1.0 | 20% | $1.2M |
| Public funds | 0.85 / 0.85 | RFP cycle | 3.0 | Collateralized | $5M |

Mix shift: when fed funds rises 100 bps, 3–6% of NIB balances migrate to IB/time over the next
12 months (reversing partly when rates fall). MMF outflow pressure begins when MMF yield − bank
savings/MMDA median > 150 bps.

## 5. Securities spreads (vs Treasury at duration)

Agency debt +15–40 bps; agency MBS nominal +100–150 (OAS +40–70); CMO +60–120; agency CMBS
+50–90; munis (tax-exempt) yield ratio 65–80% of Treasury; IG corporates A +90, BBB +130;
senior ABS +50–100. Stress widening multiplies spreads by 1.5–3×.

## 6. Fee and business economics

| Item | Default |
|---|---|
| Debit: active cards per checking account | 0.75 |
| Debit: purchases per active card per month | 24 |
| Debit: average ticket | $47 |
| Debit interchange (exempt) | $0.52 per transaction (network-set; drifts with inflation) |
| Debit interchange (covered) | $0.21 + 0.05% × ticket + $0.01 |
| Debit network + processing costs | $0.13 + $0.04 per transaction |
| Debit fraud loss (issuer-borne) | 7 bps of purchase volume (system-wide total incl. merchants ≈ 15–17 bps) |
| Credit card interchange | 2.0% of purchase volume |
| Card rewards cost (cash back / premium) | 1.0% / 1.6% of volume |
| Overdraft incidents per checking account per year | 2.0 at "high" fee level, falls with lower fees (behavioral) |
| Overdraft fee (presets none/low/med/high) | $0 / $15 / $25 / $35 |
| Mortgage gain-on-sale margin | 100 bps (cycle 50–250) |
| Mortgage servicing fee | 25 bps conventional; 44 bps legacy Ginnie |
| Servicing cost per loan per year | $90 performing; $1,200 delinquent |
| Cost to originate (mortgage, all-in) | $11–13K per loan |
| LO commission | 100 bps (range 75–125) |
| Wealth advisory fee (blended) | 0.80% of AUM |
| Personal trust fee (blended) | 0.75% of AUM; minimum $3K/yr |
| Custody | 2–5 bps |
| Insurance agency commission | 14% of premiums (P&C personal 12–15, commercial 12–18, benefits 4–8) |
| Treasury management fees per commercial client per month | $250 (small) to $2,500 (middle market) |
| Merchant acquiring net revenue | 0.45% of processing volume (own acquiring); 15% residual (referral) |
| BaaS program fee per active account per month | $0.50–$2.00 |
| BOLI crediting rate | 10y UST − 0.5% to + 0.5% (smoothed) |

## 7. Non-bank and other provider shares (national baseline; local variation by features)

| Product | Non-bank / other share | Notes |
|---|---|---|
| Mortgage originations | 62% independent mortgage companies | +10 pts in refi booms |
| Auto loans | 50% captives & finance companies; CUs separately modeled | |
| Personal loans | 40% fintech/consumer finance | Falls when spreads widen |
| Farm debt | 45% Farm Credit System; 20% other (USDA, individuals, insurers) | Banks ≈ 35% |
| CRE debt | 35–50% CMBS, life companies, GSE multifamily, private credit | Rises when bank standards tighten |
| Middle-market C&I | 15% private credit | Rising trend |
| Deposits | MMFs and T-bills as outflow sink; fintech accounts as a national digital provider | |

## 8. Marketing

| Channel | Base unit cost | Carryover (monthly) | Notes |
|---|---|---|---|
| Paid search | CPC: mortgage $25, deposits $10, cards $15, personal $20, SB $18 | 0 | Congestion exponent e = 0.6 |
| Paid social/video | CPM $12 | 0.2 | |
| Display | CPM $4 | 0.3 | |
| Direct mail | $0.65 per piece; response 0.5% (cards 0.3%, CD promos 0.8%) | 0.1 | |
| Local TV / radio / outdoor | Per media market spend; reach curve | 0.6–0.8 | Brand stock builder |
| Rate tables/aggregators | Per click $4–8 (deposits), per lead $40–120 (mortgage) | 0 | Rank by rate |
| Lead purchase | $40–150 per lead | 0 | Lower approval rates |
| Email/CRM | ~$0 marginal; platform fixed | 0.1 | Capped by base |
| Referral programs | $100–$500 per funded relationship | — | |
| Events/sponsorships | Fixed per event | 0.4 | |

CAC anchors (all-in, to validate emergent results): consumer checking $250–$500; digital
savings $150–$300; credit card $200–$400; mortgage marketing cost per funded loan
$1,500–$3,000; small business account $400–$900.

## 9. Costs

### 9.1 Role base salaries (national; × regional wage index)

From the original notes: teller/CSR $42K; personal banker $62K; branch manager $105K; loan
processor $62K; credit analyst $95K; underwriter $105K; commercial lender $165K; consumer
lender $72K; mortgage LO $55K + commission; servicer $62K; servicing manager $105K; wealth
advisor $140K; relationship support $60K; trust officer $130K; portfolio manager $170K; broker
$60K + payout; IB analyst $150K; IB associate $200K; IB MD $500K; insurance producer $60K +
commission; treasury sales $130K; cash management ops $75K; payments ops $78K; ops specialist
$65K; software engineer $165K; compliance/BSA officer $130K; risk officer $150K; executive
(small bank CxO) $350K (scales with size).

### 9.2 Facilities

| Item | Default |
|---|---|
| Full-service branch size | 3,000 sq ft |
| Lease rate | $18–$90 per sq ft per year × county cost index |
| Fit-out | $300–$500 per sq ft |
| Build (land + construction) | $2.5–6.0M |
| Branch staff | 4–7 FTE |
| Branch non-staff opex | $60–120K/yr + occupancy |
| ATM | $25K/yr all-in per machine |
| LPO | 1,200 sq ft; 2–5 producers |

### 9.3 Technology (monthly)

| Platform | Basic | Standard | Premium |
|---|---|---|---|
| Core (service bureau) | $15K + $2.00/account | $25K + $2.75/account | $45K + $3.50/account |
| Digital banking | $5K + $0.50/user | $15K + $1.00/user | $40K + $2.00/user |
| Loan origination (per product family) | $3K + $60/app | $8K + $45/app | $20K + $35/app |

### 9.4 Regulatory step costs (one-time / ongoing per year)

| Threshold | One-time | Ongoing |
|---|---|---|
| $1B (audit/ICFR) | $0.3–0.6M | $0.4–0.8M |
| $10B | $5–10M | $8–15M (+ Durbin haircut) |
| $50B | $5–15M | $15–30M |
| $100B | $50–100M | $60–120M |
| $250B | $50–150M | $100–200M |
| $700B | $150M+ | $300M+ |

### 9.5 Multi-state

New state: one-time $150–400K; ongoing $75–200K/yr (national banks ×0.7 ongoing).

## 10. Capital markets

| Item | Default |
|---|---|
| Opening common | $10 price, $1 par. Organizers 25%, local 70%, community 5% (cohort weights are judgments) |
| BHC preparation / legal closing | $25,000 / $50,000 at opening prices, judgment (10 §7.1) |
| Sub debt spread over UST by rating | A 140 bps; BBB 210; BB 330; unrated private placement 400 |
| Preferred coupon spread add vs sub debt | +125 bps |
| Senior HoldCo spread vs sub debt | −60 bps |
| Equity private placement discount to fair value | 10% (small/unprofitable up to 25%) |
| IPO discount | 12% |
| Index inclusion bump / persistent premium | +3% temporary / +1.5% persistent |
| Dividend cut reaction | −10% (range −5% to −15%) |

## 11. M&A

| Item | Default |
|---|---|
| Core deposit premium (branch sales) | 4% (range 2–8%, higher with higher rates) |
| CDI on acquired core deposits | 2.5% (range 1–4%) |
| Cost saves (in-market / adjacent / out-of-market) | 35% / 25% / 15% of target noninterest expense (overlapping functions only) |
| Integration costs | ≈ 1.0–1.5× annual cost saves |
| Deposit attrition (normal / troubled integration) | 3% / 10% |
| Break-up fee | 3.5% of deal value |
| Stage costs | Stage 1: 0.10% of value (min $50K); Stage 2: 0.35% (min $150K); approvals: legal 0.15% |

## 12. Macro model defaults

| Parameter | Default |
|---|---|
| Potential real growth | 1.9% |
| NAIRU | 4.2% (random-walk drift sd 0.05 pp/yr) |
| Neutral real policy rate | 0.75% |
| Inflation target | 2.0% |
| Okun coefficient | 0.5 |
| Policy smoothing per meeting | 0.3 |
| Term premium mean / sd | 0.5% / 0.4% |
| BBB spread mean | 1.4% |
| Mortgage–10y spread mean (range) | 1.8% (1.4–3.0%) |
| Equity drift / vol (expansion) | 7% / 15% annual |
| Recession share of months | 12–14% |
| Severity mix (mild/moderate/severe/extreme) | 55 / 30 / 12 / 3% |

## 13. Event hazards (annual base, scaled by size and controls)

| Event | Base annual probability |
|---|---|
| Cyber incident (material) | 2% small bank → 6% large |
| Core/digital outage (> 1 day) | 4% |
| Employee or borrower fraud (material) | 3% |
| Wire fraud loss | 2% |
| Lawsuit (material) | 2% |
| Social-media rumor (run trigger, conditional on uninsured share) | 0.5–3% |
| Key-person departure (producer team) | 5% per business line |
| Failure of an outside company the bank or a line relies on (9.33.20) | 1% each, not scaled |

## Phase 8 parent operations (8.3.1, 16 December 2026)

See `accounting/group.json` operations for the private parent's annual
professional, administrative, compliance and optional support charges at
opening prices and invoice terms. These are first judgment values for a
single-bank issuer without public-company overhead. Apply the same cost
escalation as the bank, divide each by twelve and round in cents. Leave
the standard tax parameters and existing bank cost anchors in force.

## Phase 8 supervision (8.4, 16 December 2026)

Use `accounting/group.json` supervision for the response, review, cure
and debt milestones, adverse losses and density change, supervisory
cadence, liquidity factors, designated surcharge buckets and Regulation W.
The stress shock and review assumptions are first judgment inputs under
W8. Keep the existing annual and build costs in `regulation/thresholds.json`
and the bank's fixed conservation schedule in `regulation/capital.json`.

## Phase 8 governance (8.5, 16 December 2026)

Use `player/governance.json` and 18 §6.4. The thresholds 45, 35 and
20, two consecutive quarters and the 10% major raise boundary come
from 18 §6.2. The weights, committee tiers, scoring spans, eight-month
mandate, owner hurdles, near-capital margin, material loss test and
incentive terms are first judgments under W8. See 13 §2 and 15 §10.
Retain the existing director fee curve and private ownership weights.

## Phase 8 credit indications (8.7, 17 December 2026)

Use `corporate/ratings.json` and 15 §7. Annual fee $25,000 per
engagement. Judgment figures except the inherited A, BBB, BB and
private anchors for subordinated notes. Quote term spreads on the
issue grade, overnight and eligibility on the bank issuer.

| Grade | Line ceiling as fraction of normal | Overnight Δ bp | Indicative term bp over Treasury | Confidence |
|---|---:|---:|---:|---:|
| NR | 1 | 0 | private floor 400 | 0 |
| AAA | 1 | −3 | 75 | .75 |
| AA | 1 | −2 | 100 | .70 |
| A | 1 | −1 | 140 | .65 |
| BBB+ | 1 | 0 | 180 | .60 |
| BBB | 1 | 0 | 210 | .55 |
| BBB− | .90 | 5 | 250 | .50 |
| BB+ | .75 | 15 | 290 | .15 |
| BB | .60 | 25 | 330 | 0 |
| B | .35 | 60 | 500 | −.06 |
| CCC | 0 | 120 | closed | −.12 |
| D | 0 | 200 | closed | −.20 |

## Phase 8 private financing terms (8.8, 17 December 2026)

See §10 and the issue table above. Use `corporate/instruments.json`.
Figures outside the specification anchors are frozen model judgments,
except for the provisional assessment inputs in 10 §8.

| Input | Value and application |
|---|---|
| Credit market | Current spread less 150 bp. Demand falls from full at the reference to zero at +500 bp. Cap note and preferred face together at half tangible equity times demand by issuer. Reject short placement or widening over 150 bp at settlement. |
| Placement | Add 25 bp liquidity, 75 bp if NR or below $50M and up to 50 bp linearly as subscription falls from $50M to zero. Apply +125 preferred or −60 senior once at the indicated grade. |
| Proceeds | Notes 95–105% of face for dated deals. Require parent net proceeds at or below par. Perpetual claims at par. Deduct $15,000 legal and 2% below $50M or 1% otherwise on debt. Preferred costs 3.15% on $25 retail or 1.25% on $1,000 institutional units plus legal. |
| Correspondent | 50% maximum advance on bank tangible equity. Add 275 bp and the market change. Charge 50 bp plus $1,500 on commitment and 25 bp annual on unused credit. |
| Retirement | 5% cumulative preferred market purchase. Each tender at least 10%, cumulative maximum 25%. Premium 2% plus 10% times cumulative purchased and tendered fraction including this trade. |
| Other banks | Standard 10-year 6% quarterly bullet in $1,000 units. Grade one step below public issuer or NR. Add liquidity and the market change. Sale at a 1% concession. No recovery on failure. |

## Private valuation assumptions (8.9, 17 December 2026)

Judgments in `corporate/valuation.json`, available for review. No fit to
the validation figures. Use the existing rate and Arbor & Vale inputs.

| Input | Default and basis |
|---|---|
| Market | Ten-year Treasury plus 1.10 × 5% ERP. Add 200 bp declining linearly to zero at $1B. The small-bank limit at a 4% Treasury is 11.5% before issuer effects. |
| Direct premiums | Up to 150 bp NPA, 100 concentration and 200 funding (mean of wholesale, uninsured, coverage and loans/deposits). Use the rating bounds and missing-observation convention. Add up to 150 bp volatility at 2% annualized dispersion in ROA and 250 bp for loss of all pre-OCI common to marks. |
| Condition | Up to 500 bp for unfunded needs within twelve months, full weight on default, insolvency or formal action. Floor total direct risk linearly from zero at the last investment grade to 500 bp at D. |
| Franchise | Up to 50 bp relief, half for normalized fee share reaching 25%, half for primary relationship share × cost advantage to fed funds (full at 250 bp) × NIB mix (full at 30%). Scale each signal into [0,1]. |
| Normalization | Equal weights on nonnegative provisions and net losses. Require book and all-in common above 2% of assets. Long-run growth up to 3% with at least 350 bp discount spread to limit terminal sensitivity. |
| Comparisons | Nearest ten, unit mix weight, at least eight usable, expire three months after publication. Translate half the return difference. Give proxies 30% of book weight because missing market prices limit their independence. |
| Distributions and appraisal | 2% uplift for ten consecutive full calendar years of increases in ordinary outside declarations, independent of specials and the exchange. 27.5% illiquidity at the midpoint of §8.2's range pending transaction evidence. |

## Private common (8.10, 17 December 2026)

Use `corporate/common.json` for judgments. Placement costs 3.5% (2–5%),
reference discount 10%, rising to 25% for small or unprofitable issuers.
Rights use 1.25% fees and a 15% discount. Private sellers require an 8%
premium. §382 uses 3.5% on eligible pre-change value. Participation and
capacity assumptions remain subject to acceptance review.

### Public access, 8.11, 17 December 2026

Use corporate/access.json. Nominal game judgments beyond §15 and the
reference discount. No exchange feeds or raw data.

| Input | Treatment |
|---|---|
| Prairie Quotation Network, Continental Securities Market, Atlantic Stock Exchange | Prior TCE $50M / $100M / $200M. Admission $15k / $75k / $150k. Annual $20k / $90k / $180k |
| Preparation | IPO $180k legal plus $120k audit. Other applications $25k |
| Annual obligations | Public company $215k, SEC additional $345k. Add $180k accelerated and a further $160k large |
| IPO demand | 45% institutional across six accounts. Retail one record per 100 shares, at least one if allocated, up to 4,000. Maximum proceeds 60% of indicated pre-money value |
| External sponsor | $250M equity fund, 20% minimum control premium, 50% maximum sponsor bid premium |

### Public trading and expectations, 8.12, 17 December 2026

Use corporate/trading.json. Values below other than prior §10 anchors
and the specified ranges are design judgments. No empirical fit.

| Monthly input | OTC | National | Premier |
|---|---:|---:|---:|
| Sector beta | 0.85 | 1.00 | 1.08 |
| Convergence at full depth | 12% | 32% | 48% |
| Idiosyncratic standard deviation | 10.5% | 6.7% | 4.3% |
| Independent turnover | 1.2% | 8% | 16% |
| No trade at full depth | 25% | 1.5% | 0.2% |
| Spread | 4.5% | 0.9% | 0.3% |

Sector loads are 1.05 on equity, 1.4 on slope changes and −3 on spread
changes. Stress costs 9% per unit and failure pressure 0.5% times the
square root of closures. Limit log moves to 35% sector and 70% issuer.
Use earnings elasticities 2.2 and 3.5 before credibility, quarter weight
on exceptional gains and 18% reaction limit. Start trust at 60%, bound
guidance weight at 55%, charge eight points on revision and 18 on
withdrawal. Reassess 30% against accuracy. Use 1% per beat and raise,
at most 3%. Run a cut off over 18 months. Apply §10 index demand for
three months, persistent premium while included, 25% extra turnover
and 30% passive participation within actual institutional holdings.

### Capital management (8.13, 17 December 2026)

Specification 15 anchors and first-pass game judgments. See
`corporate/common.json` and `industry/books.json`. Only independent
executed volume counts. All participation, impact and behavior
assumptions are judgments, not fitted market estimates.

| Method | Pricing and limits |
|---|---|
| Follow-on | 3% fee. 3% discount plus up to 5 points as the requested share of six months of current volume plus condition stress approaches one. Six times volume is the ceiling. |
| ATM | 1.75% fee, last price, 10% of monthly volume. Same public group and institutional panel across draws. |
| Market | One day at 25% ADV, 21 sessions per month. Markup up to 4% with requested participation. |
| Tender | 15% indication, 10–20% fixed premium band. Seller appetite and approved shares limit the block. |
| Accelerated | National or premier, $2B prior capitalization, 2.5% dealer markup, half a month's volume. |
| Public fill | Add or subtract up to 4% to the log return in proportion to filled quantity over volume. Separate $25,000 application cost and any venue entry charge. |
| Split | 2 for 1, no filing charge, 3% turnover lift once, limited by independent shares. |
| AI | Annual review at full growth hold. Market one quarter, 4% fee, 20% discount to all-in Tier 1 proxy, capacity 20% of that base, minimum 0.2% of assets. Reduce participation by 0.8 times positive business tightening, 30 times loss ROA and 0.2 per management grade worse than 2. |
