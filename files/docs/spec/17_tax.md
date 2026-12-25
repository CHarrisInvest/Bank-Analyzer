# 17 — Taxes

Tax applies to everything: operations, securities, M&A, capital actions, and losses. The player
starts as a C corporation (no S-corp election by design decision).

## 1. Single-bank rules (P75.10.17–19, 2026-12-15)

The player pays a standard 21% federal rate plus a net modeled state
component of 6%, or 27% before adjustments. Do not deduct state tax again.
This national simulation convention replaces P75.4's geographic rates and
Treasury relief. It makes no claim about individual jurisdictions. AI banks
retain filing-based rates.

Reconcile the county franchise after funding as before. Headquarters,
branch count and the location of deposits and loans have no tax weight.
The rate applies at opening, in the game and in all projections.

### Current tax and settlement

Use calendar YTD actuals as the estimate each month. Include pre-opening expense
in the initial July–December tax year once. Start with signed book pretax, add
civil penalties paid and the change in loan ACL, unfunded reserve and accumulated
post-foreclosure write-downs. Charge-offs net of recoveries and realized losses
therefore enter as taken. Apply §2 separately. On each return recompute usage
as the lesser of opening loss and 80% of positive YTD taxable income. End loss
equals opening loss less usage plus any YTD deficit. No carryback or expiry.
The modeled state schedule uses the same limit independently.

Round each return's liability after usage to cents, half away from zero. Expense
is the sum of changes from last month's YTD liabilities. Pay positive outstanding
estimates separately at the next quarter opening before funding, including December
in January. A later loss can reverse expense and restore used losses. Keep excess
payments as assets, offset only against that return for the same year. Freeze
remaining claims at December close, reset both YTD schedules and refund in April
without income. For example, $1.5M taxable in September gives $315,000 federal
and $90,000 state paid in October. If YTD then turns negative, debit receivable
$405,000 and credit tax expense. A new year's liability can coexist with that claim.
See 06 §3.1 for accounts. The closed ledger retains December flows after reset.

**9.30.21–22, 25 December 2026.** On the bank's return alone, tax credits then
reduce the year's federal tax after losses, by three quarters of it at most.
Estimates follow. State tax does not move. What a failure takes back is added.

## 2. Permanent differences (tax-exempt or non-deductible items)

**In play.** Remove municipal securities and municipal loan interest from the
federal base alone. Add back the disallowed portion of positive book interest
expense allocated by average opening and ending exempt principal over average
assets before the provision. Use 20% for designated bank-qualified bonds and
100% for the rest, including municipal loans. Cap at interest expense and use
zero for nonpositive assets. On $100,000 of exempt interest with $10,000 carry
the federal savings are $20,580 or $18,900 respectively before losses. The
reporting gross-up in 20 §2.1 uses the full interest. Include Treasury interest
in both bases. Sales including municipal realizations remain ordinary
on both returns. Add back civil penalties once to both and phase out federal FDIC
deductibility linearly on prior December assets (opening assets initially).
At $30B half the assessment is disallowed.

**Broader design.** Do not infer credits or exemptions for the remaining items
below without modeled instruments and eligibility. In particular, farmland and
rural products lack §139L qualification and refinancing provenance.

**9.30.1–4 and 23–28, 25 December 2026.** LIHTC and NMTC are modeled for
funds the bank itself holds (12 §4.7), with their rules in `tax/credits.json`.
The cost runs off in tax expense. A write-off is a noninterest expense and not
deductible. Losses passed through lower both bases. Renewable credits are not modeled.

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

**In play.** Measure each loss asset at its return's rate. Measure gross reserve timing differences at the combined rate.
Round each supported loss asset separately and the supported timing amounts
together, capped by the gross asset. Expense through income equals the increase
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
- **Evidence.** Start fully reserved. Review every quarter end, even after
  release. Require 36 complete operating months excluding period −1, positive
  cumulative book pretax and positive cumulative taxable income before loss
  use on the return being tested. Opening costs remain in the loss pools.
- **Outlook.** Require positive projected 12-month book pretax and taxable
  margin on that return. Reprice the closing positions under unchanged rates
  and existing deposit assumptions (09 §5). Add trailing RI 5 less RI 7 and
  provision. Exclude RI 6 and tax. Assume flat net reserves and no favorable
  penalty, carry or premium add-backs. Remove projected exempt coupons and
  loan interest federally using the same runoff and replacement terms.
  No recursive forecasts, future draws or reliance on a later recovery.
- **Capacity.** On each return allocate positive projected margin first to
  existing timing deductions, then at most 80% of the residual to remaining
  losses. This is a conservative support limit, separate from actual calendar
  use in §1. Never reuse YTD income or extrapolate beyond the outlook.
  For $100k of capacity and $40k of timing deductions, at most $48k of loss
  principal qualifies. Reserve the excess. Between reviews reduce supported
  principal by observed net reductions in its pool. New or restored amounts
  await review. Missing or deteriorating evidence restores the unsupported
  portion at review. Net operating DTA changes can produce either sign of tax
  expense. Deduct recognized loss assets from CET1 (10 §2).
- **Credits (9.30.29–32, 25 December 2026).** Unused credits are carried 20 years
  by the year earned and reserved until the margin left after timing and losses
  supports them. After a change of owners they use what the annual limit leaves
  after losses, at 21%.

- **Section 382 (modeled below)**: after an ownership change (> 50 percentage-point shift among 5% holders over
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

On a transition from fully reserved to supported, including partial recognition, show the net deferred
credit for that operating month (negative of signed deferred tax expense).
The gross allowance movement can differ because the asset also changes.
Include this noncash benefit once in tax and identify it separately in Plan
and decision comparisons (20 §3). Ordinary deferred movements remain in tax.

Current reports use 06 §3.1 and 20 §2.1. Future tax screen: effective tax rate walk (statutory 21% + state net of federal − tax-exempt income −
credits ± valuation allowance changes), DTA/DTL schedule, NOL schedule with expiry/usage
limits, valuation allowance status and test, §382 limitation if any, separate capacity by return.
The ticket-level tax walk and consolidated returns await later work.

## 7. Intercompany boundary (8.1.4, 16 December 2026)

Stage 2 applies this treatment from the effective exchange month.
The same beneficial owners continue. No modeled §382 ownership change,
step-up, pooled losses or new deduction for the parent. The bank expenses
its own legal and filing work under the existing bases (06 §4.2).

For H4 keep liability, deferred assets, allowance, overpayments and losses
on the originating return. Use §§1–4 unchanged. A parent acting solely
as paying agent receives cash from the bank and remits it externally in
one settlement. For a refund receive external cash first and forward it
to the bank. Clear the temporary agency liability in full on each leg pair.
Keep gross payments separate from refunds even in April. Use the bank's
normal payment routine once, in place of any other settlement of the
same estimate. Neither leg produces income or distribution capacity.

For example, after a $1,000 loss on each return, $500 federally taxable
and $1,000 state taxable allow $400 and $800 of usage. That leaves $600
and $200 of loss and $21 and $12 of current tax. With no support the
remaining $138 gross DTA stays fully reserved. No parent deduction,
additional asset or cash refund arises from the loss or equity pickup.
Bank dividends and downstream capital are outside both bases. Common
issue costs reduce paid-in capital directly. The fixture has no parent
taxable operations. Resolve any group offset, separate return limitation,
tax-sharing compensation and §382 before using them in live returns.
Never count a used loss in two entities or both in current and deferred tax.

**8.5.4, 16 December 2026.** Include a paid January incentive with
ordinary deductible bank wages. The December review creates no payable
and no separate tax deduction. A forfeited award has no tax effect.
Calculate bank taxable income from the actual book expense. Excluding
positive securities gains and the deferred release from the performance
measure leaves their existing book and tax treatment intact.

## 8. Live separate schedules (8.3.2, 16 December 2026)

Apply §7 gross agency settlement. Each entity bears exactly its own
liability. Retain both jurisdictions' monthly bases, YTD income, opening
loss, usage, closing loss, liability, signed unpaid amount, forecasts and
supported principal before December reset. Attribute payments by the
prior estimate and April refunds by the frozen December overpayment.
Keep signed expense separate from cash and the agent's clearing flows.
Ending receivables include unrefunded prior claims. Reconcile to the
ledger's current and deferred balances, including separate tax on OCI.

**9.31.15 and 17, 25 December 2026.** A title company's own mistakes are deducted as
they are booked. Its tax waits where it has no cash of its own, as an insurer's does
(9.29.63) and a community development corporation's (9.30.13), without interest.
A processor's waits likewise and never takes its clients' deposits (9.32.32). What its
conversions and platform steps cost is deducted as it is spent (9.32.6–7).

Deduct ordinary parent operating costs when incurred. Exclude subsidiary
income and OCI by calculating parent returns before pickup. Use the same
rates, YTD recomputation, limitations and evidence rules as the bank.
The parent has no taxable revenue in this stage, so it cannot support
recognition. Reserve its gross loss asset in full even if the bank is
profitable. The bank retains all municipal, carry and FDIC adjustments.
Consolidated tax expense and external balances add across the originating
returns. No intercompany loss payment, offset, ownership change or second
tax on internal dividends. Future taxable parent revenues need their own
outlook and cash settlement before activation.

**8.6.5–6, 16 December 2026.** The common declaration reduces retained
earnings and settlement clears the payable. Neither creates a deduction.
Collect upstream against the claim, outside taxable income. Paying old
bills from that cash does not change the prior deduction or release the
parent's valuation allowance. Reconcile losses to expenses independently
of cash, pending distributions and support.

**8.8.3, 17 December 2026.** Include monthly debt interest, unused
commitment charges, straight-line allocation of net debt costs or
premium and retirement expense in the legal issuer's pretax and
taxable results. At the parent admit placements with net funding up to
face, retaining its independent loss history and full valuation allowance.
Preferred issuance charges reduce equity. Preferred dividends and
retirement allocations receive no deduction. Keep taxable income and
realized gains or losses on named bank securities at the holder, with
the existing separate OCI tax treatment until sale or write-off.
No intercompany loss sharing or tax on the cash contribution.

### §4 modeled ownership changes (8.10.6, 17 December 2026)

At each external change compare ultimate common positions to their lows
since the later of the opening of the trailing 36 months or the last
change. Include holders reaching 5% at any point. Sales lower a subsequent
baseline. Sum positive increases only and test strictly over 50 percentage
points using exact fractions. Retirement can increase continuing stakes.
A one-for-one exchange preserves this clock.

Apply to the bank and any existing parent separately. Multiply pre-inflow
common indication by the configured long-term tax-exempt rate, capping
the bank value at its own common book. Prorate by remaining calendar
months including settlement. Preserve YTD use to date subject to normal
reversals. Restrict existing loss and surviving pre-change YTD deficit at
rollover. Each earlier loss tranche must fit every subsequent applicable
limit. Carry unused loss capacity forward on each return and leave later
unrestricted losses available within the ordinary 80% test.

Model built-in losses by net releases of existing loan, unfunded and
foreclosure reserves over five years. Charge the current allowance first,
deferring excess until room opens, without duplicating deductions across
changes. Carry these as timing differences. Bound forward support by
one year of limitation and unused loss capacity as well as quarterly
evidence. Keep separate national state and federal calculations. This
common-only proxy omits statutory attribution, public groups, detailed
asset marks, recognized gains and legal short-period returns.

**§4, 8.11 (17 December 2026).** Treat each new dispersed retail
subscription cohort as one separate public group for the rolling low
test, independent of record counts and affiliate status. Institutions
remain individual positions. Preserve the 5% screen, successive changes,
strict half test and separate 8.10 limits. A sponsor transfer changes
ownership without changing the issuer's book. No issuer deduction for
direct underwriting costs or seller consideration. Treat the separate
public-readiness legal and audit work as current operating services
regardless of outcome. No capital gains tax model for outside sellers.

**§4, 8.12.2 and 6, 17 December 2026.** Secondary volume represents
offsetting turnover within unchanged beneficial positions. A passive
mandate allocates existing institutional participation. Neither event
changes the public group, rolls an ownership low or creates a new
limitation. Keep the actual dated transfers and separate return tests
of 8.10 and 8.11. Price appreciation generates no issuer tax base.

**§4, 8.13.4–5, 17 December 2026.** Apply §382 to the resulting
beneficial register on each genuine transfer. A proportional forward
split carries basis, holding periods and aggregate votes without adding
ownership points. Leave the separate bank and parent loss histories
intact. Model IRC §4501 at 1% when calendar-year qualifying common
repurchases exceed $1M gross. Proxy fair market value with consideration,
net same-issuer common issues in that year, floor at zero and true up
the cumulative rounded charge in cash against paid-in surplus. No income
tax deduction. Approximate covered corporations with national and
premier issuers. Omit OTC, private retirement, preferred instruments,
affiliate attribution, dividend-equivalence analysis, special statutory
exceptions and individual shareholder returns. A game approximation
under the frozen framework, not a tax filing calculation.
