# Phase 7.5 independent validation · 15 December 2026

**Recommendation — keep Phase 7.5 open.** The original loss of committed decisions
and missed forecast failures no longer reproduce. Five additional issues were
reproduced and corrected below. Windows Edge reference review and accelerated
laptop acceptance are still required. No Phase 8 authorization or launch follows.

**Subsequent review.** The H3 disposition below concerns the implemented
P75.4 rules and the reconciliation performed here. A separate review questioned
whether each return has enough taxable income to support the recognized assets.
The [financial closeout](phase_75_financial_closeout.md) supersedes the H3 disposition
and records the subsequent H2 results and reference deadline.

## Scope and controls

Started development on clean `de-novo`. HEAD, the fetched branch and live remote
were [a17f400d94edc9b8df704f15a22ebb742f9c6cb5](https://github.com/CHarrisInvest/Bank-Analyzer/commit/a17f400d94edc9b8df704f15a22ebb742f9c6cb5).
The [starting check](https://github.com/CHarrisInvest/Bank-Analyzer/actions/runs/49381078136/job/151981630308)
confirmed 977 + 829 unit and 36 + 36 browser passes, each discovered case once.
Compared [27](27_development_assessment.md) and [28](28_assessment_validation.md)
with the implementation, experiments and current gates. The [Stage 8](phase_75_stage_8.md)
and [Stage 10](phase_75_stage_10.md) records supply historical comparisons.

All commands below start in `denovo/`. Used shipped `2026-06-30-ba8e91da0b`,
the six existing strategy cases and invented fixtures. No raw inputs, new
financial assumptions, re-pins, migrations, ordering changes or CI edits.
Measurements used Debian 13.7 x64, AMD EPYC 9V74, four CPU quota, 16 GiB
limit, Node 24.22.3 and pnpm 12.26.0. Keep these results machine-specific.

## New findings and corrections

| Severity and decision | Reproduction and impact at the starting revision | Recommendation and result |
|---|---|---|
| High · C1/M1 · P75.10.11 | In `save.test.ts`, pack three completed months with a different header bank or status. Separately use an active bank with a failure, or a failed bank with no record, a stale month or an unknown cause. All six loads succeeded with valid body fingerprints. A file could misidentify a bank or leave the UI without a coherent terminal record. | Reject as corrupt at load. Check both names against the header, status and the last completed month and cause. Two new tests first failed, then passed. Valid v57 files retain their bytes. This detects inconsistency and offers no authentication guarantee. |
| Medium · C1/M6 · P75.10.12 | Run the Doomed Bank case in `risk.spec.ts`. The closing dialog showed February 2027. The banner, list and accessible Load action said March, suggesting another month of operation. The same next-turn date fed the default name and current export. | Show the actual close for failed banks. Keep the stored calendar, manually chosen names and active-bank dates intact. The extended test failed first, then agreed across dialog, banner, list, accessible name, default and downloaded YYYY-MM. |
| Low · M6 · P75.10.13 | With that slot open in Settings, “Compatible” stranded its last letter in both themes. The text range had two line boxes at the standard viewport, making status harder to scan. | Wrap dates and long names, preserve compatibility words and allow local horizontal scrolling. Measured one line after correction. The browser regression checks the short row. Recheck both lists with large text in Edge. |
| Medium · M6 · P75.10.14 | After the first strict run, enlarge the title to 200% and Tab from Load through Delete. The name took ten lines and the focused Delete button had only 14.45% intersection with the viewport. Waiting 500 ms did not reveal it. Touch also clipped Export. | Reserve space for a readable bank name and scroll the focused action and outline into view. The added assertions in `risk.spec.ts` failed on both name and visibility before correction. They now check all three buttons. |
| Medium · M6 · P75.10.15 | Return to the title with the long bank name in the Ledger touch `interface.spec.ts` case at double size. The right edge of Continue exceeded the 1280 px viewport. An unbroken button could push the date offscreen. | Let title actions wrap at the column width and retain their minimum height. The new bounds assertion failed first and passed with the change. |

Run `pnpm exec vitest run packages/sim/test/{save,forecast-closure}.test.ts`
and `pnpm --filter @denovo/web exec playwright test risk.spec.ts recovery.spec.ts interface.spec.ts`.
The checks above distinguish an invalid import from a genuine failure of the bank.

## Original findings

| Finding and severity | Reproduction, evidence and impact | Disposition and recommendation |
|---|---|---|
| C1 · Critical | `recovery.spec.ts` applies a 4.50% manual rate in August, reloads, imports a policy copy, opens July and founds elsewhere. A draft is excluded. Failed writes block switching, with retry, export and explicit discard. The store serializes changes and checks revision and game before acknowledging the transaction. | Original loss resolved. Keep the saved-revision guard and P75.10.11. A forced exit before commit can still lose the pending change. Separate tabs have no exclusive editing lock. |
| C2 · Critical | `forecast-closure.test.ts` forces final-month liquidity failure at 24, 36 and 60 months. Tests include a 12-month preview, swapped earlier/later outcomes, both causes, dynamic horizons and an already closed bank. Fan survivors fall from 50 to 14 to zero. Counting terminal balances as survivors would overstate the range. | Resolved. Retain the failing month's result, compare through the common close and count closures over all paths. Bands become null without survivors. Keep separate scenario clocks and rejection of stale replies. |
| H1 · High | `reporting.test.ts` preserves a single loss through 11 quiet closes, tests growing and missing bases, partial quarters, signed recoveries and a single municipal gross-up. The ledger reconstruction below checks the period totals behind profitability. A monthly rate and a trailing rate can differ materially. | Resolved. Keep labeled windows and separate peer and supervisory bases. Report unavailable ratios without substituting zero. |
| H2 · High | `deposit-volume.test.ts` and the paired experiment below separate the local quote from volume won. A shut counter cannot acquire. Rival and channel competition, refused funds, contraction and term retention matter to market conservation. | Original acquisition and allocation defects resolved. Retain diminishing returns, cumulative cent allocation and the local checking-beta diagnostic. No new price target. |
| H3 · High | `tax-geography.test.ts`, the tax and capital tests and the export below distinguish book footprint, explicit relief, current expense, deferred release and OCI. A home-only rate can overstate tax and obscure the source of earnings. | Resolved under P75.4.1–8. Keep separate tax bases, release criteria, true-ups and capital deductions. |
| H4 · High dependency | In `core/tick.ts`, risk and capital checks precede the corporate slot. An assumed same-close rescue could bypass failure or count cash twice. | Future work, still a prerequisite. Resolve parent and bank approvals, cash sources, settlement and effective close, independent balances, consolidated eliminations, dividends, downstream funding, fees, dilution, double leverage and too-late rescue before dependent valuation or capital markets. Preserve standalone replay. |
| H5 · High | Strategy, credit and historical evidence below shows different paths with balanced books. High returns cluster and severe housing losses remain material. | Identified posting, timing and migration defects have coverage. Keep the remaining economic diagnostics visible for later calibration. Passing the prescribed gates does not certify every tail. |
| M1 · Medium | `save.test.ts` and worker compatibility tests check version, rules, configuration, catalog order, release and ordered assets, including equal-length swaps. A different data order can reinterpret an otherwise balanced save. | Resolved with P75.10.11. Preserve W9 refusal, projection isolation and exact original export. A metadata label remains provisional until full load. |
| M2 · Medium | Compare IndexedDB traces between list markers at 3, 10 and 30 full-size saves. Reading every body would materialize about 747 MB at 30. | Resolved. All six lists read only the slots index. Keep the transactional index and three distinct rotating checkpoints. |
| M3 · Medium | Worker errors, message errors and replacement reject outstanding calls. Measure action through paint as well as computation below. A failed live command cannot safely be repeated automatically. | Explicit failures and stale results handled. Preserve retry on current forecast and reload from committed storage. Silent hangs, multi-second fan latency and unverified hardware remain risks. |
| M4 · Medium | The history fixture below checks reload, statements, forecast equality and the next close. Copying the archive for every request would penalize old games. | Forecast packets stay bounded in the fixture. Full period history still grows. Retain archival completeness and monitor long games. |
| M5 · Medium | Trace `financialPeriod`, `impactBetween`, period selectors and material cohort iteration. Repeated financial definitions or a reordered repayment pass could alter ratios or the replay. | Targeted duplication addressed. Keep regression coverage at shared calculation boundaries. Large clearing, views and loan modules still warrant careful review when rules change. No file-size rewrite. |
| M6 · Medium | Check guidance, six signed components, the separately displayed assumptions, partial horizons, changed versus applied decisions and the post-mortem. Hidden offsets could make a balanced change look inexplicable. | Calculation and explanation defects addressed, including P75.10.12–15. Keep visible caveats and chart alternatives. Windows readability and interaction review remain open. |
| M7 · Medium | Compare `tools/verify.ts`, replay pins and `tools/partitions.ts` to the actual test inventory. A green shard alone cannot exclude omitted or duplicated cases. | Preserve discovery, two unit and two browser shards, build and the consolidated check. Retain portable replay on its existing release path and machine-specific strict budgets separately. |

## Independent financial checks

### Default Consumer bank and replay

`pnpm sim:run --months 120 --save /tmp/ten.denovo --checkpoints` produced
24,901,852 bytes, version 57, SHA-256
`109c6de846b004345e09e69cbafd02d32b8812963a5787bfa970c3177281366f`.
The 24- and 120-close hashes were `00f3fbbcb76053f3` and `5ab1509f217e512c`.

I independently decoded this export outside the engine with zlib and
little-endian doubles. Read the header length at byte 5, the header from
byte 9 and the compressed payload immediately after it. In the inflated
body skip the four-byte length and JSON, round up to an eight-byte boundary,
then use each array offset, reassembling its eight byte planes. Map positions
to the header's account codes. Check opening period −1 and closes 0–119.
All 121 closing balances summed to zero in integral cents. Negated activity
in classes 4–8 and 90 matched income and class 95 matched OCI. Accounts
3210 and 3310 rolled forward including the respective direct equity moves.

| Independent calculation | Result |
|---|---:|
| Net income in operating months 34–36 | $86,073.42 |
| Credit to 9020 at month 45, valuation allowance release month | $912,450.62 |
| Year five net income divided by mean of asset balances 49–60 | 1.200718% |
| Ten-year provision | $13,990,657.36 |
| Less closing funded ACL $5,134,508.06 and unfunded reserve $373,900.86, implied net charge-offs | $8,482,248.44 |
| Income tax over 120 months | $1,401,622.22 |
| Cumulative net income | $10,807,537.90 |
| Closing assets | $386,959,298.99 |
| CET1 from $30M common plus $9,307,537.90 retained less $527,587.52 loss DTA | $38,779,950.38 |

The bank excludes −$714,360.94 accumulated OCI from CET1. The $1.5M
difference between cumulative earnings and retained earnings arises at opening.
The month-36 quarter included $7,354.69 of current tax and zero deferred
expense or release. The later month-45 credit differs from the preceding
$921,463.56 allowance because the asset changed in the release month.

At each close the change in signed balances 1620 + 1625 + 2340 exactly
offset activity in 9020 and 9520. Over ten years $3,416,480.15 current
less $2,014,857.93 deferred benefit gives the income tax above. Another
$264,215.69 benefit went through OCI. Net deferred assets ended at
$2,279,073.62. Current tax plus change in net current claims (1615 + 2330)
implies $3,254,704.57 settled and $161,775.58 net payable. For each of the
24 retained journal months the implied settlement matched actual tax cash
lines on 1120 ($1,253,438.96 total). The same months' reported assets,
pretax less tax, provision and net losses reconciled to the books.

Management flows are summed, then annualized where applicable over actual
months, using mean closing stocks. Calendar statements keep the short first
year. Management efficiency uses RI 7 divided by tax-equivalent net interest
income plus RI 5. RI 6 stays separate. Peer comparisons preserve the
available book and ending-balance bases. Recoveries can exceed gross losses.

Under 17 the California/Wyoming example with 75% California deposits and
50% California loans gives 21% + 6% × 62.5% = 24.75%. Deposits alone give
25.5%, loans alone 24%, empty books in California 27%. The earlier 19.5%
diagnostic is historical. Reviewed residuals assigned to headquarters,
municipal exemptions and carry limits, Treasury state relief, separate
loss pools, calendar true-ups, payments and refunds. The quarter-end release
requires 36 observations and positive trailing and forward tests. Forecast
income excludes the release itself from the qualifying projection.

### Deposit pricing and conservation

Run `pnpm --filter @denovo/sim exec tsx bin/deposit-volume.ts`. All six
fixed supply tests increased gains across −50, 0, 25, 50, 100 and 225 bp.
The two seeds and three locations give 36 paths at those six settings.
Each 24-month period and 12-month reset survived and reconciled by product,
kind and branch segments. I also read each period's journal before the next
advance. Add acquired balances and interest credited to opening deposits.
Subtract reported runoff and early breaks net of immediate redeposits.
All 72 differences were zero cents. H2-A rural at −50 bp, for example,
gave $13,675,149.35 − $2,402,481.01 + $75,586.48 − $59,419.32 = $11,288,835.50.

In the suburban pair, 50 to 100 bp moved mean ending deposits from
$79.12M to $79.65M as annualized funding cost rose from 2.57% to 3.15%
and mean cumulative net income fell from −$2.81M to −$3.33M. Additional
balances need not be profitable. Preserve the separate tests for growth
restraints, locked maturities, market clearing and product availability.

### Profit, credit and stability

Use `pnpm --filter @denovo/sim exec tsx bin/profitability.ts` and the same
invocation with `bin/credit-pairs.ts`. For shipped strategies use
`pnpm sim:calibrate --layer operations --markets --strategies`. Checked
560 fixture years over 98 paths and 60 shipped years. For every twelve-month
row, interest plus fees and gains less costs and provision tied to pretax,
pretax less tax to net, net divided by average assets to ROA, and net losses
plus change in reserves to provision.

| Shipped strategy | Ten-year net income | Year-five ROA |
|---|---:|---:|
| Consumer | $10,807,537.90 | 1.2007% |
| Growth | $16,506,044.55 | 0.7042% |
| Commercial | $3,619,226.79 | 1.5557% |
| Conservative | $10,832,187.79 | 1.1707% |
| Above market | $8,961,246.65 | 0.8679% |
| Manual | −$8,550,348.11 | 0.4754% |

These paths differentiate size, earnings and returns. A single seed cannot
rank strategies. Across 25 books, two seeds, four conditions, three standards
and two scales, each of 1,200 paired series had 72 successive observations.
All 86,400 pairs started their series with equal funded coverage and no entry
at origination. Independently reconciled each side's provision to net losses
and reserve movement, including the player's unfunded liability. Gross less
recoveries matched player net losses. Normalized cumulative losses at $1M
and $1B differed by less than one cent on each side.

For H5-A severe level 3 personal loans per $1M, $72,815.37 gross less
$10,921.37 recoveries leaves $61,894.00 versus $63,947.82 for the incumbent.
On H5-B mild, levels 1/3/5 give $87,331/$47,012/$20,952 versus
$81,162/$48,120/$24,520. Level 3 office CRE shows a larger difference,
$29,930 versus $18,023. Keep the [Stage 10 credit diagnostics](phase_75_stage_10.md)
including Consumer early arrears of 2.184% versus historical community medians
of 0.35–0.43%, differences of mix and timing, and loss amplification from low
bases. Continue to distinguish entry, cure, reserve build and realized loss.

**Inherited long panel.** No change to the monthly engine justified rerunning
600 simulated industry years. Independently summed the 30 seed rows in the
[Stage 10 miss inventory](phase_75_stage_10.md). Each ending count plus closures
equals 4,249. There were 1,558 closures, 57 + 142 ROA observations above 1.5%
and seven NIM observations above 4.2%, all seven in the second decade. The worst
year had 267 closures on housing seed 16. Retain the original 7,200 checked
closes, 455/336 = 1.354 closures per quiet year and worst mild/moderate counts
of 5/23 as historical evidence. The prescribed panel passed, with material
risks still visible. Five banks generated 82.94% of the $1B–3B opening
cohort's year-20 noninterest income on seed 4. Seed 7 missed 13 single-seed
efficiency comparisons and seed 30 missed two. Preserve these for later
business-specific work, without refitting the rules or removing outliers.

## Execution, history and tools

The tick retains its established close, capital, risk and corporate ordering.
Private projections use separate mutable balances and derived random streams.
No projected action advances the live generator. The common-history and
failure regressions compare full continuation hashes through actual failure
and around the December run and January recovery. Projection packets omit
the simulated AI industry. Keep the limits visible alongside the guidance.

Reviewed the preceding loan optimization in `material.ts` and `loan-book.ts`.
The grid scan visits the union of modified and individually tracked cells
once in ascending order. Repayment reuses that pass's list. A subsequent
pass rebuilds it. The regression covers overlaps and order. No changed draw,
loss calculation or omission of a cohort was found. This validation changes
load checks and presentation only. W13's three alternating pairs apply to
added month or forecast work. The [preceding comparison](phase_75_stage_10.md#reference-follow-up-14-december-2026)
and the 20% threshold stand. No new relative performance claim.

Run `node --expose-gc --import tsx packages/sim/bin/history-profile.ts`.

| Fixture years | Complete periods | Journal and summary months each | Forecast packet bytes | Handover ms |
|---:|---:|---:|---:|---:|
| 10 | 121 | 24 | 69,392 | 52.72 |
| 30 | 361 | 24 | 69,261 | 52.20 |
| 50 | 601 | 24 | 68,515 | 51.70 |

The archive grew from 332,064 to 1,650,202 bytes. All full years, reloads,
forecast equivalence and next closes passed. These are fixture timings.

## Production profiling on Linux

Used the [README procedure](../../denovo/README.md#reproducing-the-stage-8-and-acceptance-measurements)
on the corrected build and the verified ten-year export. Chromium
156.0.8078.79, 1440 × 900, loopback Vite preview, one cold/warm pair per
size. Ordinary timings, gzip and worker sampling ran separately. Gzip
and sampling used `ONE=1`, with `SKIP_MAP=1` in the memory pass.
Actions include automation and two animation frames. Values below are
observations from a small sample.

| Slots | Metadata read ms, cold/warm | Title ms | Load through Home ms | Named save ms |
|---:|---:|---:|---:|---:|
| 3 | 10 / 16 | 336 / 296 | 2,061 / 2,684 | 1,925 / 1,929 |
| 10 | 11 / 13 | 351 / 272 | 2,110 / 2,190 | 1,927 / 1,914 |
| 30 | 31 / 21 | 331 / 322 | 2,578 / 2,213 | 1,962 / 1,964 |

Each list trace contained one `slots.getAll` and no file reads. Every
rotation kept the expected count and three distinct automatic hashes.
Across the six visits, Continue re-enabled in 851–885 ms while saving.
Plan requested during that save took 349–849 ms and the entire turn through
both completions 2,958–3,485 ms. The save RPC took 1,351–1,660 ms and
file insertions took 78–369 ms. A responsive control does not imply a
durable checkpoint.

Plan took 1,433–1,933 ms cold and 251–320 ms warm. Forecast packet
preparation took 61–201 ms and worker `setGame` 51–287 ms. Preview through
paint including debounce took 355–871 ms, versus 75–153 ms for its worker
call. The independent 50-path fan took 3,882–4,399 ms, including 3,579–3,986
ms for the call. Keep these user-visible costs separate from engine budgets.

| 01 §8 requirement | Independent Linux evidence | Remaining reference evidence |
|---|---|---|
| ≤15 MB compressed | 12,217,401 bytes with local gzip level 6 on the binaries. Ordinary preview served 20,202,771 bytes, above 15 MB. | Verify actual compressed responses on the target. An uncompressed deployment is a transfer risk. |
| ≤4 s interactive | 351 ms slowest title with working list actions. Load measured separately. | Confirm visible installed Chrome on the laptop. |
| 60 fps drag and zoom | Drag 40.2–47.3 and zoom 38.3–46.2 animation callbacks/s. Software cadence below target. | Measure frames presented during each gesture with an accelerated renderer. |
| ≤16 ms hover pick | 78 non-drag handler timings, max 3.3 ms. | Trace input through completed county selection, including deferred GPU picking. |
| ≤150 ms grid | 75,000 rows, seven sorts 42/33/33/33/50/50/130 ms and filters 37/33/33/33/33/33/33 ms. Ordering and 275 matches checked. | Repeat seven checked trials on the laptop. |
| ≤600 MB worker memory | Largest observed engine 309.8 MB, forecast 136.9 MB, compression 87.4 MB in this pass. | Demonstrate peak usage over each operation. Retain the earlier 342.3 MB observation. |

**Transfer review.** The cold pass clears cache and disables it. Through
Home, all three ordinary passes and the compressed pilot had 29 responses,
including navigation and seven binaries. Both modes decoded 26,888,695
bytes. Totals above sum encoded bodies. Resource Timing transfer totals
including overhead were 20,211,471 and 12,226,101 bytes respectively. The
local middleware shows what compression can achieve under these conditions.
No deployed transfer or network speed has been inferred.

**Memory review.** The profiler attaches to all dedicated workers, including
compression blobs. It checks for a disappeared target for up to 500 ms and
propagates errors on persistent targets. V8 used heap plus backing storage in
decimal MB gave these maxima at potentially different instants.

| Operation | Engine | Forecast | Compression |
|---|---:|---:|---:|
| Open | 264.06 | — | — |
| Named save | 309.81 | — | 86.55 |
| Plan | 194.46 | 129.76 | — |
| Fan | 194.46 | 136.86 | — |
| Continue | 212.29 | 120.16 | — |
| Concurrent Plan | 198.64 | 129.76 | 87.36 |

Including checkpoints there were 66 engine, 32 forecast and four identified
compression samples. Three lacked URLs and four samples encountered a worker
exit. Adjacent cold fan polls started 4,054 ms apart despite the 100 ms
sleep. Dashes mean no identified sample. Native and transient allocations
remain unbounded by these observations.
Before the final keyboard and title changes I also observed 313.4 MB
engine, 151.2 MB forecast and 87.6 MB compression. Keep the highest
observations across passes even when the latest samples are lower.

**Environment limitation.** This Linux host has no GPU device at `/dev/dri`
or installed Google Chrome. All six map visits reported
`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`.
Use the [laptop procedure](../../denovo/README.md#accelerated-laptop-evidence-01-8)
and record machine, OS, Chrome, GPU, driver, refresh and observed renderer.
No hardware result can be signed off here.

## Interface and W12

For Linux inspection I used an external `DENOVO_LOOK` folder with
`pnpm --filter @denovo/web exec playwright test visual risk.spec.ts --update-snapshots --workers=2`.
All 26 cases ran. After the wrapping correction I repeated the affected
flows in both themes, five passes including the closure regression. The
temporary inventory contained all 106 historical filenames and 150 new
ones. Per theme the PNG dimensions gave 115 comfortable, four compact and
four touch at 1280 × 800, plus one comfortable, two compact and two touch
at 1440 × 900.

The additional double-text check paired Vault comfortable and Ledger touch
at 1280 × 800 with Vault compact and Ledger comfortable at 1440 × 900. For
each, in both Settings and the title, used the closed fixture and a long
active bank name with a 60-character unbroken save name. With reduced motion
enabled, checked the compatibility line, focus, center-point hit and dated
action labels while moving through Load, Export and Delete. The final
16 list visits passed. The lists can still scroll horizontally at 200%.
Checked the full wrapped Continue label visually in both themes. These
additional checks used invented data on the production build.

Review here was selective. Checked both themes for the closing dialog,
post-mortem and record, title and Settings lists, first close, signed
earnings bridge and separate assumptions. On the Ledger bridge the displayed
+$703.54 − $947.89 + $0.02 + $0.00 − $430.09 + $0.00 equals −$674.42.
In both themes the modified-loan table's header, first loan and program
are visible above the actions. Reviewed the wide pricing and gap captures
and both closure-cost widths, including the pinned bank and focused payoff
comparison. Capture code waits for the supplied-data chart and statement
and frames the requested portion of the guidance or table. Temporary fixture
screens do not establish the state of every production view.

Keep the `interface.spec.ts` checks for both widths and three densities,
grid navigation and focus, 200% text, reduced motion, long names, dialog
return and the chart data table. The browser recovery cases cover failed
writes and the distinction between unapplied drafts and committed choices.
I recalculated WCAG relative luminance against the panel background from
the CSS tokens. Regular and muted text ratios were 10.72 and 5.75 in Vault,
14.17 and 5.17 in Ledger. Brass against the panel gave 5.47 and 4.68.
Failure text gave 5.35 and 6.21. These checks cover the declared colors.
Accessible names and in-context financial explanations need review alongside
focus, keyboard operation, contrast and non-color cues in the reference browser.

**Blocked on the owner's Windows machine and Edge.** No Windows reference
was deleted, generated or approved on Linux. Follow the [W12 procedure](../../denovo/README.md#windows-edge-reference-refresh-w12)
and [complete outstanding checklist](STATUS.md#owed-on-the-owners-machine).
Outside CI with `DENOVO_LOOK` unset install, clear the obsolete references,
generate and inspect all 256, fix and recapture affected images, run
`pnpm e2e` with comparisons and commit only reviewed references and removals
on `de-novo`. Both reference obligations remain mandatory.

## Strict verification

The acceptance command is `pnpm verify --acceptance` on the shipped data.
For an independent inventory before that run, use the following.

```sh
mkdir -p .verify
pnpm exec vitest list --no-static-parse --json=.verify/unit-list.json
PLAYWRIGHT_JSON_OUTPUT_FILE="$PWD/.verify/browser-list.json" pnpm --filter @denovo/web exec playwright test --list --reporter=json
```

Compare actual passes afterwards with `node tools/partitions.ts --local`.
The local summary describes the working tree based on `a17f400d` before
commit. Use the consolidated GitHub job for the pushed revision. The release
workflow retains its separate publication or dispatch trigger under 22 §6.1.

The first strict run passed 14/14 in 609.257 seconds. Independent follow-up
at double text reproduced P75.10.14–15 after that run. The additional
regressions first failed, so I repeated discovery, profiling and the full
strict chain on the corrected application.

**Final result — 14/14 in 591.558 seconds.** Reviewed `.verify/summary.json`
and individual logs. Both replay checks and all eight calibration layers
passed. The summary retained two industry, six failure and four operations
diagnostic lines. Lint, type checking and production build passed. Unsharded
discovery and the executed JSON reports matched exactly once for all 1,808
unit and property cases in 144 files and 72 browser cases in 10 files.
Zero skipped, unexpected or flaky browser cases. Linux omits the Windows
reference comparison by design.

| Strict measure | Final result | Limit |
|---|---:|---:|
| Mean month, 120 invariant-checked closes | 232.70 ms | 1,500 ms |
| Slowest actual quarter-end | 545 ms | 3,000 ms |
| 24-month forecast, median of 15 | 89 ms | 150 ms |
| Decision preview, median of 15 | 87 ms | 300 ms |
| Ten-year save | 24,901,852 bytes | 40,000,000 bytes |

The production build retains Vite's large-chunk warning. Keep it visible
alongside the separate response-body measurements. No build threshold or
budget was changed.

### Calibration and diagnostics

| Layer | Independent rerun |
|---|---|
| Agents, historical July 2024–June 2026 | 3,973 continuing institutions. NIM coverage 31.6% versus 15.8% unchanged. Deposit growth, losses and leverage coverage passed within the one-point allowance. Aggregate gaps for assets, loans, deposits, equity and net interest income were −3.7%, −2.8%, −1.8%, +0.6% and +3.1%. |
| Industry | First quarter all-bank and community margins 3.26% and 3.74%, ROA 1.31%. Preserve as-filed misses at full precision, community margin 3.66% versus 3.81% and adjusted ROA 1.27% versus 1.37%. |
| Forced severe | Annual closures 9 + 75 + 105 + 27 = 216, worst 2.48%, peak annualized quarterly net losses 3.12%, peak late or nonaccruing 2.88%. Keep unheld farmland and farm production readings of 0.52% and 0.71%. |
| Credit | Historical model from 1985 through June 2026. All held product and class bands passed, subject to the separate arrears and stress diagnostics above. |
| Deposits, historical January 2022–December 2025 | Interest-bearing 0.39/0.24 versus 0.36/0.20 filed. Nonpaying checking lost 3.8% of share per policy point. Player aggregate 0.39/0.27 passed while checking was 0.53/0.42 versus 0.11/0.02. Keep the current falling value distinct from 0.43 in assessment 28. |
| Runs | Two of 4,249 at risk initially, 20 forced runs. The 2023-style bank lost $115.6M and exhausted liquidity in October 2032. The control remained open. |
| Standard failures | 53 closures in three ten-year paths, 13 quiet years averaging 2.2 failures. Five ROA flags up to 1.65%. Retain the marked under-$100M efficiency observation of 78.6% in year nine. |
| Operations | Default bank within both filed quartile bands in 7/7 measured years. Growth passed the median test with 5/7 inside. Keep 2030 growth efficiency and cost misses (75.6%, 3.37%), 2032 efficiency (71.4%) and the additional 2030–31 commercial cost flags (3.51%, 3.27%). |
