# Phase 7.5 Stage 8 measurements

2026-12-14. See P75.8.1–8 and the [commands](../../denovo/README.md#reproducing-the-stage-8-measurements).
Base `0d2944c841b802f8414f85c4a9ed0f8af5e21ac6` on `de-novo`.
Candidate is the change containing this report. Local results record the base
revision plus working changes. Use the GitHub check for the pushed revision.

## Engine and controlled comparison

Linux x64, AMD EPYC 9V74, four CPUs of quota, Node 24.22.3, pnpm 12.26.0,
committed data `2026-06-30-ba8e91da0b`, seed `DE-NOVO`, historical economy,
Balanced Consumer in San Benito County. The initial Stage 7 control saved
24,901,705 bytes, spent 1,658 ms encoding and 655 ms reopening. Its mean
month was 254.10 ms and its forecast and preview medians were 107 and 93 ms.
It was separate from the alternating trials.

Each series ran Stage 7 then Stage 8 three times in separate processes with
no other benchmark, build or test running, using
`pnpm sim:run --months 120 --budgets --strict`. Month is a 120-month mean.
Forecast and preview are each the median of 15 measurements on that run's
ending state. Compare the three run values by their median. A 20% slowdown
in forecast or preview fails W13. Strict uses 1,500/3,000/150/300 ms for
month, quarter-end, forecast and preview. Stage allowance is 1.5 for timing
only. Size is always capped at 40,000,000 bytes.

| Initial trial, ms | Stage 7 | Stage 8 before allowance optimization | Medians and change |
|---|---|---|---|
| Month | 272.77 / 268.23 / 277.76 | 280.25 / 290.67 / 263.45 | 272.77 → 280.25 (+2.74%) |
| Forecast | 139 / 105 / 132 | 126 / **152** / 108 | 132 → 126 (−4.55%) |
| Preview | 121 / 114 / 121 | 106 / 120 / 108 | 121 → 108 (−10.74%) |

The second candidate invocation failed strict. Quarter-end maxima were
497/565/581 ms. The historical 159 ms observation is plausible. One hundred
repeated 24-month projections of the loaded ten-year state under V8 CPU
profiling gave 108.6 ms median and 177.4 ms p95 including cold calls. The
largest named self-time was lifetime loss calculation, followed by deterministic
power. Preserve every step including reversion, prepayment and the long tail.
Reuse the seasoning exponential across months and compute the long-run
exponential once per product per scenario. This removes identical work.
Variation between control runs limits causal claims about a small difference.

| Final alternating trial, ms | Stage 7 | Stage 8 | Medians and change |
|---|---|---|---|
| Month | 299.98 / 265.90 / 263.72 | 262.71 / 289.72 / 271.84 | 265.90 → 271.84 (+2.23%) |
| Worst quarter-end per run | Unreported | 494 / 460 / 548 | 494 |
| Forecast | 103 / 117 / 126 | 124 / 137 / 124 | 117 → 124 (+5.98%) |
| Preview | 107 / 139 / 128 | 114 / 127 / 117 | 128 → 117 (−8.59%) |

All six final invocations passed strict, with every invariant, 24.9 MB
compressed and hash `5ab1509f217e512c`. Neither experiment supports a claim
of faster headless forecasts. The measurable savings below concern projection
transfer, responsiveness while saving, map entry and sorting.

## History and worker copies

The fixed-rate `GOLDEN-1` fixture uses $100M initial capital so it remains open
through year 50. The smaller exploratory fixture closed in month 549. This
isolates one ledger without simulating industry growth. Compare the same
harness in the preceding checkout, substituting
`engine.save(engine.forecastState(state))` and `engine.load` for the new packet
writer and reader. Timings include one warm-up followed by five measured calls.
These measurements precede the final constant-exponential optimization.

| Years | 10 | 30 | 50 |
|---|---:|---:|---:|
| Periods including opening | 121 | 361 | 601 |
| Period archive bytes before compression | 332,064 | 990,914 | 1,650,202 |
| Retained journal bytes before compression | 276,095 | 292,257 | 268,684 |
| Full save bytes before → after | 136,682 → 136,810 | 225,601 → 225,729 | 303,681 → 303,809 |
| Worker packet bytes before → after | 136,682 → 69,392 | 225,601 → 69,261 | 303,681 → 68,515 |
| Encode and install ms before → after | 110.9 → 57.5 | 148.8 → 65.7 | 182.1 → 56.9 |
| Full public snapshot ms before → after | 7.5 → 6.1 | 7.3 → 6.9 | 6.1 → 6.4 |
| Forecast ms before → after | 115.8 → 118.9 | 125.2 → 86.7 | 78.1 → 72.0 |
| Post-GC heap MB before → after | 60.1 → 58.8 | 58.9 → 60.6 | 60.3 → 58.7 |
| Array buffers MB before → after | 43.9 → 21.5 | 42.7 → 26.3 | 43.4 → 22.2 |
| Process RSS MB before → after | 420.7 → 349.0 | 495.0 → 445.4 | 511.0 → 451.7 |
| State hash on both | `463f259e9f646ae0` | `ecfd83b2251c064a` | `5d520d273a338d4f` |

The process holds the game, reload, projection and runtime. RSS includes
allocator high water and cannot be attributed to the ledger alone. Detailed
postings and summaries each retained 24 months. The archive grew by about
2.75 KB per close. Keep it for the statements. Only the worker packet omits
old periods and journal entries. Keep opening, the longest needed lookback
(36 months today), and absolute period numbers. Each checkpoint verified
all annual income statements after reload, 24-month forecast equality,
unchanged source hash and identical next-month continuation. Multi-entity
measurement remains deferred until after Phase 8.

## Compatibility, interruption and recovery

On the preceding behavior, changing costs, reversing equal-length lists
of banks, credit unions or counties, or changing only the release could open
a file under different assumptions. A rule revision and canonical fingerprints
now cover the complete gameplay inputs. Column fingerprints include type,
byte count and ordered contents. Preserve the existing explicit product,
account and series catalogs. Display-only configuration is excluded.
In particular a policy description edit initially failed the compatibility
test while changing the calculation still had to invalidate the file.
A changed shipped release is deliberately incompatible even if sizes match.

The original save can be exported directly from either list without decoding
it. A fixture changes the rule number in the indexed slot and header. The
test checks both refusal and identical SHA-256 on the download. Older rows
remain in place. The title offers Continue only after checking compatibility.
A tentative row label cannot replace file validation. The live engine checks
the header before inflation and still verifies body integrity, market
conservation and bank state. A closed-bank browser fixture formerly used
different spending rules from the application. It now closes a small bank
under the same rules and asset set as the reader.

Worker error and message-error tests originally left promises pending.
A replacement during two forecast requests could also strand callers.
Explicit rejection, retry on the current snapshot and reload from committed
storage cover these cases. No replay of an interrupted live command is safe.
A thread that silently stalls without sending an error remains a limitation.
A long but valid computation, especially a 50-path fan, is not timed out.

## Browser methodology

Linux Chromium 156, production Vite preview on loopback, 1440 × 900,
Playwright, SwiftShader. The old build reads its own CLI export. Use its
own build output when running the same browser script in that checkout.
Use `SKIP_MAP=1` for the control after measuring map entry separately.
At each of 3, 10 and 30 slots import a ten-year save, advance twice for three
distinct automatic points, then seed the remainder as named copies in one
temporary origin. Clear the test origin between sizes. Measure page navigation
through the rendered list with cache disabled and enabled, Load through usable
Home, and Settings through confirmation of a new named file. Delete the
additional named file before continuing. Assert the slot count and three
distinct automatic hashes after each rotation.

Cold and warm interactions are first and repeat visits in the open game,
with a month advanced between visits. They are separate from the cache
setting for the title test. Each pair occurs once per count. Report median
and nearest-rank p95 over the three counts (p95 is the slowest observed,
not a population estimate). Timings include Playwright actionability and two
animation frames. Plan includes the new worker and handover on first use.
Preview begins with the rate edit and includes 200 ms debounce. Continue
ends with an enabled control while saving. Request Plan again 450 ms later
during the write and wait separately for the commit. RPC tracing measures
wall time including queueing, serialization, transport and computation.
CDP samples used V8 heap and backing storage, excluding free heap and native
process overhead. Samples after loading and saving cannot bound a transient
peak during compression.

## Full-size save results

Each timing triple is title/list, open, named save in ms. Rotation is a
separate pair of elapsed times from Continue until both the save and requested
Plan were complete. The two observations are cold then warm.

| Slots | Cache | Stage 7 | Stage 8 | Stage 7 rotation | Stage 8 rotation |
|---|---|---|---|---:|---:|
| 3 | Cold | 383 / 3292 / 2502 | 453 / 2801 / 2527 | 3765 | 3531 |
| 3 | Warm | 390 / 3008 / 2614 | 388 / 2876 / 2527 | 3778 | 4532 |
| 10 | Cold | 293 / 2652 / 2508 | 375 / 2763 / 2463 | 4256 | 4024 |
| 10 | Warm | 294 / 2631 / 2461 | 396 / 2855 / 1960 | 3820 | 4172 |
| 30 | Cold | 486 / 3127 / 2711 | 382 / 3427 / 2560 | 3755 | 4081 |
| 30 | Warm | 422 / 2967 / 3095 | 462 / 3311 / 3027 | 3250 | 3510 |

| Maximum sampled MB per size, prior → candidate | 3 | 10 | 30 |
|---|---:|---:|---:|
| Page on title | 91.6 → 122.8 | 118.4 → 127.5 | 100.5 → 102.2 |
| Page after open | 121.4 → 124.0 | 139.4 → 171.1 | 147.1 → 132.7 |
| Live worker after open | 267.5 → 264.1 | 268.4 → 264.9 | 273.1 → 271.3 |

Listing used zero save bodies on both builds. Stage 8 indexed reads took
35/26, 8/31 and 18/20 ms, cold/warm. Only the selected slot was fetched
on open. Stage 1 had already removed the estimated 250 MB read at ten
slots. Across all worker checkpoints the largest samples were 300.1 → 271.3
MB live and 116.9 → 116.5 MB forecast, below the 600 MB reference at
those points. Page usage includes the data release, which now begins loading
for compatibility when indexed current saves exist. No database upgrade.

Across 21 writes per build including setup, median/p95 save RPC took
1883/2202 → 1902/2290 ms and the IndexedDB payload add through commit
140/294 → 134/443 ms. The combined turn through save and Plan median was
3771.5 → 4052.5 ms, up 7.5%. This includes a different screen workload
in the candidate. A named save still takes seconds. The benefit is access
to the live worker during persistence. The six concurrent snapshot requests
fell from 1328–1967 to 85–289 ms. Asynchronous compression uses the same
level and captures one immutable revision. Test coverage includes matching
bytes across sync/async encoders, newer turns during writes, rollback,
quota failure, retry, reload, independent import and retained named files.

## Interactions

All values below are median / p95 in milliseconds. Small samples and locator
polling add noise. Initial map controls stalled on software rasterization
and were profiled separately. Candidate interaction pairs include the map,
so comparing subsequent screens cannot isolate a single code change.

| Interaction | Stage 7 cold | Stage 8 cold | Stage 7 warm | Stage 8 warm |
|---|---:|---:|---:|---:|
| Title with list | 383 / 486 | 382 / 453 | 390 / 422 | 396 / 462 |
| Open to interactive | 3127 / 3292 | 2801 / 3427 | 2967 / 3008 | 2876 / 3311 |
| Named write | 2508 / 2711 | 2527 / 2560 | 2614 / 3095 | 2527 / 3027 |
| Map entry | 28451 / 32007 | 2171 / 2194 | incomplete | 1443 / 1617 |
| Plan, 24 months | 1944 / 1958 | 1943 / 2541 | 272 / 272 | 266 / 340 |
| 50 paths | 5417 / 5435 | 5416 / 5951 | 4935 / 5433 | 5484 / 5548 |
| Rate edit | 50 / 62 | 52 / 56 | 61 / 155 | 61 / 67 |
| Edit to preview | 882 / 928 | 885 / 915 | 489 / 897 | 880 / 960 |
| Continue to interactive | 1384 / 1419 | 1380 / 1403 | 916 / 974 | 897 / 1417 |
| Plan during persistence | 2380 / 2398 | 424 / 882 | 2347 / 2436 | 867 / 868 |

The 300 ms preview and 150 ms forecast gates measure the engine. The
six candidate preview RPCs including transport were 145/210 ms median/p95
versus 178/223 before. Warm edit-to-preview still varied from 385 to
960 ms. The 50-path RPC alone took 5100/5607 ms. It has no complete AI
industry and remains a substantial computation. Neither dispatching more
workers nor reusing random paths was justified.

The observed cold request set through Home comprised 29 resources including
HTML. Manifest gzip sizes for shipped data (11,030,383 bytes) plus gzip level
6 for the remaining files yielded 12,125,038 bytes, below the 15 MB target.
This is a compressed estimate on local production output. No WAN or deployed
CDN timing was inferred. Title with list was interactive within four seconds.

The prior software map produced cold entries of 28,451, 32,007 and 12,705 ms,
two warm entries of 11,724 and 28,322 ms and a timeout. After caching county
fills, all six entries completed. During 30-step drags, 30 frame intervals per
visit averaged 28.6–39.1 fps on SwiftShader. The 60 fps target is still
unverified on the specified laptop and was missed here. The 78 non-drag
mouse event handlers including polygon hit tests took 0.3/1.4 ms median/p95
(maximum 3.7 ms), excluding tooltip paint. Check on an accelerated browser
at acceptance. The normal hardware polygon path remains available.

The production grid fixture sorts numeric deposits on 75,000 deterministic
branch rows and filters by bank, checking descending order and 275 matches.
Including two frames, seven sorts fell from 333/683 to 50/66 ms and filters
from 64/116 to 33/35 ms. A sort-only trial still spent 373 ms on the first
filter. Keep TanStack view controls and virtualization but avoid heavy
per-row objects in the flat filter and sort. Full-column combinations and
arbitrary strings can differ. No timing assertion was added to shared CI.

## Economic and calibration controls

On the same data the game reaches `00f3fbbcb76053f3` in month 24 and
`5ab1509f217e512c` in month 120. The live browser refused the actual
24,901,705-byte v56 export and opened the v57 successor. The final CLI
file was 24,901,852 bytes, a 147-byte header difference. One untimed
comparison run spent 1,617 ms encoding it and 772 ms reopening it. The
state itself and both existing fixture goldens are unchanged.

| Shipped Consumer checkpoint | Both versions |
|---|---:|
| Net income for months 34–36 | $86,073.42 |
| Month 45 net deferred tax benefit at release | $912,450.62 |
| Year five ROA | 1.201% |
| Year seven provision | $4,066,119.70 |
| Cumulative provision | $13,990,657.36 |
| Cumulative pretax income | $12,209,160.12 |
| Cumulative net income | $10,807,537.90 |
| Assets at month 120 | $386,959,298.99 |
| Loans | $210,276,694.57 |
| CET1 | $38,779,950.38 |

Repeat the README's deposit-volume, profitability and credit-pairs experiments
and the operations strategies and three-seed 20-year earnings diagnostics.
These produced 58 H2 observations over two seeds, 560 H5 profitability
observations, 86,400 matched book-month observations across 25 AI books
and 60 annual results for the six existing shipped strategies. The extended
failure run closed 78 banks. ROA exceeded the 1.5% reference in 17 of 60
years. Only one of 720 monthly maximum cycle multiples exceeded 30.
These are diagnostics. No new economic parameter, seed stream, registration
order or credit history was introduced.

Both historical tests passed, covering the other banks from July 2024
through June 2026 and the deposit replay through 2022–25 rates. Severe
closures by year were 9, 75, 105 and 27, totaling 216. Worst annual rate
was 2.48% and peak annualized quarterly net charge-offs were 3.12%.
The earlier as-filed community bank margin (3.66% vs 3.81%) and ROA
(1.27% vs 1.37%) misses remain recorded under 22 §4.1. Keep the held
first simulated quarter separate. The forced-run comparison closed the
2023-pattern bank for liquidity and left the ordinary bank open.

## Verification evidence

Before the full chain, collect independent suite inventories in the ignored
`.verify` directory. The chain writes per-step logs and a `summary.json` containing
commands, recorded environment (4 available CPUs, 16 GiB), durations, results,
marked observations and ordered replay results. The local inventory check
uses the unsharded reports. GitHub uses two reports per suite. Synthetic
failure tests cover missing, repeated, unexpected and skipped tests, missing
layer completion and altered or missing replay checkpoints.

The first local chain passed 13 of 14 steps in 726.704 seconds. All 60 browser
tests and eight layers passed. Its mean month and maximum quarter-end were
283.83 and 573 ms. Forecast and preview medians over five samples were
187 and 155 ms. The forecast exceeded 150 ms but passed the stage's 225 ms
ceiling. The sole unit failure was a hard-coded v56 assertion in the treasury
policy round-trip test. Update that assertion to require v57 under P75.8.1.
Keep all hash, policy and continuation assertions. The focused rerun passed.
No simulation golden was re-pinned.

Final `pnpm verify` passed 14/14 in 710.250 seconds. Both inventories
matched actual successes exactly once (1,791 Vitest cases in 142 files and
60 Playwright cases in nine files). Replay measured 272.11 ms mean month,
574 ms maximum quarter-end and five-sample forecast and preview medians of
130 and 138 ms. The release workflow reuses the same layer and pin checks.
Its publication trigger awaits an actual release.

| Step | Seconds | Result | Marked diagnostic lines |
|---|---:|---|---:|
| lint | 34.698 | Pass | 0 |
| typecheck | 54.554 | Pass | 0 |
| unit | 299.053 | Pass | 0 |
| backtest | 19.570 | Pass | 0 |
| industry | 5.217 | Pass | 2 |
| stress | 20.346 | Pass | 0 |
| credit | 42.626 | Pass | 0 |
| deposits | 27.705 | Pass | 0 |
| runs | 77.365 | Pass | 0 |
| failures | 151.518 | Pass | 6 |
| operations | 102.891 | Pass | 4 |
| run | 40.118 | Pass | 0 |
| web-build | 2.432 | Pass | 0 |
| e2e | 220.440 | Pass | 0 |

Some steps overlap. The standard failure panel closed 53 banks in 30 years,
with 2.2 failures per quiet year. Five years exceeded the ROA reference.
The other marked line concerned size-group efficiency. The default bank
met its efficiency check in seven of seven measured years. Individual
expense and peer comparisons remain visible. The severe and extended
numbers above remain distinct from those standard checks. No Phase 7.5
acceptance or 30-seed stability run was attempted.
