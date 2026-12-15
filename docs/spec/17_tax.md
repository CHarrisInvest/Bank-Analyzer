# 17 — Taxes

Tax applies to everything: operations, securities, M&A, capital actions, and losses. The player
starts as a C corporation (no S-corp election by design decision).

## 1. Single-bank rules (P75.4, superseding the Phase 1 simplifications and 5.6.9)

Use the statutory 21% federal rate with **no embedded exemptions or credit discount**.
Keep the supplied effective state add-ons as net increases, including simplified
franchise equivalents. Do not deduct state tax again. These are game assumptions,
not a model of individual states' returns. AI banks retain their filing-based rates.

### Geography and timing

1. At opening use headquarters. In each actual or projected month reconcile the
   franchise once after funding. Map guest county IDs through the supplied geographic
   index and state abbreviations. Use positive balances in dollars, independent of
   office count. A closing branch leaves a factor while customers or loans remain.
2. Control deposits to all book deposits and loans to gross held loan principal in
   cents before ACL, excluding commitments, HFS, servicing and OREO. Use the county
   segment and loan-market holdings, including digital balances where placed. County
   loan figures estimate distribution from surviving and new business. They are not
   borrower addresses. Use headquarters for the residual, including unplaced digital,
   wholesale, partner, missing county/state and unsupported territory balances.
   A stand-in game without markets is entirely at home.
3. Divide each state's amount by each book total, average the two shares equally,
   or use the populated book alone. If neither has a balance, use headquarters.
   Apply the closing mix to the year's state base and the closing deferred balances.
   For CA 75% of deposits and 50% of loans against WY, 62.5% × 6% adds 3.75 points.
   On $1M before other adjustments the result is $247,500. Either book can change
   the result even if the other is much larger.

### Current tax and settlement

Use calendar YTD actuals as the estimate each month. Include pre-opening expense
in the initial July–December tax year once. Start with signed book pretax, add
civil penalties paid and the change in loan ACL, unfunded reserve and accumulated
post-foreclosure write-downs. Charge-offs net of recoveries and realized losses
therefore enter as taken. Apply §2 separately. On each return recompute usage
as the lesser of opening loss and 80% of positive YTD taxable income. End loss
equals opening loss less usage plus any YTD deficit. No carryback or expiry.
The state schedule pools all states and uses the federal limit by convention.

Round each return's liability after usage to cents, half away from zero. Expense
is the sum of changes from last month's YTD liabilities. Pay positive outstanding
estimates separately at the next quarter opening before funding, including December
in January. A later loss can reverse expense and restore used losses. Keep excess
payments as assets, offset only against that return for the same year. Freeze
remaining claims at December close, reset both YTD schedules and refund in April
without income. For example, $1.5M taxable in September gives $315,000 federal
and $90,000 CA paid in October. If YTD then turns negative, debit receivable
$405,000 and credit tax expense. A new year's liability can coexist with that claim.
See 06 §3.1 for accounts. The closed ledger retains December flows after reset.

## 2. Permanent differences (tax-exempt or non-deductible items)

**In play.** Remove municipal securities and municipal loan interest from the
federal base alone. Add back the disallowed portion of positive book interest
expense allocated by average opening and ending exempt principal over average
assets before the provision. Use 20% for designated bank-qualified bonds and
100% for the rest, including municipal loans. Cap at interest expense and use
zero for nonpositive assets. On $100,000 of exempt interest with $10,000 carry
the federal savings are $20,580 or $18,900 respectively before losses. The
reporting gross-up in 20 §2.1 uses the full interest. Remove Treasury interest
from the state base alone. Sales including municipal realizations remain ordinary
on both returns. Add back civil penalties once to both and phase out federal FDIC
deductibility linearly on prior December assets (opening assets initially).
At $30B half the assessment is disallowed.

**Broader design.** Do not infer credits or exemptions for the remaining items
below without modeled instruments and eligibility. In particular, farmland and
rural products lack §139L qualification and refinancing provenance.

| Item | Treatment |
|---|---|
| Municipal securities and municipal loans interest | Federally tax-exempt; TEFRA interest-expense disallowance: 20% of the carry cost for bank-qualified issues, 100% for non-bank-qualified |
| BOLI cash surrender value growth and death benefits | Tax-exempt (if held to death benefit) |
| Rural/agricultural real estate loan interest (originated after July 4, 2025; not refinancings of older loans) | 25% of interest excluded from gross income (IRC §139L, enacted 2025) |
| LIHTC, NMTC, renewable credits | Credits reduce tax; investment amortized (proportional amortization in tax expense) |
| Meals/entertainment, certain executive comp above $1M (public), fines and penalties | Non-deductible |
| FDIC premiums for large banks | Partially non-deductible above $10B (phase-out to fully non-deductible at $50B) |
| Goodwill (stock deals) | Not deductible; asset deals: tax-deductible over 15 years |

## 3. Temporary differences (deferred taxes)

**In play.** Measure each loss asset at its return's rate. Measure the reserve
timing balance at the combined rate. Expense through income equals the increase
in valuation allowance less the increase in gross operating DTA. Separately tax
the net AFS mark, frozen transferred mark and designated cash-flow hedge OCI at
the combined rate. Recognize a DTA on a loss or DTL on a gain with no operating
reserve against it. Remeasure through OCI, including rate changes and reversals
on sales. Ordinary proceeds less basis enter RI once. See 10 §2 for capital.

**Broader design.** Remaining timing items await distinct book and tax bases.
ACL vs tax bad-debt deduction (deduct on charge-off) → DTA; AFS unrealized losses → DTA in AOCI;
depreciation (accelerated tax) → DTL; deferred loan fees/costs; accrued comp; MSRs; lease
accounting; purchase accounting marks; cash-flow hedge marks; NOL and credit carryforwards.

## 4. Losses, NOLs, and DTAs

- Federal NOLs (post-2017) carry forward indefinitely, usable up to 80% of taxable income per
  year; no carryback.
- **De novo reality**: early-year losses (pre-opening costs plus initial operating losses) create
  NOL DTAs that typically carry a **full valuation allowance** until sustained profitability makes
  realization more likely than not (engine test: cumulative pre-tax income over the trailing 12
  quarters > 0 and forecast profitability). Reversal produces a one-time tax benefit (a
  recognized de novo milestone and a big EPS line in the walk).
- DTAs from NOL carryforwards are deducted from CET1 regardless (`10_capital_and_regulation.md`).
- **Release test in play.** At quarter close require 36 complete operating months
  including this one and excluding period −1. Require strictly positive cumulative
  book pretax and strictly positive projected 12-month pretax. Use the static
  interest simulation from 09 with current positions, replacement yields, unmoved
  rates and deposit assumptions. Add trailing 12 months of RI 5 less RI 7 and
  provision. Exclude RI 6 and all tax benefits. This estimate runs the same inside
  projections without nested forecasts or new random draws. Missing evidence keeps
  the full reserve. Restore it at a quarter close with nonpositive trailing income.
  The release covers net operating DTAs including timing differences. This single
  bank-wide test does not establish future state-by-state taxable capacity.
- **Section 382 (future ownership changes)**: after an ownership change (> 50 percentage-point shift among 5% holders over
  3 years — e.g., large IPO/issuances or being acquired), annual NOL use is limited to equity
  value × long-term tax-exempt rate (config, ≈ 3–4%); built-in losses also limited. Applies to
  acquired targets' NOLs in M&A.
- Capital losses: banks treat gains/losses on securities as ordinary (§582(c)), so securities
  losses offset ordinary income.

## 5. Transaction taxes and effects

| Transaction | Tax effect |
|---|---|
| Securities sale | Ordinary gain/loss; current tax; AOCI release |
| Loan sale | Gain/loss ordinary |
| OREO sale | Ordinary |
| Branch sale | Gain on premises and deposit premium; ordinary/§1231 simplified as ordinary |
| Stock acquisition (most bank deals) | Carryover tax basis; DTL/DTA on marks; no goodwill deduction |
| Asset acquisition (branch, business, failed-bank P&A) | Stepped-up basis; goodwill/intangibles amortizable over 15 years |
| Dividends from bank to HC | Eliminated in consolidation (no tax) |
| Equity issuance costs | Charged to equity, not deductible |
| Preferred dividends | Not deductible (distribution) |
| Sub debt interest | Deductible |

## 6. Reporting and UI

On a transition from allowance in force to released, show the net deferred
credit for that operating month (negative of signed deferred tax expense).
The gross allowance movement can differ because the asset also changes.
Include this noncash benefit once in tax and identify it separately in Plan
and decision comparisons (20 §3). Ordinary deferred movements remain in tax.

Current reports use 06 §3.1 and 20 §2.1. Future tax screen: effective tax rate walk (statutory 21% + state net of federal − tax-exempt income −
credits ± valuation allowance changes), DTA/DTL schedule, NOL schedule with expiry/usage
limits, valuation allowance status and test, §382 limitation if any, state apportionment table.
The ticket-level tax walk and consolidated returns await later work. H4 gates Phase 8.
