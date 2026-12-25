run 51850523822	completed	failure
plan=success:4s static (lint)=success:49s static (typecheck)=success:69s examples (1)=failure:197s examples (2)=failure:236s static (list)=success:302s errors (5)=success:76s errors (1)=success:105s unit (3)=success:269s unit (5)=failure:249s unit (6)=failure:264s unit (1)=failure:218s errors (3)=success:111s errors (2)=success:89s errors (4)=success:74s unit (2)=failure:280s play (3)=success:93s examples (0)=failure:145s unit (7)=failure:303s unit (8)=failure:231s play (1)=success:115s play (2)=success:118s unit (4)=failure:252s play (0)=success:97s chain (industry)=success:27s play (10)=success:70s play (9)=success:67s play (11)=success:75s play (8)=success:64s chain (stress)=success:30s play (7)=success:100s chain (backtest)=success:18s play (6)=success:101s play (5)=success:100s errors (0)=success:102s chain (failures)=success:285s chain (deposits)=success:30s chain (credit)=success:32s chain (runs)=success:104s chain (e2e1)=failure:186s play (4)=success:105s chain (web-build)=success:16s chain (browser-list)=success:42s chain (run)=failure:102s chain (e2e2)=success:182s chain (operations)=success:263s summary=failure:8s
wall 493 s
SUITE d41fdb677196a97868c7e6dda5b5e6e08a0cf886 Stage 33 on Stage 32's final version
TESTS 4843 in 349 files, passed 4766, failed 77 (1 expected), not run exactly once 0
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
   AssertionError: expected 1.4880079362446754 to be close to 1.48985203175, received difference is 0.0018440955053244945, but expected 5e-10
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:445:29
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:/
FAILED packages/sim/test/issuing.test.ts: keeps non-card ACH attachment and weights only the delivered commercial-card share 
   AssertionError: expected 291313992 to be 298352656 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:477:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
FAILED packages/sim/test/issuing.test.ts: rejects erased, shifted or overstated grace in either product and preserves valid payments 
   AssertionError: expected [ [ 144633, 7335938 ], …(1) ] to deeply equal [ [ 148668, 7540857 ], …(1) ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:512:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-
EXPECTED packages/sim/test/save.test.ts: golden hashes > reproduces the same state from the same seed and decisions at 24 and 120 months 
FAILED packages/sim/test/agent-cards.test.ts: ties approvals and spend to one household holding, fee claim, service journal and both allocations 
   AssertionError: expected 67.1600600626606 to be close to 68.62788, received difference is 1.4678199373393994, but expected 0.00005
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/agent-cards.test.ts:119:26
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///ho
FAILED packages/sim/test/agent-cards.test.ts: measures a complete second year, refuses excess cash and discharges only after settlement 
   AssertionError: expected 428.7335008591698 to be close to 431.32, received difference is 2.586499140830199, but expected 0.005
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/agent-cards.test.ts:229:29
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/r
FAILED packages/sim/test/trust.test.ts: delivers every service once, separates collective interests, and discharges duties after runoff 
   AssertionError: expected { inputs: { media: +0, …(9) }, …(32) } to match object { collective: 1306537601, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Ana
FAILED packages/sim/test/trust.test.ts: carries invested collective interests through an outage, recovery, runoff and signed transfer 
   AssertionError: expected 898062302 to be 898590090 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/trust.test.ts:374:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.
FAILED packages/sim/test/ratings.test.ts: issuer engagement and completed closes > isolates issuer expenses, payable, taxes and equity in paired games 
   AssertionError: expected -4274 to be -4275 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/ratings.test.ts:273:65
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/v
FAILED packages/sim/test/data-services-study.test.ts: keeps each miss of the bands with its cause 
   AssertionError: expected 251854 to be 251877 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/data-services-study.test.ts:95:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_mo
FAILED packages/sim/test/syndication-reconciliation.test.ts: line and entity views over closed spans (C7) > is the game the test means: three credits led, one part bought, a parent above the bank 
   AssertionError: expected [ 15, 20 ] to deeply equal [ 15, 20, 26 ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/syndication-reconciliation.test.ts:71:65
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/
FAILED packages/sim/test/syndication-reconciliation.test.ts: line and entity views over closed spans (C7) > reports the month’s fee on RI and HI 5.l, the servicing fee on 5.f and the custody account at nothing on RC and HC 20 
   AssertionError: expected 0 to be greater than 0
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/syndication-reconciliation.test.ts:155:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm
FAILED packages/sim/test/syndication-reconciliation.test.ts: forecasts and previews (C10) > projects through the same engine, the same from a packet as from the game, and changes nothing 
   AssertionError: expected [ { loan: 5, …(17) }, …(1) ] to have a length of 3 but got 2
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1864:20)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@3
FAILED packages/sim/test/syndication-reconciliation.test.ts: saves, interruptions and packets (C11) > exports the current game, reloads it and continues identically through leading, servicing and buying 
   AssertionError: expected [ { loan: 5, …(11) }, …(2) ] to have a length of 4 but got 3
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1864:20)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@3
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
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/title-company-study.test.ts:24:30
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner
FAILED packages/sim/test/securitization.test.ts: posts actual sale, ACL, retained, next secured and overlapping monthly distributions 
   AssertionError: expected { pool: { t: { …(13) }, …(15) }, …(8) } to match object { proceeds: 11474116, …(3) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyz
FAILED packages/sim/test/securitization.test.ts: reserves competing cash at 11a and cannot use hoped-for proceeds to pay execution 
   AssertionError: expected { cash: 130762021, …(3) } to deeply equal { cash: 130936931, …(3) }
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/securitization.test.ts:350:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-A
FAILED packages/sim/test/securitization.test.ts: retains the host through interruption, verified handoff and delayed advance recovery 
   AssertionError: expected { beginning: +0, added: +0, …(53) } to match object { month: 39, stock: +0, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer
FAILED packages/sim/test/agency.test.ts: independently reconciles every quote and the actual cohort acquisition and closed costs 
   AssertionError: expected { month: 40, …(8) } to match object { perPolicy: 172051, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
FAILED packages/sim/test/sba.test.ts: keeps the first sale in service when the signed surrender encounters new arrears 
   AssertionError: expected { collectedInterest: 2988163, …(61) } to match object { transfer: false, …(5) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/de
FAILED packages/sim/test/sba.test.ts: surrenders performing servicing for zero while the bank retains credit and payments to the guarantor 
   AssertionError: expected { collectedInterest: 4490583, …(61) } to match object { stock: 32047016, late: +0, …(2) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-A
FAILED packages/sim/test/warehouse-corrections.test.ts: rejects changed lock and capacity even with a refreshed input check and no change in awards 
   AssertionError: expected 689499424 to be 739526311 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:129:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denov
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement false, competing false, retain true 
   AssertionError: expected 1320611885 to be 1320664230 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:157:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement false, competing false, retain false 
   AssertionError: expected 51502227 to be 51555981 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:157:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement true, competing false, retain true 
   AssertionError: expected 1227239582 to be 1219644026 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:157:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement true, competing true, retain true 
   AssertionError: expected 1219061192 to be 1219123723 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:157:18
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
   AssertionError: expected 19119542 to be 19119675 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/business-service.test.ts:334:22
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 0 
   AssertionError: expected 20.75205004991548 to be close to 21.42427337, received difference is 0.6722233200845231, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:25:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at fil
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 0.5 
   AssertionError: expected 20.752050049915475 to be close to 21.42427337, received difference is 0.6722233200845267, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:25:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at fi
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 1 
   AssertionError: expected 20.75205004991548 to be close to 21.42427337, received difference is 0.6722233200845231, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:25:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at fil
FAILED packages/sim/test/dealer-corrections.test.ts: reserves the worse current file once and carries only the basic and sweep mandates 
   AssertionError: expected [ 3350518, 5622545, 8142792 ] to deeply equal [ 3287012, 5589147, 8142792 ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/dealer-corrections.test.ts:144:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Ana
FAILED packages/sim/test/dealer-corrections.test.ts: preserves both stressed lien pools through recovery, reload and a qualified exit 
   AssertionError: expected { product: 'margin_loans', …(13) } to match object { paid: 25216957, …(3) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo
FAILED packages/sim/test/equipment.test.ts: reconciles Batch A through runoff, an unfunded obligation and its cure 
   AssertionError: expected { id: 1, bank: false, …(13) } to match object { stock: +0, completed: null, …(1) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer
SLOWEST 24.9s ery month of years of storms, goes on as it would have, and keeps no more than three years | 20.8s lives or fails by its own figures, with every check of the books each month for four years | 20.5s lives or fails by its own figures, with every check of the books each month for four years | 19.2s -beside.test.ts: by state (A2) > takes a refusal, and waits six months before asking again | 18.9s heir way > holds a new company’s hire past its month and lets it in once lifted, by policy | 18.8s  their way > holds a new company’s hire past its month and lets it in once lifted, by hand | 18.4s  of the bank > draw a fan from random economies without using the game's own random mont
JOB plan success
JOB static success
JOB unit failure
JOB examples failure
JOB play success
JOB errors success
JOB chain failure
TESTS browser 88 of 88, passed 87, each once: false
RESULT FAIL
CHAINLINE industry PASS: the first simulated quarter is within tolerance of the published figures.
CHAINMARK industry MISS  Net interest margin, community banks          3.66%   published 3.81%, within 0.15%
CHAINMARK industry MISS  Return on assets, without one-time items      1.27%   published 1.37%, within 0.10%
CHAIN industry ok exit 0 4 s, 2 marked: pnpm sim:calibrate --layer industry
CHAINLINE stress PASS: every kind of loan held to the band is inside it, the failures are within theirs, and every bank ties.
CHAIN stress ok exit 0 15 s, 0 marked: pnpm sim:calibrate --layer stress --markets
CHAINLINE backtest PASS: every figure and every total meets the rule.
CHAIN backtest ok exit 0 6 s, 0 marked: pnpm sim:calibrate --layer agents --markets
CHAINLINE failures PASS: failures come at the rates the bands allow, and every invariant held.
CHAINMARK failures FAILURES-1      3                    0     $0.0B         $0.0B (-)   3.74%    1.56%*        0.66%        36   4243
CHAINMARK failures FAILURES-1      6    (after)         2     $1.1B      $0.0B (2.4%)   3.84%    1.64%*        0.74%        18   4238
CHAINMARK failures FAILURES-1      9    (after)         0     $0.0B         $0.0B (-)   3.72%    1.64%*        0.56%        11   4233
CHAINMARK failures FAILURES-1     10    (after)         0     $0.0B         $0.0B (-)   3.75%    1.57%*        0.40%        17   4233
CHAINMARK failures FAILURES-3      5    (after)         0     $0.0B         $0.0B (-)   3.59%    1.57%*        0.47%        45   4239
CHAINMARK failures 9                         78.6%*        66.6%         62.8%         61.2%         58.2%         56.7%         56.9%         56.1%
CHAIN failures ok exit 0 261 s, 6 marked: pnpm sim:calibrate --layer failures --markets
CHAINLINE deposits PASS: every beta and the shift out of checking meet the rule.
CHAIN deposits ok exit 0 16 s, 0 marked: pnpm sim:calibrate --layer deposits --markets
CHAINLINE credit PASS: every product and every kind of loan is within its band.
CHAIN credit ok exit 0 19 s, 0 marked: pnpm sim:calibrate --layer credit
CHAINLINE runs PASS: runs fall where they should, and a bank built to the pattern of 2023 fails as those banks did.
CHAIN runs ok exit 0 93 s, 0 marked: pnpm sim:calibrate --layer runs --markets
CHAINLINE e2e1 Error: expect(locator).toBeVisible() failed
CHAINLINE e2e1 1 failed
CHAINLINE e2e1 43 passed (2.8m)
CHAIN e2e1 FAIL exit 1 168 s, 0 marked: pnpm e2e --shard=1/2 --reporter=list,json
CHAIN web-build ok exit 0 3 s, 0 marked: pnpm web:build
CHAIN browser-list ok exit 0 14 s, 0 marked: pnpm --filter @denovo/web exec playwright test --list --reporter=json
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 24 8e3a52ae74803e89
CHAINLINE run Default replay checkpoints (cents, decimal ROA) {"quarter36":5328759,"release45":41522157,"year5Income":198747215,"year5Assets":186291591472,"year7Provision":431882281,"provision":1520841576,"pretax":1144645708,"income":809353153,"roa":0.012802330803848789,"assets":39199011634,"loans":20884082405,"cet1":3659353153}
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 120 be67fe331b72f21d
CHAINLINE run State hash be67fe331b72f21d
CHAINLINE run Net income in the quarter to June 2029, the game's month 36: $0.05M.
CHAINPINS [{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":24,"hash":"8e3a52ae74803e89","ok":false},{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":120,"hash":"be67fe331b72f21d","ok":false}]
CHAIN run FAIL exit 0 82 s, 0 marked: pnpm sim:run --seed DE-NOVO --months 120 --industry --checkpoints --profit
CHAINLINE e2e2 44 passed (2.8m)
CHAIN e2e2 ok exit 0 170 s, 0 marked: pnpm e2e --shard=2/2 --reporter=list,json
CHAINLINE operations PASS: the default bank wins its customers within appendix B §8’s anchors and stands between its size’s quartiles, a leased branch breaks even within 13 §7.2’s range, and the bank scripted to grow stands between the quartiles in the middle of its years (247 s; the profit by month 36 is the ten-year game's own check).
CHAINMARK operations December 2030      $193M  $100 million to $300 million      75.1%*  56.4%-74.8%    56.8%-73.5%      3.36%* 2.20%-3.17%
CHAINMARK operations December 2032      $457M  $300 million to $1 billion        71.9%*  54.8%-71.1%    56.4%-74.2%      2.83%  2.18%-2.99%
CHAINMARK operations December 2030      $116M  $100 million to $300 million      73.2%   56.4%-74.8%    56.8%-73.5%      3.46%* 2.20%-3.17%
CHAINMARK operations December 2031      $139M  $100 million to $300 million      63.8%   56.4%-74.8%    55.3%-73.6%      3.23%* 2.20%-3.17%
CHAIN operations ok exit 0 250 s, 4 marked: pnpm sim:calibrate --layer operations --markets
 [command]/usr/bin/git version
 Post job cleanup.
 ##[error]Process completed with exit code 1.

 EXAMPLE wealth-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.examples.0.view.wealth.statement.inputs.media: 4896 -> 4831
 EXAMPLE wealth-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.mixes.0.cross: 21.42427336622139 -> 20.75205004991548
 EXAMPLE warehouse-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 4531374 -> 4521373
 EXAMPLE warehouse-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.peak: 1320664230 -> 1320611885
 EXAMPLE trust-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.view.trust.statement.inputs.media: 8530 -> 8246
 EXAMPLE treasury-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.corrections.beforeActivation.workload: 17.269637856897674 -> 16.972310352056244
 EXAMPLE title-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.study.commonCostsAMonth.0.revenue: 3276730 -> 3276368
 EXAMPLE syndications-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.timing.assets: 4001893760 -> 3999133659
 EXAMPLE shocks-example new, exit 0
 EXAMPLE servicing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.lifetime.0.net: -13424885 -> -14426596
 EXAMPLE securitization-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.equipment.0.close.funding.cash: 130936931 -> 130762021
 EXAMPLE sba-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.lifetime.0.net: -16930552 -> -17932262
 EXAMPLE processing-example new, exit 0
 EXAMPLE ndfi-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 4612401 -> 4601826
 EXAMPLE merchant-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.installations.0.operating.0.terms.offers: 21.108460717945807 -> 20.446756107179418
 EXAMPLE issuing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.reports.0.line.net: -24945757 -> -25580348
 EXAMPLE issuing-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.renewals.0.charges.0.annual: 135252 -> 131698
 EXAMPLE insurer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.group.insurance.tier1: 469902788 -> 469913817
 EXAMPLE equipment-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.reports.0.net: -6916996 -> -6916908
 EXAMPLE entity-books DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.bankCash: 273621138 -> 273483066
 EXAMPLE dealer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.study.paths.0.shared: 8011546 -> 7992853
 EXAMPLE dealer-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.positive.0.shared: 8011546 -> 7992853
 EXAMPLE customer-derivatives-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.detail.0.totals.net: -189925270 -> -189971592
 EXAMPLE customer-derivatives-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.control.history.0.tape.cash: 1898130399 -> 1895634048
 EXAMPLE correspondent-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 2196543 -> 2196381
 EXAMPLE correspondent-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.evidence.opening.results.0.pretax: -9068784 -> -9068860
