# 10 — Capital and Regulation

Real U.S. rules where possible, abstracted where the paperwork adds nothing. Every threshold and
rate is config. The rulebook is frozen as of July 1, 2026 (§15).

## 1. Charters and supervisors

| Charter | Chartering authority | Primary federal regulator | Notes in game |
|---|---|---|---|
| National bank | OCC | OCC | OCC assessments (asset-based schedule); trust powers via OCC approval; financial subsidiaries; preemption simplifies multi-state consumer compliance (lower per-state overhead) |
| State member bank | State | Federal Reserve + state | State fees + Fed exams alternate with state; Fed membership requires Fed stock (6% subscription, half paid in) |
| State nonmember bank | State | FDIC + state | State fees; FDIC exams alternate with state |
| Federal savings association | OCC | OCC | Qualified thrift lender test (≥ 65% portfolio assets in housing-related); lending limits on commercial loans. Available only to AI seeds (not offered at new game) |
| State savings bank (stock) | State | FDIC + state | As state nonmember |

The player chooses national, state member, or state nonmember at new game (state determined by
HQ county). Charter conversion later: application (3–6 months), legal cost, exam transition.

## 2. Capital components

On Home, distinguish Tier 1 leverage against adjusted quarter-to-date average
assets from total capital against risk-weighted assets. Undeployed capital
can produce exceptionally high ratios. Report the measured ratio without
a display ceiling, or a dash for a missing risk-weighted base (19 §4.1).

```
CET1 = common stock + surplus + retained earnings + AOCI (only if not opted out / Cat I–II)
     − goodwill and other intangibles (net of associated DTLs)
     − DTAs from NOL and tax-credit carryforwards (net of valuation allowance and DTLs)
     − threshold deductions (non-advanced banks: MSRs, temporary-difference DTAs, and
       significant investments in unconsolidated financial institutions each above 25% of CET1)
Additional Tier 1 = noncumulative perpetual preferred (+ related surplus); legacy TruPS for
     grandfathered AI HCs only
Tier 2 = subordinated debt (original maturity ≥ 5y; amortized 20%/yr for capital in final 5 years)
     + ACL up to 1.25% of standardized RWA
Total capital = CET1 + AT1 + Tier 2
```

**Single bank (P75.10.18).** Deduct recognized federal and modeled state loss
DTAs in full. An equal valuation allowance leaves nothing to deduct.
Deduct only the excess recognized timing DTA above the configured share of CET1
after loss deductions. Risk weight the remainder at 250%. Deducted assets
leave RWA and the leverage denominator. AOCI opt-out excludes after-tax OCI
from capital and removes securities marks and related OCI DTA from exposure.
The OCI DTL stays with that mark. All-in capital restores after-tax AOCI
and adds the unbooked HTM difference after tax at the closing combined rate.
Current tax receivables remain in other assets.

**9.30.31, 25 December 2026.** Recognized tax credit carryforwards are deducted
in full with the loss assets, at the bank and in the group.

**9.34.29 and 55, 26 December 2026.** The allowance on loans of the companies the bank owns joins the bank's own
before the 1.25% limit is applied, a financial subsidiary's left out. In the group every company's does.

## 3. Risk-weighted assets (standardized approach)

Defaults (config table): cash 0%; U.S. Treasuries 0%; balances at Fed 0%; GSE debt/MBS 20%;
Ginnie 0%; due from U.S. banks 20%; GO munis 20%; revenue munis 50%; qualifying residential
mortgages 50%; other residential 100%; HVCRE 150%; other CRE, C&I, consumer, cards 100%;
past-due 90+ / nonaccrual (non-RE-qualifying) 150%; equity exposures 100–300%+; OREO 100%;
premises 100%; securitization exposures via simplified SSFA (floor 20%); off-balance sheet via
credit conversion factors (unconditionally cancellable 0%, ≤1y commitments 20%, >1y 50%,
standby LCs 100% (financial)/50% (performance)); derivative counterparty exposure via simplified
current exposure method.

**9.34.4 and 19, 26 December 2026.** The bank's books carry a company it owns at its worth. For the ratios what
that company owes others, and the allowance on its loans, are added back, so that all it holds is weighed as
the bank's own; an advance of the bank's is counted once. A financial subsidiary is deducted at its worth, and
only what it lacks below nothing is added. What they owe,
without the allowance, joins the average assets of the leverage ratio close by close and the assets of the
tangible equity ratio (§4; 9.34.54). The group's ratios already hold it.

## 4. Ratios, PCA, buffers, and CBLR

### 4.1 Prompt corrective action (bank level)

| Category | CET1 | Tier 1 RBC | Total RBC | Leverage | Other |
|---|---|---|---|---|---|
| Well capitalized | ≥ 6.5% | ≥ 8% | ≥ 10% | ≥ 5% | Not subject to a capital directive |
| Adequately capitalized | ≥ 4.5% | ≥ 6% | ≥ 8% | ≥ 4% | |
| Undercapitalized | < 4.5% | < 6% | < 8% | < 4% | Capital restoration plan; growth limits; brokered prohibited |
| Significantly undercapitalized | < 3% | < 4% | < 6% | < 3% | Mandatory restrictions; management changes possible |
| Critically undercapitalized | Tangible equity / total assets ≤ 2% | | | | Receivership generally within 90 days |

**8.15.3, 18 December 2026.** When an existing growth hold binds,
settlements share its remaining capacity. At 11a charge a bank preferred
issue at net proceeds. A bank note must fit at face and at net proceeds,
so charge the larger once and charge face against the separate term limit.
A subsequent bank common issue needs sufficient remaining room for its net.
Do not charge an unsuccessful issue or parent borrowing to that allowance.

### 4.2 Capital conservation buffer

Buffer = min(CET1 − 4.5%, T1 − 6%, Total − 8%) must be > 2.5% to pay unrestricted
distributions. Maximum payout ratio of eligible retained income: buffer > 2.5%: no limit;
1.875–2.5%: 60%; 1.25–1.875%: 40%; 0.625–1.25%: 20%; ≤ 0.625%: 0%. Applies to dividends,
buybacks, and discretionary bonus payments.

### 4.3 Community bank leverage ratio (CBLR)

Effective July 1, 2026: qualifying community banking organizations (< $10B total assets,
off-balance-sheet exposures ≤ 25% of total assets, trading assets + liabilities ≤ 5% of assets)
may elect the CBLR framework and are deemed well capitalized with a leverage ratio > 8%. If the
ratio falls but stays > 7%, a 4-quarter grace period applies (limit 8 quarters in any 5 years);
at ≤ 7% the bank must use the risk-based framework immediately. Only a bank that meets every test may elect,
and grace is for one that met them and slipped (the owner, 9.R.1). The player's de novo can elect
CBLR (simpler reporting = small cost saving; risk-based ratios still computed for display).

### 4.4 Holding company capital

Consolidated capital applies to HCs ≥ $3B (Small BHC Policy Statement exempts smaller HCs);
smaller HCs face parent debt guidance instead (`06_entities_accounting_reporting.md` §1).

**Phase 8 Stage 1 contract (8.1.3).** Test a bank distribution against
the last available capital measurement and a private close including
the proposed declaration. Never spend a quarter of CBLR grace on a trial.
Apply the PCA minimums and de novo leverage requirement, non-objection
during the de novo period, effective enforcement restrictions and the
eligible-income limit net of distributions already charged. An approval
above the earnings limit in 06 §1 waives only that limit. Count closed
earnings since January of the second prior year (including opening expense
in the first year), less declarations, without waiting for payment. Do
not project unearned income. Use the final funded and taxed close for
actual capital, thresholds, alerts and failure (03 §2.1).

The fixture supplies eligible income, prior use, effective action and
parent distribution room. Formal and consent restrictions block the
fixture dividend. It checks parent cash independently and tests small
BHC debt / equity after borrowing and external payout. Group capital,
the full approval process and live capacity schedules come in later
engine stages. Parent debt never qualifies as bank capital. Only cash
actually contributed in exchange for eligible equity enters bank books.

### 4.5 Internal targets

Player sets target ratios (e.g., CET1 10.5%, leverage 9%) which drive the growth gate shown in
forecasts and the board's capital comfort metric.

### 4.6 Parent and consolidated requirements (8.4.1–3, 16 December 2026)

Use 06 §4.4 for HC-R even under the small-company exemption. For the
private single-bank parent, use the prior December, or formation opening
assets before any December. Retest in January. No current complex nonbank
activities or public instruments. Test parent debt after the transaction.
Expect debt at or below 30% of equity after 12 years and retirement after
25 years from initial indebtedness. A breach restricts parent payouts.
Unpaid invoices consume cash capacity separately from debt principal.

At $3B apply the risk-based minimums and leverage minimum in the adequate
row, without a PCA category for the HC. For FHC standing also require 10%
total and 6% Tier 1. Show the player's targets separately. The bank alone
elects CBLR in the current game. Its grace, orders and de novo conditions
remain independent. Under Category II or I include AOCI, allocate marks
to the underlying security classes and include the recognized tax asset
on unrealized losses in the timing-difference test. Do not include
senior borrowing in any capital tier. See 8.8.5 below for live issues.

**8.8.5, 17 December 2026.** Test at legal bank and eliminated group
scope. Keep preferred out of CET1 and add net noncumulative perpetual
preferred to Tier 1. Add qualifying subordinated face separately from
the capped allowance. With five or more original years, recognize 100%
at 60 remaining months, 80% at 59, 60% at 47, 40% at 35, 20% at 23
and zero below 12. Keep eligible perpetual cumulative debt in Tier 2
while current. Remove defaulted recognition. Risk weight named bank
notes at 100% on the applicable AOCI basis. Independently deduct the
amount above 25% of common after loss DTA deductions and exclude it
from leverage and RWA. Use the resulting measures for buffers, PCA,
CBLR, plans and supervision. Include principal in parent debt guidance,
investment in double leverage and only settled support in bank capital.

Require board authority where applicable and a modeled non-objection
at closing. Check enforcement, restoration, funding room, group orders
and issuer conditions independently. For optional capital retirements
apply a conservative trial charging the entire price against common
and require continued capital, cash and distribution capacity. A return
of principal can exceed accumulated earnings. Test external subsidiary
preferred against applicable group limits as well as bank limits.

### 4.7 Common distribution tests (8.6, 16 December 2026)

The opening deficit and subsequent losses count. For bank declarations
apply §4.4 net of earlier declarations, including those already made this
month. With express excess review only the ordinary calendar ceiling can
be exceeded. Require positive accounting retained earnings sufficient to
cover the amount independently. At either issuer reserve existing bills
and liabilities. Bound cash by available liquid assets above the board
floor when the bank's mix is judged. Apply the approved ceiling and
board exposure test. Do not assume new financing.

For the conservation test use the four completed calendar quarters
before this quarter. Missing observations contribute zero. Under
12 CFR §§3.11, 217.11 and 324.11 take the greater of aggregate NI less
distributions and associated tax effects, or one quarter of aggregate
NI. Floor usable income at zero. Common dividends have no modeled tax
effect. Apply the more restrictive of last and trial payout shares.
Floor the resulting limit to cents and deduct this quarter's declarations
and discretionary payroll. Prior payroll already reduced NI. A payment
does not use the allowance again. Strictly greater than each threshold
moves to the higher band. CBLR qualification and grace retain 6.1.5.

Charge bank declarations at the bank and external ones in the continuing
company. Use predecessor quarters through exchange. Recalculate capital
on privately closed books, including the proposed liability or immediate
cash delivery. Check bank PCA, de novo and targets independently. Use
the HC's own eliminated exposure schedule and §9.1 combined requirement
for external parent distributions, or small-company debt guidance under
§4.6. Do not apply HC payout bands to internal transfers. Hold for
remediation, liquidity or source-of-strength needs where applicable.
The funded close alone changes regulatory history and failure clocks.

## 5. De novo period (player and AI entrants)

- Tier 1 leverage ratio ≥ 8% throughout the first three years of operation (FDIC deposit
  insurance condition); breach → regulator letter, required capital plan, growth restrictions.
- Business plan adherence: material deviations from the approved three-year plan (asset growth
  > ±25% of plan, new lines of business, new product types with significant risk, material
  changes in funding mix) require prior non-objection (2–3 months; approval probability
  depends on capital, earnings trend, CAMELS, management quality).
- More frequent exams (first full-scope within ~12 months, then 12-month cycle through year 3).
- Dividends require regulator non-objection during the de novo period.
- Deposit insurance pricing as a newly insured institution for 5 years (see §8).

For the player, eligible county winnings spend the shared growth room before
wholesale and borrowed funds. Offers on unavailable products spend none.
Enforcement and plan restrictions can flatten the balance response to a
higher offer even when it wins more of a fixed pool (05 §5.1, 22 §3.2).

## 6. Examinations and CAMELS

**8.7, 17 December 2026.** Keep examination ratings confidential.
Arbor & Vale (15 §7) sees published financial consequences and
formal public actions only. Its issuer and issue grades grant no
regulatory permission. Preserve the independent eligibility tests
for deposit insurance, brokered deposits, correspondent funding,
window credit, FHC powers and distributions.

### 6.1 Ratings model

Each component rated 1–5 from metrics (with examiner judgment noise and memory/lag):

| Component | Key metrics |
|---|---|
| Capital | Ratios vs risk profile, trend, all-in capital (AOCI), capital planning quality |
| Asset quality | Classified assets / (Tier 1 + ACL), NPAs, NCOs vs peer, concentrations, underwriting standards, loan review spend, ACL adequacy |
| Management | Board/risk governance spend, policy compliance, limit breaches, prior findings remediation, growth vs capacity, de novo plan adherence, BSA/compliance staffing vs complexity |
| Earnings | Core ROA vs peer, quality (one-time reliance), stability |
| Liquidity | Liquidity ratio, wholesale reliance, uninsured concentration, contingency plan quality |
| Sensitivity | NII/EVE exposure vs limits, hedging, model assumptions reasonableness |

Composite = weighted judgment (not a simple average; management and asset quality dominate when
weak). Ratings are confidential to the bank (the player sees their own; AI ratings are hidden but
inferable from enforcement actions and behavior).

**Current scoring inputs (P75.3).** Take the latest 12 closed months or the player's
shorter operating history. Annualize flows by 12 / months. Player ROA uses book net
income including one-time items over average month-end assets. The loss score is a
multiple. Divide annualized net charge-offs by the sum of closing product balances
times their through-cycle annual loss rates, scaled by the industry loss factor.
That factor is open filers' annual net losses divided by their through-cycle losses,
defaulting to one without a positive observation. Keep the existing scoring zero
where there is no exposure. Do not interpret this multiple as the NCO rate in 20.

Player supervisory efficiency divides noninterest expense by book pretax income +
provision + noninterest expense. This includes RI 6 realizations. Other banks use
the revenue lines available in their monthly series (book NII + noninterest income).
Leave efficiency unjudged on nonpositive revenue and during the qualifying de novo
exemption. Retain the existing capitalization conditions on that exemption and the
separate capital, leverage and size threshold observation windows.

**8.5.1–4, 16 December 2026.** Management recognizes funded director
coverage through controls and credit-quality limit breaches through the
existing record of policy compliance. Examiners do not take the CEO's
sentiment score as evidence. The board considers delivered reports and
open findings (18 §6.4). Keep regulatory restrictions, amendment review
under §5 and statutory failure dates independent of all corporate votes.

### 6.2 Exam cycle

- 12 months standard; 18 months for well-capitalized, well-managed (composite 1–2) banks below
  an asset threshold ($3B). State/federal exams alternate for state banks.
- Process: first-day letter (1 month prior), exam month (management distraction cost and
  consulting/legal spend), report 1–2 months later with ratings, Matters Requiring Attention
  (MRAs), and required actions with deadlines.
- Targeted exams: IT/cyber, BSA/AML, consumer compliance, trust (if fiduciary), CRA (separate
  cycle).

### 6.3 Enforcement ladder and consequences

| Level | Trigger examples | Consequences |
|---|---|---|
| MRAs | Weak practices | Remediation deadlines; management score risk |
| Board resolution / MOU (informal) | Composite 3 | Growth/dividend discussions; expansion applications slower |
| Formal agreement / written agreement | Composite 3–4, persistent issues | Restrictions on growth, dividends, new activities; public (if formal) |
| Consent order / cease-and-desist | Composite 4–5, unsafe practices, BSA failures | Public, capital requirements (e.g., leverage ≥ 9%), management changes, CMPs |
| Problem bank list | Composite 4–5 | Higher assessments, no M&A as acquirer, brokered restrictions likely |
| PCA directives | Capital categories | Statutory restrictions |

Consequences for ratings: FDIC assessment rates, M&A approval odds/timelines, FHC eligibility,
branch/charter application odds, brokered and correspondent line availability, credit rating,
board sentiment, and public reputation if public.

## 7. Applications requiring approval (time, cost, approval odds)

| Action | Typical time | Approval factors |
|---|---|---|
| New branch | 1–2 months | CAMELS, CRA, capital; state notice for state banks |
| Branch closing | 90-day customer notice | Notice compliance (no approval) |
| Relocate branch | 1 month | Notice/approval |
| Form BHC | 2–3 months | Capital, management |
| FHC election | 31 days | Well capitalized, well managed, CRA satisfactory at all IDIs |
| Merger / acquisition | 3–12 months | CAMELS (both), CRA, capital pro forma, HHI, size, public comments |
| Trust powers | 3–6 months | Management expertise (hired), capital, compliance |
| Charter conversion | 3–6 months | Same as above |
| New nonbank subsidiary (BHC) | 1–3 months (notice) | Activity permissibility, capital |
| Brokered deposit waiver (adequately capitalized) | 1–2 months | FDIC discretion |
| De novo business plan deviation | 2–3 months | De novo period rules |
| Capital distribution under restriction | 1–2 months | Buffer, enforcement status |

### 7.1 Federal Reserve organization cases (8.2, 16 December 2026)

Only player filings (26 §4). Apply Phase 6 activity bars including PCA,
formal agreements and consent orders at filing, decision and effectiveness.
Use the existing six-month refusal wait. Keep the Fed case history beyond
the general application display window.

- BHC review takes two months, three under an informal memorandum. Use
  the existing regulation draw, capital category, memorandum adjustment
  and the weaker of reported composite and management on the composite
  scale. No rating adjustment before an exam. Approval schedules a single
  exchange the following month. An intervening bar lapses the approval.
- FHC requires a BHC and affirmative evidence at **every** insured bank.
  Require well-capitalized status, CAMELS composite and management each
  1 or 2, CRA Satisfactory or Outstanding. Missing evidence cannot qualify.
  File on day one. Recheck 31 days later on day 1–4 of the next turn,
  including leap years. Absent a bar the notice takes effect without a draw.
- Review after each close. Suspend new §4(k) activities and acquisitions
  during a deficiency. A CRA shortfall alone leaves the election intact
  without a capital or management cure deadline. For capital or management
  start a six-month cure window (monthly approximation of 180 days).
  Escalate for Fed review at expiry, keeping restrictions in force.
  Restore powers only once all qualify. No automatic sale or dissolution.
  Future business and deal engines must consult these powers (12, 16).

**9.31.1, 25 December 2026.** Of title business a holding company without this
standing may own settlement services alone (the owner). Selling title insurance
needs it, and no money goes into such a company while it is lost (9.31.18).

**9.32.23, 25 December 2026.** A processor for other banks needs notice and no license.
A weak compliance program at the bank (§12) warns it and stops nothing.

### 7.2 Parent remediation (8.4.4–6)

At the funded close, request support for a surviving deficient bank against
its binding minimums, de novo leverage and directive. Estimate today's gap
including dilution of leverage by new cash. Ask for a response within two
months. Zero reports inability. Review a positive authorization in one
month and recheck available funds at the following corporate settlement.
A voluntary contribution may settle while a request is open, after an
approved answer has had its cash (9.R.7, 9.R.10, 9.R.11).
A cure ends the request. An unmet deadline starts remediation. Neither
review nor approval alters the bank's closure date, liquidity waterfall,
correspondent access, brokered restrictions or restoration plan.

Call for parent remediation on overdue bills, nonpositive equity, debt
breach, inadequate consolidated capital, required liquidity shortfall or
overdue bank support. At six months unresolved, impose a parent order
and use the memorandum delay on expansion cases, once. Preserve the
statutory FHC notice clock. Suspend new financial powers on insolvency,
insufficient HC capital, ordered liquidity or support deficiencies, or
a second unresolved six-month interval. Reassess each close. Apply §7.1
independently. No automatic divestiture, creditor settlement or bank
directive solely from the parent's unpaid bills.

### 7.3 Capital distribution review (8.6, 16 December 2026)

Record the requested amount, applicable permissions, decision date and
expiry on the distribution schedule. The bank's de novo period,
restricted payout bands and applicable HC capital plans require
non-objection. Use one month, two for an informal action or requested
excess. A memorandum alone imposes no new gate (6.4.2). No new filing fee or random draw. Formal agreement, consent order
or restoration hold bars delivery. Review independently of directors.
Require the same terms and sufficient capacity at decision and declaration.
Approval lasts three months including decision month. Never confer excess
authority by implication. A cancelled proposal cannot settle. A legally
declared obligation retains its original authorization and the payment
waits for actual cash, capital and supervisory clearance.

## 8. FDIC deposit insurance assessments

The player's pretax return for assessment pricing uses annualized book pretax income
over the mean of the same month-end assets as §6.1. Keep the existing zero before
the first observation. The assessment base has its own definition.

- Assessment base: average consolidated total assets − average tangible equity (not deposits).
- Established small institutions (insured ≥ 5 years, < $10B): initial base rate from a
  statistical scorecard of seven financial measures (Tier 1 leverage, pre-tax income / assets,
  nonperforming loans / loans, OREO / loans, core deposits / assets (brokered reliance),
  one-year asset growth, loan mix index) plus weighted CAMELS components (C 25%, M 25%, A 20%,
  E/L/S 10% each). Bounds by CAMELS composite: 1–2: 5–18 bps; 3: 8–32; 4–5: 18–32. Unsecured
  debt adjustment −5 to 0. Total base: 2.5–18 / 4–32 / 13–32 bps.
- Newly insured small institutions (< 5 years): by risk category I/II/III/IV: 9 / 14–24 /
  21–31 / 32–42 bps (II–IV include a 0–10 bps brokered deposit adjustment).
- Large and highly complex (≥ $10B): scorecard producing 5–32 bps initial, 2.5–42 bps total.
- Depository Institution Debt Adjustment (DIDA) for holding other banks' long-term unsecured
  debt.
- Invoiced quarterly in arrears; accrued monthly.
- Special assessments can occur
  after systemic failures (DIF reserve-ratio driven).

**8.8.6, 17 December 2026.** Complete 6.7.4 for the player. Apply the
existing bounded unsecured reduction on qualifying outstanding IDI
face over the base where the category allows. Exclude HC debt. Add
DIDA separately at 50 annual bp on the positive excess of other IDIs'
qualifying debt at carrying value over 3% of Tier 1. Convert to rate
on the same assessment base. Use at least twelve remaining months or
perpetual, preserve existing accrual and quarterly settlement. Check
these inputs against 12 CFR 327.16 with the open 6.7.1 source review.

## 9. Size thresholds and supervisory step costs

| Threshold | What changes | Modeling |
|---|---|---|
| $500M–$1B | Annual audit and internal-control reporting requirements step up (indexed thresholds) | Step cost: audit + SOX-like ICFR |
| CRA small / intermediate / large (indexed annually; ≈ $1.6B small cutoff in 2025) | CRA test type | Step cost; CRA performance metrics change |
| $3B | Small BHC policy statement ends (consolidated capital at HC); 18-month exam eligibility ends | Step cost + rules |
| $10B | Durbin cap (from July 1 following year-end ≥ $10B); CFPB supervision (after 4 consecutive quarters); FDIC large-bank assessment scorecard; CBLR no longer available | Revenue haircut on debit interchange; step cost for compliance/model risk; assessment change |
| $50B | IDI resolution plan; heightened risk-governance expectations | Step cost |
| $100B | Category IV: supervisory stress test (biennial), stress capital buffer, capital planning, liquidity risk management; LCR/NSFR if wSTWF ≥ $50B | Large step cost; SCB raises requirement |
| $250B | Category III | Larger step |
| $700B / G-SIB | Category II / I | Full suite; G-SIB surcharge |

Each tier: one-time build cost + ongoing annual cost scaling within the tier
(`13_costs_staffing_operations.md` §5). Banks near a threshold may slow growth ("bunching");
this behavior is intentionally preserved for AI banks and visible to the player.

### 9.1 Measurement and capital plan (8.4.2–3)

Apply 6.7.6 on separate scopes. Inherit the bank's known quarter ends at
formation. Roll in consolidated assets at quarter end for next month.
Keep four consecutive quarters for the large line and four observations
for the average at $50B and above. The bank pays the existing costs once.
Keep its exam, assessment, interchange and CBLR dates. Preserve AI filing
treatment and threshold spending. Report open IDIs by effective asset band
without constructing a holding company from an IDI filing.

Stress Category IV every two years, III–I annually, at entry and on
cadence change. Model the adverse trough directly from standardized RWA,
past-due exposure and stressed risk density. Assume no unapproved payouts,
future issuance or tax benefit. Use peak-to-trough CET1 ratio loss rounded
to a tenth of a percentage point, floored at 2.5%, plus a supplied G-SIB
bucket surcharge. Scale payout bands to the combined requirement. No current
player designation or systemic score data. Never assign Category I on size
alone. Require capital planning and flag distribution non-objection.

Approximate short wholesale funding from overnight and short facilities,
next-month wholesale CDs and maturing advances. Average available group
quarter observations. At $75B use at least Category III for firms at
$100B. Monitor 08 §7 coverage and stable funding separately for the bank
and consolidated scope. Include parent bills in group outflows and use
group equity for stable funding. Apply 70% for IV from $50B short funding,
85% for III below $75B short funding, otherwise full for III–I. Other
ratios are informational. Judgment inputs are in accounting/group.json.

## 10. Failure and resolution

- **Capital failure**: critically undercapitalized → receivership (engine: at the end of the
  month the condition persists for 3 consecutive months, or immediately if tangible equity ≤ 0).
- **Liquidity failure**: contingency waterfall exhausted and outflows exceed available
  liquidity → closed at month end.
- **Pre-failure marketing**: when an AI bank is critically undercapitalized or in a terminal
  liquidity trend, the FDIC privately markets it 1–3 months before closing to eligible bidders
  (the player receives a confidential invitation if eligible; see
  `16_mergers_and_acquisitions.md` §7).
- **Resolution types**: whole-bank P&A, P&A of insured deposits only, P&A of all deposits,
  deposit payoff (no bidder). Least-cost test vs liquidation value. Loss-share agreements are
  available only in crisis regimes (config).
- **Systemic risk exception**: in a severe systemic panic event, policymakers may guarantee all
  deposits of failing banks (event), affecting contagion and DIF costs (→ special assessment).
- **Player failure** ends the game with a post-mortem report (timeline of key decisions, capital
  and liquidity path, what went wrong).

## 11. Geography rules (realism correction)

- **Interstate branching is permitted** for national and state banks (de novo interstate
  branching has been allowed since 2010). There is no charter "upgrade" needed to enter a new
  state.
- Entering a new state costs: one-time setup (legal review, state registrations, tax nexus,
  escheat/consumer-law mapping, state bank host-state notice/fees, licenses for nonbank subs
  such as mortgage and insurance) and ongoing per-state overhead (compliance, tax filings,
  state exam coordination). National banks get lower ongoing overhead from preemption; state
  banks get lower supervisory fees in some states. Values in `appendix_B_parameter_tables.md`.
- Deposit concentration caps on interstate acquisitions: acquirer may not exceed 10% of
  nationwide deposits or 30% of deposits in a state (state law may set a different cap);
  financial-sector liability concentration limit (10%) for the largest firms.
- Antitrust screens on mergers (`16_mergers_and_acquisitions.md` §8).

## 12. Compliance programs (scale with size and complexity)

BSA/AML (staffing and systems scale with accounts, wires, high-risk customers, BaaS partners,
international activity); consumer compliance (fair lending, UDAAP, servicing rules); IT and
cybersecurity; third-party risk management (scales with vendors and fintech partners);
privacy. Under-investment raises probabilities of findings, fines (civil money penalties),
consent orders, restitution, and operational losses; over-investment has diminishing returns.

## 13. CRA

- Performance driven by: share of lending (mortgage, small business, small farm) in low- and
  moderate-income areas (county-level LMI share proxy), community development loans and
  investments (LIHTC, CDFI deposits, CD loans), branch presence in LMI areas, services.
- Ratings: Outstanding / Satisfactory / Needs to Improve / Substantial Noncompliance; exam cycle
  by size. Ratings affect merger approvals, FHC eligibility, branch applications, and
  reputation. The framework is the long-standing (1995-based) regulation in effect on July 1, 2026.

## 14. Other rules implemented

- Volcker: proprietary trading prohibited; covered fund investments restricted (affects the
  merchant-banking and trading options).
- Insider lending limits (Reg O) as a compliance check on executive loans (flavor; minimal).
- Durbin (debit interchange) per `08_deposits_funding_liquidity.md` §5.
- Brokered deposit restrictions by capital category.
- Legal lending limit (`05_markets_and_geography.md` §4.4).
- Reg W affiliate limits; bank dividend limits (`06_entities_accounting_reporting.md` §1).

## 15. Frozen rulebook (design decision)

The game uses the laws and regulations **in force on July 1, 2026** for the whole campaign.
Proposals, litigation, and legislation that were unresolved on that date are not modeled, and no
rule changes occur at random during play. Consequences:

- Debit interchange cap for covered issuers stays 21¢ + 5 bps + 1¢.
- FDIC assessment schedules and the $10B small/large threshold stay as in §8.
- CBLR is 8% (already effective July 1, 2026). AOCI opt-out as in `09_securities_alm_irr.md` §3.
- CRA uses the 1995-based framework. 18-month exam eligibility threshold stays $3B.
- Public welfare investment limit stays 15% of capital and surplus.
- Deposit insurance limit stays $250,000.
- Dollar thresholds are not indexed during play.
- Payment stablecoin activities are out of scope for now.

All rule values remain in config, so a future content update (or editor) can ship a new
rulebook vintage with a new start date.

**§4, 8.10.4–6, 17 December 2026.** Test net common issuance against
remaining bank growth room. No upstream or downstream credit for an
unsettled instruction. For private retirement require affirmative
non-objection after extended review. Use full immediate consideration
in the distribution trial, including bank or group targets, liquidity,
de novo, enforcement, arrears, prior claims, eligible income, source of
strength and conservation limits. No extraordinary earnings waiver.
Charge actual retirements against applicable payout windows. Remeasure
recognized deferred assets under 17 §4 before ordinary deductions.

**8.11, 17 December 2026.** Apply the public-action checks in 15 §§1–2
in addition to existing capital, enforcement, growth, default and
source-of-strength rules. Settlement alone can supply eligible common
capital. Keep FDIC bank audit and asset thresholds separate from public
securities work and SOX. Mandatory compliance survives a veto or arrears.

**§4, 8.13, 17 December 2026.** Public retirements require conditional
clearance and a live paid-in surplus, ordinary earnings, claims,
liquidity and post-payment capital trial. Use the existing conservation
window including public retirement cash. Respect supervisory limits
and source of strength. Apply the review to all listed issuers, including
the de novo period and issuers subject to stress non-objection. Block
formal orders and remediation under 15. A passing planning sensitivity
does not waive an application, a stress restriction or any hard gate.
