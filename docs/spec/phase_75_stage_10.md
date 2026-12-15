# Phase 7.5 acceptance and handoff

**14 December 2026 · Stage 10 · de-novo**

**15 December addendum.** See the [financial closeout](phase_75_financial_closeout.md)
for the superseding player tax rules, strategy evidence, replay pins and verification.
P75.10.22 carries both reference checks through Phase 8 acceptance at the latest,
before launch. The 30 × 20 panel below remains historical industry evidence.
H4 includes intercompany tax and remains a prerequisite.

**Original verdict.** All local software gates passed. Keep Phase 7.5 open for
the Windows Edge reference comparison and accelerated laptop checks.
The [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49349444413/job/151868852675)
passed for `3460dc1e`. The economic diagnostics below need follow-up before relying
on long-run outliers for valuation. Stop here under CLAUDE.md §8.10.

This is the final stage of the [authorized plan](24_design_decisions_and_realism_notes.md#2026-12-13--phase-75-plan--stabilization-and-financial-integrity).
The [assessment](27_development_assessment.md) and [independent validation](28_assessment_validation.md)
describe the earlier build. Keep their reproductions and measurements as historical evidence.
Current checks use the shipped June 2026 release. No changes to processing, shipped assets, gameplay,
economic parameters, registration order, named random streams, golden states or save format.

## Reproduction

- Started from clean `de-novo`, equal to `origin/de-novo` at
  `1dc4ed7d8554d6908f14514f3b535df2a0d8a90c`. Verified the
  [push run](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49331177199)
  and [consolidated check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49331177199/job/151802716606)
  before work. The Stage 10 revision is the commit introducing this file.
  Resolve it with `git log -1 --diff-filter=A --format=%H -- docs/spec/phase_75_stage_10.md`
  from the repository root. The pre-commit summary identifies the parent.
- Linux x86-64, AMD EPYC 9V74, four available CPUs, 16 GiB, Node 24.22.3,
  pnpm 12.26.0, frozen lockfile, Chromium 156.0.8078.79. Data
  `2026-06-30-ba8e91da0b`. Commands below run from `denovo/`.
  Use the committed data only. No raw download, rebuild or release.
- Preserve the commands' exits. Keep reports and images in temporary storage.
  See [the workspace instructions](../../denovo/README.md) for browser setup,
  partition checks and the interpretation of each calibration layer.

```sh
pnpm install --frozen-lockfile
pnpm --filter @denovo/sim exec tsx bin/deposit-volume.ts > /tmp/deposit-volume.jsonl
pnpm --filter @denovo/sim exec tsx bin/credit-pairs.ts > /tmp/credit-pairs.jsonl
pnpm --filter @denovo/sim exec tsx bin/profitability.ts > /tmp/profitability.jsonl
pnpm sim:calibrate --layer operations --markets --strategies > /tmp/strategies.log
pnpm sim:calibrate --layer failures --markets --seeds 30 --years 20 --earnings --detail > /tmp/stability.log
sed -n 's/^H5 //p' /tmp/stability.log | sha256sum
pnpm verify --acceptance
```

Use the six existing strategy cases and the authorized stability panel. The instrumented
panels are outside timed measurement. Run each W13 comparison and the strict chain
alone. The portable release replay remains `pnpm verify --release` on release or
manual dispatch. Strict acceptance exercises those pins and layers locally as well.

## What the phase resolved

The following references are relative to `denovo/`. The stage log and corresponding
P75 decisions give the original failing cases and alternatives. These are the checks
repeated at handoff.

### C1 · Save integrity and recovery (Stages 1 and 8)

The original defect was a **false Saved indication**. Queue drainage could leave
a newer accepted revision unprotected. Save completion now belongs to the game
and committed revision. Submitting, advancing, writing, replacing and exporting
have separate observable outcomes.

- In the production browser app with fixture markets, close July and export the
  August Policy file. Apply Manual 4.50% on money market accounts. Import the
  older file. Its new identity still says Policy. The applied original reopens
  at Manual 4.50%, alongside its earlier Policy autosave. The same applied
  setting survives reload with an unapplied 5.00% draft and founding another bank.
- Ordinary load was a positive control in 28. Added its own browser regression.
  Load July, wait for Home, verify Policy, then reopen the newer of the two
  original August slots and require Manual 4.50%. Checking the date alone
  raced navigation in the first test run. Waiting for Home corrected the test.
- A quota error blocks replacement and prevents Saved. Export still works,
  retry checkpoints the revision, and cancellation leaves the current game
  open. Destructive replacement requires explicit discard. Late success and
  failure, rapid successive closes, coalescing, named slots, atomic payload
  and index rollback, upgrade, refusal, export and stopped workers are covered
  by `apps/web/e2e/{recovery,save-list,game}.spec.ts` and the recovery and
  worker tests in `apps/web/test`. See M1–M3 below.

### C2 · Closure and survival (Stages 2, 8 and 9)

A full-length series can end in failure. Read the failure record, keep that
month's statement and reason, and stop there. Compare through the earlier close
inclusive. Suppress missing periods. Results after a superseding request or
revision cannot replace the current answer.

- `packages/sim/test/{economy-game,game,forecast-closure}.test.ts` repeats
  ECON-1 after 30 closes with the equity plus $5M loss. The first projected
  close is a capital failure at index 30. Both one- and two-month fans report
  100% closed. For OAK-7 hands-on in a $50M county with COSTLY, allow fed
  funds and security sales only. A class 1, 120-month HTM order for $27M
  fails for liquidity in month 11 and $26.9M in month 12. Both unmodified
  baselines survive. Both previews flag the changed outcome.
- Test both closing, advancing, postponing, introducing or avoiding failure,
  an already closed bank, 24/36/60-month boundaries, completed and partial
  observations, rate shocks, founding and branch comparisons. The $27M
  13-month fan retains 50 open draws through month 7, then 49, 49, 48, 14,
  0 and 0. Percentiles use that month's open sample. Empty bands are null.
  Closures use all 50 draws. The selected scenario does not set the fan.
- Host and browser tests exercise guidance, stale answers, retry, scenario
  changes, closure statements and empty bands. Stage 10 saves six months
  into the $26.9M case. Only the restored game runs an adverse forecast
  and a private fan. The complete hash stays unchanged. Subsequent actual
  monthly results and hashes agree with uninterrupted play through liquidity
  failure, including another terminal reload.

### H1, M5 and M6 · Statements, periods and explanations (Stages 3, 8 and 9)

The OAK-7 gap in 28 arose even with zero recoveries. Annualizing just the
latest month and rounding a mean of ratios can both distort a growing bank.
Gross labeled net was an independent error. Retain signed net recoveries.
For management reporting sum flows over observed closes, annualize applicable
flows by 12/n and use mean closing stocks. Gross up eligible municipal interest
once at the federal rate for tax-equivalent (TE) margin. Efficiency uses RI 7
over TE interest income net of interest expense plus RI 5 and excludes RI 6.
Book statements retain actual interest. Peer comparisons identify book income,
ending loan balances and different recognition timing. Missing positive bases
produce unavailable ratios and do not enter quartiles.

`reporting`, `earnings`, `credit-game`, ledger, capital, securities, hedges
and host tests cover 1/6/12/13 closes, growth, quarters and zero bases.
The six signed effects on book net income reconcile through the common
cutoff, including service fees, sales at a gain or loss, deferred tax credits,
offsets and an opposing largest effect. The captured proposal ties at displayed
precision in both themes. Interest +$703.54, provision −$947.89, RI 5 +$0.02,
RI 6 $0, RI 7 −$430.09 and tax $0 sum to **−$674.42**. Memo items stay
inside their parent lines. Stage 10 adds a capture with all six effects together.

M5 targeted competing definitions and shared selectors. Only three of the
five cited files exceeded 1,000 lines in the review. No arbitrary file-size
rewrite or change in tick order was warranted.

### H3 · Tax and accounting boundaries (Stage 4)

P75.4.1–8 resolved the inconsistent 19.5% assumption and home-only caller.
At 21% federal, California's 75% deposit and 50% gross held-loan shares against
Wyoming add 3.75 points, giving $247,500 on $1M before other adjustments.
Tests exercise an empty factor, unassigned balances, HQ fallback, entry and
runoff, separate state and federal bases, explicit municipal exemptions and
carry, loss limits, calendar true-ups, installments, refunds, deferred assets,
AFS and hedge OCI, realization and CET1 deductions. The quarter-end allowance
test uses 36 complete months with positive cumulative pretax and positive
projected 12-month pretax. Separate recognition, cash and capital effects
and test restoration. It remains a bank-wide estimate (17 §§1–4).

Stage 10 also restores RUNS-1 just before a forced December run and after the
December tax reset. Deposits flee, the bank survives, January ends the run
and a new tax year accumulates. Alerts, turn results and hashes match both
uninterrupted closes. Together with the terminal case, funding, supervision,
resolution, capital and automation regressions this exercises recoverable and
terminal paths, collateral constraints, accounting transitions and RNG continuity.

### H2 · Pricing and volume (Stage 5)

The old player checking betas of 0.53 up and 0.43 down versus filings of
0.11 and 0.02 motivated investigation. A follower's local quote, a portfolio
rate and new volume measure different things. Stage 5 kept the beta rules,
limited incremental premium pull, required an open counter, excluded unavailable
offers before capacity, reconciled renewal and early exits and kept contraction
out of locked money. County and ledger conservation remain mandatory.

Replayed all 58 H2 rows on H2-A/B, including fixed contests, 36 paired paths
and one-at-a-time controls (22 §3.2). Both seeds produced these fixed new
household CD balances in $thousands. The second panel shows mean total
deposits at month 24 in $M with growth, mix and competitors reacting.

| Footprint | Fixed 0 / +25 / +50 / +100 bp | Month 24 at the same offsets | Month 36 advantage of +100 after reset, $M |
|---|---|---|---:|
| Rural | 326 / 595 / 1,005 / 1,569 | 16.90 / 20.42 / 24.89 / 38.26 | 15.41 |
| Suburban | 810 / 1,488 / 2,173 / 3,033 | 41.75 / 59.16 / 79.12 / 79.65 | 25.45 |
| Dense | 378 / 715 / 1,076 / 1,563 | 35.28 / 42.45 / 51.17 / 72.33 | 31.62 |

All six fixed sequences rose strictly from −50 through +225. Every paired
path survived. In the suburban market +100 versus zero raised share from
1.03% to 1.96% and cost from 1.67% to 3.15%. Gross acquisition was $88.51M
versus $48.62M and runoff $9.94M versus $7.25M. The $37.89M extra deposits
accompanied $34.76M more securities and $2.07M more loans. Leverage fell
from 39.15% to 23.97% and losses grew from $2.59M to $3.33M. At +225,
$80.55M of deposits cost 4.22% and losses reached $4.41M. At +100 all
$36.28M due renewed during the offer. At reset only $19.35M of $38.02M
renewed, rate money fell from $37.05M to $19.55M and $33.41M of new inflow
helped sustain the balance. Stock differences cannot identify individual
customer retention. The experiment supports the capacity and cost trade-off.
Estimating real local elasticity still needs observations.

### H5 · Profitability, strategy and credit (Stages 6 and 7)

Rechecked both sides of the earnings bridge, including mix at old rates,
then repricing, and kept gains, reserve movements and recognition switches
identifiable. Stage 6 fixed spread drift on a rate cut through zero and
reversal. Stage 7 corrected surviving exposure weights, missed payments
after troubled entry, residual aging and allowance on runoff, and a one-month
B-note recovery error. Keep the regulatory and macro paths endogenous.

All 60 annual strategy records tie. Same DE-NOVO, Balanced, San Benito,
$30M capital less $1.5M opening costs. Values in $M except months and percentages.
Year five uses months 49–60. NI and deposit cost are ten-year totals.
The last four columns are month 120 except NIM, which covers year ten.

| Path | First positive quarter ends | NI 34–36 | Y5 ROA | NI | Deposit interest | Y10 book NIM | Assets | Loans | Leverage |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Consumer | 21 | 0.086 | 1.201% | 10.808 | 11.643 | 3.405% | 386.96 | 210.28 | 10.075% |
| Conservative | 21 | 0.041 | 1.171% | 10.832 | 9.418 | 3.224% | 340.59 | 173.82 | 11.422% |
| Growth | 21 | 0.086 | 0.704% | 16.506 | 22.042 | 3.205% | 846.30 | 423.99 | 5.228% |
| Commercial | 27 | −0.164 | 1.556% | 3.619 | 11.459 | 3.212% | 306.89 | 189.68 | 10.393% |
| Above | 21 | 0.079 | 0.868% | 8.961 | 33.044 | 2.398% | 853.77 | 342.41 | 4.165% |
| Manual | 21 | 0.102 | 0.475% | −8.550 | 44.077 | 1.759% | 595.57 | 221.23 | 3.350% |

All six remain open. Consumer and Conservative run above the 0.6–1.1%
year-five reference. Only the default quarter through month 36 is held
for profit. Commercial's $1.047M month-60 release lifts year-five ROA
from 0.660%. Growth adds offices and earns more with thin capital. Above
and Manual spend 5 and 25 months under a growth hold respectively.
Manual ends with $330.88M in securities, incurs $3.538M of tax expense on
restoration at month 93 and reaches 107.77% book efficiency in year ten.
Rapid funding acquisition can destroy value.

The invented H5-A/B panel returned 560 full years on 98 paths, with all
income and reserve identities intact. Across the seven stochastic strategies
Consumer led A ($2.623M) while Manual led B ($14.349M after losing $16.356M
on A). The controlled five-year paths isolate shocks. The severe A Consumer
provision falls to $103,063 in year five because $373,618 of net charge-offs
coincide with $270,555 of reserve release after large early builds. A low
provision alone does not show low loss.

Matched credit replay covers 86,400 monthly rows for 25 books, two principal
scales and 1,200 complete 72-month sequences. Gross less recovery ties. Scaling
from $1M to $1B changes normalized cumulative net losses by less than $0.01.
On H5-A severe, level 3 personal loans per $1M show $306,083 of entries,
$233,268 cured, $72,815 gross losses and $10,921 recovered, leaving $61,894
versus AI $63,948. On H5-B mild, levels 1/3/5 give $87,331/$47,012/$20,952
versus $81,162/$48,120/$24,520. Office CRE at level 3 differs more
($29,930 versus $18,023). Compare migration, cure, collateral and recovery
timing under the same exposure. In the Consumer path, years 4–10, early
arrears run at 2.184% of mean loans versus 0.35–0.43% historical community
medians. Late or nonaccruing loans run at 0.557%. These populations differ
in date, mix and weighting (22 §5.2, 4.11.2). Keep this discrepancy,
low-base amplification and unresolved segment fits for empirical work.
No new loss floor or assumption about dominant strategies.

### Default Consumer reconciliation

- Months 34–36 earned $93,428.11 pretax and **$86,073.42 net**, before the
  $912,450.62 net tax benefit in month 45. Year five earned 1.201% on
  average assets.
- Year-seven provision **$4,066,119.70** includes $920,638.10 net losses
  and $3,145,481.60 of reserve build. Fixed 30-year mortgages alone account
  for $2,220,289.70 of provision.
- Through month 120, $8,857,705.78 gross less $375,457.34 recovered leaves
  $8,482,248.44 net. Add $5,134,508.06 closing funded allowance and
  $373,900.86 unfunded reserve from zero to get **$13,990,657.36 provision**.
  $12,209,160.12 pretax less $1,401,622.22 tax gives **$10,807,537.90 net**.
- Ending assets **$386,959,298.99**, cash $30,973,159.49, securities
  $145,478,205.03, loans **$210,276,694.57**, deposits $347,234,961.80
  and CET1 **$38,779,950.38**. These are distinct ledger, liquidity and
  regulatory measures. The three asset categories alone omit other assets
  and the contra allowance.

## Full forward stability exercise

**Scope.** Run the failures command above on both revisions. Each starts 4,249 banks
with county clearing and the game's own macro draws, July 2026 through June 2046.
The sentinel chair bank lends nothing and competes in no local market.
FAILURES-1 through FAILURES-30 in order, 240 months per seed. Validate all
7,200 monthly closes per panel, including resolution and buyer books.
Annual earnings retain the failed bank through its last operating month.
Use one equally weighted observation per seed-year for distribution means.
Take ratios of aggregate flows to mean stocks within each observation.
Keep the end-of-year stock of open banks separate.

**One acceptance correction.** The old report included the first expansion
year as a recession year when the expansion began in July. This could pull
a third aftermath year into a worst-year test. The regression first failed
on the old calculation (year index 4 instead of 3), then passed with the
July boundary fixed. A later exit still includes that year. The quiet
classification already used the last actual recession year. No economic
inputs, held thresholds or failure events were changed.

**Result.** Both runs exited 0. The Stage 9 control took 2,443.945 s and
the candidate 2,458.008 s wall time, including reporting. These concurrent
replays are correctness evidence only. Checked the sequence of 600 unique
annual periods, 12 closes each, open-bank roll-forward, financial identities,
margin bridge and all shared H5 fields against the control. Annual printed
rows and the 1,558 individual resolution details were identical. Three windows
changed, with no change in any worst count. Seed 18 ended its mild demand
recession in year 8 instead of 9, seed 19 severe inflation in 6 instead of
7 and seed 22 mild demand in 10 instead of 11. SHA-256 of the unmodified
JSON payloads in order, stripping `H5 ` and keeping one LF per line,
is `5e2e4b1bf9db158d94671ea4e3c30407610c1c405ba556441d55a630ac473174`
for Stage 10. The control, before adding fields, gives
`e61c785c6e65f1d9ba0afd9eb692eda9cd8d59eba82ef7bb0b9f940eb20f296b`.

For an independent check, direct the same failures command at
`1dc4ed7d` to `/tmp/control.log`. Keep the Stage 10 output in
`/tmp/stability.log`. The following prints `1558 199 7` for total
failures, high ROA years and high NIM years.

```sh
python3 - /tmp/control.log /tmp/stability.log <<'PY'
from pathlib import Path
import json, sys
old, new = (Path(name).read_text().splitlines() for name in sys.argv[1:])
for prefix, count in [('FAILURES-', 600), ('  month ', 1558)]:
    lines = [s for s in new if s.startswith(prefix)]
    assert len(lines) == count and lines == [s for s in old if s.startswith(prefix)]
a, b = ([json.loads(s[3:]) for s in log if s.startswith('H5 ')] for log in (old, new))
assert len(a) == len(b) == 600
for i, r in enumerate(b):
    assert all(r[k] == v for k, v in a[i].items())
    assert r['seed'] == f'FAILURES-{i//20+1}' and r['year'] == i%20+1
    assert r['openBanks'] == (b[i-1]['openBanks'] if i%20 else 4249) - r['failures']
    p = r['period']
    assert p['months'] == len(r['policy']) == len(r['outlooks']) == 12
    assert abs(p['pretax'] - p['tax'] - p['net']) < .01
    assert abs(p['provision'] - p['nco'] - p['reserveChange']) < .01
    assert abs(p['roa'] - p['net']/p['assets']) < 1e-12
    assert abs(p['margin'] - p['interest']/p['earning']) < 1e-12
    base = b[i-i%20]['period']['margin']
    assert abs(sum(r['fromFirst']['margin'].values()) - (p['margin'] - base)) < 1e-12
print(sum(r['failures'] for r in b), sum(r['period']['roa'] > .015 for r in b),
      sum(r['period']['margin'] > .042 for r in b))
PY
```

**Held.** The 336 quiet years averaged 1.354 failures against a ceiling
of six. For 58 mild and 15 moderate windows, worst years had medians
of two and three and maxima of five and 23, all within 0–50. The
four $100M–10B median efficiency comparisons passed in every year on
the prescribed cross-seed means. The under-$100M group, outside this
gate, exceeded its filed 73.0% by more than five points in years 17–20
(79.4%, 79.7%, 80.4%, 81.2%). No other full-panel size flags.

**Distribution.** Classify each year by its worst active severity, then
by two years of aftermath, otherwise quiet. The five rows after the total
partition the observations. Decades are a separate cut. The
reported net loss rate uses closing loans. Values separated by slashes
are minimum, arithmetic mean and maximum.

| Year type | Years | Failures | Mean | Median | Max | NIM % | ROA % | Peak net losses % | ROA >1.5% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 600 | 1558 | 2.597 | 1.0 | 267 | 2.629 / 3.554 / 4.470 | −0.421 / 1.402 / 2.027 | 4.459 | 199 |
| quiet | 336 | 455 | 1.354 | 1.0 | 12 | 2.629 / 3.587 / 4.470 | 1.172 / 1.475 / 1.888 | 0.914 | 133 |
| after | 119 | 863 | 7.252 | 1 | 267 | 2.645 / 3.514 / 4.260 | 0.092 / 1.431 / 2.027 | 4.459 | 47 |
| mild | 107 | 141 | 1.318 | 1 | 5 | 3.022 / 3.551 / 4.150 | 0.931 / 1.310 / 1.876 | 1.633 | 14 |
| moderate | 28 | 61 | 2.179 | 2.0 | 7 | 2.881 / 3.369 / 3.859 | 0.030 / 1.029 / 1.586 | 1.984 | 4 |
| severe | 10 | 38 | 3.8 | 1.0 | 14 | 3.004 / 3.449 / 3.901 | −0.421 / 0.655 / 1.642 | 2.534 | 1 |
| 1–10 | 300 | 698 | 2.327 | 1.0 | 60 | 2.645 / 3.481 / 4.130 | −0.421 / 1.350 / 1.776 | 3.422 | 57 |
| 11–20 | 300 | 860 | 2.867 | 1.0 | 267 | 2.629 / 3.626 / 4.470 | −0.037 / 1.455 / 2.027 | 4.459 | 142 |

Of 600 years, 191 had no failure, 204 had one, 98 two, 39 three, 16
four and 36 five. The rest had 6 (four years), 7 (two) or 8, 12, 14, 23,
32, 60, 86, 105, 152 and 267 (one each). Total closures by operating
year across the 30 seeds were 151, 51, 35, 60, 41, 56, 113, 111, 50,
30, 114, 175, 288, 35, 11, 16, 29, 28, 34 and 130. The five severe
windows' worst counts were 105 (housing, seed 13), 267 (housing, 16),
60 (inflation, 19), 86 (CRE, 24) and 3 (pandemic, 30). Windows at
year 20 can be truncated. No extreme severity was drawn. These five
episodes cannot estimate a population tail probability.

**Resolutions.** 849 capital and 709 liquidity failures, $2,363.5B of
assets. 1,517 whole-bank transactions, 31 insured-deposit transfers and
10 payoffs. 189 had loss sharing, 42 closed before marketing, none
used the systemic exception. Total fund cost across independent economies
was $28.3B versus $223.6B on a payoff basis. No monthly invariant failed.
The average net loss of institutions was only about 0.06% of starting
count per year. Failures alone cannot meet the 3–4% consolidation reference.
Voluntary mergers and new charters are outside this single-bank panel.
Do not use the result to certify a complete industry lifecycle.

**Miss inventory.** Use the seed suffix below. All seven NIM flags exceed
4.2%. None fall below 2.5%. No ROA falls below −0.5%. The 1.5% return
reference is exceeded in 199 years, 57 in the first decade and 142 in
the second, including nine years running on seed 30. The first three seeds
alone reproduce 78 closures and 17 high returns in 60 years. The clustering
and persistence argue against dismissing high returns as sampling noise.

| Seed | Closures | Max in one year | Year 20 open | ROA above 1.5%, years | NIM outside range, years |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 21 | 5 | 4228 | 3, 6, 9–11, 14, 16–20 | — |
| 2 | 29 | 5 | 4220 | — | — |
| 3 | 28 | 5 | 4221 | 5, 14, 17–20 | — |
| 4 | 23 | 5 | 4226 | 8–9, 14–17, 19–20 | — |
| 5 | 24 | 5 | 4225 | 2, 4, 8, 10–11, 13–14 | — |
| 6 | 27 | 5 | 4222 | 5–6, 9–10, 13–14, 16, 18 | — |
| 7 | 53 | 23 | 4196 | 13–20 | — |
| 8 | 31 | 5 | 4218 | 9–12, 14–16, 19 | — |
| 9 | 30 | 5 | 4219 | 10–11, 14–16, 18 | — |
| 10 | 26 | 5 | 4223 | 5, 11, 16–20 | — |
| 11 | 28 | 5 | 4221 | 7–8, 11, 15–16, 18–19 | — |
| 12 | 23 | 5 | 4226 | 2, 7, 10–13, 15–20 | 16–18 |
| 13 | 142 | 105 | 4107 | 3, 14–16, 18 | — |
| 14 | 24 | 5 | 4225 | 4–5, 7, 9, 11, 13–16 | — |
| 15 | 28 | 5 | 4221 | 4–5, 15–16 | — |
| 16 | 460 | 267 | 3789 | 14, 19 | — |
| 17 | 21 | 5 | 4228 | 2, 8–10, 12–14, 17–18, 20 | — |
| 18 | 27 | 5 | 4222 | 6–7, 9–10, 12–17, 19–20 | — |
| 19 | 111 | 60 | 4138 | 8–10, 12–16, 18–20 | — |
| 20 | 22 | 5 | 4227 | 5, 9, 11–12, 14, 17–18, 20 | — |
| 21 | 40 | 7 | 4209 | 4, 7, 14, 16–20 | — |
| 22 | 25 | 5 | 4224 | 8, 17 | — |
| 23 | 27 | 5 | 4222 | 10, 13 | — |
| 24 | 126 | 86 | 4123 | — | — |
| 25 | 34 | 6 | 4215 | 15–20 | 18–20 |
| 26 | 27 | 5 | 4222 | 5, 20 | — |
| 27 | 25 | 5 | 4224 | 3, 6, 17, 20 | — |
| 28 | 25 | 5 | 4224 | 4, 11, 13–19 | — |
| 29 | 28 | 5 | 4221 | 9, 14, 16–17, 20 | — |
| 30 | 23 | 5 | 4226 | 5, 8–16, 19–20 | 15 |

**Growth and funding.** HHI is the cross-seed mean of annual median county
deposit concentration (0–10,000). Aggregate leverage uses Tier 1 and leverage
assets. Problems are counts at year-end.

| Year | Closures across 30 seeds | Mean ROA % | Mean NIM % | Mean leverage % | Mean problems | Mean HHI |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 151 | 1.334 | 3.312 | 9.26 | 50.2 | 1764.7 |
| 5 | 41 | 1.365 | 3.503 | 9.59 | 26.9 | 1750.4 |
| 10 | 30 | 1.379 | 3.536 | 9.75 | 20.2 | 1750.5 |
| 15 | 11 | 1.511 | 3.649 | 10.17 | 22.2 | 1755.8 |
| 20 | 130 | 1.439 | 3.641 | 10.7 | 22.6 | 1769.0 |

From year 1 to 20 mean assets rose $26.72T to $60.02T (about 4.35%
nominal annual growth between these observations), loans $14.21T to
$31.48T, securities $5.69T to $18.60T, deposits $21.24T to $51.15T,
equity $2.70T to $6.46T and borrowings fell $1.60T to $1.22T. Mean
cash/assets moved 10.27% to 10.35%, loans/deposits 66.93% to 61.69%.
The mean 10th percentile leverage ratio rose from 9.11% to 9.39%,
though it ended at 6.43% on the weakest path. HHI moved by at most
12.83 points in one year. There was no sustained aggregate capital
collapse or explosive widening of central rate dispersion.

Checking's mean 10th-to-90th percentile paid-rate spread went from
238 to 217 bp. Small and large time deposits went from 127/125 to
146/143 bp. No line's annual spread exceeded 329 bp. The maximum
individual paid rate was 12.477% on checking (seed 20, year 2).
In 148 years the highest checking rate exceeded 12%, and in 52 each
the small and large time maxima did too. The 12% limit applies to the
base offer. The funding need premium adds up to 50 bp before pass-through
(`industry/books.json`, `markets/dynamics.json`, `industry/month.ts`).
All positive-book rates were within 0–12.5%. A high tail is still
observable even with bounded pricing.

**Opening cohorts.** Aggregate each opening size's income within each
year and then average the ratios. These weighted results can diverge
from the bank median used for the efficiency gate. ROA shows minimum,
mean and maximum. All-bank book efficiency averaged 55.04% and ranged
from 50.19% to 59.45%.

| Opening size | Mean NIM % | ROA % | Mean efficiency % | Y20 mean ROA % |
| --- | ---: | ---: | ---: | ---: |
| Under $100 million | 3.915 | −0.738 / 1.308 / 2.279 | 70.95 | 1.791 |
| $100 million to $300 million | 4.078 | −1.102 / 1.424 / 2.117 | 63.79 | 1.462 |
| $300 million to $1 billion | 4.054 | −1.205 / 1.457 / 2.188 | 61.38 | 1.452 |
| $1 billion to $3 billion | 4.008 | −0.984 / 1.927 / 3.530 | 55.31 | 2.821 |
| $3 billion to $10 billion | 3.886 | −1.257 / 1.432 / 2.243 | 57.17 | 1.38 |
| $10 billion to $50 billion | 3.851 | −1.208 / 1.367 / 2.345 | 54.36 | 1.275 |
| $50 billion to $250 billion | 4.122 | −0.831 / 1.432 / 2.228 | 59.38 | 1.357 |
| $250 billion and over | 3.277 | −0.055 / 1.357 / 1.858 | 53.15 | 1.378 |

**Returns.** Each row below averages the annual amount divided by that
year's average assets. Read losses and reserve movement as components of
provision. Subtract expense, provision and tax once.

| Year group, bp of assets | NII | Fees | Expense | Net losses | Reserve movement | Provision | Tax | ROA |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Above 1.5% | 362.83 | 144.25 | 275.39 | 30.05 | −2.03 | 28.02 | 43.56 | 160.1 |
| Other | 328.25 | 142.07 | 260.55 | 35.9 | 7.91 | 43.81 | 35.59 | 130.38 |

High years earned 34.58 bp more NII and incurred 15.79 bp less provision
despite 14.84 bp greater operating expense. The projected loss multiplier
also bears watching. Of 7,200 monthly maxima, 287 exceeded 30 before
the existing cap. Mortgage warehouse accounted for 125, municipal 69,
mortgage 39, other loans 24, multifamily 22, farmland five, construction
two and fund finance one. The top raw multiple was 370.93 on other loans
(seed 9, year 17, ninth month), from a 0.00433% annual base. This is a
ratio to a very small starting expectation. Preserve the 6.13.6 limit and
the ceiling on funded ACL. Check rare-book sensitivities with empirical
evidence. No nonfinite headline statistic or unexplained earnings residual
was found. The annual difference between stored and unrounded NI reached
$3,374.67 on industry totals. The harness independently checks each
Float32 entry and ties the stored series to the industry report.

### Two different earnings peaks

On FAILURES-25, after a mild downturn, year 15 returned **2.027%** on
assets. NII contributed 384.60 bp, fees 143.93, costs −269.00 and tax
−54.80. Just 2.06 bp of provision remained after 30.20 bp net losses and
28.14 bp of reserve release. Year 14 had built 30.58 bp. Funding cost
over earning assets was still only 0.87% in year 15.

The maximum **4.470% margin** came five years later on that seed. Against
year one, itself a moderate recession year, 13.3 bp of the 137.0 bp
increase came from mix and 123.7 from rates. Loan and securities repricing
added 75.3 and 55.4 bp. Cash and other yields added 16.6, offset by
23.6 of term, liquid and borrowed funding costs. Securities rose from
23.36% to 32.04% of earning assets and borrowing fell from 6.07% to
1.90%. Margin can stay high across several closes. The annual ROA peak
also depends on the loss-recognition cycle.

### Stress and capital cross-check

**Housing tail.** FAILURES-16 drew a severe housing shock in years 10–11.
The stress observer above the normal accruals produced an exact second
copy of its 20 H5 records. The annual reported net loss rate peaked at
4.459% in year 12. On mean book balances, mortgage and card losses reached
8.60% and 12.06%, contributing 37.37% and 21.52% of net losses. Leverage
fell to 7.40%. In years 12 and 13 respectively 152 and 267 banks failed.
The latter is **6.56% of 4,073**. There were 604 problem banks at that
year end, down to 26 by year 17. Another 12 failures in year 14 count as
quiet under the fixed two-year rule. The tail can last longer than the
classification window.

Over all 20 years on this seed, 270 liquidity and 190 capital failures led
to 449 whole-bank sales, one insured-deposit transfer and ten payoffs.
The largest single cost was $3.781B on a $53.542B liquidity failure with
no bids. The fund paid $20.47B against a payoff comparison of $101.78B
and remained positive at annual observation points. The result exposes
considerable stress even though aggregate capital recovered. Keep the
6.13.7 distinction between stochastic severity and the forced stress gate.

**Pandemic tail.** The other extreme, FAILURES-30, closed at most three
in a year of its severe window. The configured pandemic has a shorter
duration, faster recovery and only 0.2 times the housing price shock
(`macro/model.json`). The system entered with 11.10% leverage. At year
18 it still had 10.91%. Mortgage losses reached 0.421% in year 18,
while cards reached 9.416% and C&I 2.142% on the same book basis.
The reported industry rate was 1.96%. Reserves built in year 17 and
released 43.12 bp of assets in year 18. Profit stayed positive. This
single-seed replay **failed two efficiency comparisons** in year 18,
72.4% versus 64.7% filed at $100M–300M and 68.0% versus 62.0% at
$300M–1B. As with seed 7, test the prescribed cross-seed means separately.

**Moderate crisis.**
FAILURES-7 has a moderate financial crisis in years 7–8. Year 8 provision
was 156.5 bp of assets, 68.1 bp net losses plus 88.4 bp reserve build.
ROA fell to 0.114%. In year 9, 23 banks closed and net losses rose to
77.7 bp. A 65.4 bp reserve release left only 12.3 bp of provision and
ROA returned to 1.249%. Defaults and recognition did not peak together.
Over this seed 53 banks failed, 51 whole-bank sales and two insured-deposit
transfers. The largest had $37.03B of assets. Total fund cost was $51.76M.

Rising rates then exposed duration. From years 10 to 12 the sum of security
marks at banks averaging over $500B in assets went from +$684B to −$3.12T
(16 then 17 banks). Only applicable after-tax AFS changes enter Tier 1.
System leverage reached 7.00% in year 12. Problem banks reached 311 in
year 13, falling to five at year 20. At shipped index 481 the critical
tangible equity ratio was 1.712%, 1.787% and 2.041% at closes 143–145.
The counter moved 1, 2, 0. Tier 1 stayed positive. No third consecutive
critical month triggered failure (10 §10). The earlier Phase 6 large payoff
on this path did not recur. This does not resolve the bridge-bank gap.

Two focused replays of this same seed each matched its 20 full-panel
H5 lines exactly. Both returned **failure on the single-seed efficiency
check**. The four held sizes fell more than five points below filed medians
in years 13–15, and $1B–3B also in year 16, 13 cells. Preserve this
diagnostic alongside the prescribed mean across seeds. High spreads can
lower the ratio even with significant supervisory distress.

For the auxiliary checks, copy `calibrate.ts` and `failures.ts` to a
temporary sibling of `bin/` inside the sim package. Keep the local import
of failures, route other bin imports to their originals, and use the
selected literal seed (FAILURES-4, 7, 16 or 30) in place of the loop's
generated seed name. From `denovo/` run
`pnpm exec tsx packages/sim/<temporary>/calibrate.ts --layer failures --markets --seeds 1 --years 20 --earnings --detail`.
Compare all 20 H5 lines with the same seed of the full run before using
any extra fields. No probe changes ship in the monthly simulation.

To repeat the drill-down, observe `industry.failures`, the fund and
`securitiesGain` after each year in the same failures harness. Read
`capital.measure` and `criticalMonths` monthly. For product loss rates
sum monthly `bookChargeOffs` over mean closing balances per `book.line`
as in the stress harness. For geography group the accrual observer's
net charge-offs and mean loans by bank headquarters county and state
in the four US Census regions. Exclude territories. This proxies lender
location, with no inference about exact borrower geography.

- Over these 20 annual observations, 21 of 25 products peaked in years
  8–9. Cards peaked at 7.91% and auto at 1.61% in year 8, office CRE
  at 5.08% and mortgages at 0.83% in year 9. Pearson correlations were
  0.98 for personal and auto, 0.92 for mortgage and office, and −0.21
  for C&I and mortgage. C&I peaked separately in year 18 at 1.37%.
  Mortgage losses later fell below one basis point. Check these low
  floors and timing differences against history in Phase 12.
- Regional peaks were 2.09% in the West in year 8 and 1.62%, 1.48%
  and 1.65% in the Northeast, Midwest and South in year 9. Pairwise
  correlations ran 0.83–0.99. This demonstrates common movement on a
  selected path. It cannot establish empirical correlation coefficients.

### Persistent fee outlier

The opening $1B–3B cohort warrants separate investigation from aggregate
NIM. On FAILURES-4 in year 20, its aggregate ROA is 3.530% versus 1.497%
at the median bank. Its noninterest income rises from 1.141% to 4.274%
of assets over the panel. Five banks account for 82.94% of that cohort's
year-20 noninterest income. As a sensitivity calculation only, excluding
their accruals gives cohort ROA of 1.600% and all-bank ROA of 1.498%
instead of 1.593%. All five are included in every reported check.

The largest contributor (zero-based shipped bank index 4152) carries 34.97%
annual noninterest income over assets. Its mean assets rise from $2.495B to
$22.444B to $192.389B in years 1, 10 and 20. Loans move from $1.521B to
$2.303B. In year 20 average equity is $191.315B, securities $124.327B,
annual noninterest income $66.070B, expense $20.354B and NI $41.342B
with no dividend. A second contributor reaches 33.95% ROA. Unusual
opening yields persist. Retained earnings increase assets and the next
period's income base without a corresponding need for customer growth.

To reproduce, repeat FAILURES-4 with a second observer beside
`industryTrace.observe` in the failures harness. Forward the original
accrual unchanged. For each `line.bank`, sum `fees`, `expense`, `net`
and `dividends` and average the 12 closes of `assets`, `equity`, `loans`
and `securities`. Reset at each July. Select `model.peerGroup[b] === 3`
and rank by annual fees. Compare the first five with the rest using
summed net over summed mean assets. All 20 original H5 rows matched
byte-for-byte on the instrumented replay.

This is a material **economic limitation** of the carried filing ratio
(`industry/model.ts`, `industry/month.ts`, 6.7.7). The accruals and
balance sheets reconcile. Aggregate efficiency medians cannot rule out
this concentration. Revisit the income base with business-specific volume,
cost and payout evidence before relying on these tails for valuation.
Changing the rule or fitting an arbitrary cap now would require a new
economic assumption. Leave calibration to Phase 12.

## Strict verification

The strict chain passed **14/14 in 759.225 seconds**. Read
`.verify/summary.json` and each step log. Lint, workspace typechecks,
Vitest, the eight layers below, the ten-year replay, production build
and Playwright all exited successfully. Vite still warns about chunks
over 1,200 kB. See the measured transfer below. On Linux, a successful
visual test executes assertions without comparing the Edge files.

For independent local discovery and comparison use the same revision,
dependency versions and browser configuration. Retain the strict run's
`.verify/unit.json` and `.verify/browser.json`.

```sh
pnpm exec vitest list --no-static-parse --json=.verify/unit-list.json
PLAYWRIGHT_JSON_OUTPUT_FILE="$PWD/.verify/browser-list.json" pnpm --filter @denovo/web exec playwright test --list --reporter=json
node tools/partitions.ts --local
```

Exactly **1,805 tests in 144 Vitest files and 72 in 10 Playwright files**
ran once, with no skipped, flaky or unexpected browser results. Node
warned that FORCE_COLOR overrode NO_COLOR in the test runner. Relative to
Stage 9 this adds three unit regressions and the positive browser load
case. The two extra visual captures run inside
existing tests. GitHub redistributes the tests using its own discovery.

`DE-NOVO`, Balanced Consumer, 120 months with all invariants checked,
ending with 4,229 other banks and 3,241 county markets. Data version
`2026-06-30-ba8e91da0b` and both replay pins matched, month 24
`00f3fbbcb76053f3`, month 120 `5ab1509f217e512c`. Save version **57**.
The quarter to month 36 passed the owner's profit check. The run logged
125 alerts, including one liquidity limit breach, and finished open.

| Strict measure | Observed | Ceiling |
|---|---:|---:|
| Mean month, 120 observations | 284.10 ms | 1,500 ms |
| Slowest quarter-end | 460 ms | 3,000 ms |
| 24-month forecast, median of 15 | 119 ms | 150 ms |
| Preview, median of 15 paired projections | 133 ms | 300 ms |
| Compressed save, exact | 24,901,852 bytes | 40,000,000 bytes |

### Calibration gates and diagnostics

Both historical replays and all eight layers passed with their existing
limits. These are separate from the deliberately longer stability panel.

1. **Agents.** July 2024–June 2026, 3,973 continuing institutions, excluding
   27 without both reports and 249 acquirers. All six median gaps and
   coverage tests passed. NIM coverage was 31.6% versus 15.8% unchanged.
   Deposit growth 61.2% versus 61.4%, net charge-offs 84.5% versus 84.8%
   and leverage 37.8% versus 38.6% used the one-point allowance. Aggregate
   deviations on assets, loans, deposits, equity and NII were −3.7%, −2.8%,
   −1.8%, +0.6% and +3.1%, all within 5%.
2. **Industry.** All 4,249 opening books tied. The first simulated quarter
   gave 3.26% all-bank and 3.74% community margin, 1.31% ROA and $13.07B
   annualized assessments. Keep two as-filed misses at unrounded precision,
   community margin 3.66% versus 3.81% and adjusted ROA 1.27% versus 1.37%.
3. **Forced severe.** 9/75/105/27 closures, **216** total, worst year 2.48%
   within 2–4%, peak annualized quarterly net charge-offs 3.12%, late or
   nonaccruing 2.88%. Failed banks had higher CRE (35.69% versus 25.14%),
   uninsured share (27.07% versus 26.46%) and duration (8.16 versus 7.88
   years). 215 whole-bank sales, one insured transfer, 95 with loss sharing,
   $6.3B cost. Keep the small, unheld farmland and production readings
   of 0.52% versus 2.50% and 0.71% versus 3.00%.
4. **Credit.** All held product and class comparisons passed. See §5.2
   of 22 for the distinction between the replay, small community-bank
   arrears and severe conditional losses.
5. **Deposits.** January 2022–December 2025, 4,249 banks. Interest-bearing
   beta 0.39 rising and 0.24 falling versus 0.36 and 0.20 filed. Nonpaying
   checking lost 3.8% of share per policy point. The player's end-mix
   aggregate 0.39/0.27 passed. Player checking **0.53/0.42** versus
   0.11/0.02, savings 0.19/0.16 versus 0.21/0.06 and CDs 0.69/0.37 versus
   0.56/0.40 remain diagnostics. Rising CD quote, book and accrued-cost
   betas were 0.80, 0.69 and 0.84. The H2 volume tests address a different
   question.
6. **Runs.** Two banks at risk initially. After a four-point rise and
   forced alarm, 20 runs with $409.7B leaving. The median affected bank
   exceeded 99% of peers in uninsured share and 95% in unrecognized marks.
   The 2023-style fixture lost $115.6M and closed for liquidity in October
   2032. The ordinary control stayed open.
7. **Failures.** Three seeds × ten years, 53 failures, 13 quiet years
   averaging 2.2, at most five closures in any year. ROA exceeded 1.5%
   on seed 1 in years
   3, 6, 9 and 10 and on seed 3 in year 5. The under-$100M efficiency
   comparison reached 78.6% in year 9. All held sizes passed.
8. **Operations.** The default bank stayed within both filed quartiles
   in 7/7 measured years. Annual acquisition costs from year two were
   $330–417 checking, $200–267 savings, $1,560–1,863 mortgage and $531–878
   small business. A leased branch broke even at $44.8–48.8M. The growth
   case passed on its median. Keep all four marked December rows. In 2030
   Growth exceeded both efficiency (75.6% versus 74.8%) and cost/assets
   (3.37% versus 3.17%) upper quartiles. In 2032 efficiency was 71.4%
   versus 71.1%. Commercial cost/assets was 3.51% in 2030 and 3.27% in
   2031 versus 3.17%.

## Performance and operations

No new work enters the live month, forecast or preview. For an additional
W13 control, used an offline frozen install in a detached worktree at
`1dc4ed7d`. Alternated `pnpm sim:run --months 120 --budgets --strict`
three times each, control first, alone on this machine after the stability
runs. Same prescribed seed and assets, all invariants, 15 samples per
median, same state hash and 24.9 MB in every invocation.

| ms | Stage 9 | Stage 10 | Across-run medians |
|---|---|---|---|
| Mean month | 256.79 / 249.67 / 271.68 | 284.43 / 244.15 / 247.49 | 256.79 → 247.49 |
| Slowest quarter-end | 433 / 455 / 610 | 542 / 488 / 557 | 455 → 542 |
| Forecast | 95 / 106 / 102 | 116 / 90 / 99 | 102 → 99 (−2.94%) |
| Preview | 101 / 105 / 106 | 109 / 99 / 103 | 105 → 103 (−1.90%) |

No 20% regression. The median of the quarter-end maxima rose 19.12%
and the ranges overlap. No engine speedup inferred. All six command
logs completed within budget. The enclosing shell itself returned 1
after the loop. Reproduced that behavior with the six existing nonempty
files, zero recorded failures, and separately with just `set -e` and
an explicit zero exit. The strict chain uses its own exit and report.

**Archive.** Repeated the [Stage 8 procedure](phase_75_stage_8.md) on
GOLDEN-1 with exposed GC, five calls per median after warm-up. All
annual statements, private forecasts, source hashes and next closes
matched after reload. All three archive and packet lengths and hashes
match Stage 8. The 24-month journal and summaries stayed bounded.

| Years | Full save bytes | Packet bytes | Encode and install ms | State hash |
|---|---:|---:|---:|---|
| 10 | 136,810 | 69,392 | 51.7 | `463f259e9f646ae0` |
| 30 | 225,729 | 69,261 | 68.4 | `ecfd83b2251c064a` |
| 50 | 303,809 | 68,515 | 51.4 | `5d520d273a338d4f` |

In the same order, post-GC heap plus array buffers measured 91.5, 93.9
and 94.7 MB. Copying the full projection state with `forecastState` took
4.1, 5.5 and 6.2 ms. The archive
rose from 332,064 to 1,650,202 bytes across these observations. The bounded
packet avoids copying the whole archive into the projection worker.

**Browser.** Use the README's production export, history, table and browser
commands, one cold/warm interaction pair at each of 3/10/30 full slots.
For the timed file use `pnpm sim:run --months 120 --save /tmp/ten.denovo --checkpoints`.
These use the same ten-year file and temporary storage. Median / nearest-rank
p95 in ms, n = 3 per column. Here p95 is the largest observed value.
Title cold/warm disables/enables cache. In-game cold/warm means first/repeat
visit. Include actionability and paint. Engine budgets use a different clock.

| Interaction | Cold | Warm |
|---|---:|---:|
| Title including list | 387 / 389 | 325 / 449 |
| Load to interactive | 2,713 / 2,893 | 2,629 / 2,683 |
| Named save | 1,945 / 2,529 | 2,006 / 2,545 |
| Map entry | 1,349 / 1,937 | 536 / 1,447 |
| 24-month Plan | 1,928 / 1,998 | 267 / 296 |
| Independent fan | 4,967 / 5,433 | 5,517 / 5,998 |
| Edit | 70 / 85 | 79 / 91 |
| Edit through preview | 877 / 903 | 912 / 917 |
| Continue through enabled control | 1,388 / 1,470 | 929 / 1,386 |
| Plan during persistence | 886 / 932 | 368 / 949 |

**Persistence.** Automatic rotation and named copies survived all six checks.
Title list reads took 9/7, 8/11 and 39/20 ms cold/warm by slot count,
zero save bodies. Across 21 writes save RPC was 1,718/2,024 ms median/p95
and payload add through commit 112/431 ms. The six turns through both save
and requested Plan took 4,006/4,533 ms using the script's nearest-rank
summary. Nine snapshot requests took 75–227 ms. Async saves preserve
interactivity while full compression and storage still cost seconds. The
separate CLI file took 1,594 ms to encode and 734 ms to open.

**Display.** Preview RPC took 171/296 ms median/p95 including transport.
The complete experience includes the 200 ms delay and rendering. Warm
preview varied from 391 to 917 ms. Fan RPC was 5,054/5,378 ms. The three
cold Home request sets had 29 resources including HTML. Manifest gzip
sizes on shipped assets (11,030,383 bytes) plus level-6 gzip on the rest
give 12,128,799 bytes, within 15 MB. Title was interactive within 4 s.
This estimates local production output, without a WAN measurement.
Sampled heap plus backing storage maxima were 266.6 MB live and 122.3 MB
forecast versus 600 MB. Samples cannot bound transient peak memory.

**Rendering.** The production grid fixture checked order and 275 matches.
Seven 75,000-row sorts measured 50/56 ms median/p95 and filters 33/41 ms,
including two frames, below 150 ms. Six software map drags over 30 frame
intervals gave 34.0–41.9 fps against **60 fps**. The 78 non-drag handlers
including county picking took 0.2/0.9 ms, max 1.7 ms versus 16 ms, excluding
tooltip paint. The software measurement remains below the frame target.
The accelerated path requires separate hardware.

### M1–M4 and M7

- **M1.** Save v57 checks rule revision, gameplay configuration, shipped
  release and ordered inputs, including same-size reorders. Wording-only
  differences remain compatible. The browser flags incompatible saves and
  exports original bytes. The prior v56 file refusal is documented in
  [Stage 8](phase_75_stage_8.md). This pass tests header and fingerprint
  mismatches and exact export. No pre-beta migration or opening old saves.
- **M2.** Metadata-only lists and rotations, version-2 IndexedDB upgrade,
  transactional insertion and pruning, three distinct rolling hashes and
  independent named copies remain covered. Synchronous and asynchronous
  encoders produce identical bytes. Persistence can continue while the
  live game handles a later request.
- **M3.** Identity and revision bound handovers preserve current answers
  under rapid edits. Worker errors and message errors settle calls. Retry
  projections from the current game and restore interrupted live play from
  a committed save. Never silently repeat a live command. A worker that
  hangs without an event still has no automatic timeout.
- **M4.** Preserve every statement and absolute period number. Keep the
  24-month detail window and required projection history, including the
  longest 36-month lookback. Multi-entity memory and eliminations require
  parent books and remain after standalone work.
- **M7.** Maintenance A still runs independent discovery, parallel jobs and
  two shards per suite. The consolidated GitHub check requires all five
  jobs and compares actual passes with discovery. Pin and layer checks
  remain portable. The [Stage 10 push](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49349444413)
  passed all six jobs. The consolidated log confirms each of 1,805 Vitest and
  72 Playwright cases passed exactly once.

## Visual and operational review

On Linux used the documented external `DENOVO_LOOK` procedure and
`pnpm --filter @denovo/web exec playwright test visual recovery --update-snapshots --workers=2`
with that same variable. All 28 tests passed. Reviewed 256 temporary visual
captures, including enlarged details. The initial supplied-data tour
could photograph “Calculating” at Plan. Wait for the chart and statement
row explicitly. Repeated the production tour in both themes with packaged
Chromium, 1440 × 900, comfortable. Reviewed 95 images per theme, 15 months
through the range and statement. Neither tour reported a console or page
error. No Linux output replaced Edge references.

The interface tests exercise Vault and Ledger, comfortable, compact and
touch, at 1280 × 800 and 1440 × 900. Lending pricing, Workouts and deposit
policies fit the panel. Wide repricing and closure tables retain the row
identifier while scrolling to the amounts at right. The keyboard checks
cover scrolling, Home and End at 100% and 200% text, focus inside a dialog,
Escape returning focus to Changes, zero-duration animation with reduced
motion and a tabular alternative to the chart with a long bank name.
Reviewed accessible names, status words and symbols, contrast tokens and
export. Extreme capital and cost ratios at first close remain visible
with context and a first-month label. The screens distinguish modes in
force and proposals, explain approvals and fractional full-time equivalents,
and disclose frozen competition and excluded shocks. Failure, retry and
recovery paths use controlled fixtures. These targeted checks leave
release-wide accessibility review and the full reference matrix outstanding.

## Reference follow-up, 14 December 2026

**Still open.** Started on clean `de-novo` at the verified remote
`3460dc1e745358d109f750c59d4efb62167726c8`. The available host was Debian 13
on the Linux configuration above. It had packaged Chromium, no Windows
Edge and no exposed GPU device or reference Chrome laptop. Neither
reference verdict can be issued here. See P75.10.7–10 and the
[profiling procedure](../../denovo/README.md#accelerated-laptop-evidence-01-8).

**Initial software verification.** The first `pnpm verify --acceptance` run
passed 14/14 in 768.812 s. The summary records local changes to the
profilers and documentation during the run. This was the Stage 10
engine and test suite. Independent discovery matched all 1,805 Vitest
and 72 Playwright passes exactly once. Both replays and all
eight layers passed. The logs retain the two as-filed misses, six marked
rows on the standard failure panel and four in operations. Forced severe
again closed 216 banks with a 2.48% worst year and 3.12% peak annualized
quarterly net charge-offs. The standard panel closed 53. Retain the
30-seed evidence and its diagnostics above without repeating that exercise.

The 120 invariant-checked months averaged 275.78 ms. The slowest quarter-end
took 645 ms. Forecast and preview medians over 15 runs were **149 and
124 ms**. The v57 save was 24,901,852 bytes. Ordered hashes
`00f3fbbcb76053f3` and `5ab1509f217e512c` matched on `2026-06-30-ba8e91da0b`.
Income for the quarter ending in month 36 was $86,073.42, the month 45
benefit was $912,450.62 and year five ROA was 1.201%. Total provisions
$13,990,657.36, net income $10,807,537.90, ending assets $386,959,298.99
and CET1 $38,779,950.38 all matched.

**W13 investigation.** That 149 ms forecast left little headroom. Repeated
the isolated comparison above with a detached control at `3460dc1e`.
The initial forecast runs were 117/111/123 vs 106/104/**152** ms and
preview runs 128/110/142 vs 105/141/144 ms. The relative medians passed
but the last candidate command exited 1. The engine at this point was
identical to the control. Keep the miss and the 150 ms ceiling.

Profiled 100 forecasts of the reloaded ten-year export with V8. Lifetime
losses and deterministic powers dominated individual functions. A smaller
cost was collecting cells for payments and commitment draws. The export
had no loans tracked individually and 646 modified cells out of 7,995.
A probe comparing the list and counting sorts failed on one unnecessary
sort per call. Scan in ascending order, marking individual loans only
when present. Reuse the indices during repayment. Neither runoff nor
draws can create a modification between reads. The probe returned the
same list with zero sorts. The new test covers overlaps, repeated loans,
the first and last cells and clearing prior modifications. All 56 focused
cases passed. The 24-month projection serialized identically before and
after the change, both cold and after repeated calls. No new financial
assumption, arithmetic change, stream change or re-pin.

Repeated the three isolated alternating pairs on the corrected engine.
Each invocation of `pnpm sim:run --months 120 --budgets --strict` sampled
both forecasts and previews 15 times. All six exited 0, with the same 125
alerts, every invariant checked and the same ten-year hash. The medians
across runs are below the W13 regression threshold of +20% for both.

| Measure, ms | Control runs | Corrected runs | Median change |
|---|---|---|---:|
| Forecast | 118, 117, 116 | 98, 92, 93 | 117 → 93 (−20.5%) |
| Preview | 105, 137, 139 | 109, 111, 117 | 137 → 111 (−19.0%) |
| Mean month | 257.52, 256.54, 250.10 | 267.40, 254.23, 273.22 | 256.54 → 267.40 (+4.2%) |
| Slowest quarter-end | 441, 538, 468 | 482, 454, 519 | 468 → 482 (+3.0%) |

The earlier comparison of identical code shows the variability of these
timings. The differences do not establish the size of a general speedup.

**Final software verification.** After the correction `pnpm verify --acceptance`
passed 14/14 in 717.141 s. Compared `.verify/summary.json` and the step
logs with the initial run. The financial and calibration logs differ
only in timing, including all twelve marked rows. Both historical backtests
and all eight layers passed. Vite still warns about large chunks. Against
independent discovery, `node tools/partitions.ts --local` confirmed every
one of 1,806 unit and property cases in 144 files and 72 Playwright cases
in 10 files passed exactly once. The summary identifies the parent plus
local changes. Preserve the separate consolidated GitHub check on push.

| Strict measure | Result | Limit |
|---|---:|---:|
| Mean month, 120 invariant-checked closes | 268.13 ms | 1,500 ms |
| Slowest quarter-end | 489 ms | 3,000 ms |
| 24-month forecast, median of 15 | 103 ms | 150 ms |
| Preview, median of 15 | 103 ms | 300 ms |
| Compressed v57 save | 24,901,852 bytes | 40,000,000 bytes |

Re-exported the same default bank with `--save /tmp/ten-after.denovo` and
`--checkpoints`. The 24- and 120-month hashes and all checkpoint fields
above matched. `cmp /tmp/ten.denovo /tmp/ten-after.denovo` found identical
bytes (SHA-256 `109c6de846b004345e09e69cbafd02d32b8812963a5787bfa970c3177281366f`).
CLI save/load took 1,782/897 ms. The separate 10/30/50-year archive fixture
retained all three state hashes and packet sizes above. Handover medians
were 57.6/51.7/80.6 ms. Reload, statements, forecast and next close matched.

**W12 inventory.** The [Windows procedure](../../denovo/README.md#windows-edge-reference-refresh-w12)
expects 128 images per theme, 123 at 1280 × 800 and five at 1440 × 900.
The old set contains 106 of the same names across the themes. Remove
those on Windows first to force replacement even within screenshot
tolerance. No committed image was removed, regenerated or approved here.
The 22 visual tests exercised the flows with comparisons disabled on Linux.
The nine interface tests included all 12 theme, density and viewport
combinations for dense tables. The double-size, long-name and motion
checks have narrower coverage. Save recovery, stale proposals, forecast
retry, closure costs and export also passed.

Reviewed 112 temporary Linux images across both themes using the command
below. They include all eight named targets in the handoff. In both compact
`modifications` images the heading was visible while the action bar covered
the loan data. A new first-row assertion failed in Vault at 47.46% viewport
intersection. Centered the header for the capture and required the banner,
heading, columns, first row and program control. Repeated the four dense
tests and inspected all four replacements. Compact and touch now show the
first loan and program with the proposed change and the action bar. The
other 20 dense images matched byte for byte. No application layout change.

```sh
DENOVO_LOOK=/tmp/p75-visual pnpm --filter @denovo/web exec playwright test visual --update-snapshots --workers=2 -g 'every screen,|closure table and export,|dense screens,'
DENOVO_LOOK=/tmp/p75-dense pnpm --filter @denovo/web exec playwright test visual --update-snapshots --workers=2 -g 'dense screens,'
```

### Linux production measurements after correction

Ran the [README procedures](../../denovo/README.md#reproducing-the-stage-8-and-acceptance-measurements)
with the verified export. Used packaged Chromium 156.0.8078.79 at
1440 × 900 and three full slot counts (3, 10, 30). Median / nearest-rank
p95 in ms across three visits per column, including actionability and
paint. Cold and warm in the game mean first and repeat visits.

| Interaction | Cold | Warm |
|---|---:|---:|
| Title including list | 435 / 645 | 392 / 475 |
| Open save through Home | 3,167 / 3,256 | 3,005 / 3,556 |
| Named save | 2,527 / 2,655 | 2,445 / 2,513 |
| Map entry | 2,068 / 2,122 | 388 / 1,301 |
| 24-month Plan | 1,932 / 1,932 | 266 / 267 |
| Independent 50-path fan | 5,416 / 5,934 | 4,916 / 4,917 |
| Edit | 76 / 81 | 51 / 66 |
| Edit through preview | 913 / 945 | 380 / 383 |
| Continue through enabled control | 1,396 / 1,438 | 886 / 910 |
| Plan during automatic save | 867 / 883 | 965 / 996 |

**Storage and forecasting.** Cold/warm lists read only metadata in 36/11,
12/8 and 21/21 ms by slot count. All six turns retained three distinct
rolling hashes and the expected count. Plan rendered before the save RPC
returned each time. Turn through Plan and commit took 4,021/4,540 ms
median/p95. For 21 saves the RPC took 1,843/2,111 ms and payload insertion
through commit 150/429 ms. Nine snapshot requests took 88–300 ms.
Median/p95 RPC times in ms were 123/369 for forecast, 130/233 for preview
and 4,640/5,492 for the fan. The displayed preview includes delay and
rendering. Full persistence and the fan still take seconds.

**Transfer.** An initial pilot reused cached responses despite disabling
cache. Discarded those measurements and cleared the temporary browser's
cache before each cold visit. Each ordinary visit through Home delivered
20,202,401 encoded body bytes across 29 responses including HTML. Vite
preview leaves seven binary assets uncompressed. In a separate three-slot
pass serving those binaries with local gzip, the same 26,887,658 decoded
bytes arrived in **12,217,031** encoded bytes (Resource Timing transfer
size 12,225,731). The manifest-based estimate was 12,128,815. Only the
compressed result is within 15 MB. These are local measurements. Verify
compression on the reference setup. No deployment change or WAN claim.

**Grid and map.** Seven checked 75,000-row sorts took 50/96 ms median/p95
and filters 33/62 ms with 275 hits. All six map visits reported
`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`.
During 30 input steps, animation callbacks ranged from 31.7 to 39.1/s
for dragging and 26.2 to 35.3/s for zoom. Both fall short of 60.
The 78 non-drag handlers including the software pick took 0.3/0.9 ms,
maximum 2.2 ms. Hardware frames presented and complete GPU picks remain
unmeasured. See 01 §8.

**Worker samples.** The following passes used the same build, default
export and three slots. From `denovo/apps/web/`, after the ordinary
3/10/30-slot timings, run each separately.

```sh
CHROMIUM=/usr/bin/chromium DENOVO_PROFILE_GZIP=1 ONE=1 node e2e/profile.ts /tmp/ten.denovo 1
CHROMIUM=/usr/bin/chromium DENOVO_PROFILE_MEMORY=1 ONE=1 SKIP_MAP=1 node e2e/profile.ts /tmp/ten.denovo 1
```

The first memory pass stopped during a named save. Chromium detached the
compression worker before removing its target. A delayed-exit probe
reproduced the error. After the strict chain, changed only the standalone
profiler to recheck the target for up to 500 ms. The probe then logged
the delayed exit and still failed for a persistent target as required.
Targeted lint, web typecheck and the complete memory pass succeeded.

Maximum observed V8 used heap plus backing storage in decimal MB per
worker type and operation in the completed pass follows. Dashes mean no
identified sample. Observations in a row can be at different times.

| Operation | Engine | Forecast | Compression |
|---|---:|---:|---:|
| Open | 265.2 | — | — |
| Named save | 270.5 | — | 86.5 |
| Plan | 194.5 | 128.8 | — |
| Independent fan | 194.5 | 129.0 | — |
| Continue | 205.6 | 89.7 | — |
| Plan during save | 201.3 | 120.6 | 87.0 |

The incomplete pass observed **342.3 MB** on the engine during save.
Keep that higher reading too. The completed pass had 77 engine, 41
forecast and four compression samples, including checkpoints. Two
early samples lacked URLs and four workers exited during sampling.
Polling waits for replies before sleeping 100 ms. Sample starts were
up to 4,347 ms apart during the fan. Short-lived allocations and native
memory can be missed. These samples cannot prove the 600 MB peak bound.

## What remains

1. **W12.** On the owner's Windows Edge machine, from `denovo/`, unset
   `DENOVO_LOOK` and run outside CI. Run `pnpm install`. Clear the old files under
   `apps/web/e2e/snapshots/`. Run `pnpm --filter @denovo/web e2e:update`.
   Inspect every image against 19 §§1.7, 10–11 and the full
   [Phases 5–7 and 7.5 checklist](STATUS.md#owed-on-the-owners-machine).
   Include both themes, comfortable `home-first-close`, `earnings-bridge`,
   `earnings-detail`, `closure-cost-1280`, `closure-cost-1440`, and compact
   and touch `modifications`, `loan-pricing-wide`, `gap-wide`. Fix defects,
   regenerate and review, then run `pnpm e2e` with comparisons enabled.
   Commit reviewed Edge references and obsolete-file removals on `de-novo`.
2. **01 §8.** Confirm accelerated laptop performance as specified in STATUS.
   Software frame rates are below target. No hardware pass inferred.
3. **H4.** Phase 8 requires a separate instruction. Before valuation or
   markets depend on parent transactions, settle bank and parent approvals,
   actual cash sources, settlement dates and effective close. The corporate
   slot currently comes after capital and failure checks. Prove independent
   books, consolidated eliminations, dividend and payout limits, downstream
   funding, fees, dilution, double leverage, a too-late rescue and unchanged
   standalone replay. No parent functionality in this phase.
4. **Remaining proposals in 27–28.** Keep the desktop navigation, explicit
   decisions, contextual terms, statements, ledger, deterministic replay and
   worker separation. Guided first-quarter tasks, universal formula and
   action links, and a three-month follow-up to a 25 bp choice remain
   suggestions. A pre-Continue review and revert flow, templates, watchlists,
   notes, command palette, scorecards and expanded advice need separate
   scope with Phase 11 automation. Preserve strategic approvals. Test
   regulatory schedules, netting transfer prices, group and acquisition
   accounting, mortgage, fee-driven and buyer strategies, advice and
   reversal, and end states as those features arrive. Phases 9–10 retain
   businesses, entry and transactions as specified by the roadmap.
   Phase 12 retains empirical calibration, broad strategy and skill versus
   risk comparisons (including Chair, Balanced and Hands-on), longer stress
   and release QA. Mobile remains later. Migrations start with the beta
   contract. W14 still keeps the game unlisted. No launch or merge.

## Independent validation, 15 December 2026

The [reference follow-up revision](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49381078136/job/151981630308)
passed GitHub verification at `a17f400d`. The [independent review](phase_75_independent_validation.md)
rechecked the original findings, reconciled the export, repeated the pricing,
strategy and credit comparisons and checked the published stability totals.
Keep the original long panel and all diagnostic misses above.

Final Linux `pnpm verify --acceptance` passed all 14 steps in 591.558 s.
Discovery matched all 1,808 unit and 72 browser passes exactly once.
Mean month 232.70 ms, maximum quarter-end 545 ms, forecast 89 ms and
preview 87 ms over 15 samples each. Compressed size 24,901,852 bytes.

P75.10.11–15 reject contradictory imports, align failed-bank dates with the
post-mortem and protect save-list readability, keyboard focus and long names
at double text size. No change to monthly execution,
economics, version 57, shipped assets or replay pins. Review the closing month
in both themes on Windows. Software-only rendering and worker sampling leave
the accelerated and peak requirements unverified. Both reference checks in
[STATUS](STATUS.md#owed-on-the-owners-machine) remain due. Withhold Phase 7.5
acceptance and retain the H4 prerequisite.
