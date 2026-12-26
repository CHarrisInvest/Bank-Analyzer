run 51877973594	completed	failure
plan=success:4s examples (0)=failure:162s static (lint)=success:216s static (typecheck)=success:74s examples (1)=failure:198s static (list)=success:397s errors (1)=success:885s examples (2)=failure:181s errors (2)=success:766s errors (4)=success:846s errors (3)=success:756s errors (5)=success:739s unit (4)=failure:311s errors (0)=success:862s unit (7)=failure:269s unit (3)=success:230s unit (2)=failure:278s play (2)=success:727s unit (6)=failure:296s unit (1)=failure:243s unit (8)=failure:240s play (1)=success:397s play (0)=success:614s play (4)=success:656s play (5)=success:438s play (10)=success:664s play (7)=success:704s unit (5)=failure:317s play (11)=success:510s play (8)=success:641s play (3)=success:943s play (9)=success:644s chain (stress)=success:26s play (6)=success:842s chain (deposits)=success:30s chain (industry)=success:18s chain (credit)=success:42s chain (backtest)=success:42s chain (failures)=success:408s chain (browser-list)=success:27s chain (e2e1)=success:219s chain (web-build)=success:20s chain (run)=failure:112s chain (operations)=success:491s chain (runs)=success:132s chain (e2e2)=success:223s summary=failure:19s
wall 1501 s
SUITE 36733b50d143538e4e66952955da6fc983152e19 Stage 34, the rest: all parts joined
TESTS 5461 in 383 files, passed 5431, failed 30 (0 expected), not run exactly once 0
FAILED packages/sim/test/issuing.test.ts: ends renewals, keeps earned fees and pays prior rewards (expiry true) 
   AssertionError: expected [ 131725, 141788 ] to deeply equal [ 131698, 141750 ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:408:61
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_m
FAILED packages/sim/test/issuing.test.ts: ends renewals, keeps earned fees and pays prior rewards (expiry false) 
   AssertionError: expected [ 131725, 141788 ] to deeply equal [ 131698, 141750 ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:408:61
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_m
FAILED packages/sim/test/issuing.test.ts: caps payables-only checking, earnings credit, billing and relationship value at active business cards 
   AssertionError: expected 1.488007905999053 to be close to 1.4880079672, received difference is 6.12009469769248e-8, but expected 5e-10
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:449:29
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///ho
FAILED packages/sim/test/issuing.test.ts: keeps non-card ACH attachment and weights only the delivered commercial-card share 
   AssertionError: expected 291313016 to be 291313490 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:484:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
FAILED packages/sim/test/issuing.test.ts: rejects erased, shifted or overstated grace in either product and preserves valid payments 
   AssertionError: expected [ [ 144675, 7338083 ], …(1) ] to deeply equal [ [ 144633, 7335938 ], …(1) ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:522:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-
FAILED packages/sim/test/agent-cards.test.ts: ties approvals and spend to one household holding, fee claim, service journal and both allocations 
   AssertionError: expected 67.17202773088432 to be close to 67.16006, received difference is 0.011967730884322236, but expected 0.00005
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/agent-cards.test.ts:120:26
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file://
FAILED packages/sim/test/agent-cards.test.ts: measures a complete second year, refuses excess cash and discharges only after settlement 
   AssertionError: expected 428.7768174900355 to be close to 428.73, received difference is 0.04681749003549385, but expected 0.005
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/agent-cards.test.ts:231:29
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home
FAILED packages/sim/test/merchant.test.ts: holds the full failed settlement until an exact reconciliation and a separate restart 
   AssertionError: expected 322443154 to be 322270630 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/merchant.test.ts:86:16
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
FAILED packages/sim/test/merchant.test.ts: settles an adjudicated charge after transfer, receives the estate once, then discharges 
   AssertionError: expected 98507562 to be 98453052 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/merchant.test.ts:107:31
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/
FAILED packages/sim/test/merchant.test.ts: retains obligations during simultaneous interruption, runoff and delayed default 
   AssertionError: expected 15268672 to be 15260223 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/merchant.test.ts:223:28
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/
FAILED packages/sim/test/trust.test.ts: delivers every service once, separates collective interests, and discharges duties after runoff 
   AssertionError: expected { inputs: { media: +0, …(9) }, …(32) } to match object { collective: 1305893707, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Ana
FAILED packages/sim/test/trust.test.ts: carries invested collective interests through an outage, recovery, runoff and signed transfer 
   AssertionError: expected 898062312 to be 898062317 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/trust.test.ts:382:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.
FAILED packages/sim/test/community-study.test.ts: every case of the study > keeps its results as measured: the base case is inside its bands but for new markets, a tenth of a point under 
   AssertionError: expected { yields: [ …(2) ], …(13) } to match object { Object (heldBy, payback, ...) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/deno
FAILED packages/sim/test/warehouse.test.ts: rebuilds day weights and matches actual principal, deferred fees, FTP, RWA and both reserve legs 
   AssertionError: expected { name: 'warehouse_lending', …(38) } to match object { ftp: -3284825, …(6) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denov
FAILED packages/sim/test/securitization.test.ts: posts actual sale, ACL, retained, next secured and overlapping monthly distributions 
   AssertionError: expected { pool: { t: { …(13) }, …(15) }, …(8) } to match object { proceeds: 11455428, …(3) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyz
FAILED packages/sim/test/securitization.test.ts: reconstructs annual contribution from gross retained cash, checks adjacent cents, steps, erosion and funding 
   AssertionError: expected [ -788877664, -788877664, -809277665 ] to deeply equal [ -806111513, -806111514, -826511514 ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/securitization.test.ts:326:70
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner
FAILED packages/sim/test/agency.test.ts: independently reconciles every quote and the actual cohort acquisition and closed costs 
   AssertionError: expected { month: 40, …(8) } to match object { perPolicy: 168826, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
FAILED packages/sim/test/warehouse-corrections.test.ts: rejects changed lock and capacity even with a refreshed input check and no change in awards 
   AssertionError: expected 690234401 to be 689996764 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:133:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denov
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement false, competing false, retain true 
   AssertionError: expected 1320611970 to be 1320611877 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:166:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement false, competing false, retain false 
   AssertionError: expected 51502000 to be 51501958 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:166:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement true, competing false, retain true 
   AssertionError: expected 1227240310 to be 1227240224 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:166:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement true, competing true, retain true 
   AssertionError: expected 1219066692 to be 1219066624 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:166:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/abl.test.ts: renews only on express clean authority and atomically rejects exit conflicts 
   AssertionError: expected +0 to be 1 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/abl.test.ts:263:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2
FAILED packages/sim/test/abl.test.ts: tests 36 actual installation months with simultaneous respondent lending and cash refusals 
   Error: [{"entityOrders":[{"month":31,"id":3,"action":"commit","amount":10000}]},{"ok":false,"issues":[{"control":"entityOrders","code":"notAllowed"}]},[{"id":1,"terms":{"line":"abl","route":{"mode":"build","producers":1,"rampMonths":3,"platformCents":1000000},"abl":{"accepted":true,"reviewed":true,"expires":180,"limit":200000000,"owned":true,"perfected":true,"firstLien":true,"receivable":0.8,"inventory":0.5}},"jurisdiction":"CA","vote":false,"signed":1,"consent":10,"filed":1,"earliest":9,"effect
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 0 
   AssertionError: expected 20.75342150462976 to be close to 20.7519978, received difference is 0.0014237046297580491, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:28:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at f
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 0.5 
   AssertionError: expected 20.75342150462976 to be close to 20.7519978, received difference is 0.0014237046297580491, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:28:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at f
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 1 
   AssertionError: expected 20.75342150462976 to be close to 20.7519978, received difference is 0.0014237046297580491, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:28:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at f
FAILED packages/sim/test/dealer-corrections.test.ts: reserves the worse current file once and carries only the basic and sweep mandates 
   AssertionError: expected [ 3350206, 5622380, 8142792 ] to deeply equal [ 3350519, 5622545, 8142792 ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/dealer-corrections.test.ts:147:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Ana
FAILED packages/sim/test/dealer-corrections.test.ts: preserves both stressed lien pools through recovery, reload and a qualified exit 
   AssertionError: expected { product: 'margin_loans', …(13) } to match object { paid: 25257627, …(3) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo
FAILED packages/sim/test/equipment.test.ts: reconciles Batch A through runoff, an unfunded obligation and its cure 
   AssertionError: expected { id: 1, bank: false, …(13) } to match object { stock: +0, completed: null, …(1) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer
SLOWEST 23.6s ery month of years of storms, goes on as it would have, and keeps no more than three years | 22.3s  growing the same business: every save loads, and its first whole year is the first judged | 18.4s  economy > passes every invariant for ten years under each setting, the same way each time | 16.9s d closed at random, two of them with one company, months on a given economy among them (3) | 16.8s d closed at random, two of them with one company, months on a given economy among them (1) | 16.6s  their way > holds a new company’s hire past its month and lets it in once lifted, by hand | 16.5s lives or fails by its own figures, with every check of the books each month for four years
JOB plan success
JOB static success
JOB unit failure
JOB examples failure
JOB play success
JOB errors success
JOB chain failure
TESTS browser 88 of 88, passed 88, each once: true
RESULT FAIL
CHAINLINE stress PASS: every kind of loan held to the band is inside it, the failures are within theirs, and every bank ties.
CHAIN stress ok exit 0 13 s, 0 marked: pnpm sim:calibrate --layer stress --markets
CHAINLINE deposits PASS: every beta and the shift out of checking meet the rule.
CHAIN deposits ok exit 0 16 s, 0 marked: pnpm sim:calibrate --layer deposits --markets
CHAINLINE industry PASS: the first simulated quarter is within tolerance of the published figures.
CHAINMARK industry MISS  Net interest margin, community banks          3.66%   published 3.81%, within 0.15%
CHAINMARK industry MISS  Return on assets, without one-time items      1.27%   published 1.37%, within 0.10%
CHAIN industry ok exit 0 3 s, 2 marked: pnpm sim:calibrate --layer industry
CHAINLINE credit PASS: every product and every kind of loan is within its band.
CHAIN credit ok exit 0 30 s, 0 marked: pnpm sim:calibrate --layer credit
CHAINLINE backtest PASS: every figure and every total meets the rule.
CHAIN backtest ok exit 0 11 s, 0 marked: pnpm sim:calibrate --layer agents --markets
CHAINLINE failures PASS: failures come at the rates the bands allow, and every invariant held.
CHAINMARK failures FAILURES-1      3                    0     $0.0B         $0.0B (-)   3.74%    1.57%*        0.66%        36   4243
CHAINMARK failures FAILURES-1      6    (after)         2     $1.1B      $0.0B (2.4%)   3.84%    1.63%*        0.74%        18   4238
CHAINMARK failures FAILURES-1      9    (after)         0     $0.0B         $0.0B (-)   3.72%    1.61%*        0.56%        11   4233
CHAINMARK failures FAILURES-1     10    (after)         0     $0.0B         $0.0B (-)   3.75%    1.53%*        0.40%        17   4233
CHAINMARK failures FAILURES-3      5    (after)         0     $0.0B         $0.0B (-)   3.59%    1.57%*        0.47%        45   4240
CHAINMARK failures 9                         78.6%*        66.6%         62.8%         61.2%         58.2%         56.8%         57.0%         56.1%
CHAIN failures ok exit 0 394 s, 6 marked: pnpm sim:calibrate --layer failures --markets
CHAIN browser-list ok exit 0 10 s, 0 marked: pnpm --filter @denovo/web exec playwright test --list --reporter=json
CHAINLINE e2e1 44 passed (3.4m)
CHAIN e2e1 ok exit 0 203 s, 0 marked: pnpm e2e --shard=1/2 --reporter=list,json
CHAIN web-build ok exit 0 4 s, 0 marked: pnpm web:build
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 24 a6683bd91722f854
CHAINLINE run Default replay checkpoints (cents, decimal ROA) {"quarter36":6040454,"release45":41564311,"year5Income":200917990,"year5Assets":186257304007,"year7Provision":435549165,"provision":1526993462,"pretax":1181251820,"income":834330838,"roa":0.012944544069581228,"assets":39176636765,"loans":20866716236,"cet1":3684330838}
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 120 51a5881f26086403
CHAINLINE run State hash 51a5881f26086403
CHAINLINE run Net income in the quarter to June 2029, the game's month 36: $0.06M.
CHAINPINS [{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":24,"hash":"a6683bd91722f854","ok":false},{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":120,"hash":"51a5881f26086403","ok":false}]
CHAIN run FAIL exit 0 98 s, 0 marked: pnpm sim:run --seed DE-NOVO --months 120 --industry --checkpoints --profit
CHAINLINE operations PASS: the default bank wins its customers within appendix B §8’s anchors and stands between its size’s quartiles, a leased branch breaks even within 13 §7.2’s range, and the bank scripted to grow stands between the quartiles in the middle of its years (317 s; the profit by month 36 is the ten-year game's own check).
CHAINMARK operations December 2030      $193M  $100 million to $300 million      74.8%   56.4%-74.8%    56.7%-73.5%      3.36%* 2.20%-3.17%
CHAINMARK operations December 2032      $457M  $300 million to $1 billion        71.4%*  54.8%-71.1%    56.3%-74.2%      2.83%  2.18%-2.99%
CHAINMARK operations December 2030      $116M  $100 million to $300 million      73.1%   56.4%-74.8%    56.7%-73.5%      3.45%* 2.20%-3.17%
CHAINMARK operations December 2031      $138M  $100 million to $300 million      63.7%   56.4%-74.8%    55.4%-73.5%      3.20%* 2.20%-3.17%
CHAIN operations ok exit 0 321 s, 4 marked: pnpm sim:calibrate --layer operations --markets
CHAINLINE runs PASS: runs fall where they should, and a bank built to the pattern of 2023 fails as those banks did.
CHAIN runs ok exit 0 119 s, 0 marked: pnpm sim:calibrate --layer runs --markets
CHAINLINE e2e2 44 passed (3.5m)
CHAIN e2e2 ok exit 0 209 s, 0 marked: pnpm e2e --shard=2/2 --reporter=list,json
 [command]/usr/bin/git version
 Post job cleanup.
 EXAMPLE wealth-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.examples.0.view.wealth.statement.inputs.media: 4830 -> 4831
 EXAMPLE wealth-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.mixes.0.cross: 20.751997795044357 -> 20.75342150462976
 EXAMPLE warehouse-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 4521381 -> 4521403
 EXAMPLE warehouse-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.peak: 1320611877 -> 1320611970
 EXAMPLE trust-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.view.trust.statement.linked: 71.52621186155376 -> 71.53180671500357
 EXAMPLE treasury-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.corrections.beforeActivation.workload: 16.972310868355713 -> 16.975687663829238
 EXAMPLE title-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.kinds.0.valuation.pretax: -5906000 -> -86872203
 EXAMPLE shocks-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.oneStorm.9.otherBanksLate: 6.6 -> 6.58
 EXAMPLE servicing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.servicing.6.collections: 784220 -> 784265
 EXAMPLE securitization-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.equipment.1.close.placed.result.pool.notes.2.value: 1826 -> 1828
 EXAMPLE processing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.3.processing.byRevenue: -4933661 -> -19082088
 EXAMPLE ndfi-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 4601860 -> 4601886
 EXAMPLE merchant-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.interruption.held: 322270630 -> 322443154
 EXAMPLE loan-market-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.months.10.others: 10209654144 -> 10209654143
 EXAMPLE issuing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.reports.0.line.net: -25573779 -> -25572314
 EXAMPLE issuing-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.renewals.0.charges.0.annual: 131698 -> 131725
 EXAMPLE insurer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.storms.bare.bank.cet1: 2226981253 -> 2224342174
 EXAMPLE industry-lines-example new, exit 0
 EXAMPLE entity-books DIFFERS {"zeroRows":0,"zeroKeys":11} $.4.entity.support new
 EXAMPLE dealer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.study.paths.0.shared: 7992416 -> 7992492
 EXAMPLE dealer-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.positive.0.shared: 7992416 -> 7992492
 EXAMPLE correspondent-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.evidence.aging.2.r.missed new
 EXAMPLE community-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.shared.0: 4802229 -> 4802487
 EXAMPLE cards-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.years.0.spend: 3407521.0996575723 -> 3407859.0556062195
 EXAMPLE capital-markets-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.1.health.net: -136908391 -> -223089486
 EXAMPLE brokerage-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.close.payroll: 3570209 -> 3570214
 EXAMPLE brokerage-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.crash.0.concentration: 0.016166507489099143 -> 0.01616499077109995
 EXAMPLE batch-a DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.statement.interestIncome: 69872326 -> 69874818
