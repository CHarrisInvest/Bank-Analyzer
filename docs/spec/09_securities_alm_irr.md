# 09 — Securities, AOCI, Asset/Liability Management, and Interest-Rate Risk

## 1. Securities universe

| Class ID | Description | Coupon/payment | Risk weight | Liquidity | Tax |
|---|---|---|---|---|---|
| `ust_bill` | Treasury bills 1–12m | Discount | 0% | Highest | Taxable on both returns |
| `ust_note` | Treasury notes 2–10y | Semiannual fixed | 0% | Highest | same |
| `agency_debt` | Agency debentures (callable/bullet) | Semiannual fixed | 20% | High | Taxable |
| `agency_mbs_30`, `agency_mbs_15` | GSE/Ginnie pass-throughs | Monthly P&I with prepayments | 20% (GSE), 0% (Ginnie) | High | Taxable |
| `agency_cmo` | PAC/sequential tranches | Monthly, more stable | 20% | Medium | Taxable |
| `agency_cmbs` | Multifamily agency CMBS | Monthly, prepay-protected | 20% | Medium | Taxable |
| `muni_go_bq` | Bank-qualified GO munis | Semiannual | 20% | Low–medium | Tax-exempt (80% carry deductibility) |
| `muni_go`, `muni_revenue` | Non-BQ munis | Semiannual | 20% / 50% | Low–medium | Tax-exempt (TEFRA carry disallowance) |
| `corp_ig` | Investment-grade corporates | Semiannual | 100% | Medium | Taxable |
| `abs_auto`, `abs_card` | Senior ABS | Monthly | 20%+ (SSFA simplified) | Medium | Taxable |
| `sub_debt_banks` | Other banks' sub debt | Quarterly | 100%+ (and DIDA for FDIC) | Low | Taxable |
| `fhlb_stock`, `frb_stock` | Required stock | Dividends | 20% / 0% | None | Taxable |
| `cd_other_banks` | Interest-bearing balances in other banks | Fixed | 20% | Medium | Taxable |

Pricing: yield = Treasury curve at duration + sector spread (OAS-like; stochastic, widens in
stress) + liquidity premium. MBS cash flows use a prepayment model (refi S-curve on rate
incentive, turnover, burnout, seasoning), giving negative convexity.

**Tax recognition (P75.10.17).** Apply the table to interest only, including
half-month exposure on purchase and sale. Use 4221 for Treasury coupons,
4220 for agencies and 4224 for both municipal treatments. The qualification
split comes from the holdings. Carry allocation, ordinary realizations and
release of tax on OCI follow 17. Repricing for the allowance release test
uses the static NII projection in §5, separating federal-exempt positions.

## 2. Portfolio actions

- **Buy**: by class, maturity/duration, amount, designation (AFS/HTM). Ladder builder (spread
  across maturities) and target-duration rebalancer.
- **Sell**: specific lots (AFS); realized gain/loss to RI 6.b; tax effect (banks treat
  securities gains/losses as ordinary under §582(c)).
- **HTM restrictions**: selling or transferring HTM securities (except in narrow cases such as
  significant credit deterioration or near maturity) **taints** the HTM portfolio: all HTM is
  reclassified to AFS and the bank cannot use HTM for 2 years. Transfers AFS → HTM allowed at
  fair value (unrealized loss frozen in AOCI and amortized).
- **Orders** are filled in turn within the month, each on what the ones before it left. A sale takes
  the lots it names; what a taint leaves is reclassified once the last order is filled. A purchase
  stops at the cash above the operating minimum, money lent overnight included (9.R.6, 9.R.8).
- **Pledging**: securities pledged for public funds, FHLB, discount window, and repo become
  encumbered (shown in liquidity metrics).
- **Investment policy** (board-level): allowed classes, max duration, concentration limits,
  credit quality minimums; violations flagged.

### Named subordinated exposure (8.8.6, 17 December 2026)

Close the Phase 8 part of 5.6.1. Buy secondary AFS lots from the
outside market only against positive outstanding subordinated debt of
an open filing bank. Deduct existing holdings from supply. Require
sufficient cash after prior commitments. Limit face to 10% of CET1
per issuer and 25% across issuers. Use Appendix B's standard terms,
the public bank opinion or NR and the observed curve. Preserve the
issuer and purchase terms. Accrue monthly, receive quarterly and accrete
cost to par. Mark the remaining quarterly payments and bullet less
accrued interest. Carry cost in 1330 and fair value adjustment in 1335.
Take changes through OCI and reverse the mark on realization. A sale
requires the whole lot and an available bid. No bid in distress.

Report separately from ladder positions and include once in corporate
sector weight, duration, convexity, repricing and NII. For EVE replace
the carrying mark with the shocked clean price. Price bank-issued debt
to the next fixing or maturity, using a 50-year proxy on fixed perpetual
debt. Static NII uses contractual coupons and the existing reinvestment
assumption. Cash forecasts require actual renewal. Exclude discretionary
equity distributions from interest. See 10 §§2 and 8 and 14 §5 for
capital, assessments and receiver losses. Preserve 5.6.4 elsewhere.

## 3. AOCI treatment (real rules + economic view)

- AFS unrealized gains/losses (net of tax) → AOCI. HTM at amortized cost; unrealized G/L
  disclosed.
- Regulatory capital: banking organizations not subject to Category I/II standards may elect to
  exclude AOCI from CET1 (the AOCI opt-out); essentially all smaller banks have. The engine
  applies the opt-out for the player and AI banks below Category II (rule as of July 1, 2026).
- **All-in capital (economic view)** is always computed and shown beside regulatory ratios:
  `CET1_all_in = CET1 + AOCI_AFS (after tax) + HTM_unrealized (after tax) + cash-flow hedge AOCI`
  and the all-in tangible equity ratio. Market valuation, rating agency, depositors (run score),
  board sentiment, and M&A buyers react to the all-in view.

**8.9.4, 17 December 2026.** For 5.6.10–11 in private valuation,
include only AOCI omitted from regulatory CET1 in that bridge.
Use book plus after-tax HTM for the player's economic common and
`bankSecurities` for each peer's all-in equity. See 15 §8 for the
thin-book screen and mark premium. Do not post marks again or
deduct the EVE shock from base equity.

## 4. Repricing gap and rate-sensitivity

Every asset and liability carries repricing attributes: fixed/floating, index, reset frequency,
caps/floors, contractual maturity, expected prepayment/decay. Buckets: overnight, ≤3m, 3–6m,
6–12m, 1–2y, 2–3y, 3–5y, 5–10y, 10–15y, 15y+.

- **Gap report**: assets minus liabilities repricing per bucket and cumulative, with and without
  non-maturity deposit (NMD) decay assumptions.
- **NMD assumptions**: player-visible and editable: decay (average life by segment) and betas
  (from the deposit model's projected betas). The engine flags assumptions that diverge from
  realized behavior (examiner and model-risk concern).

## 5. Earnings-at-risk and economic value of equity

- **NII simulation**: 12- and 24-month NII under static balance sheet and dynamic (forecast)
  balance sheet for scenarios: ±100, ±200, ±300, ±400 bps instantaneous parallel shocks; ±100,
  ±200 ramps over 12 months; flattener/steepener; base. Uses projected betas, prepayment
  models, floors/caps, and hedges.
- **EVE**: PV of asset cash flows − PV of liability cash flows under the same shocks; NMDs valued
  with decay assumptions; result as % of base EVE.
- **Board limits** (defaults, editable): NII −10% / −15% / −20% at ±100 / ±200 / ±300;
  EVE −15% / −25% / −35%.
- **Asset sensitivity indicator**: one number, "NII change for +100 bps over 12 months", with a
  plain explanation of why (e.g., "62% of loans reprice within a year; deposit betas average
  0.38").

## 6. Hedging

| Instrument | Use | Accounting | Requirements |
|---|---|---|---|
| Pay-fixed interest-rate swap | Hedge fixed-rate loans or AFS securities (convert to floating) | Fair-value hedge (portfolio layer method allowed for prepayable assets) | ISDA/CSA with dealer counterparty (min bank size or via correspondent "hedging program"), initial/variation margin |
| Receive-fixed swap | Hedge floating-rate loans (lock asset yield) or fixed liabilities | Cash-flow hedge (MTM in AOCI) | same |
| Interest-rate cap (bought) | Protect against rising funding costs | Cash-flow hedge | Premium upfront |
| Interest-rate floor (bought) | Protect floating-loan income from falling rates | Cash-flow hedge | Premium upfront |
| Forward TBA sales | Hedge mortgage pipeline/HFS | Fair value through earnings | Mortgage banking |
| Customer swaps (back-to-back) | Offer fixed rates to commercial borrowers while bank stays floating; fee income | Derivative on both sides | Commercial bank with derivatives capability (unlock, ≥ $1B recommended) |

Simple mode: "Hedge X% of fixed-rate loan book for N years" with estimated cost/benefit
(swap rate vs portfolio yield) and the resulting NII/EVE sensitivity change.

Costs: bid/ask (2–5 bps running for small banks via dealers; tighter at scale), collateral
posting (liquidity use), counterparty credit (CVA small). Hedge ineffectiveness ignored
(simplification documented).

## 7. Treasury/ALM screen

Securities holdings (by lot and class: book yield, market value, unrealized G/L, duration,
convexity, AFS/HTM, pledged), cash-flow ladder, purchase/sale tickets with impact previews
(yield pickup, capital impact, tax on sale, AOCI change, liquidity change), gap report, NII/EVE
tables and charts, hedge book, policy limits, and an ALCO summary page (monthly), including
"what would happen" breakeven analysis for securities restructurings (sell losers, reinvest,
earn back period).
