# 08 — Deposits, Funding, and Liquidity

The deposit franchise is usually a bank's most valuable asset. Players can buy deposits quickly
with rate, or build a low-cost, sticky base slowly with service, convenience, relationships, and
features. The model must make both paths visible and make their costs and fragility honest.

## 1. Deposit products

| Product ID | Call report (RC-E) | Segment(s) | Pricing control |
|---|---|---|---|
| `dda_consumer` | Transaction, noninterest-bearing | Consumer | Fees, features, incentives |
| `checking_interest` (NOW) | Transaction, interest-bearing | Consumer | Rate (tiers), fees |
| `savings` | Nontransaction savings | Consumer, SB | Rate |
| `mmda` (tiered) | Nontransaction MMDA | Consumer, SB, commercial | Rate by balance tier |
| `cd_{3,6,12,18,24,36,60}m` | Time deposits (≤$250k / >$250k) | Consumer, SB | Rate by term; specials; early withdrawal penalty |
| `ira_cd`, `ira_savings` | Time / savings | Consumer | Rate |
| `hsa` | Savings | Consumer (via employers) | Rate, fees (unlock: HSA custodian add-on) |
| `dda_business` | Transaction NIB | Small business, commercial | Analysis fees, ECR |
| `business_interest_checking` | Transaction IB | Small business, commercial | Rate |
| `commercial_sweep` (repo or MMF sweep) | Off-balance (MMF) or repo liability | Commercial | Sweep yield, fee |
| `public_funds` | Deposits of states & political subdivisions | Municipal | Bid rate; collateral pledging required |
| `escrow` | NIB (servicing escrow) | From mortgage servicing | None |
| `brokered_cd` | Time (brokered) | Wholesale | Market rate + placement fee |
| `reciprocal` (network) | Reciprocal deposits | High-balance clients | Network fee; preserves insurance |
| `listing_service_cd` | Time | Rate-board investors | Rate |
| `sweep_brokerage` | Savings/MMDA (insured sweep) | From brokerage sub | Sweep rate (often low) |
| `baas_program` | Transaction | Fintech partner end users | Revenue share |
| `correspondent_due_to` | Due to depository institutions | Respondent banks | Rate/fees |

**Geography (P75.10.17).** Reconcile county customer balances after
funding. Neither those balances nor wholesale placements affect the tax rate.

## 2. Customer segments and behavior

Deposits are held by customer segments with distinct behavior parameters
(`appendix_B_parameter_tables.md` §4):

| Segment | Key behaviors |
|---|---|
| Primary consumer (payroll, bill pay) | Low rate sensitivity, low attrition, high cross-sell, insured |
| Secondary consumer | Moderate sensitivity |
| Rate-shopper (hot money) | High sensitivity (beta 0.9–1.0), high attrition when rate gap opens |
| Mass affluent / wealth | Moderate sensitivity, partially uninsured, sticky if relationship and wealth services |
| Small business operating | Low–moderate sensitivity, partially uninsured, sticky with treasury services |
| Commercial / middle market | ECR-driven, uninsured-heavy, sticky with treasury management, flighty in stress |
| Public funds | Highly rate-sensitive, collateralized, RFP-based |
| Fintech/BaaS end users | Program-dependent, concentrated in partner risk |

Each bank's deposit book is a mix of segments by product. **Who you attract is driven by how you
compete**: rate promotions and rate-board listings attract rate-shoppers; branches, payroll,
features, and treasury management attract operating balances.

## 3. Pricing and betas

### 3.1 Controls

- Simple mode: deposit **rate posture** per product family (1 = bottom quartile … 5 = top of
  market / promotional) and a fee level (none/low/medium/high).
- Advanced: exact rate per product and balance tier; CD special terms (e.g., 7-month special);
  new-money-only offers (rate applies only to new balances, limits whole-tier repricing cost);
  relationship bonus rates (tied to checking or loans); exception pricing authority (frees
  RMs to match competitors for large commercial clients, cost tracked).

### 3.2 Market rates

Each county has a rate survey per product (P10/median/P90 of providers present), plus national
digital benchmarks and the MMF yield. AI banks adjust rates with lags and partial adjustment;
the player sees last month's survey (current month clears simultaneously).

**Implemented survey (5.10.2, P75.5).** A bank counts once per county in the
percentiles, including after taking another bank's offices. The separate survey
level weights holders by balances. Weight counties by full counters plus
in-store and limited counters at `limitedOfficeWeight`, including in lag estimates
and forecasts of openings. ATMs and loan offices have zero weight. Policy uses
the selected position plus offset and funding adjustment. Delegated uses the
house position and funding rule. Manual holds the player's quotes. Regulatory
rate limits still apply. The leverage target restrains automated funding premiums
while mandates and the approved plan can constrain actual inflows.

In guidance distinguish the annual quote, basis-point change and cost on
balances actually repriced. For example, 25 bp on $1 million held for a
year adds about $2,500 of interest before volume changes. Explain the
renewal lag on term money and point to the local survey.

### 3.3 Realized beta (emergent)

Betas are not set; they emerge from pricing decisions and segment mix. The UI shows:
- Cumulative beta since the last policy-rate turning point: Δ cost of interest-bearing deposits
  / Δ fed funds.
- Projected beta for the next ±100 bps move given current posture and mix (used in IRR).
- Marginal cost of funds for growth: cost of new balances including repricing of existing
  balances if the posture change applies to the whole tier.

### 3.4 Customer response to pricing

```
attrition_rate_seg = base_attrition_seg
                   × exp(κ_seg · max(0, market_rate − own_rate) / dispersion)
                   × satisfaction_multiplier × convenience_change_multiplier
balance_drift_seg  = system deposit growth + seasonality + income effects
                   − rate-driven reallocation (NIB → IB → CDs/MMF as rates rise; reverse as rates fall)
```
Rate-driven reallocation ("mix shift") is critical: in rising-rate regimes customers move from
noninterest-bearing to interest-bearing and CDs even without leaving the bank.

**Contest and settlement (P75.5).** Apply this attrition to liquid accounts
only. Calculate certificate renewals and early exits with the offer and survey
available for that decision. Use the same ladder and rate-money settlement in
a private calculation before clearing and once on the live book at runoff.
Only departing principal enters the contest. Its loss is excluded from ordinary
account withdrawals. Unserved product shares stay with competitors. Spread
accepted funds over the available mix once, carrying fractional cents through
allocation. A promotional balance can settle into a relationship, so a change in
the rate-money stock alone does not measure customer departures. See 05 §5.1.

## 4. Insured vs uninsured

- Standard maximum deposit insurance amount: $250,000 per depositor, per insured bank, per
  ownership category. Engine tracks the insured share per segment using balance distributions
  (lognormal per segment, calibrated to call report RC-O memoranda estimates).
- Uninsured share drives run risk (§8). Reciprocal networks can convert uninsured balances to
  insured (network fee 8–15 bps; treated as non-brokered up to the lesser of $5B or 20% of
  liabilities for well-capitalized, well-rated banks).
- Brokerage sweep balances placed with the bank are insured deposits of the sweep customers
  (pass-through), but are rate-sensitive and controlled by the broker-dealer's sweep program
  (concentration risk if a third party; less so if the player's own sub).

## 5. Fees on deposit accounts

Service charges: monthly maintenance (with waivers by balance or relationship), overdraft,
NSF (many banks have eliminated; regulatory/reputational pressure is an event lever), stop
payment, wire, paper statement, dormancy, account analysis for business (fees offset by ECR).
Fee levels feed satisfaction (`11_customers_satisfaction_marketing.md`) and RI 5.b.

Debit card interchange: transactions per active debit card per month (≈ 20–30, macro- and
income-driven) × fee per transaction. Exempt issuers (< $10B assets at Dec 31): network-set,
averaging about $0.52 per transaction. Covered issuers (≥ $10B): 21¢ + 5 bps × amount + 1¢ fraud
adjustment ≈ $0.24 at a ~$47 average ticket. Coverage switches on July 1 of the year after a
Dec 31 balance sheet ≥ $10B (and off after falling below). The cap is fixed at its July 1, 2026 value
(a config value; see `10_capital_and_regulation.md` §15).

## 6. Wholesale and contingent funding

| Source | Eligibility / constraints | Pricing |
|---|---|---|
| Fed funds purchased (correspondent lines) | Unsecured lines sized to capital & rating; can be pulled in stress | EFFR + spread |
| FHLB advances | Membership (stock purchase: membership + activity stock ≈ 4–4.5% of advances); collateral: residential & CRE loans, securities with haircuts; tenors overnight to 10y; fixed/floating/amortizing | Treasury + FHLB spread; FHLB dividends on stock |
| Federal Reserve discount window (primary credit) | Sound banks; pledged collateral with haircuts; overnight to 90 days | Upper bound of target range (primary credit rate) |
| Repo (securities sold under agreement to repurchase) | Unencumbered securities; dealer counterparties (scale) or customer repo sweeps | SOFR + spread |
| Brokered CDs | Well capitalized: unrestricted; adequately capitalized: FDIC waiver required and rate caps apply; undercapitalized: prohibited | Treasury + small spread + placement fee |
| Listing-service CDs | Rate boards; very rate-sensitive | Market top rates |
| Public funds | Collateral pledging (often 100–110%); RFP cycles | Bid |
| HC debt down-streamed as equity (double leverage) | BHC only | HC borrowing cost |

**8.8.2–5, 17 December 2026.** Count bank notes in bank wholesale
funding, maturity stress and applicable coverage measures. Include
near-term parent maturities and longer-term funding separately at group
scope. Interest and principal at the bank enter its cash waterfall.
An unpaid parent claim stays due, suspends discretionary financing
and enters supervision and credit review. A stock pledge at the parent
does not encumber bank assets. Keep named bank notes outside the
collateral pool and automatic sales. No emergency issue or rollover.

## 7. Liquidity management

### 7.1 Metrics shown monthly

Cash and due from / assets; on-balance-sheet liquidity (cash + unencumbered securities at
market value with haircuts) / assets; loan-to-deposit ratio; wholesale funding / liabilities;
brokered / deposits; uninsured / deposits; top-20 depositor concentration; secured borrowing
capacity remaining (FHLB + discount window); survival horizon under the bank's stress scenario
(days until liquidity exhausted); LCR and NSFR (only if ≥ $100B and Category IV+ applicability,
otherwise shown as an informational estimate).

**8.4.3.** Use the existing unencumbered assets, net outflows, available
and required stable funding for 10 §9.1. Group coverage adds independent
parent cash and includes unpaid obligations in outflows. Adjust the stable
funding base for the difference between group and bank equity. These
measures do not add funds or borrowing room to the bank.

### 7.2 Policy limits (board-approved; player sets, board may object)

Minimum liquidity ratio, maximum LTD, maximum wholesale/brokered share, minimum survival
horizon, maximum concentration. Breaches create inbox items and board/regulator pressure.

Lending under a policy or a department head is held to the floor and the wholesale cap by a walk of
what the month's funding will do, in the waterfall's order (9.R.22). A shortfall of survival is the
worst at any day up to the target.

### 7.3 Contingency funding waterfall (automatic shortfall coverage)

Each month after flows, if cash < operating minimum, the engine executes the player's ordered
waterfall (defaults shown; reorderable; each step shows cost):
1. Draw excess reserves / fed funds sold.
2. Overnight fed funds purchased / FHLB overnight.
3. Sell or repo unencumbered AFS securities (realizes gains/losses; tax effect).
4. FHLB term advance (1–3 month default tenor).
5. Brokered CDs (3-month default tenor) if eligible.
6. Discount window.
If all steps are exhausted, the bank faces a liquidity failure (see `10_capital_and_regulation.md` §10).

Excess cash: invested per policy (keep at Fed earning IORB, fed funds sold, short Treasuries,
or the securities target allocation).

## 8. Deposit runs and stress outflows

Run intensity per bank per month:
```
run_score = w1·uninsured_share + w2·(capital_concern) + w3·(all-in capital incl. AOCI shortfall)
          + w4·(losses/negative news events) + w5·(rating downgrade) + w6·(peer contagion: failures
          of similar banks, sector stress) + w7·(depositor concentration, e.g., single industry)
          − w8·(satisfaction & relationship stickiness) − w9·(insured share)
```
- Above a threshold, a run event fires with severity drawn from a distribution scaled by
  `digital_speed` (modern runs can remove 10–25% of uninsured balances in days; the monthly
  model applies the outflow within the month and lets the waterfall respond).
- Insured retail is largely stable; uninsured commercial and wealth segments flee first.
- Contagion: a failure or run at a bank with a similar profile raises run scores for banks
  sharing traits (uninsured share, unrealized losses, sector concentration) for 1–3 months.
- Regulatory response in severe systemic episodes: possible systemic-risk exception or
  emergency facility event (config), which can stop contagion but not individual failures.

### 8.1 Published credit and confidence (8.7, 17 December 2026)

Replace the 5.9.3 size assumption with the signed confidence in 15 §7.
Subtract grade confidence net of recent downgrade shock, multiplied by
unsecured uninsured share. Positive confidence fades below 2% reported
economic equity, reaching zero at exhaustion. A downgrade adds 0.18 per
step, capped at one. Decay linearly to zero over six months starting
with the first exposed opening. Use the greater of the surviving and
new shock. A stable weak grade retains only its level after decay.
Keep separate the excess capital cushion, satisfaction response,
contagion and emergency arrangements. Forecasts and driven paths may
continue runs. Only explicit run stress can start one on a driven path.

Cap the existing category and market haircut result at the issuer's
line fraction. Apply overnight basis points to fed funds purchased.
Keep the run cutoff, collateral, pledged lots, waiver, enforcement and
window eligibility independent. In each county 15% of municipal bids
require an investment-grade bank issuer. Model the eligible fraction
of bid demand in monthly clearing. When eligibility is lost release that
share of remaining balances once, after ordinary switches. Reallocate
within the same county. The no-county stand-in has no separate tender
market. Bids, the dedicated account and 105% collateral remain necessary.

## 9. Deposit-related UI

- Products & rates: table of all products with rate, market percentile, balances, flows,
  beta, segment mix, marginal cost, projected impact of change.
- Rate survey per county and national digital board.
- Deposit composition: segment mix over time, NIB share, insured share, concentration.
- Beta tracker: realized vs projected, by product and segment.
- Liquidity dashboard and contingency plan editor.
- Guidance: "Raising MMDA by 25 bps costs ~$X/yr on existing balances and should attract ~$Y
  of mostly rate-sensitive balances (projected beta 0.85)."
