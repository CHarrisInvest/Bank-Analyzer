# 15 — Corporate Finance, Listings, Valuation, Analysts, and Ratings

**Accounting prerequisite, 16 December 2026.** Use 03 §2.1 for
authorization, approvals and settlement, 06 §4.1 for equity-method books
and cash sources, 10 §4 for distribution restrictions and 17 §7 for
tax agency. Phase 8 Stage 1 proves these boundaries on invented fixtures.
Stage 2 implements private common ownership and the one-for-one
exchange (06 §4.2). Stage 3 adds the parent obligations and reporting in
06 §4.3. Neither investment nor agency funds supply parent liquidity.
The top issuer stays private. Appraisals, rights,
trading, holder-count tests and other capital actions follow separately.

## 1. Ownership states

| State | How you get there | Effects |
|---|---|---|
| Private (start) | New game | Shares held by organizers and local investors; illiquid; valuation by appraisal (annual) and deal comps; capital raises via private placements/rights offerings |
| OTC-quoted | Equity ≥ $50M (game rule) + listing step | Thin trading; price discovery; modest reporting cost; can raise via registered offerings |
| National market tier (Nasdaq-like) | Equity ≥ $100M (game rule) | Liquidity, index eligibility, analyst coverage likely, higher reporting cost |
| Premier exchange tier (NYSE-like) | Equity ≥ $200M (game rule) | Highest visibility and liquidity, highest cost |
| Taken private | Going-private transaction (tender/merger with a buyer group or management buyout) | Ends public costs; requires premium |

Exchange names are fictional in game (placeholders: *Continental Securities Market* for the
national tier, *Atlantic Stock Exchange* for the premier tier). The equity thresholds are game
rules (simplified from real listing standards), documented as such.

**SEC reporting**: registration triggers when holders of record reach 2,000 (banks and BHCs) or
on any registered public offering; can deregister below 1,200 holders. Costs: SEC reporting,
audit, legal, investor relations, D&O insurance, board; SOX 404(b) auditor attestation applies
to accelerated filers (public float ≥ $75M, unless a smaller reporting company with annual
revenue under $100M) and large accelerated filers (float ≥ $700M), with higher costs at each
step.

## 2. Common equity actions

| Action | Availability | Cost / pricing |
|---|---|---|
| Private placement (accredited investors) | Any | 2–5% fees; price at discount to estimated value (larger discount for small/unprofitable banks) |
| Rights offering to existing holders | Any | Low fees; discount; participation uncertainty |
| IPO (initial listing with raise) | Equity ≥ $50M | Net proceeds 95% of gross (game rule from notes) plus fixed legal/audit costs; pricing discount 10–15% to fair value |
| Follow-on / uplisting offering | Listed | Net proceeds 97% of gross; market impact discount 3–8% |
| At-the-market program | National/premier tiers | ~1.5–2% cost; limited by trading volume |
| Stock as M&A currency | Any (private stock is less attractive to sellers) | Exchange ratio negotiated |
| Employee stock purchase / director stock | Any | Small, signals alignment |
| Stock split | Listed | Cosmetic; slight liquidity benefit |

Every issuance shows dilution to EPS and TBV per share, capital ratio impact, and earn-back.

## 3. Buybacks

- Open-market repurchases (listed): limited per month to a fraction of average daily volume
  (Rule 10b-18-like 25% of ADV); price impact rises with size.
- Tender offer: premium 10–20% for a fixed fraction.
- Accelerated share repurchase (large caps).
- Private: repurchase from holders (illiquidity premium) subject to regulatory capital
  approval if under restrictions.
- Constraints: capital conservation buffer, regulatory non-objection when required (de novo,
  enforcement, CCAR-like at ≥ $100B), board approval.

## 4. Dividends

- Policy: none, payout target (% of earnings), fixed per-share with growth policy (increase by %
  or $ per year), special dividends.
- Constraints: bank dividend limits to parent, buffer payout limits, de novo non-objection,
  enforcement restrictions, small BHC debt policy.
- Market effects (small, realistic): consecutive annual increases build a "dividend
  consistency" factor that raises the valuation multiple slightly (≈ +1–3% at 10+ years) and
  index eligibility for dividend-growth indices; **cutting** a dividend causes an immediate
  −5% to −15% relative price reaction (larger if unexpected and when capital is not the stated
  reason) and a decaying penalty to the multiple over 4–8 quarters.

### 4.1 Private common policy (8.6, 16 December 2026)

Begin with no mandate. Set one ordinary policy per legal issuer. Each
January, April, July and October after opening use the preceding closed
quarter's bank or continuing company NI. A payout on nonpositive earnings
is zero. Round the aggregate target to the nearest cent, halves away from
zero. For fixed DPS specify cents per outstanding common. Increase once
per completed twelve months since adoption, compounding a fractional
increase on the prior rounded cent amount or adding a fixed cent amount.
A replacement restarts the anniversary. No catch-up or partial fill.

Lock a separate aggregate amount for a special. Settlement may be immediate
or deferred up to three months from actual declaration. Use whole common
shares and allocate cash by largest remainder, ties in register order.
After exchange require new mandates. The prior external claim survives.
The parent holds all bank shares, the original cohorts all parent shares.

Measure cuts and resumptions against ordinary declared DPS across calendar
quarters. The first missed quarter after a payment policy suspends the
series. Compare annual sums across adjacent completed full calendar years
with positive prior DPS. A flat or lower year resets the count. An opening
stub cannot earn an increase. Track the continuing company across exchange
and each issuer separately. Exclude specials from both tests. Include them
in cash returns and total payout. Leave market effects in §4 for later
stages of 8.P1.

## 5. Preferred stock

- Must be **noncumulative perpetual** to count as Additional Tier 1.
- Types (from the notes): fixed rate; fixed-to-floating (fixed for 5 years then SOFR + spread);
  fixed-rate reset (resets every 5 years to 5-year Treasury + spread). Coupon/spread set by the
  issuer's rating, size, market BBB spreads, and investor demand.
- Callable at par after 5 years (requires regulatory approval if it reduces capital below
  targets).
- Repurchases: open-market purchases limited to ~4–6% of the issue in total, with a premium
  that rises as more is bought; tender offers for 10–25% of the issue with a rising premium
  schedule (from the notes).
- Issuance costs: ~3.15% retail-style $25 par or ~1–1.5% institutional $1,000 par; minimum
  efficient size ~$50M (smaller via private placement at higher coupon).

## 6. Debt

| Instrument | Issuer | Capital treatment | Terms |
|---|---|---|---|
| Subordinated notes | Bank or HC | Tier 2 if original maturity ≥ 5 years; amortizes for capital 20%/yr in last 5 years | Fixed, floating, fixed-to-floating (e.g., 10NC5); maturities 5–30+ years; perpetual cumulative subordinated debt can count as Tier 2 (no amortization) but not as AT1 |
| Senior HoldCo notes | HC | None (funds parent; double leverage) | 3–10 years |
| HoldCo term loan / line from a correspondent bank | HC (small BHCs) | None | Secured by bank stock; covenants on bank capital/ratios; common for small acquirers |
| FHLB advances, repo, brokered | Bank | None | `08_deposits_funding_liquidity.md` |

Pricing: Treasury + spread by rating notch and instrument seniority + market credit spread
factor + size/liquidity premium; private placements (unrated small issuers) price off a private
rating with a premium. Fees: 1–2% underwriting for sub debt.

### 6.1 Private issuer contracts (8.8.1–5, 17 December 2026)

Apply §§5–7 together. Use the last available public issue indication or
the NR comparison, including its floor. Structural subordination already
enters the parent opinion. The product adjustment in Appendix B compares
instruments **at the same issue grade**. Neither notch the issue again
nor apply a second public action or downgrade shock. Use the Treasury
curve to the fixed term or first reset, SOFR for floating. Add the
change in market credit spread from its reference once. Show the market
yield, coupon margin for price away from par, gross and net cash, fees,
subscribed face, grade and availability separately. Solve the price
margin using quarterly payments and a level forward index.

An authorized minimum can permit a partial placement in whole units.
Otherwise require all the requested face. Test the issuer's remaining
capacity after outstanding placement, closing spread and withdrawal
conditions at settlement. Keep the approved terms if it clears.
A correspondent instead takes an exclusive pledge of bank common at the
parent. Recheck small-company status, debt plan, borrowing headroom,
advance rate and well-capitalized subsidiary on draws. Committing a line
costs cash. Only draws raise principal. Repayments restore unused room
until maturity. No claim on subsidiary cash or its collateral pool.

Term loans and lines mature in 1–10 years. Use fixed or quarterly
floating loans and floating lines. Allow subordinated maturities through
50 years or a separate perpetual cumulative claim. Use 0 months for
perpetuals. Preferred is always perpetual. A hybrid starts with five
fixed years, then fixes quarterly against SOFR. A preferred Treasury
reset repeats every five years. A fixed perpetual uses the initial
five-year benchmark throughout. Coupons accrue in arrears. Observe the
new index after the old period, retaining the contracted spread and
price margin with a zero floor. No discretionary change to debt service.
Arrange replacement funds ahead of maturity through a separate issue.

On each preferred quarter date an explicit funded declaration pays the
full current coupon. Otherwise record a skip without arrears and stop
new common declarations at that issuer until current or retired. Keep
previously declared common rights. Require renewed consent and trial
capital and liquidity for optional redemption. A call covers all
remaining callable face at par from month 60. Preferred market purchases
and tenders use original face for separate cumulative limits. A tender
can also retire senior or subordinated notes. Prorate accrued debt
interest and remaining issue adjustment. Close the residual on final
retirement. See 10 §§4 and 8 and Appendix B for controls.

## 7. Credit ratings (fictional agency)

Placeholder name: *Arbor & Vale Ratings*. Issuer ratings for HC and bank (deposits, senior,
sub debt, preferred notched down).
- Scorecard: capital (CET1, all-in capital incl. AOCI), asset quality (NPA, NCO, concentration),
  earnings (core ROA, stability), funding & liquidity (LTD, wholesale, uninsured share,
  liquidity coverage), scale & diversification (assets, business lines, geography), management
  & governance (enforcement, CAMELS proxy via public signals), plus macro/sector outlook
  adjustment.
- Outlook (stable/positive/negative) and watches; reviews quarterly with momentum (downgrades
  faster in stress). Small banks may be unrated; obtaining a rating costs an annual fee.
- Effects: debt/preferred pricing, correspondent and fed funds lines, public-funds eligibility
  (some municipalities require ratings), uninsured depositor confidence (run score), stock
  valuation.

### 7.1 Arbor & Vale methodology (8.7, 17 December 2026)

The published senior issuer scale descends AAA, AA, A, BBB+, BBB, BBB−,
BB+, BB, B, CCC, D. Through BBB− is investment grade. The first ten grades
start at 94, 87, 79, 73, 67, 61, 55, 49, 38 and zero points. D requires
payment default or failure. NR is absence of coverage. These are game
judgments, independent of CRA, PCA and confidential examination grades.

Apply the bounds in `corporate/ratings.json` from weak to strong. Interpolate
linearly and clamp each measure to [0,1], using log dollars for scale.
Average equally within each factor. Use half credit for missing observations,
including absent denominators. No economy means no macro adjustment.

| Points | Evidence at the completed quarter |
|---|---|
| 25 | CET1 and total capital over RWA when applicable, leverage and tangible all-in equity including omitted marks |
| 20 | 90-day and liquidation share with property held, annualized net charge-offs over average loans, largest loan family share |
| 15 | Annualized core NI over average assets and fraction of positive core months. Remove positive after-tax securities gains and allowance releases on deferred taxes. Use up to twelve available months |
| 20 | Loans to deposits, wholesale share, unsecured uninsured share and estimated liquidity coverage |
| 10 | Assets, branch counties and number of funded loan families as a product breadth proxy pending 12 |
| 10 | Observable management proxy. Lose these points under a public formal agreement or order. No second grade cap for the same order. No private minutes, exam grades or informal findings |
| Adjustment | Subtract up to six for a negative output gap and seven for current sector stress. No future scenario values |

Cap at BB during the first twelve months of observations. All-in equity
at or below 2% or unpaid parent bills imply CCC. For a holding company
substitute consolidated capital and assets, constrain economic equity
by both the bank and group, use group coverage where measured and retain
the operating subsidiary as earnings and credit proxy. Split funding
points equally between that franchise and independent parent cash runway,
net of existing commitments, against current costs including the fee.
Deduct one notch for structural subordination and two further notches
for less than a year of runway or a support shortfall. An overdue parent
bill means parent default only. The subsidiary retains its coverage and
history through exchange. No parent deposit rating.

Indicate bank deposits one step up, senior flat, subordinated one down
and preferred two down. Stop at AAA or CCC. D stays D. For future pricing
use the indicated grade's spread in Appendix B. CCC and D have no
ordinary term quote. NR is private only, with a floor at the private
anchor and a weaker comparison where available. Add instrument, size,
liquidity and market terms separately under §6.1. An opinion alone authorizes no issuance.

### 7.2 Review contract

An explicit issuer request pays an annual professional fee starting that
month. The first covered quarter is the next quarter close including the
request month. Hold the completed observations until the following
month's information review. Publish initially at target. Thereafter
move one step down toward a weaker grade, up to three under stress,
a material gap of two steps or distress. A remaining gap of at least
two or distress means negative watch. A stronger target first produces
positive outlook, then one upgrade after confirmation. Reset momentum
after the move. Publish payment default or failure immediately at close.
After a filed cure of parent default return first to CCC. Require the
same two favorable observations for each further upgrade.
A withdrawal cancels the next unpaid renewal and ends publication at
close. Never unwind past charges or erase downgrade history.

## 8. Valuation and stock price

### 8.1 Fundamental value

```
justified P/TBV = (ROTCE_forward − g) / (COE − g)
COE = rf + β_bank × ERP + size_premium + risk_premium(credit, AOCI drag, concentration, enforcement)
fundamental_price = TBVPS × blend( justified P/TBV, peer P/TBV adjusted for ROTCE ),
                    cross-checked with forward EPS × peer P/E adjusted for growth
```
Adjustments: dividend consistency, index membership liquidity premium, listing tier liquidity,
deposit franchise quality (low-cost deposits, NIB share), fee-income share, takeover premium
expectation (higher when sector M&A is active and the bank is a plausible target), all-in
capital vs regulatory capital gap.

### 8.2 Market price dynamics (monthly)

```
ln P_t = ln P_{t−1} + β_sector × r_bank_index,t + κ (ln fundamental_t − ln P_{t−1})
         + earnings_surprise_effect (quarter months) + event_effects + ε_idiosyncratic
```
- Bank sector index return correlated with equity index, yield-curve slope, credit spreads, and
  bank failures (2023-style contagion selloffs).
- Earnings surprise effect: (actual − consensus EPS)/price scaled by surprise elasticity; guidance
  changes matter; misses hurt more than beats help.
- κ (speed of convergence to fundamentals) higher for liquid tiers.
- Private banks: annual appraisal = fundamental with a 20–35% marketability discount.

### 8.3 Analysts and guidance (public companies)

- Coverage count grows with market cap and listing tier (0 for OTC microcaps, 2–6 for small
  caps, 10+ for large).
- Consensus EPS and growth estimates per quarter and year: built from trailing trends, the
  company's guidance (weighted by management credibility), macro outlook, and peer trends;
  analysts revise after earnings and macro shifts.
- Player can issue annual guidance (NII growth, expense growth, EPS range, loan/deposit growth).
  Credibility rises when results land in range and falls on misses; credibility affects how
  strongly analysts anchor on guidance and the surprise penalty.
- "Beat and raise" strategy: consistently exceeding consensus raises the multiple modestly
  (bounded), which makes equity cheaper to issue — a realistic combo with growth strategies.

### 8.4 Indexes and ETF inclusion

Fictional indices: a regional bank index (listed banks within a market-cap range, reconstituted
annually in June), a small-cap index (market-cap rank based), a dividend-growth index (≥ 10
consecutive years of increases), a large-cap financials index. Inclusion triggers a temporary
demand bump (+2–5% around the reconstitution month, partially reverting) and a small persistent
liquidity premium (+1–2% to valuation); deletion is the reverse.

## 9. Cost of capital and capital planning tools

Capital planning screen: current and projected capital ratios vs targets and requirements;
sources (retained earnings, issuance options with live pricing) and uses (growth, dividends,
buybacks, M&A); TBV earn-back calculator; double-leverage ratio (parent); dividend capacity at
bank and parent; stress capital view (severely adverse forecast).

## 10. Shareholders and board relations

- Shareholder base: organizers/insiders (de novo), local investors, institutions (when listed),
  index funds (if included), activists (possible for public underperformers: event demanding
  sale, buyback, or cost cuts).
- Annual meeting events (public): say-on-pay, director elections, shareholder proposals.
- Board sentiment is in `18_events_board_inbox_log.md` §6.

**8.5.5, 16 December 2026.** Instructions carry exact terms, current
cash and equity, governing entities, standing and a private owner register.
At explicit submission the directors deliberate deterministically. For
expansion require confidence, cash and adequate standing. Subtract up
to 20 confidence points for an outlay up to 10% of equity. Below 35
refuse. Counter at adjusted quality below 45, an excessive outlay or TBV
earn-back beyond four years. Keep corrective actions subject to their own
capacity and supervisory gates. Entering a state covers the full batch
in that state, including limited offices. One-time entry cost applies once.
Compare the commitment to unencumbered liquid assets above the board
floor. The operating waterfall still has to fund the project. Corporate
payments due at 11a must fit cash on hand.

Require an affirmative majority of all outstanding voting common for
the one-for-one exchange and a charter conversion. Each cohort votes
its actual shares at its own threshold. After formation the parent casts
the bank's votes. A board veto prevents a vote. Record a failed vote
separately from a refusal. Consent lasts eight months including the
submission month. Replacement withdraws unexecuted instructions. Recheck
holders, terms, entities, standing and capacity at commitment alongside
regulatory permission. Preserve costs of an application already filed.
The same consent contract covers a future acquisition, a raise strictly
over 10% of equity, dividend policy or a new FHC activity. A later stage
must supply actual terms, any required vote and execution. Current owner
return uses book per share and external distributions paid (8.6.7). Public measures await
a listing and market data.
