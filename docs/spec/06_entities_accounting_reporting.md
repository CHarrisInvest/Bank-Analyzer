# 06 — Entities, Accounting, and Regulatory Reporting

## 1. Organization structure

```
Holding company (optional; BHC → may elect FHC)
├── Bank A (insured depository institution; charter: national / state member / state nonmember / federal savings)
│   ├── Operating subsidiaries (same powers as bank: e.g., mortgage company, leasing co., REIT for OREO)
│   └── Financial subsidiaries (national banks; "financial in nature" activities except insurance underwriting, merchant banking, real estate development)
├── Bank B (additional charters — kept separate after an acquisition or merged later)
├── Nonbank subsidiaries (BHC: Reg Y §225.28 list; FHC: GLBA §4(k) activities)
│   ├── Trust company, RIA, broker-dealer, insurance agency, insurance underwriter (FHC),
│   │   consumer finance co., mortgage co., leasing co., payments/processing, CDC, merchant banking (FHC)
└── Parent-only assets/liabilities (investment in subs, cash, HC debt, preferred, trust preferred (legacy AI only))
```

The player starts with **one bank and no holding company**. Forming a BHC: application to the
Federal Reserve (2–3 months, legal/application cost), one-time share exchange, ongoing parent
costs. FHC election: must be well capitalized and well managed (CAMELS composite and management
each 1 or 2, where 1 is best at every insured sub) with satisfactory CRA at every insured sub; effective 31 days after
filing if no objection.

Rules enforced:
- Bank-level activities: deposits and deposit service charges arise only in banks.
- Bank dividends to the parent: without approval, limited to current-year net income plus
  retained net income of the prior two years, and never if it would breach capital requirements
  or capital-conservation buffer limits.
- Affiliate transactions (Reg W): covered transactions with any single affiliate ≤ 10% of bank
  capital, all affiliates ≤ 20%, collateral requirements, market terms.
- Source of strength: the parent is expected to support bank subsidiaries (event: regulator
  requests capital injection when a bank sub is undercapitalized).
- Small BHC policy statement (HC consolidated assets < $3B): parent may carry debt up to 1:1
  debt-to-equity to fund acquisitions/capital (double leverage), with dividend restrictions
  when above 1:1 and expectations to reduce over time.

## 2. Ledger

Each player entity has a double-entry ledger with an internal chart of accounts (CoA). AI banks
use the same CoA but post aggregated monthly journal summaries rather than line-level postings
(performance), still satisfying invariants.

### 2.1 Chart of accounts design

- Accounts are hierarchical codes; each leaf maps to exactly one call report line (RC/RI
  schedules for banks) and one Y-9C line (HC/HI) for consolidated reporting, plus memo
  attributes (product, segment, county, cohort, fixed/floating, repricing bucket, risk weight
  class, FTP rate) carried as dimensions on postings.
- Mapping table lives in `packages/config/accounting/coa.json` with MDRM line references.

### 2.2 Posting sources (per tick phase)

| Phase | Typical postings |
|---|---|
| Originations | Dr Loans / Cr Cash (or Dr Loans / Cr Deposits for in-house funding); deferred fees/costs (net, amortized as yield adjustment) |
| Runoff | Dr Cash / Cr Loans (principal); prepayment penalties to fee income |
| Securities | Purchases/sales, coupons, amortization of premium/discount, AOCI marks (Dr/Cr AOCI vs securities valuation allowance), realized G/L |
| Credit | Dr Provision / Cr ACL; Dr ACL / Cr Loans (charge-off); Dr Loans→OREO transfers at fair value less cost to sell; recoveries Cr ACL |
| Accrual | Interest income/expense receivable/payable |
| Opex | Expense accounts / Cash or payables; depreciation; amortization of intangibles |
| Tax | Current and deferred tax expense; DTA/DTL; tax in OCI |
| Corporate | Equity issuances (net of costs), dividends declared/paid, buybacks (treasury stock or retirement), preferred, debt |
| M&A | Purchase accounting entries (fair values, goodwill, CDI, deferred taxes) |
| Consolidation | Eliminations (investment in sub vs sub equity; intercompany deposits/loans/fees/dividends) |

### 2.3 Accounting policies implemented

- CECL (ASC 326) for loans held for investment, HTM securities, and off-balance-sheet credit
  exposures (unfunded commitments reserve as a liability).
- Loans held for sale at lower of cost or fair value (or fair value option for mortgage HFS).
- Nonaccrual: 90+ days past due or doubtful collectability; cash-basis or cost-recovery.
- Deferred loan fees/costs amortized via effective-yield approximation.
- AFS securities at fair value through AOCI; HTM at amortized cost (unrealized G/L disclosed);
  trading at fair value through earnings (only if the player opens trading activity, Volcker
  limited to market-making/hedging).
- Derivatives at fair value; hedge accounting simplified: cash-flow hedges → AOCI; fair-value
  hedges → offsetting earnings basis adjustment.
- Leases (lessee): right-of-use asset and lease liability for branch leases.
- Goodwill: not amortized; annual impairment test (market cap vs book value trigger for public;
  discounted cash-flow proxy for private).
- Core deposit intangible: amortized (accelerated, 10 years default).
- MSRs: amortization method (default) or fair value election.
- BOLI: cash surrender value increases in noninterest income.
- Equity method / proportional amortization for LIHTC investments.
  Built for LIHTC and NMTC funds as proportional amortization in tax expense (9.30.27–28, 25 December 2026).
- Stock-based compensation (simple: expense spread over vesting) for executive grants.

## 3. Financial statements produced

Keep every closed period for statements, including opening balances, in the
authoritative ledger and exported game. Detailed postings and summary objects
roll off after their configured windows (24 months each). A projection packet
carries only required lookbacks under 01 §6. Missing history is never a zero.

| Statement | Entity | Frequency |
|---|---|---|
| Balance sheet, income statement, comprehensive income, equity changes, cash flows (indirect) | Each bank, each nonbank sub, parent-only, consolidated | Monthly (management), quarterly (official) |
| Call report-style schedules: RC, RC-A, RC-B, RC-C (I & II), RC-D (if trading), RC-E, RC-F, RC-G, RC-K, RC-L, RC-M, RC-N, RC-O (assessment base), RC-R (capital), RC-T (fiduciary, if trust), RI, RI-A, RI-B, RI-C, RI-E | Each bank | Quarterly |
| Y-9C-style: HC, HC-B, HC-C, HC-E (summary), HC-N, HC-R, HI, HI-A, HI-B, HI-C | Consolidated HC (≥ $3B real threshold; game produces it for any HC so the screens are consistent) | Quarterly |
| Parent-only (Y-9LP/SP style) | HC | Quarterly |
| SOD-style branch deposits | Each bank | Annual (June 30) |

Reports are rendered in the Reports section with the same line numbering as the real forms
(labels paraphrased, no copied form text), drill-down to postings, and export to CSV.

### 3.1 Closed records in the single-bank game (P75.3)

Use the ledger's period activity for income and the closing balances for stocks.
The monthly summary and income statement share the chart's signed class totals.
Book pretax = RI 1 interest income − RI 2 interest expense − provision + RI 5 other
income + RI 6 realized securities gains/losses − RI 7 other expense. Subtract signed
current and deferred income tax for net income. Add OCI only for comprehensive income.
An account's class governs even on a reversal. The reporting adjustment in 20 §2.1
changes neither the ledger nor retained earnings. In the projected walk,
identify the net credit on service charges (7110) inside RI 5 and the release
benefit (17 §6) inside tax. Both are reporting detail only (20 §3).

For RI-B style amounts use gross losses and actual recoveries in the loan book.
Keep their signed difference in the monthly summary. To reconstruct gross over
several closes add the period's recovery credits to the allowance back to that net
amount. Show the split only with complete journal coverage. The net figure survives
journal trimming. See 07 §9 for the roll-forward.

**Income tax (P75.10.17–19, 17 §§1–4).** At opening the cost in period −1 enters both tax
bases once. A gross loss DTA and equal reserve leave opening equity unchanged.
At each close RI includes 9010 current and 9020 deferred expense (benefits negative).
A current accrual credits 2330. A reversal beyond unpaid estimates debits 1615
in other assets, cleared against cash on refund or subsequent liability for the
same return and year. Payments debit 2330 and credit cash. Increases in 1620
are debits, increases in contra-asset 1625 and liability 2340 are credits.
Use 9520 for tax on OCI only. Accounts 4141 and 4221 separate municipal loan
and Treasury interest without changing their RI categories. 4220 retains agency
interest. Statement detail and projections use the same postings.

## 4. Consistency across bank / BHC / FHC

One CoA, one ledger per legal entity, one consolidation engine:
- A bank-only player sees bank statements and call report schedules.
- A BHC/FHC player additionally sees consolidated and parent-only statements; the consolidated
  Y-9C view is the default "company" view; bank call reports remain available per bank.
- KPIs default to the top entity (consolidated) with a scope selector (company, each bank, each
  sub, segment).

### 4.1 Wholly owned bank, Phase 8 Stage 1 (16 December 2026)

The H4 schedule is an accounting fixture. The playable opening remains one
bank. Extend the same chart for both fixture ledgers, keeping the original
bank leaves in place. Parent cash is held outside the bank. The consolidated
view is derived from matching closed periods and cannot fund an action.

| Action | Bank | Parent | Group effect |
|---|---|---|---|
| Opening exchange | No entry | Debit investment for book equity, carry each equity component | Existing bank only, no cash or goodwill |
| Earnings and OCI | Close each to its own equity line | Adjust investment against equity income and OCI separately, reversing for losses | Remove the pickup and retain underlying activity once |
| Declare bank dividend | Debit retained earnings, credit payable | Debit receivable, credit investment | Eliminate reciprocal balances. No change in group equity or income |
| Pay bank dividend | Reduce cash and payable | Increase cash and clear receivable | No external cash flow |
| Immediate shareholder distribution | No entry | Debit retained earnings, credit external cash | Reduce cash and equity once |
| Senior borrowing | No entry | Debit external cash, credit debt | Liability, no capital credit |
| Downstream contribution | Debit cash, credit paid-in surplus | Debit investment, credit external cash | Cash changes hands. Bank CET1 can rise without raising group equity |
| Common issue | No entry for a parent issue | Increase shares and paid-in capital for proceeds, deduct direct fees from surplus and cash | Net capital only. New shares / post-issue shares measures dilution of continuing nonparticipants |

At each close check each trial balance, retained income and AOCI. Eliminate
the parent's investment against **all** bank equity, including accumulated
losses and OCI. Reject unmatched carrying values, pickup or reciprocal
balances. Group equity equals parent equity. Group cash is the sum of
external cash. Use retained period activity even after trimming journals.
Double leverage is investment in the bank / parent equity. Show debt / equity
separately. Neither ratio has a meaningful denominator at nonpositive equity.

The schedule admits one outstanding bank declaration. It requires funded
payment, with a matching claim and obligation until then. Other affiliate
deposits, lending, charges and investments need corresponding reciprocal
entries, Reg W checks and eliminations before use. Do not treat unmodeled
transfers as unrestricted funding. For tax agency see 17 §7.

### 4.2 Live formation (8.2.1–5, 16 December 2026)

Start with one privately held bank. Preserve its ID, charter record,
customers, history, tax schedules, plan and regulatory restrictions. Each
issuer's common register identifies outside cohorts or another entity by
ID. At exchange every outstanding bank share passes to the parent for
one new parent share. Keep the same ultimate holders and voting weights.
Only the top issuer changes. No warrant, offering or cash consideration.

Use 10 §7 for dates. Book preparation on filing and closing legal work
only at effective formation, as separate professional expense debits and
cash credits at the sponsoring bank. Use current prices and normal bank
tax treatment. No fee is financed from prospective parent funds.

At settlement open a distinct parent ledger from the last closed bank
equity, including losses and AOCI, against investment alone. Its opening
record carries that prior closing index as a balance reference. No parent
exists in that earlier month's game. Starting with the exchange month,
apply §4.1 to the full month's bank income and OCI and 17 §7 to cash taxes.
The Stage 2 fixture checked equality to the underlying bank without
parent operations. For the live close use §4.3 instead. Retain all actual closes,
trim journal detail on the bank's schedule. Reports, separate parent costs
and full tax-sharing schedules belong to Stage 3. Additional charters and
business subsidiaries will need their own IDs, ownership and books.

### 4.3 Live group close (8.3.1–5, 16 December 2026)

The exchange is effective on day one. Charge the full month from then.
Use the common expense chart and opening-price escalation (13). Recognize
contracted reporting, administration and compliance costs as incurred.
Charge optional processing support until delinquency. Credit accrued
expenses and pay down bills from available external parent cash only.
Show the first shortfall and alert on default when terms expire. Suspend
optional service then. There is no credit facility, bank advance or right
to spend an agency receipt. Mandatory obligations remain in arrears.
An unpaid bill is a liability without usable proceeds. Stage 3 offers
no cash source or cure. Future authorized funds must respect existing
arrears. Review supervisory consequences at Stage 4 and funding at 6, 8, 10.

Keep the investment at the bank's equity including OCI. Consolidation
takes the parent's equity columns, excludes the investment, dividend
claim, payable and both pickup accounts, and includes the underlying
bank balances and flows once. It retains third-party expenses, unpaid
bills and the parent's gross tax asset and reserve (17 §8). No writable
group books. A terminal loss stays visible at full carrying value through
the failure close. No post-failure periods.

Supplement each legal close with return and settlement detail, signed
cash movements and, for the bank, product credit, security par, hedge,
assessment and capital records. Keep IDs and absolute dates. Retain actual
closed figures in full through save, reload and journal trimming. The
return archive supersedes the journal-only limitation in §3.1 for new
historical schedules. Preserve the existing drill-down retention limit.

Use the configured chart for RC/RI and HC/HI lines and MDRM references.
Group products sharing an account, including CD terms. Support the main
lines with carrying amounts, average balances, commitments, delinquency,
allowances, gross charge-offs and recoveries, tax and expense detail.
Use actual quarter observations for filed average balances and RC-O's
average assets less average tangible equity of the bank. Report the
actual insurance accrual separately from that management average.
Show insured bank capital separately even on an HC report. Group capital
and supervision remain Stage 4. Parent LP/SP-style detail separates
external costs and cash, debt, investment, pickup, OCI and obligations.
These are management schedules for implemented products. No fabricated
filing for a business, transaction or regulatory rule still to come.

### 4.4 Regulatory scopes and affiliate exposure (8.4, 16 December 2026)

Use the closed bank for RC-R and the eliminated balance sheet for HC-R.
Keep parent-only cash, arrears, debt/equity and investment/equity separate.
An undefined ratio on nonpositive equity has no borrowing capacity.
Retain bank risk classes and off-balance equivalents once, exclude internal
advances, and recompute deductions and the allowance cap under 10 §2.
Recognized loss and timing assets remain tied to their own returns. Only
the net recognized amounts reach the group calculation. Current parent
losses are fully reserved (17 §8). The group takes off what the bank's own
ratios add for the debts of companies it owns (10 §3; 9.34.4, 26 December
2026), which the eliminated balance sheet holds already.

Measure gross outstanding credits, guarantees, asset purchases, affiliate
securities and derivative credit exposure against bank total capital.
Require market terms and reject low-quality transfers. Require perfected,
non-affiliate collateral net of earlier claims for advances and guarantees.
The modeled collateral percentages for government, state, debt and other
eligible property are 100, 110, 120 and 130 respectively. No discretionary
waiver. Ordinary paying-agent clearing, equity pickup and settled capital
contributions create no covered loan. Use the H4 extended chart for invented
parent advances and full repayment. Eliminate the matching receivable and
payable only after testing limits. Exclude advance proceeds from independent
downstream capacity. Live books have no affiliate lending program.

**9.31.15 and 29, 25 December 2026.** Premiums a title company holds for its title
insurer are owed (2320), no income, no security for an advance and no cash for tax,
bills or a dividend. Its fees and its part of premiums are HI 5.l.

**9.32.14–15 and 28, 25 December 2026.** What the bank bills a processor for its people
and platforms is at market terms or better for the bank (9.32.35), never more in all than it
pays for them, and is eliminated.
Left unpaid it is a covered credit, inside the limits above and at 130% of that month's
bills to outside clients. The rest comes off both books in the same month.

**9.34.68–80, 26 December 2026, for every company of the group.** An order for its money is judged as it is signed by
playing the coming month on a copy, and refused if the batch would not settle whole. An advance costs the rate
of the day it was signed. A company pays tax only from its cash and owes the rest. What is left when it has
wound down goes home whole, but while the bank is undercapitalized, the parent in default or restricted, or the
board against. A restart asks for no opening already paid.

### 4.5 Governance and posting authority (8.5, 16 December 2026)

Keep minutes separately from legal books. Approval, vote, counter,
withdrawal, refusal and expiration have no journal value. At commitment
check the terms and authority again (03 §2.1, 15 §10). Preserve the
expense of preparing a filed application if effectiveness later lapses.
At payroll debit compensation and credit bank cash for a payable
incentive within the existing staffing entry. Include this expense once
in consolidated continuing operations. Parent administration remains on
the parent return and follows the existing aging and settlement rules.

### 4.6 Live common obligations (8.6, 16 December 2026)

Follow §4.1 for both bank and parent. Record **every** declaration
against retained earnings and 2350, including same-month payments.
Settle by debiting 2350 and crediting cash. For an upstream dividend
reduce investment against 1651 and collect against that receivable.
Only the internal component disappears in consolidation. A bank liability
to predecessor shareholders remains external after the exchange.
Neither declaration nor payment affects NI or OCI. Remove bank financing
outflows against parent collections and preserve external financing cash.

One outstanding liability per issuer. Use closed RE, cash above applicable
floors and the independent tests in 10 §4.7. Do not borrow to fund a
dividend. Keep enough cash for bills ahead of a parent delivery. Reserve
bills and declared claims before offering cash for bank support. Validate
each close against actual receipts, payments, contractual expenses, loss
carryforwards, outstanding claims and equity movements. No assumption
that the parent stays unfunded or that tax loss equals unpaid expense.

**8.7, 17 December 2026.** Charge rating fees once to the legal
issuer as deductible professional expenses. Bank expenses use cash
before the existing funding and tax steps. Include parent charges
in the ordinary bill queue and reserve amounts due in distribution
capacity. Carry unpaid bills and fully reserve unsupported parent
losses. External fees survive consolidation once. See 15 §7.2.

### 4.7 Financing subledger (8.8.3–5, 17 December 2026)

Keep a common register keyed to instrument and legal issuer. Each leg
posts once in integer cents to the issuer's ledger. Split eligible
subordinated face (2240) from residual (2245), carry costs and price
adjustment in 2246 and recognize service and extinguishment in 5240.
Use the existing parent principal account for correspondent and senior
debt. Preferred (3130) carries net proceeds. A repurchase allocates net
book value pro rata and charges the premium and allocated costs to
retained earnings. Separate the declaration, payable and payment even
when paid immediately. Keep operating cash interest distinct from
financing proceeds, repayment and distributions.

Exchange only subsidiary common. Pick up NI and OCI and separately
reduce parent retained earnings and investment for the subsidiary's
claims on common from preferred payments and retirement. Consolidated
equity equals parent equity plus outside subsidiary preferred. Eliminate
downstream surplus against investment, never the external debt. A
voluntary downstream transfer requires a separate funded mandate.
Preserve the existing response path for a supervisory request, the
affiliate restrictions and independent cash and tax returns.

**8.9.1, 17 December 2026.** The common valuation in 15 §8 follows
the top issuer. Bridge consolidated equity to common by removing net
outside preferred, and show par separately. Remove preferred payments
and retirement premiums from historical common results. Estimate future
coupon claims separately from declared obligations. Valuation and
appraisal are observations outside the ledgers, returns and capital tests.

## 5. Management accounting

- Segments: Consumer Banking, Commercial Banking, Mortgage Banking, Wealth & Trust, Treasury &
  Payments, Specialty Finance, Treasury/ALM (corporate), Other. Segment assignment by product/
  business config.
- Funds transfer pricing (FTP) and cost allocation in `20_reports_metrics_analytics.md` §5.

## 6. AI bank accounting

AI banks keep the same statement structure aggregated at product/segment level with monthly
summary postings. Their quarterly call report and Y-9C views are generated from their state so
the player can read competitor filings (with the one-month publication lag) exactly like real
public data.

### 4.8 External private common (8.10.3–5, 17 December 2026)

At 11a debit issuer cash for actual gross, credit par and excess surplus,
then debit surplus for direct cash fees. On retirement debit common at
par and surplus for the excess and credit cash. Both are financing flows.
No income, tax deduction or subsidiary pickup. While standalone these
entries affect bank capital. After exchange only parent shares change,
with external common counted once on consolidation. Bank common remains
wholly owned. Keep independent funding and support instructions, payment
priority and elimination of the investment against bank common. Reconcile
dated changes to the retained equity movements and closed cash flows.

### 4.9 Public issuer, 8.11, 17 December 2026

Extend §4.8 to primary IPO subscriptions at the continuing issuer.
The issuer credits common at par and surplus for the balance, and debits
surplus for direct issuance costs. Readiness and admission are separate
expenses. Keep the external register, venue, reporting continuity and
historical dividend entitlements through a one-for-one exchange. The
sponsor acquisition in 15 §1 transfers the existing shares for private
consideration with no issuer journal. Neither legal book obtains the
other's cash, obligations or tax losses.

**8.12.1–3, 17 December 2026.** Traded common is an outside claim.
Its changing price, matched turnover, passive allocation and analyst
opinions post nothing. Use completed issuer income less preferred
claims with weighted common shares. Preserve recognized tax effects,
the external one-for-one exchange and declaration-date rights. Only
the subsequent filer test can change public service expense via §4.9.
See 15 §8 for the public information dates.

**§4, 8.13, 17 December 2026.** As for private common, retire purchased
shares immediately. Debit stated par and paid-in surplus for the
balance and credit the selling holders' cash consideration at the
external issuer. Separate the excise adjustment under 17. A split
halves unit par without a posting. At BHC formation exchange the
actual shares one-for-one. A later parent split leaves the subsidiary's
par and shares alone. Keep incurred filing and entry charges in
public services and underwriting in equity. No implicit downstream leg.
