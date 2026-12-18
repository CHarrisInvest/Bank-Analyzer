# Phase 8 final acceptance assessment · 18 December 2026

**Schedule update · 18 December 2026 (8.15.11).** Conditional software
acceptance stands. The owner deferred the [open work](#reference-work)
to [Phase 12](23_roadmap.md#phase-12--calibration-performance-polish-qa-l)
before release-candidate sign-off and launch. Neither exercise has passed.
Keep the laptop forecast investigation with that work. The earlier
deadline and recommendations below describe the original assessment.
These checks no longer block Phase 9. Its plan still requires owner confirmation.

## Boundary and reproduction

The clean local `de-novo` branch and remote tip agreed at
`987b87159f0b8631363f881539daddb037dddd63` before changes.
All six [Stage 14 jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50204652918)
passed. The [consolidated log](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50204652918/job/154835795984)
confirmed exactly one pass apiece for 2,085 Vitest and 87 Playwright cases.
Use the [Stage 15 commands](../../denovo/README.md#phase-8-stage-15-acceptance)
with Node 24.22.3, pnpm 12.26.0 and committed data `2026-06-30-ba8e91da0b`.
This run used Linux x64, Debian 13, EPYC 9V74, four CPUs, 16 GB limit.
The controls are the six established supplied-data strategies. Extra transaction
and failure paths use invented fixtures. No restricted raw input or data rebuild.
Use the [stage log](24_design_decisions_and_realism_notes.md#2026-12-15--phase-8-plan--corporate-structure-and-capital-markets)
and [decision register](OWNER_DECISIONS.md) for the earlier choices, including
model simplifications. The July 1, 2026 rulebook and all judgment figures stand.

## Requirements and evidence

The check below uses observable settlements, ledger and share reconciliations,
authority refusals, paired paths and worker/reload comparisons. Test names refer
to suites under `denovo/packages/sim/test` unless marked web.

| Plan | Evidence against the implemented requirement |
|---|---|
| 1 · H4 | `corporate`, `--group-example` and the month runner place 11a before funding, tax, close, capital and failure. An unfunded declaration remains a claim. Unsettled proceeds cannot service debt or fund support. A failed close ends the game. |
| 2 · Organization | `organization` follows standalone, queued, denied, approved, exchanged and FHC paths through reload. Recheck restrictions, CRA and standing. Time notice and cure independently. The exchange preserves the bank, underlying owners and consolidated equity. |
| 3 · Books | `organization` and `corporate` reconcile bank, parent and continuing group balance sheets, earnings, OCI, equity, indirect cash flows, capital, RC/RI and HC/HI history. Test reciprocal claims, tax agency, April refund, parent expense and separate arrears. Reject inconsistent retained schedules. |
| 4 · Supervision | `holding-capital`, `capital`, `enforcement` and `supervision` check size transition, small-company debt guidance, double leverage, affiliate collateral, exposure and terms, funding orders, buffer, source-of-strength request and independent deadlines. Count external instruments only. A support request supplies no cash. |
| 5 · Board | `governance` checks votes by eligible holdings, vetoes, counterterms, withdrawal, expiry, credit ceilings, plan dates and incentive limits. Test strict sentiment crossings, recovery and loss under consent. A simultaneous bank failure takes precedence. Dismissal retains an open bank, ends authority and has no bank post-mortem. |
| 6 · Common distributions | `distributions` covers Manual, Policy and Delegated authority, earnings and buffer capacity, non-objection and excess review, fixed/growth/payout/special terms, dated ownership, skips, arrears, settlement and upstream elimination. See corrections below. |
| 7 · Ratings | `ratings` follows bank and issuer assessments, grade floors, watch and publication lag, signed service and fees, default, lines, municipal bids, funding prices, depositor behavior and runs. Apply disclosed rating news once. Keep 5.9.14. |
| 8 · Financing | `instruments` checks actual funded face, fees and adjustment, calls, tenders, resets, maturity, line draws and repayment, AT1 eligibility, eligible subordinated amount and final five-year Tier 2 amortization, holdings deductions, ALM and named-issuer failure. Senior funding is liquidity. Issuing parent paper cannot create bank capital. |
| 9 · Valuation | `valuation` bridges reported and recurring income, preferred and debt cost, forward return, all-in risk, stale annual appraisal, unavailable values, peer dates, thin equity and loss cases. H5 fee concentration remains in the measured totals. |
| 10 · Private capital | `common` and rated history exercise placements, limited rights, employee and director participation, retirement, stressed prices and failed minimums. Check actual whole shares, dated blocks, proceeds and conditional parity. A parent raise and a bank contribution are independent decisions. |
| 11 · Market access | `access` checks dilution and voting, affiliate exclusion, record counts, private registration, admission, IPO, delisting, going private and reporting step changes. Equity floors remain $50M, $100M and $200M. Consumer at $36.89M is below OTC. Missing quotes preserve existing obligations. |
| 12 · Public information | `trading` tests dated coverage, prior consensus and publication, one-offs, guidance revisions and withdrawals, watch changes, June indexes, campaigns, record electorate and meetings. Trade flow alone transfers no register interests. A failed bank's equity loss is terminal. |
| 13 · Capital management | `capital-management`, `common` and public history test price, depth, timing, vote, clearance, participation, cancellation and reapproval. Compare conditional EPS/TBVPS and sustained earn-back. A fixed-rate fixture has no severe macro path. Constrained AI placements leave historical replay independent. |
| 14 · Interface | Web Corporate, interface, persistence, recovery and visual checks connect the eight tabs, Plan, Reports, Delegation and digest. Verify dated scopes, legal entity, exact worker results, keyboard, material terms, declined decisions and restoration. W12 remains open. |

### Independent cross-checks and failures found

* In the H4 example, $1,000 bank income before $270 tax produced $730 once
  in group income. Bank equity $12,730 less the $2,000 parent debt gave
  $10,730 group equity. The $400 declaration reduced bank CET1 to $12,330
  and left parent cash at zero. The internal receivable and payable cancelled.
  After settlement and the external issue, 1,250 shares, $1,070 parent cash,
  $12,330 bank cash after tax payment and $13,400 consolidated assets tied
  to $2,000 debt plus $11,400 equity. Parent investment equaled bank equity.
* New year-end FHC pair. Form a BHC, gain eligibility, elect FHC and retain
  the March filing. The restored control survives December. An invented
  $40M operating loss triggers capital failure at index 17. Reconcile all ten
  closes 8–17 after reload. Group assets equal bank plus parent less investment
  in this fixture. Closing cash adds. Parent pickup equals bank NI, so add
  only separate parent pretax less tax to bank NI. Historical filing unchanged.
  Failed state cannot advance. The separate paired governance paths distinguish
  concern, cure, removal, concurrent failure and recovery of terminal records.
* Retain P75 H3. Test the 21% federal and modeled 6% state bases separately,
  including exemptions, deductions, loss use and quarterly recoverability.
  Remittance does not pool losses. The §382 rolling 36-month test uses a
  **strictly greater** than 50 percentage point change and 3.5% value rate.
  Check exact equality, window expiry, later unrestricted losses and nested
  limitations for each taxpayer. New common supply does not free earlier losses.
* **8.15.1.** After a parent placement, premier IPO and split, signing an
  upstream policy failed reload with “Invalid distribution authority, schedule
  or payment”. One endpoint still followed the parent. Capping both dates
  at exchange preserves bank shares. Six more closes match from the saved
  state. Two one-cent quarterly declarations give two cents in bank history,
  one cent in the last quarter and zero external DPS in that quarter.
* **8.15.2.** Repeating a live special after restoration returned success
  twice. Reject identical pending terms. Even a valid rating request in a
  rejected batch leaves the state hash untouched. Cancel and sign again
  to obtain one cancellation and one payment. The browser now tests the
  intervening disabled review and successful reauthorization.
* **8.15.3.** With one cent too little growth room, common settled after
  either preferred or a premium note. Test the actual serialized instructions
  at 11a with finite capacity. Preferred now consumes net and debt consumes
  the larger of net and face, with face against term room. The common leg
  fails one cent short and succeeds at equality. Include a discount note.
  Keep the existing hold and denial order.
* **8.15.4.** Two matched public paths kept the prior earnings shock and
  total return through a split. On the same public book with zero earnings
  inputs the unchanged guidance produced 0.00471429 cents versus the expected
  0.00117857 after splitting. Apply the cumulative conversion to the analyst
  precision floor. The annual estimate and quarterly uncertainty now halve
  exactly. Keep the original annual management score and its validator in
  reported units. This leaves a unit-sensitive precision convention on
  very small annual results. The matched comparison tests the forecast
  and release, without asserting identical future trading conditions.

Stage 8's one pledge, one-month review, straight-line costs, parent tax
restriction on premium, conservative redemption test, standardized note
terms and absence of modeled receiver recovery remain. Keep 6.7.1 FDIC
source verification open. The current model has one bank subsidiary.
Specifications 12 and 16 need independent extension for businesses,
acquired charters and consideration. No exposure here establishes their
future accounting, general equity trading, automation or industry turnover.

## Financing and market paths

For the invented listing pair, all three tiers sold 4,999,670 of 10M shares
at $3.36. Gross $16,798,891.20 less $839,944.56 gave $15,958,946.64.
New shares divided by 14,999,670 gave 33.3319% dilution. Recurring and
fixed access costs are separate. The report counted 4,088 holders in
89 positions. Record holders, beneficial owners, affiliate status, voting
weights and shares eligible for float answer different questions.
Use the last actual dated price and effective independent holdings.
No synthetic counterparties or turnover in forecasts.

The rated private group instead settled a $121,023,577.04 net controlling
placement and $203,520.83 rights proceeds. The initial 63.27184 point
shift imposed limitations at both entities. Later employee and director
quotes were unavailable on this path. The separate APPLICATIONS-1 cases
placed staff shares, tied allocations to exact cash and dated share counts,
then replayed the instructions. In the historical Growth book, 1,350,333
of 2.4M shares at $6.06 gave $8,183,017.98 less $286,405.63 (3.5%),
or $7,896,612.35. This rechecks the arithmetic of the recorded 8.10/8.13
fill. The funded Growth comparison is historical under W8. It improved
leverage while diluting per-share results. The six paths below exclude
discretionary issuance.

On the same invented public openings take the first tradable book from
month 39, follow live and restored paths and compare a conditional
12-month projection. The following are first settlements.

| Instruction | Observed volume | Shares | Price | Net cash |
|---|---:|---:|---:|---:|
| OTC follow-on | 111,318 | 500,000 | $2.66 | $1,290,100 |
| National ATM | 1,413,653 | 108,668 | $2.89 | $308,554.64 |
| Premier ATM | 2,827,307 | 217,269 | $2.81 | $599,841.69 |
| OTC market | 111,318 | 1,325 | $2.96 | −$3,922 |
| National market | 1,413,653 | 10,000 | $2.96 | −$29,600 |
| Premier market | 2,827,307 | 10,000 | $2.84 | −$28,400 |

The follow-on retained 97% and ATM fees rounded to 1.75%. The OTC buy
used floor(111,318 / 21 × 25%) in one scheduled session. OTC ATM and
all three accelerated requests were refused. National and premier
follow-ons missed the floor. All three tenders moved outside the band.
Separate cases settle a tender within the inclusive 10–20% band and a
large-cap dealer purchase with identified sellers and at most half the
reference volume. Preserve 8.13 participation, impact and simplified §4501
annual netting/exemption. In all three splits, zero proceeds, fees, impact,
dilution and instantaneous EPS/TBVPS changes. No invented parity date.
Keep missing or unsustained earn-back null.

Over 61 months the private path had no exchange observations. OTC, national
and premier had 48, 59 and 61. For national and premier, 19 earnings effects
each averaged 0.361% and 0.356% in absolute size. OTC had none. Use
pre-quarter-close estimates, release the next month, weight transitory
results less and separate the signed guide from its no-guide counterpart.
The matched reduction from two cents to one generated a −10% shock in
each venue, applied once with declining penalty. Control / changed price
in cents was 335.23 / 306.27, 312.49 / 285.97 and 299.30 / 273.37.
Those prices also include the different ex-dividend amounts and other
market drivers. Preserve the independent sector and issuer streams and
do not infer transfers of beneficial ownership from gross volume.

## Six supplied strategies and matched experiments

All four strategy and diagnostic commands exited 0. All 60 July–June
observations tied pretax less tax to net, provisions to net charge-offs
plus reserve change, and returns and margins to period mean stocks.
All six remained active. Stocks and flows below in $M. Net, provision
and deposit interest are cumulative. The prior net column uses the
[Phase 7.5 financial closeout](phase_75_financial_closeout.md). Holds are
months, leverage is at month 120.

| Strategy | Assets | Loans | Deposits | Equity | Prior net | Net | Provision | Deposit interest | Y5 ROA | Leverage | Holds |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Consumer | 383.330 | 207.338 | 345.268 | 36.888 | 9.094 | 9.101 | 13.900 | 11.686 | 1.267% | 9.854% | 0 |
| Growth | 842.481 | 422.174 | 800.397 | 40.113 | 12.976 | 12.990 | 22.590 | 22.150 | 0.771% | 4.954% | 0 |
| Commercial | 294.802 | 189.727 | 263.281 | 30.982 | 2.670 | 2.695 | 11.959 | 11.201 | 0.930% | 10.664% | 0 |
| Conservative | 334.020 | 169.755 | 295.674 | 37.537 | 9.599 | 9.604 | 8.482 | 9.325 | 1.207% | 11.434% | 0 |
| Above | 777.828 | 327.315 | 744.013 | 32.152 | 4.145 | 4.155 | 19.641 | 32.737 | 0.854% | 4.205% | 9 |
| Manual | 607.523 | 222.184 | 586.126 | 19.985 | −8.489 | −8.488 | 17.959 | 44.217 | 0.555% | 3.295% | 24 |

Growth led net earnings while leverage remained thin. Above parked $392.369M
in securities and finished at 77.81% efficiency. Manual held $340.835M
in securities, spent $44.217M on deposits and finished at 109.63% efficiency.
Survival alone would hide the weak capital position. Commercial's deposits
are about $12M below the earlier closeout. Its pretax result fell to $3.137M
and tax fell to $0.442M. Preserve the competitive feedback and do not fit
prices or credit to remove these differences.

Consumer reproduced $83,967.34 quarter net through month 36 and the
nonrecurring $418,219.50 month-45 release. Provisions $13,899,944.45,
pretax $12,426,265.51, net $9,100,942.66, assets $383,329,667.81,
loans $207,337,617.48, equity $36,888,127.07 and CET1 $37,600,942.66.
The 24-month severe plan peaked at $23,097,682.30 short. Baseline clears
targets. The gap measures exposure to binding constraints. Recheck timing,
demand, net costs and issuer before assuming any remediation. The saved
industry had 320 attempts, 243 funded, 186 partial and $15,266,201,546
net. The 8.13 control isolated the placement change on this path.

* Deposit volume, 58 rows. The six fixed fields increased monotonically.
  Across paired seeds/counties, moving from zero to +225 bp raised average
  month-24 deposits from $31.32M to $73.69M but worsened net income from
  −$2.662M to −$3.831M. Twelve months after reset, deposits averaged
  $44.76M and $72.49M respectively. Both seeds show separate results for
  staffing, hiring, digital, marketing, expansion, Manual and Delegated.
* Credit, 86,400 paired monthly rows, 1,200 books of 72 months. Equal-weight
  cumulative net charge-offs as a share of original principal (player / AI)
  were 1.530 / 1.249% flat, 2.034 / 1.647% mild, 5.655 / 5.212% severe
  and 9.203 / 8.607% prolonged. Both $1M and $1B sizes agree to the shown
  precision. The worst prolonged books reached 37.17% and 42.05%.
  These are matched vintage diagnostics, distinct from industry loss rates.
* Profitability, 98 invented paths from two seeds, seven strategies and seven
  cycles. Of 558 records, three have nine months. The game terminated at
  month 93 for H5-A Manual and month 57 for both rates-down Manual runs.
  All three were CEO removals. The remaining 95 were active. No statutory
  or rival closure in this experiment. Reporting the final career outcome
  reproduced every original field in all 558 records. Include partial
  periods only at their actual lengths and keep the existing bridge rule.

## Persistence, worker boundary and capital stress

No save field changed. Keep version 70, rule revision 13, whole shares,
integer-cent player books and existing industry units. No migrations or
new pins. The exported month-120 Consumer loaded at `ee91dc36d1171c53`.
The 257,956-byte packet produced the same full 24-month forecast and both
capital paths including alternatives, with no change to the live hash.
Two copies continued through the December close to `c6b29ac69844a9d1`.
Baseline ended with $46,179,589.54 CET1 and 10.219% leverage. Stress
first missed in index 120 and peaked at 141. There the $459,624,192.34
leverage exposure × 9% desired less $18,268,495.02 gives the $23,097,682.30
gap after the whole-cent requirement. Ending CET1 was $18,055,518.42
and leverage 3.978%. Neither projection recorded statutory failure.

The invented history profiles exited 0. Entries give compressed save /
forecast packet bytes. Each ordinary profile compares annual statements,
reload hashes, full and packed forecasts and a further live close.
Annual ATM requests use a separate copy, with identical packets on reload,
24-month projections and six more months on each side.

| Book | Year 10 | Year 30 | Year 50 |
|---|---:|---:|---:|
| Standalone | 321,387 / 73,717 | 779,781 / 73,674 | 1,213,407 / 73,230 |
| BHC | 391,743 / 76,186 | 979,659 / 75,836 | 1,544,491 / 75,717 |
| Rated group with distributions, debt and common | 414,558 / 76,713 | 1,075,879 / 78,941 | 1,705,406 / 79,241 |
| Premier | 355,943 / 78,251 | 886,152 / 76,775 | 1,409,835 / 75,861 |
| Repeated ATM | 387,989 / 88,526 | 992,584 / 87,003 | 1,569,806 / 76,166 |
| ATM orders / registers | 33 / 34 | 113 / 113 | 170 / 169 |

The rated path retained 197 bank reviews, 852 instrument postings and
91 paid distributions at 50 years. ATM retained 96 positions at all three
dates. Forecast copies retain required registers, outstanding claims and
dated observations. Long-history timings collected alongside stability
are diagnostics only.

## Interface and authority

The main-worker decision boundary checks active status, validates a
draft, tests board authority and applies only a successful batch. A board
refusal may retain its minute. A worker review is a detached projection.
The ticket keys the response by revision and draft, discards superseded
prices and guards the confirmation against repeat clicks. Recheck all
material terms and changed conditions, including a changed filing.
Unchanged valid approvals survive. The digest distinguishes applied
policy from execution. Recurring mode edits preserve signed dividend
terms. The three management styles cannot issue, withdraw, contribute,
list, guide or authorize a new strategic action on their own. Contractual
interest, payment dates and resets follow the signed terms.

The expanded interface matrix traversed Structure, Capital actions,
Shareholders & stock, Dividends, Debt & preferred, Ratings, Board and
Guidance & analysts plus Capital plan at 1280 × 800 and 1440 × 900 in
Vault and Ledger, Comfortable, Compact and Touch. Check heading visibility
and outer overflow independently of horizontal grid scrolling. The web
Corporate fixtures compare engine statement amounts, projected shortfall
and register count with the screen, select bank, parent and group, inspect
a pre-formation period, download regulatory CSV and cover an unavailable
quote. Keyboard and double-text tests cover focus return, scrolling,
dialog containment and authorization. Additional tests exercise long
names, motion preferences, dismissal, interruption, retry, committed
restoration and previous-period comparisons.

On Linux the interface rerun passed 9/9. One earlier setup timed out
under contention. The first launch of the new duplicate browser test
encountered the production tour's Vite preview lock. It passed once
the tour ended. The temporary visual suite passed 28/28. Reviewed the
306 images by contact sheet with enlarged Corporate samples. The two
production tours on shipped data exited 0 with 106 images each and no
reported console errors or uncaught exceptions. This is layout and
interaction evidence. It cannot establish Windows font metrics, pixel
equivalence, or accessibility of every element. No committed image changed.

### Reference work

* **W12.** Use the owner's Windows Edge machine only. Follow the
  [complete PowerShell procedure](../../denovo/README.md#windows-edge-reference-refresh-w12)
  and [outstanding inventory](STATUS.md#owed-on-the-owners-machine) for
  Phases 5–7, 7.5 and 8. Record commit, OS build and browser. Regenerate
  and inspect every reference, including 106 existing names and 200 new
  ones. Verify the terminal dates, recovery, long labels, menu and dialog
  focus, 200% text, reduced motion, density, financial detail and chart
  alternatives. Reproduce defects, correct and repeat the affected capture
  and the comparison-enabled suite. Review the diff on `de-novo`.
* **01 §8.** Follow the [laptop procedure](../../denovo/README.md#accelerated-laptop-evidence-01-8)
  on visible hardware-accelerated Chrome. Record CPU, memory, OS, GPU,
  driver, refresh, browser and actual renderer. Check cold Network bytes
  (≤15 MB compressed) and first interaction (≤4 s). Compare both visits
  at 3/10/30 slots, saves, previews, concurrent Plan, recovery and the
  seven 75k-row trials (≤150 ms). Retain compositor traces for actual
  drag and zoom presentation at 60 fps, completed county picks ≤16 ms,
  and peak worker memory ≤600 MB including native allocations. Keep the
  memory pass separate. Inspect dropped frames and short-lived workers.
  This Linux machine has no `/dev/dri` device and neither reference
  environment was available. Both obligations remain open.

### Linux production measurements

Headless Chromium 156.0.8078.79, same Linux host. The table, gzip, map
and separate memory passes exited 0. They shared the host with the long
panel. Local gzip level 6 for binaries gave **12,343,487 encoded bytes**
through Home at 3, 10 and 30 slots, versus **20,328,857** on ordinary
Vite preview. Each had 29 entries, no zero transfer sizes and 27,246,433
decoded bytes. Neither is a deployed network measurement. No save-body
reads between list markers. The Ledger confirmation sample's CET1 change
from $244,023,960.05 to $244,005,196.56 ties to the displayed −$18,763.49
income change. The September removal banner retained Saved. The touch
modification selector stayed above the action bar.

One cold and warm visit per slot count, through paint, ms. Columns show
median / observed p95 over three visits apiece. RPC figures use all
observed calls of each kind, including setup where applicable.

| Interaction | Cold | Warm | RPC median / maximum |
|---|---:|---:|---:|
| Title | 466 / 508 | 615 / 618 | — |
| Open ten-year export | 3,701 / 3,849 | 3,188 / 3,373 | — |
| Save | 3,008 / 3,026 | 3,030 / 3,542 | 2,327 / 2,725 |
| Ownership | 221 / 309 | 246 / 290 | — |
| Capital plan | 2,483 / 2,517 | 283 / 332 | 211 / 609 |
| Corporate preview | 857 / 882 | 856 / 858 | 162 / 240 |
| Plan | 321 / 332 | 300 / 335 | 192 / 297 |
| Independent fan | 7,479 / 7,583 | 6,569 / 7,413 | 6,813 / 7,328 |
| Edit preview | 925 / 992 | 888 / 920 | 174.5 / 375 |
| Continue | 1,438 / 1,455 | 900 / 1,070 | 845 / 1,162 |
| Concurrent Plan | 898 / 902 | 917 / 1,012 | — |

Turn through save and Plan ranged from 3,741 to 4,607 ms (median 4,070).
The slow fan and cold capital plan warrant attention on the laptop.
Sorting 75,000 rows took 111, 66, 85, 50, 70, 66, 83 ms. Filtering took
75, 50, 32, 66, 48, 34, 67 ms. ANGLE Vulkan SwiftShader drag callbacks
ran at 23.2–34.9/s and zoom at 19.4–35.5/s. Largest p95 gap 150 ms.
Handler time up to 2 ms excludes asynchronous completion.

Separate three-slot memory pass, maximum sampled V8 used plus backing
storage in decimal MB by operation across visits. A dash means no sample.

| Operation | Engine | Forecast | Blob |
|---|---:|---:|---:|
| Open | 301.53 | — | — |
| Named save | 307.35 | — | 91.64 |
| Plan | 205.19 | 148.00 | — |
| Fan | 205.19 | 182.71 | — |
| Continue | 227.45 | 107.18 | — |
| Concurrent Plan | 181.42 | 107.18 | 44.93 |

76 engine, 38 forecast, three blob and four unnamed samples, four
confirmed exits during sampling. A busy worker delays replies before
the next 100 ms wait. Short-lived workers and native allocations may
be missed. Discard this pass's timings. No hardware or peak certification.

## Full forward stability and concentration

The prescribed command exited 0 in 2,307 seconds of reported panel time.
It ran the idle, nonlending chair with county clearing for 30 independent
economies of 4,249 banks, July 2026 through June 2046. All 7,200 closes
checked invariants, including resolutions. This exercise began during the
review. Later transaction corrections concern discretionary player issues,
parent splits and dividends absent here. The current-rate refactor preserves
ordered sums. The panel does not time the engine.

Checked all 600 ordered H5 rows and their Capital companions, annual printed
rows and 1,387 dated resolution details. Each seed has 20 years of 12 policy
and credit observations. Open banks roll forward exactly. Recomputed pretax
less tax, provisions less net charge-offs, mean-stock ROA, NIM, the margin
bridge to year one and cohort fee totals. Each placement has a unique
bank and filing date within its economy. Verified annual filing, three-month
resolution, shortfall to target at filing, fills within requested dollars,
4% rounded costs, no dilution on failed offers and dilution no higher than
20%. Rebuilt each window through its two-year aftermath, clipped to the
panel. SHA-256 of the H5 JSON payloads in order with LF, as in the
[prior audit](phase_75_stage_10.md#full-forward-stability-exercise),
is `18b57d4c5ad5d03dba2de103f82a4e62bff661d75bcf2c0592822c90cc9c0cf7`.

**Held tests passed.** Quiet years averaged 364 / 336 = 1.0833 against six.
Worst annual counts in 58 mild windows had median 2 and maximum 5.
The 15 moderate windows had median 3 and maximum 18. Both maxima were
below 50. All held efficiency cohorts stayed within five points. Under
$100M, outside this gate, years 17–20 were 79.3%, 79.7%, 80.4% and 81.0%.
The following uses the worst active severity each July–June, then aftermath
if either previous year had a recession. These five classes are disjoint.
Decades are another partition. Ratios are equally weighted by seed-year.
NCO uses closing loans. The maxima in this table refer to the year class,
which differs from counting all years in each recession window.

| Class | Years | Closures | Mean | Max | NIM % | ROA % | Efficiency % | Peak NCO % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | 600 | 1,387 | 2.312 | 252 | 3.553 | 1.401 | 55.05 | 4.453 |
| Quiet | 336 | 364 | 1.083 | 5 | 3.587 | 1.473 | 54.75 | 0.910 |
| After | 119 | 814 | 6.840 | 252 | 3.514 | 1.431 | 54.99 | 4.453 |
| Mild | 107 | 122 | 1.140 | 5 | 3.550 | 1.309 | 55.47 | 1.633 |
| Moderate | 28 | 53 | 1.893 | 7 | 3.368 | 1.029 | 56.63 | 1.984 |
| Severe | 10 | 34 | 3.400 | 13 | 3.449 | 0.656 | 57.12 | 2.535 |
| 1–10 | 300 | 665 | 2.217 | 63 | 3.482 | 1.350 | 55.19 | 3.421 |
| 11–20 | 300 | 722 | 2.407 | 252 | 3.625 | 1.452 | 54.92 | 4.453 |

**Game draws, 6.13.7.** Housing on seeds 13 and 16 peaked at 98 and 252
(previously 105 and 267), inflation on 19 at 63 (60), CRE on 24 at 83 (86)
and pandemic on 30 at 1 (3). Seed 13 is right-censored. Seed 16 recorded
4, 146, 252 and 5 failures in years 11–14. Loss rates peaked in year 12,
then 252 of 4,082 open banks closed and 501 were problem banks in year 13.
Across that seed 425 closed, versus 460 before, costing $17.486B. A $43.5B
liquidity failure with no buyer cost about $4B despite an earlier partial
raise of $85.55M net and a subsequent failed subscription. Preserve the
separate forced test and the prohibition on initiating ordinary runs in
forecasts, backtests and forced macro scenarios under 5.9.14.

**Capital and resolution.** The 17,094 offers produced 12,626 settlements
(10,680 partial, 1,946 full) across 6,951 seed/issuer pairs. Gross
$2,558,285,872,721 less $102,331,434,911 gave $2,455,954,437,810 net
summed over independent economies. Mean modeled dilution on filled books
12.912%, range 2.206–20%. The largest gross was $54.408B on seed 26,
index 480, month 219. 3,280 lacked subscriptions, 1,176 closed or lost
eligibility or positive residual capital, and 12 recovered without funds.
In seed 16's worst year 1,512 of 2,048 offers funded. Supply is conditional
on solvency, supervision, losses and the market. It cannot reopen a bank.

Compared to 7.5, closures fell **171** (33 in the first decade and 138
in the second), including 91 fewer quiet-year failures (455, then 364).
All 30 seeds ended with more banks. Capital failures fell from 849 to 752
and liquidity failures from 709 to 635. The Phase 8 ratings and placement
paths affect funding, retained capital, subsequent lending and rival
offers. The Stage 13 matched Consumer control directly demonstrated changed
failure dates and one fewer closure. The full comparison spans more than
one change. It cannot identify 171 individually rescued banks. Even here
only about 0.054% of opening banks closed per year. No conclusion about
3–4% turnover including voluntary M&A and new charters follows.

1,350 whole-bank sales, 30 insured transfers and seven payoffs. 171 with
loss sharing, 37 before marketing and zero systemic exceptions. **Failed
assets rose** from $2,363.5B to $3,117.1B while fund cost fell from $28.3B
to $24.86B ($193.7B payoff comparison). Two large liquidity failures at
shipped index 103 account for $1,080.9B. Seed 7, month 201, $585.7B, three
bids, whole-bank transaction with cost rounding to $0.0B. Seed 21,
month 216, $495.2B, no bids, payoff costing about $0.2B. Its one and two
respective applications netted zero. The last was filed the month of
failure. Do not infer that a large payoff is operationally realistic.
Keep the existing resolution limitations and 6.13.8 visible.

**Earnings and concentration.** NIM 2.629–4.479%, ROA −0.421–2.024%.
Seven high margins and 198 high returns (57 then 141, versus 199 total
in 7.5). No low-side misses at the industry level. Seed 25 peaked in
ROA in year 15 and margin in year 20. Keep fee outliers in totals. The
opening $1–3B group averaged 1.931% ROA. In FAILURES-4 year 20 that
group earned 3.545% and five banks (indices 4152, 2931, 1025, 2851,
2544) produced **83.032%** of $100.879B of fees, including $65.840B at
4152 alone. Preserve the 7.5 finding of **82.94%** on its own revision.
This remains a persistent earnings risk.

From year 1 to 20, cross-seed mean assets rose from $26.72T to $59.84T,
loans $14.21T to $31.48T, securities $5.69T to $18.50T and deposits
$21.24T to $50.96T. Mean leverage rose from 9.264% to 10.740% and mean
tenth-percentile leverage from 9.115% to 9.434%. Lowest annual aggregate
7.287%, lowest tenth percentile 5.411%. Median county HHI averaged
1,764.52 initially and 1,764.66 finally. Largest one-year move 15.64.
Mean p90–p10 checking spread fell 238 to 217 bp, small/large time rose
127/125 to 146/143. The largest spread on any line was 328.21 bp.
Paid rates stayed within 0–12.478%, including funding premiums. Maxima
exceeded 12% on checking in 153 years and small/large time in 53/52.
No fitting, exclusions or relaxation of diagnostics.

### Seed reconciliation

The peak column covers the entire seed. Prior is the Phase 7.5 count.
Net is placement cash in billions. Final columns give each flagged year.

| Seed | Prior | Closed | Change | Peak | Open | Filed | Funded | Net $B | ROA >1.5% | NIM >4.2% |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| 1 | 21 | 19 | -2 | 5 | 4230 | 195 | 131 | 108.263 | 3,6,9,10,11,14,16,17,18,19,20 | — |
| 2 | 29 | 23 | -6 | 5 | 4226 | 227 | 163 | 2.139 | — | — |
| 3 | 28 | 21 | -7 | 5 | 4228 | 305 | 235 | 18.914 | 5,14,17,18,19,20 | — |
| 4 | 23 | 18 | -5 | 5 | 4231 | 149 | 109 | 135.226 | 8,9,14,15,16,17,19,20 | — |
| 5 | 24 | 21 | -3 | 5 | 4228 | 230 | 156 | 155.335 | 2,4,8,10,11,13,14 | — |
| 6 | 27 | 21 | -6 | 5 | 4228 | 209 | 136 | 6.591 | 5,6,9,10,13,14,16,18 | — |
| 7 | 53 | 51 | -2 | 18 | 4198 | 1464 | 1181 | 360.333 | 13,14,15,16,17,18,19,20 | — |
| 8 | 31 | 23 | -8 | 5 | 4226 | 197 | 148 | 2.112 | 9,10,11,12,14,15,16,19 | — |
| 9 | 30 | 25 | -5 | 5 | 4224 | 253 | 175 | 13.812 | 10,11,14,15,16,18 | — |
| 10 | 26 | 20 | -6 | 5 | 4229 | 184 | 125 | 4.170 | 5,11,16,17,18,19,20 | — |
| 11 | 28 | 23 | -5 | 5 | 4226 | 274 | 200 | 118.487 | 7,8,11,15,16,18,19 | — |
| 12 | 23 | 19 | -4 | 5 | 4230 | 176 | 120 | 84.118 | 2,7,10,11,12,13,15,16,17,18,19,20 | 16,17,18 |
| 13 | 142 | 131 | -11 | 98 | 4118 | 1066 | 579 | 61.782 | 3,14,15,16,18 | — |
| 14 | 24 | 17 | -7 | 5 | 4232 | 280 | 233 | 6.168 | 4,5,7,9,11,13,14,15,16 | — |
| 15 | 28 | 21 | -7 | 5 | 4228 | 261 | 204 | 10.976 | 4,5,15,16 | — |
| 16 | 460 | 425 | -35 | 252 | 3824 | 5353 | 4161 | 548.166 | 14,19 | — |
| 17 | 21 | 18 | -3 | 5 | 4231 | 169 | 120 | 1.503 | 2,8,9,10,12,13,14,17,18,20 | — |
| 18 | 27 | 25 | -2 | 5 | 4224 | 220 | 121 | 108.082 | 6,7,9,10,12,13,14,15,16,17,19,20 | — |
| 19 | 111 | 109 | -2 | 63 | 4140 | 1441 | 1022 | 65.510 | 8,9,10,12,13,14,15,16,18,19,20 | — |
| 20 | 22 | 18 | -4 | 5 | 4231 | 143 | 97 | 3.454 | 5,9,11,12,14,17,18,20 | — |
| 21 | 40 | 38 | -2 | 7 | 4211 | 588 | 466 | 174.214 | 4,7,16,17,18,19,20 | — |
| 22 | 25 | 21 | -4 | 5 | 4228 | 176 | 122 | 1.459 | 8,17 | — |
| 23 | 27 | 23 | -4 | 5 | 4226 | 212 | 153 | 5.023 | 10,13 | — |
| 24 | 126 | 120 | -6 | 83 | 4129 | 1488 | 1084 | 90.764 | — | — |
| 25 | 34 | 31 | -3 | 6 | 4218 | 562 | 441 | 27.241 | 15,16,17,18,19,20 | 18,19,20 |
| 26 | 27 | 21 | -6 | 5 | 4228 | 353 | 287 | 192.310 | 5,20 | — |
| 27 | 25 | 20 | -5 | 5 | 4229 | 184 | 124 | 1.637 | 3,6,17,20 | — |
| 28 | 25 | 22 | -3 | 5 | 4227 | 177 | 120 | 122.705 | 4,11,13,14,15,16,17,18,19 | — |
| 29 | 28 | 24 | -4 | 5 | 4225 | 300 | 232 | 8.432 | 9,14,16,17,20 | — |
| 30 | 23 | 19 | -4 | 5 | 4230 | 258 | 181 | 17.029 | 5,8,9,10,11,12,13,14,15,16,19,20 | 15 |

## W13 and strict verification

The Stage 14 chain's 177 ms forecast exceeded 150 ms despite passing the
stage allowance. Profiled 80 full 24-month forecasts on the ten-year
export. Of 10,060 samples on forecast stacks, 1,759 included month-end
valuation and 1,035 included earning power. Other work included credit
(2,024), collateral, rating inputs and runoff. Counts overlap. The
profile is for locating work and cannot explain a particular past spike.
The old calculation created separate work arrays and repriced subsets.
8.15.5 shares the current-rate pass and writes directly to each runoff
offset. Generated mixed fixed, floating, exempt and deposit books tie
exactly to separately priced positions. The complete serialized forecast
before and after had the same SHA-256,
`81fc882c8b3042e7a5bd6135e1110b99853940e16197c50732d7f779fdd0c215`.
No change to horizons, accounting, RNG, validation, samples or budgets.

### First comparisons

Alternated `pnpm sim:run --months 120 --budgets --strict` starting with
the verified Stage 14 worktree, one process at a time after diagnostics.
All six exited 0 with hash `ee91dc36d1171c53` and a displayed 25.2 MB.
Each forecast and preview observation is an invocation median of 15.
Compare medians across the three invocations (rounded CLI ms).

| Revision | Mean month | Max quarter-end | Forecast | Preview |
|---|---|---|---|---|
| 987b8715 | 265 / 249 / 266 | 547 / 510 / 432 | 123 / 116 / 128 | 143 / 133 / 135 |
| Initial Stage 15 | 261 / 260 / 256 | 399 / 472 / 441 | 108 / 136 / 128 | 159 / 142 / 158 |

Forecast 123 → 128 ms (+4.07%), preview 135 → 158 ms (+17.04%).
Both pass the 20% threshold. The preview margin is thin. Individual
candidate samples ranged from 99.00 to 192.66 and 125.31 to 262.34 ms.
Do not infer a consistent end-to-end speedup from the local optimization.
The prior stage's isolated results and full chain measured different runs.


The first `pnpm verify --acceptance` exited 1 after 521 s (11 of 12
attempted steps passed, including 2,093 unit cases). Mean month 282 ms,
slowest quarter 493 ms and compressed save 25,183,666 bytes. Forecast
median **157.94 ms**, preview 172.51 ms. The chain stopped before browser
execution. A discovery listing cannot supply the missing passes.

| First chain | All samples, ms, in run order |
|---|---|
| Forecast | 157.94, 175.22, 136.19, 142.64, 161.57, 191.57, 151.50, 165.04, 138.49, 147.16, 134.66, 187.96, 141.69, 173.87, 162.55 |
| Preview | 172.51, 187.78, 171.88, 181.07, 191.12, 160.13, 163.60, 273.57, 149.75, 151.45, 143.54, 174.72, 175.31, 174.05, 155.45 |

Profiled the full industry run with the same switches as that step. The
medians in that diagnostic were 126 and 152 ms. Of 3,499 samples on
forecast stacks, 778 included credit, 470 closing valuation and 166
prepayment speeds. 8.15.8 uses one scratch row for current income,
calculates the zero-gap refinancing point once per product, skips unused
burnout inputs at nonpositive gaps and builds the same exact powers of
two once per module for deterministic exp. Preserve both scaling steps.
Do not reuse mutable results across calls. The full forecast again matched
the SHA-256 above. All 41 targeted checks passed, including both sides of
refinancing, every exponent split and mixed-book income. These changes
only remove work. The long stability panel and tours preceded the
last performance changes.

### Second comparisons

| Revision | Mean month | Max quarter-end | Forecast | Preview |
|---|---|---|---|---|
| 987b8715 | 271 / 277 / 269 | 458 / 473 / 483 | 147 / 140 / 143 | 168 / 178 / 193 |
| With 8.15.8 | 263 / 255 / 261 | 544 / 488 / 452 | 145 / 115 / **170** | 157 / 147 / 154 |

Forecast 143 → 145 ms (+1.40%), preview 178 → 154 ms (−13.48%).
The third candidate still failed the absolute limit (exit 1, median
169.97 ms, samples 182.58, 183.74, 169.97, 152.57, 185.81, 187.33,
149.70, 129.24, 181.32, 161.89, 144.80, 139.57, 220.25, 179.09,
143.74). The other five exited zero. All six hashes agreed.

Traced another strict miss with profiling enabled (154 ms). Credit
accounted for 835 of 4,181 samples on forecast stacks. V8 repeatedly
left the optimized inner loop in `addLifetimeLosses`. 8.15.9 records
nonzero cells in the existing horizon pass, then visits those cells in
the same order. Clear the six loss output arrays contiguously, including
loans that ran off. Scratch is local to allowance work. No balance,
probability, scenario, payment, rounding or horizon change.

Compared the previous and revised credit functions directly on an
invented vintage replay with staggered new lending. After each of 180
months, set the cycle to 0, 0.6, −1 and 1.5 in turn, stress clipped
to [0,1], amplification 1.1 and weight 0.7. All 720 rate-array and
funded/unfunded comparisons were exact. Four alternating batches of 350
evaluations took 1,727/1,550/1,675/1,720 ms before and
1,603/1,575/1,715/1,646 after. A small median difference with overlap.
The forecast SHA-256 still matched. All 49 targeted credit cases passed,
including emptying and refilling the book with reused work.

### Comparisons with 8.15.9

| Revision | Mean month | Max quarter-end | Forecast | Preview |
|---|---|---|---|---|
| 987b8715 | 261 / 306 / 313 | 553 / 749 / 652 | 135 / **154** / **172** | 147 / 199 / 198 |
| With 8.15.9 | 275 / 256 / 294 | 594 / 514 / 596 | **169** / **153** / **173** | 170 / 178 / 178 |

Only the first control exited zero. The other five exited 1 on the
forecast alone. The 8.15.9 medians were 168.81, 153.08 and 173.02 ms.
All six retained `ee91dc36d1171c53` and displayed 25.2 MB.
The relative W13 comparison passed, 154 → 169 ms (+9.74%) for the
forecast and 198 → 178 ms (−10.10%) for the preview. The absolute
150 ms budget was missed repeatedly, including by the control.
Local isolation cannot guarantee constant host speed. Treat this as
a performance risk even with a passing chain. A faster credit kernel
on a constructed book does not establish a faster complete projection.

### Final strict verification

`pnpm verify --acceptance` exited 0 in 873.937 s. The local summary
identifies `987b8715` plus working changes. **14/14** passed. The independent
Vitest and Playwright discoveries and `node tools/partitions.ts --local`
also exited 0. The latter reconciled exactly one pass for each of **2,096**
unit and property cases in 157 files and **88** browser cases in 11 files.
The earlier chain has no browser result.

| Strict measure | Result | Limit |
|---|---:|---:|
| Full industry mean month | 271.10 ms | 1,500 ms |
| Maximum quarter-end | 493 ms | 3,000 ms |
| 24-month forecast | 115.39 ms | 150 ms |
| Paired 12-month preview | 144.66 ms | 300 ms |
| Compressed 120-month game | 25,183,666 bytes | 40,000,000 bytes |

Each median uses 15 timed runs. The summary rounds to 115 and 145 ms.
Inspection of both chains' logs found the same financial checkpoints and
calibration results apart from elapsed times. No replay difference at 24
or 120 months (`f50678049cc7117f`, `ee91dc36d1171c53`). All nine portable
requirements ran locally within acceptance, the eight calibration layers
and the shipped replay with both ordered hashes, profit, invariants and
size. No separate release workflow was dispatched and no release published.
The push check independently reconciles discovery across shards.

* Both historical backtests passed. The agents replay compared 3,973
  banks. Aggregate assets −3.8%, loans −2.8%, deposits −1.9%, equity
  +0.6%, net interest income +3.1%. The deposit history retained middle
  rising and falling betas of 0.39 and 0.24 versus 0.36 and 0.20.
  Keep the checking differences. Credit products and families stayed
  in band. The two marked opening values were community NIM 3.66% versus
  3.81% and ordinary ROA 1.27% versus 1.37%.
* 4,230 surviving banks at ten years. Two of 4,249 opening banks were
  exposed to ordinary runs. Forced runs affected 19 banks with $565B
  deposits and $396.7B outflows. Five ended on emergency borrowing.
  The separate severe recession closed 9, 75, 104 and 28, 216 total
  (worst year 2.45%). Peak annual loan loss rate 3.12%. The three
  short failure paths closed 51 banks with $7.1B in assets.
* Preserve the five high returns and 78.5% smallest-bank efficiency in
  the short failure check and the four marked operations rows. Consumer
  efficiency met its peer band in all seven measured years. Keep the
  build size warning. No threshold or test was weakened.

<details>
<summary>Strict candidate samples in order, milliseconds</summary>

The Stage 14 CLI reports only medians. The first failed chain is above.

| Revision and run | Measurement | Samples |
|---|---|---|
| Initial 1 | Forecast | 174.95, 165.94, 147.62, 121.56, 155.48, 105.88, 107.23, 107.64, 102.38, 103.68, 104.36, 105.82, 108.24, 113.70, 99.00 |
| Initial 1 | Preview | 136.41, 262.34, 149.43, 159.60, 163.16, 165.20, 165.45, 138.52, 140.02, 138.76, 159.59, 154.58, 173.72, 150.40, 158.91 |
| Initial 2 | Forecast | 145.14, 137.37, 192.66, 140.05, 157.51, 115.30, 147.53, 156.27, 135.61, 114.10, 108.41, 119.00, 126.44, 105.49, 128.74 |
| Initial 2 | Preview | 154.92, 137.36, 139.07, 143.13, 145.75, 132.87, 144.03, 147.97, 153.37, 142.19, 130.73, 148.25, 139.82, 137.20, 125.31 |
| Initial 3 | Forecast | 137.78, 127.86, 116.42, 130.02, 146.70, 109.97, 112.22, 110.32, 102.13, 109.72, 116.12, 139.41, 147.51, 168.07, 162.36 |
| Initial 3 | Preview | 258.14, 167.03, 158.13, 159.21, 175.23, 170.00, 170.80, 144.33, 146.06, 145.20, 157.62, 149.88, 143.07, 167.00, 149.92 |
| 8.15.8 1 | Forecast | 145.06, 149.63, 169.27, 185.67, 143.00, 150.29, 156.49, 163.45, 178.40, 114.86, 120.64, 118.49, 127.02, 121.68, 137.08 |
| 8.15.8 1 | Preview | 189.89, 172.09, 169.38, 159.17, 183.66, 146.50, 143.50, 143.16, 146.81, 162.47, 156.59, 149.35, 157.24, 173.01, 139.59 |
| 8.15.8 2 | Forecast | 138.18, 131.52, 134.34, 126.14, 130.50, 110.65, 114.11, 115.51, 109.28, 114.90, 109.53, 111.92, 122.54, 113.50, 114.74 |
| 8.15.8 2 | Preview | 144.33, 165.13, 173.05, 137.79, 153.58, 128.65, 164.79, 142.14, 170.09, 146.77, 128.37, 160.47, 177.97, 131.56, 141.66 |
| 8.15.8 3 | Forecast | 182.58, 183.74, 169.97, 152.57, 185.81, 187.33, 149.70, 129.24, 181.32, 161.89, 144.80, 139.57, 220.25, 179.09, 143.74 |
| 8.15.8 3 | Preview | 184.83, 166.75, 164.18, 174.07, 172.99, 147.93, 151.34, 149.92, 149.60, 146.77, 154.42, 149.33, 146.31, 155.48, 156.22 |
| 8.15.9 1 | Forecast | 202.68, 171.81, 191.16, 223.49, 168.81, 170.19, 176.68, 133.93, 135.33, 174.06, 130.80, 130.70, 145.84, 132.40, 154.94 |
| 8.15.9 1 | Preview | 190.42, 175.75, 166.81, 164.38, 195.51, 170.01, 171.37, 181.58, 176.52, 160.50, 158.02, 160.01, 147.64, 154.92, 180.14 |
| 8.15.9 2 | Forecast | 166.72, 184.59, 155.88, 161.38, 169.64, 161.22, 154.16, 152.66, 141.91, 153.08, 140.10, 145.37, 150.42, 147.15, 143.10 |
| 8.15.9 2 | Preview | 185.85, 185.82, 179.36, 159.65, 181.90, 155.76, 170.93, 178.05, 173.76, 177.86, 180.98, 169.92, 161.89, 186.61, 172.06 |
| 8.15.9 3 | Forecast | 195.38, 184.86, 182.62, 203.65, 184.15, 172.60, 162.71, 173.02, 175.48, 201.88, 169.60, 139.61, 137.59, 122.39, 129.23 |
| 8.15.9 3 | Preview | 172.66, 178.16, 227.42, 235.69, 228.98, 163.40, 176.22, 171.94, 179.29, 204.08, 210.82, 169.83, 180.91, 174.79, 156.01 |
| Strict chain | Forecast | 136.60, 140.17, 115.39, 124.60, 122.61, 116.29, 109.33, 114.83, 111.60, 104.26, 103.78, 105.49, 99.39, 116.07, 145.79 |
| Strict chain | Preview | 144.26, 165.35, 148.63, 135.93, 145.19, 144.66, 159.33, 132.31, 142.07, 152.56, 150.07, 136.74, 123.37, 240.22, 138.62 |

</details>

**Recommendation.** Accept the software evidence conditionally. Keep
Phase 8 open for W12 and 01 §8. Recheck forecast variability on the
reference machine with the same strict command. Preserve failed
comparisons, the two source and modeling cautions on financing and FDIC
verification, and the earnings and concentration outliers. No approval
to start a later phase or launch follows from these results.

## Reference environment closeout

**18 December 2026 · Stage 15 only.** Started clean on `de-novo`
at the verified remote `3a1d60ff2940a5e01468c8e1a10d1be9f765a0e5`.
All six [push jobs](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50219185397)
passed. The [consolidated log](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/50219185397/job/154883806329)
confirms 2,096 Vitest and 88 Playwright cases passed exactly once.

**Continue conditional acceptance.** The available machine was a Debian
13 x64 VM, EPYC 9V74, five logical CPUs with a four-CPU quota, 16 GiB limit,
Node 24.22.3, pnpm 12.26.0 and Chromium 156.0.8078.79. No Windows Edge
host or reference laptop was attached. No `/dev/dri` device. Neither
[reference exercise](#reference-work) can be signed off. The earlier
Linux captures, local transfer, callback rates and memory samples remain
diagnostics. Keep P75.10.22 open and withhold launch.

**Procedure corrections (8.15.10).** Reconciled the capture names in
`visual.spec.ts` against the tracked PNGs. Each theme requests 141
comfortable, six compact and six touch views. All 106 existing names
recur, 200 additional, zero expected removals. No images approved or
changed. In [W12](../../denovo/README.md#windows-edge-reference-refresh-w12)
check both tour executables because a failed Edge launch can fall back
to Chrome. The [laptop commands](../../denovo/README.md#accelerated-laptop-evidence-01-8)
now enable the profile's optional Corporate path, separate recovery from
timing and explain when to capture Network evidence before automatic exit.
These Windows instructions still require execution on the named machines.

### Forecast variability on the cloud machine

Ran the strict W13 command serially in alternating order. The detached
control and working tree had identical simulation, tooling and shipped
data (`2026-06-30-ba8e91da0b`). This tests run-to-run variation. Each
invocation exited 0 with `ee91dc36d1171c53` and 25.2 MB displayed.
Times in ms, medians recalculated from the 15 printed samples per metric.

| Run | Mean month | Max quarter-end | Forecast | Preview |
|---|---:|---:|---:|---:|
| control 1 | 230.97 | 686 | 97.84 | 121.65 |
| candidate 1 | 219.42 | 408 | 113.25 | 124.92 |
| control 2 | 228.41 | 468 | 103.51 | 165.32 |
| candidate 2 | 234.42 | 456 | 106.00 | 128.44 |
| control 3 | 228.85 | 465 | 116.43 | 128.38 |
| candidate 3 | 243.54 | 415 | 127.87 | 142.44 |

Median forecast 103.51 to 113.25 ms (+9.41%), preview 128.38 to
128.44 ms (+0.05%). Both below 20%. Two of 90 forecast samples exceeded
150 ms, both in candidate 3. Control 2 had a cluster of slower previews.
No isolated median failed here. No timing change can be attributed to
an engine edit. Preserve the first 157.94 ms chain and all five misses
in the last Stage 15 comparison. Repeat against `3a1d60ff` on the
otherwise idle laptop before resolving the risk.

<details>
<summary>Closeout W13 and strict chain samples in execution order, ms</summary>

| Run | Metric | Samples |
|---|---|---|
| control 1 | Forecast | 114.33, 113.92, 101.38, 104.50, 100.14, 94.89, 97.84, 96.32, 94.66, 100.57, 94.68, 92.90, 92.24, 96.12, 102.62 |
| control 1 | Preview | 139.35, 150.08, 133.75, 135.34, 127.15, 131.37, 120.87, 119.41, 117.86, 117.79, 117.64, 116.11, 118.47, 121.65, 132.11 |
| candidate 1 | Forecast | 113.25, 109.61, 116.93, 110.53, 116.58, 116.06, 113.94, 115.25, 103.40, 136.51, 108.06, 103.69, 114.59, 107.20, 102.88 |
| candidate 1 | Preview | 141.05, 146.45, 139.04, 136.35, 132.73, 124.63, 128.35, 125.26, 124.68, 124.92, 123.46, 121.73, 122.48, 122.18, 123.41 |
| control 2 | Forecast | 112.71, 111.70, 107.24, 108.10, 109.03, 100.74, 103.51, 102.68, 95.72, 108.56, 96.21, 95.22, 96.52, 102.06, 126.83 |
| control 2 | Preview | 139.62, 147.33, 163.29, 141.57, 138.18, 139.82, 158.61, 165.32, 252.64, 202.79, 184.94, 239.45, 239.93, 218.09, 177.16 |
| candidate 2 | Forecast | 117.00, 114.80, 104.60, 103.79, 106.56, 128.46, 115.16, 110.11, 99.40, 116.96, 103.55, 102.98, 106.00, 101.12, 102.04 |
| candidate 2 | Preview | 234.54, 123.92, 133.05, 128.44, 143.05, 124.15, 123.23, 118.83, 119.58, 125.64, 133.80, 134.07, 129.14, 145.15, 120.01 |
| control 3 | Forecast | 132.76, 127.20, 120.14, 116.43, 138.49, 109.73, 108.72, 117.33, 134.37, 113.02, 107.47, 132.35, 108.83, 115.85, 109.08 |
| control 3 | Preview | 162.49, 148.37, 170.20, 140.77, 146.59, 124.77, 126.35, 124.20, 128.38, 126.75, 139.28, 124.74, 126.80, 124.79, 143.30 |
| candidate 3 | Forecast | 157.19, 145.72, 146.48, 135.34, 123.81, 125.03, 127.87, 139.52, 106.23, 126.33, 115.21, 116.59, 117.90, 163.95, 133.20 |
| candidate 3 | Preview | 198.83, 152.80, 198.83, 179.50, 160.43, 178.35, 143.95, 130.63, 141.74, 134.50, 135.82, 138.21, 140.21, 139.30, 142.44 |
| Strict chain | Forecast | 142.73, 130.59, 114.87, 128.17, 118.08, 121.83, 124.51, 229.37, 124.85, 110.29, 106.48, 188.04, 122.80, 114.49, 120.16 |
| Strict chain | Preview | 147.57, 130.55, 146.20, 140.93, 139.27, 128.09, 198.83, 119.70, 118.32, 121.40, 120.39, 132.80, 138.76, 129.70, 131.71 |

</details>

### Strict replay and financial checks

`pnpm verify --acceptance` exited 0 in 795.656 s. All 14 steps passed.
The summary identifies `3a1d60ff` with documentation edits, four
available CPUs, the pinned tools and data above. Independent discovery
and `node tools/partitions.ts --local` confirmed 2,096 Vitest cases
in 157 files and 88 Playwright cases in 11 files passed exactly once.
All nine portable requirements ran in the chain. No release dispatched.

The replay averaged 260.15 ms per month with a 908 ms
maximum quarter-end. Forecast and preview medians were 122.80 and
131.71 ms. Forecast samples 8 and 12 reached 229.37 and 188.04 ms.
The compressed save was 25,183,666 bytes. Both ordered hashes matched.
Recomputed year-five ROA from the logged income and mean assets
(1.267%). Matched quarter income through month 36 of $83,967.34,
month 45 release $418,219.50, cumulative income $9,100,942.66,
assets $383,329,667.81 and CET1 $37,600,942.66 to the original Consumer path.

All eight layers passed including both historical backtests. The
3,973-bank comparison and deposit betas reproduced the earlier results.
Player interest checking still shows 0.53 rising and 0.42 falling
against 0.11 and 0.02 filed. Retain the two opening misses, five high
returns, smallest-bank efficiency observation, four marked operations
rows and build size warning. Re-summed the existing 30 seed rows above.
Each reconciles opening banks less closures to survivors, with 1,387
closures and 12,626 funded of 17,094 filed in total. No change to game
logic, data or pins. The six strategies, severe plan and full stability
panel remain the Stage 15 results.

### Supplemental Linux browser checks

The browser suite compared fixture balances, voting interests and capital
gaps with engine results. It exercised the density matrix, focus and
worker recovery. Pixel comparison was disabled on Linux as specified.
Both fresh shipped-data tours exited 0 with 106 captures apiece and no
reported console errors or uncaught exceptions. Reviewed contact sheets
and enlarged both September 2027 cash-flow reports. In each, liabilities
plus equity equaled assets, August closing cash became September opening
cash and both months' flows reconciled to the cent. September closed at
$3,070,691.90 in Vault and $3,075,982.80 in Ledger on different games.

The isolated 75,000-row fixture exited 0. Sort times were 60, 34, 34,
50, 50, 50, 50 ms and filter times 30, 33, 49, 134, 33, 33, 33 ms.
No game defect reproduced in these checks. The [reference work](#reference-work)
remains outstanding in full.
