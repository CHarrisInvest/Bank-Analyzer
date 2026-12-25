run 51853320946	completed	failure
plan=success:6s static (typecheck)=success:86s examples (2)=failure:185s examples (0)=failure:146s static (lint)=success:50s static (list)=success:259s examples (1)=failure:202s unit (3)=success:234s unit (2)=failure:206s unit (6)=failure:239s unit (5)=failure:263s unit (4)=failure:214s unit (1)=failure:171s unit (8)=failure:184s unit (7)=failure:251s play=skipped:-1s errors=skipped:-1s chain=skipped:-1s summary=failure:9s
wall 291 s
SUITE 5977b463ca4c14a6b387767173cad9e52903dbca Stage 34 starting version: 33 with the four repairs
TESTS 4936 in 354 files, passed 4861, failed 75 (2 expected), not run exactly once 0
FAILED packages/sim/test/issuing.test.ts: ends renewals, keeps earned fees and pays prior rewards (expiry true) 
   AssertionError: expected [ 131698, 141750 ] to deeply equal [ 135252, 145688 ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:407:61
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_m
FAILED packages/sim/test/issuing.test.ts: ends renewals, keeps earned fees and pays prior rewards (expiry false) 
   AssertionError: expected [ 131698, 141750 ] to deeply equal [ 135252, 145688 ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:407:61
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_m
FAILED packages/sim/test/issuing.test.ts: caps payables-only checking, earnings credit, billing and relationship value at active business cards 
   AssertionError: expected 1.4880079672011237 to be close to 1.48985206662, received difference is 0.0018440994188761994, but expected 5e-10
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:447:29
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:/
FAILED packages/sim/test/issuing.test.ts: keeps non-card ACH attachment and weights only the delivered commercial-card share 
   AssertionError: expected 291313490 to be 298352267 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:481:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
FAILED packages/sim/test/issuing.test.ts: rejects erased, shifted or overstated grace in either product and preserves valid payments 
   AssertionError: expected [ [ 144633, 7335938 ], …(1) ] to deeply equal [ [ 148668, 7540859 ], …(1) ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:518:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-
EXPECTED packages/sim/test/save.test.ts: golden hashes > reproduces the same state from the same seed and decisions at 24 and 120 months 
FAILED packages/sim/test/agent-cards.test.ts: ties approvals and spend to one household holding, fee claim, service journal and both allocations 
   AssertionError: expected 67.16006203615596 to be close to 68.62788, received difference is 1.4678179638440412, but expected 0.00005
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/agent-cards.test.ts:119:26
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///h
FAILED packages/sim/test/agent-cards.test.ts: measures a complete second year, refuses excess cash and discharges only after settlement 
   AssertionError: expected 428.73362319620867 to be close to 431.32, received difference is 2.5863768037913246, but expected 0.005
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/agent-cards.test.ts:229:29
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home
FAILED packages/sim/test/trust.test.ts: delivers every service once, separates collective interests, and discharges duties after runoff 
   AssertionError: expected { inputs: { media: +0, …(9) }, …(32) } to match object { collective: 1306537330, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Ana
FAILED packages/sim/test/trust.test.ts: carries invested collective interests through an outage, recovery, runoff and signed transfer 
   AssertionError: expected 898062317 to be 898590107 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/trust.test.ts:380:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.
FAILED packages/sim/test/ratings.test.ts: issuer engagement and completed closes > isolates issuer expenses, payable, taxes and equity in paired games 
   AssertionError: expected -4274 to be -4275 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/ratings.test.ts:273:65
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/v
FAILED packages/sim/test/data-services-study.test.ts: keeps each miss of the bands with its cause 
   AssertionError: expected 251837 to be 251877 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/data-services-study.test.ts:95:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_mo
FAILED packages/sim/test/community-readers.test.ts: what the bank holds in community development reaches every reader of its books > credit quality, with nothing double counted among the products 
   AssertionError: expected -0 to be +0 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/community-readers.test.ts:86:130
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pn
FAILED packages/sim/test/warehouse.test.ts: rebuilds day weights and matches actual principal, deferred fees, FTP, RWA and both reserve legs 
   AssertionError: expected { name: 'warehouse_lending', …(38) } to match object { ftp: -3284825, …(6) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denov
FAILED packages/sim/test/customer-derivatives.test.ts: consolidates the funded office once through holding-company formation, including the 5.l pickup elimination 
   AssertionError: expected -2146997 to be -2146204 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/customer-derivatives.test.ts:370:26
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/n
FAILED packages/sim/test/abl-corrections.test.ts: reconciles immediate, interrupted and repriced verified sales with real cash, ACL and principal 
   Error: Unexpected opening file
    at corrections (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/bin/abl-corrections.ts:37:89)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl-corrections.test.ts:50:40
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:3
FAILED packages/sim/test/abl-corrections.test.ts: preserves claims until a dated review clears junior 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"junior"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"own
FAILED packages/sim/test/abl-corrections.test.ts: preserves claims until a dated review clears unowned 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"unowned"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"ow
FAILED packages/sim/test/abl-corrections.test.ts: preserves claims until a dated review clears disputed 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"disputed"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"o
FAILED packages/sim/test/abl-corrections.test.ts: preserves claims until a dated review clears auditFailed 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"auditFailed"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000
FAILED packages/sim/test/abl-corrections.test.ts: invalidates an earlier correction on new adverse evidence without losing the tender 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"junior"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"own
FAILED packages/sim/test/abl-corrections.test.ts: keeps a signed correction over a platform outage, bounded forecast, saved continuation and runoff 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"junior"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"own
FAILED packages/sim/test/abl-corrections.test.ts: defers both the exam and cash at zero capacity, then performs the exam once 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"junior"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"own
FAILED packages/sim/test/abl-corrections.test.ts: requires fresh evidence for an unsupported positive sale and accepts an explicit final zero only once 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"junior"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"own
FAILED packages/sim/test/abl-corrections.test.ts: rejects wrong failure dates, duplicate orders, overclaims, invalid percentages and missing evidence atomically 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"junior"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"own
FAILED packages/sim/test/abl-corrections.test.ts: does not erase, replay or invent dated receipts or repair evidence on import 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"junior"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"own
FAILED packages/sim/test/abl-corrections.test.ts: keeps a pending estate separate from cash on player-bank failure 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"junior"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"own
FAILED packages/sim/test/abl-corrections.test.ts: settles an interrupted cure once without resetting arrears before service 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"missed","collateral":"disputed"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"o
FAILED packages/sim/test/abl-corrections.test.ts: applies a lower sale receipt at the cent, including the collateral cap and one cent on either side 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"junior"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"own
FAILED packages/sim/test/abl-corrections.test.ts: rechecks a pending draw at the exact high-precision collateral ceiling 
   Error: Missing ABL fixture
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl-corrections.test.ts:15:34)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl-corrections.test.ts:238:27
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
FAILED packages/sim/test/abl-corrections.test.ts: revalues a held sale downward immediately and requires examination for a later uplift 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed","collateral":"junior"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"own
FAILED packages/sim/test/abl-corrections.test.ts: posts a single aggregate receipt for concurrent estates while keeping each frozen draw separate 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"failed"},{"id":2,"status":"failed","collateral":"disputed"}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expire
FAILED packages/sim/test/title-company-study.test.ts: agrees with a worksheet of its own on every case, keeps its bands, and tells every miss (C5) 
   AssertionError: expected [ { kind: 'policies', …(3) }, …(3) ] to deeply equal [ { kind: 'policies', …(3) }, …(3) ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/title-company-study.test.ts:26:30
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner
FAILED packages/sim/test/securitization.test.ts: posts actual sale, ACL, retained, next secured and overlapping monthly distributions 
   AssertionError: expected { pool: { t: { …(13) }, …(15) }, …(8) } to match object { proceeds: 11474116, …(3) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyz
FAILED packages/sim/test/securitization.test.ts: reserves competing cash at 11a and cannot use hoped-for proceeds to pay execution 
   AssertionError: expected { cash: 130820901, …(3) } to deeply equal { cash: 130995836, …(3) }
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/securitization.test.ts:354:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-A
FAILED packages/sim/test/securitization.test.ts: retains the host through interruption, verified handoff and delayed advance recovery 
   AssertionError: expected { beginning: +0, added: +0, …(53) } to match object { month: 39, stock: +0, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer
FAILED packages/sim/test/agency.test.ts: independently reconciles every quote and the actual cohort acquisition and closed costs 
   AssertionError: expected { month: 40, …(8) } to match object { perPolicy: 172072, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
FAILED packages/sim/test/syndication-lifecycle.test.ts: leaving the desk (C6) > sale: a dated proposal with no buyer changes no book and brings no proceeds, early or late 
   AssertionError: expected 7300685 to be 7300686 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/syndication-lifecycle.test.ts:606:28
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/no
EXPECTED packages/sim/test/economy-game.test.ts: golden hashes, with an economy > reproduces the same state from the same seed and decisions at 24 and 120 months 
FAILED packages/sim/test/sba.test.ts: keeps the first sale in service when the signed surrender encounters new arrears 
   AssertionError: expected { collectedInterest: 2988163, …(61) } to match object { transfer: false, …(5) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/de
FAILED packages/sim/test/sba.test.ts: surrenders performing servicing for zero while the bank retains credit and payments to the guarantor 
   AssertionError: expected { collectedInterest: 4490583, …(61) } to match object { stock: 32047016, late: +0, …(2) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-A
FAILED packages/sim/test/warehouse-corrections.test.ts: rejects changed lock and capacity even with a refreshed input check and no change in awards 
   AssertionError: expected 689996764 to be 740033613 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:132:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denov
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement false, competing false, retain true 
   AssertionError: expected 1320611877 to be 1320664219 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:165:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement false, competing false, retain false 
   AssertionError: expected 51501958 to be 51555710 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:165:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement true, competing false, retain true 
   AssertionError: expected 1227240224 to be 1219645101 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:165:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement true, competing true, retain true 
   AssertionError: expected 1219066624 to be 1219124458 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:165:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/syndication-conditions.test.ts: projections of a bank with a desk > reconciles the six earnings effects and the capital path of a wind-down on the common months 
   AssertionError: expected { Object (months, baseline, ...) } to match object { months: 6, closesBank: false, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-A
FAILED packages/sim/test/abl.test.ts: refuses the provider, leaves a Buy as proposed terms, and blocks unreviewed intake 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at statement (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:21:37)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:54:10
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_es
FAILED packages/sim/test/abl.test.ts: does not lend the policy floor or the matched funding credit 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at statement (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:21:37)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:59:10
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_es
FAILED packages/sim/test/abl.test.ts: replays a signed hold once, preserves style, policy, manual overrides and preview isolation 
   AssertionError: expected undefined to be 'delegated' // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:64:31
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.p
FAILED packages/sim/test/abl.test.ts: protects a long active history, bounded packet and forced outlook without new random failures 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:84:10
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner
FAILED packages/sim/test/abl.test.ts: rejects altered collateral, duplicate cash, history, unused, fee and reserve evidence 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at statement (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:21:37)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:93:28
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:100:25
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/n
FAILED packages/sim/test/abl.test.ts: carries retained draws through conversion and bars a double commitment 
   Error: [{"business":{"action":"convert","month":28,"id":1,"counterparty":"provider","bankShare":0.7,"setupCents":10000}},{"ok":false,"issues":[{"control":"business","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"owned":true,"perfected":true,"firstLien":true,"receivable":0.8,"inventory":0.5}},"jurisdiction":"CA","vote":false,"signed":1,"conse
FAILED packages/sim/test/abl.test.ts: keeps abl claims on bank failure without resolving independent lenders 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at statement (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:21:37)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:122:13
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_e
FAILED packages/sim/test/abl.test.ts: reconstructs file, closing, principal, interest, fees, audits, provision and RWA from separate records 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:153:27
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runne
FAILED packages/sim/test/abl.test.ts: holds stale, disputed, unowned, junior and audit-failed collateral without inventing arrears 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at statement (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:21:37)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:181:34
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_e
FAILED packages/sim/test/abl.test.ts: revalues before funding and carries dated releases through interruption 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at statement (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:21:37)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:194:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_e
FAILED packages/sim/test/abl.test.ts: separates missed interest, reversal, gross failure and verified liquidation from frozen tenders 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at statement (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:21:37)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:209:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_e
FAILED packages/sim/test/abl.test.ts: uses the partner route without a second advance or fee 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:234:16
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runne
FAILED packages/sim/test/abl.test.ts: uses the liftout route without a second advance or fee 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:234:16
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runne
FAILED packages/sim/test/abl.test.ts: renews only on express clean authority and atomically rejects exit conflicts 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:250:57
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runne
FAILED packages/sim/test/abl.test.ts: keeps a blocked draw inside unused through maturity and permits verified withdrawal during runoff 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at statement (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:21:37)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:268:22
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_e
FAILED packages/sim/test/abl.test.ts: rejects double liens, forged releases and independent funding-limit corruption 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at statement (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:21:37)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:288:29
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_e
FAILED packages/sim/test/abl.test.ts: reconstructs the stress reserve and never draws beyond revised collateral or unused room 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:295:27
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runne
FAILED packages/sim/test/abl.test.ts: reconciles the bank desk through a holding company, including parent eliminations and dated peers 
   AssertionError: expected 'standalone' to be 'bhc' // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:307:44
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnp
FAILED packages/sim/test/abl.test.ts: finds every step crossing and reversal, never funds from FTP and independently prices a full ramp 
   Error: Missing abl evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:18:44)
    at statement (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:21:37)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:338:16
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_e
FAILED packages/sim/test/abl.test.ts: tests 36 actual installation months with simultaneous respondent lending and cash refusals 
   Error: Unfunded installation
    at installed (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/bin/abl.ts:94:32)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:350:13
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runne
FAILED packages/sim/test/abl.test.ts: keeps a documented miss distinct from a simultaneous processing hold 
   Error: [{"service":{"month":28,"lines":[{"id":1,"policy":{"mode":"manual","producers":null,"maximum":20,"pricing":"standard","growth":25,"utilization":0.9,"posture":"standard"},"abl":{"notices":[{"id":1,"status":"missed","hold":true},{"id":2,"status":"normal","hold":true}]}}]}},{"ok":false,"issues":[{"control":"service","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expire
FAILED packages/sim/test/business-service.test.ts: pays staff, steps, platform, payouts and Phase 7 incident losses only once 
   AssertionError: expected 19119409 to be 19119542 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/business-service.test.ts:334:22
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 0 
   AssertionError: expected 20.751997795044357 to be close to 21.42421944, received difference is 0.6722216449556448, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:27:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at fi
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 0.5 
   AssertionError: expected 20.751997795044357 to be close to 21.42421944, received difference is 0.6722216449556448, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:27:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at fi
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 1 
   AssertionError: expected 20.751997795044357 to be close to 21.42421944, received difference is 0.6722216449556448, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:27:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at fi
FAILED packages/sim/test/dealer-corrections.test.ts: reserves the worse current file once and carries only the basic and sweep mandates 
   AssertionError: expected [ 3350519, 5622545, 8142792 ] to deeply equal [ 3287019, 5589150, 8142792 ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/dealer-corrections.test.ts:146:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Ana
FAILED packages/sim/test/dealer-corrections.test.ts: preserves both stressed lien pools through recovery, reload and a qualified exit 
   AssertionError: expected { product: 'margin_loans', …(13) } to match object { paid: 25216854, …(3) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo
FAILED packages/sim/test/equipment.test.ts: reconciles Batch A through runoff, an unfunded obligation and its cure 
   AssertionError: expected { id: 1, bank: false, …(13) } to match object { stock: +0, completed: null, …(1) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer
SLOWEST 16.2s ery month of years of storms, goes on as it would have, and keeps no more than three years | 16.0s  economy > passes every invariant for ten years under each setting, the same way each time | 13.7s -beside.test.ts: by state (A2) > takes a refusal, and waits six months before asking again | 12.7s  their way > holds a new company’s hire past its month and lets it in once lifted, by hand | 12.4s  of the bank > draw a fan from random economies without using the game's own random months | 12.4s lives or fails by its own figures, with every check of the books each month for four years | 11.6s lives or fails by its own figures, with every check of the books each month for four years
JOB plan success
JOB static success
JOB unit failure
JOB examples failure
JOB play skipped
JOB errors skipped
JOB chain skipped
RESULT FAIL
gh: HTTP 404

 [command]/usr/bin/git version
 Post job cleanup.
 EXAMPLE wealth-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.examples.0.view.wealth.statement.inputs.media: 4896 -> 4830
 EXAMPLE wealth-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.mixes.0.cross: 21.42427336622139 -> 20.751997795044357
 EXAMPLE warehouse-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 4531374 -> 4521381
 EXAMPLE warehouse-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.peak: 1320664230 -> 1320611877
 EXAMPLE trust-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.view.trust.statement.inputs.media: 8530 -> 8247
 EXAMPLE treasury-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.corrections.beforeActivation.workload: 17.269637856897674 -> 16.972310868355713
 EXAMPLE title-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.study.commonCostsAMonth.0.revenue: 3276730 -> 3275614
 EXAMPLE syndications-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.timing.assets: 4001893760 -> 3999058755
 EXAMPLE shocks-example new, exit 0
 EXAMPLE servicing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.lifetime.0.net: -13424885 -> -14426596
 EXAMPLE securitization-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.equipment.0.close.funding.cash: 130936931 -> 130820901
 EXAMPLE sba-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.lifetime.0.net: -16930552 -> -17932262
 EXAMPLE processing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.idle.cost: 17731900 -> 17731756
 EXAMPLE ndfi-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 4612401 -> 4601860
 EXAMPLE merchant-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.interruption.held: 322270861 -> 322270630
 EXAMPLE issuing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.reports.0.line.net: -24945757 -> -25573779
 EXAMPLE issuing-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.renewals.0.charges.0.annual: 135252 -> 131698
 EXAMPLE insurer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.group.insurance.tier1: 469902788 -> 469913897
 EXAMPLE equipment-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.reports.0.net: -6916996 -> -6916789
 EXAMPLE entity-books DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.bankCash: 273621138 -> 273479564
 EXAMPLE dealer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.study.paths.0.shared: 8011546 -> 7992416
 EXAMPLE dealer-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.positive.0.shared: 8011546 -> 7992416
 EXAMPLE customer-derivatives-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.detail.0.totals.net: -189925270 -> -190008056
 EXAMPLE customer-derivatives-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.control.history.0.tape.cash: 1898130399 -> 1895738972
 EXAMPLE correspondent-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 2196543 -> 2196379
 EXAMPLE correspondent-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.evidence.opening.results.0.pretax: -9068784 -> -9068783
 EXAMPLE community-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.limit.cap: 388422016 -> 388253336
