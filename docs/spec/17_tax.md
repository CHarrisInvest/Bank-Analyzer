# 17 — Taxes

Tax applies to everything: operations, securities, M&A, capital actions, and losses. The player
starts as a C corporation (no S-corp election by design decision).

## 1. Rates and structure

- Federal corporate income tax: 21%.
- State taxes: per-state rate table for banks (corporate income tax or bank franchise/share-based
  tax), applied by apportionment. Apportionment factor (simplified): average of the state's
  share of the organization's deposits and loans (receipts-like). States with no corporate
  income tax but a gross-receipts or franchise tax use an equivalent effective rate on
  apportioned income/receipts (config).
- Consolidated federal return for the HC group; state combined/separate filing simplified to
  apportionment of consolidated income.
- Monthly tax expense uses an estimated annual effective tax rate (current + deferred);
  quarterly estimated payments; annual true-up the following spring.

## 2. Permanent differences (tax-exempt or non-deductible items)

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
- **Section 382**: after an ownership change (> 50 percentage-point shift among 5% holders over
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

Tax screen: effective tax rate walk (statutory 21% + state net of federal − tax-exempt income −
credits ± valuation allowance changes), DTA/DTL schedule, NOL schedule with expiry/usage
limits, valuation allowance status and test, §382 limitation if any, state apportionment table.
Every transaction ticket shows its tax effect.
