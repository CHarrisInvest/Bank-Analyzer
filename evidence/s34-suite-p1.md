run 51844556366	completed	failure
plan=success:5s static (lint)=success:49s examples (2)=failure:170s static (list)=success:262s errors (3)=success:54s static (typecheck)=success:70s errors (4)=success:49s errors (5)=success:52s examples (1)=failure:149s errors (1)=success:44s errors (2)=success:47s examples (0)=failure:133s unit (2)=failure:221s errors (0)=success:62s unit (1)=failure:249s unit (3)=failure:207s unit (6)=failure:193s unit (4)=failure:241s unit (8)=failure:253s unit (5)=failure:246s unit (7)=failure:210s play (11)=success:44s play (2)=success:50s play (1)=success:76s play (3)=success:59s play (9)=success:35s play (4)=success:72s play (5)=success:43s play (10)=success:37s play (8)=success:36s play (7)=success:52s play (0)=success:59s play (6)=success:45s chain=skipped:0s summary=failure:10s
wall 327 s
SUITE 4272f9431e8db0a3db5b1353919da6de620eda9c Stage 34 part 1, four repairs
TESTS 4853 in 349 files, passed 4816, failed 37 (2 expected), not run exactly once 0
FAILED packages/sim/test/issuing.test.ts: caps payables-only checking, earnings credit, billing and relationship value at active business cards 
   AssertionError: expected 1.489852066620654 to be close to 1.48985203175, received difference is 3.487065414198298e-8, but expected 5e-10
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:445:29
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///
FAILED packages/sim/test/issuing.test.ts: keeps non-card ACH attachment and weights only the delivered commercial-card share 
   AssertionError: expected 298352267 to be 298352656 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:477:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
FAILED packages/sim/test/issuing.test.ts: rejects erased, shifted or overstated grace in either product and preserves valid payments 
   AssertionError: expected [ [ 148668, 7540859 ], …(1) ] to deeply equal [ [ 148668, 7540857 ], …(1) ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/issuing.test.ts:512:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-
EXPECTED packages/sim/test/save.test.ts: golden hashes > reproduces the same state from the same seed and decisions at 24 and 120 months 
FAILED packages/sim/test/merchant.test.ts: holds the full failed settlement until an exact reconciliation and a separate restart 
   AssertionError: expected 322270630 to be 322270861 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/merchant.test.ts:79:16
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
FAILED packages/sim/test/merchant.test.ts: settles an adjudicated charge after transfer, receives the estate once, then discharges 
   AssertionError: expected 98453052 to be 98453009 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/merchant.test.ts:98:31
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.
FAILED packages/sim/test/merchant.test.ts: retains obligations during simultaneous interruption, runoff and delayed default 
   AssertionError: expected 15260223 to be 15260217 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/merchant.test.ts:212:28
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/
FAILED packages/sim/test/trust.test.ts: delivers every service once, separates collective interests, and discharges duties after runoff 
   AssertionError: expected { inputs: { media: +0, …(9) }, …(32) } to match object { collective: 1306537601, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Ana
FAILED packages/sim/test/trust.test.ts: carries invested collective interests through an outage, recovery, runoff and signed transfer 
   AssertionError: expected 898590107 to be 898590090 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/trust.test.ts:374:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.
FAILED packages/sim/test/desk-orders.test.ts: a swaps office left owing its bill for ten years > loads every month, and the accounts by line still tie 
   AssertionError: expected 0 to be greater than 48
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/desk-orders.test.ts:369:17
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_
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
FAILED packages/sim/test/warehouse.test.ts: rebuilds day weights and matches actual principal, deferred fees, FTP, RWA and both reserve legs 
   AssertionError: expected { name: 'warehouse_lending', …(38) } to match object { ftp: -3284825, …(6) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denov
FAILED packages/sim/test/customer-derivatives.test.ts: consolidates the funded office once through holding-company formation, including the 5.l pickup elimination 
   AssertionError: expected -18111270 to be -18049375 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/customer-derivatives.test.ts:371:25
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo
FAILED packages/sim/test/insurer-catastrophe.test.ts: bank, insurer, parent and group through storms (D3, D4) > leave the bank as it is with no storm at all: its books, its capital, its own incidents, its loans and its offices 
   AssertionError: expected Float64Array[ 0, 5579136430, 0, …(203) ] to deeply equal Float64Array[ 0, 5628371431, 0, …(203) ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/insurer-catastrophe.test.ts:146:36
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///ho
FAILED packages/sim/test/title-company-study.test.ts: agrees with a worksheet of its own on every case, keeps its bands, and tells every miss (C5) 
   AssertionError: expected [ { kind: 'policies', …(3) }, …(3) ] to deeply equal [ { kind: 'policies', …(3) }, …(3) ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/title-company-study.test.ts:24:30
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner
FAILED packages/sim/test/securitization.test.ts: posts actual sale, ACL, retained, next secured and overlapping monthly distributions 
   AssertionError: expected 222085 to be 218703 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/securitization.test.ts:95:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
FAILED packages/sim/test/securitization.test.ts: reserves competing cash at 11a and cannot use hoped-for proceeds to pay execution 
   AssertionError: expected { cash: 130995836, …(3) } to deeply equal { cash: 130936931, …(3) }
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/securitization.test.ts:350:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-A
FAILED packages/sim/test/agency.test.ts: independently reconciles every quote and the actual cohort acquisition and closed costs 
   AssertionError: expected { month: 40, …(8) } to match object { perPolicy: 172051, …(4) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules
EXPECTED packages/sim/test/economy-game.test.ts: golden hashes, with an economy > reproduces the same state from the same seed and decisions at 24 and 120 months 
FAILED packages/sim/test/trading.test.ts: settles and discovers otc independently of the issuer cash and prior float 
   AssertionError: expected 1595593658 to be 1595894664 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/trading.test.ts:136:45
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modul
FAILED packages/sim/test/trading.test.ts: settles and discovers national independently of the issuer cash and prior float 
   AssertionError: expected 1595593658 to be 1595894664 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/trading.test.ts:136:45
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modul
FAILED packages/sim/test/trading.test.ts: settles and discovers premier independently of the issuer cash and prior float 
   AssertionError: expected 1595593658 to be 1595894664 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/trading.test.ts:136:45
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modul
FAILED packages/sim/test/trading.test.ts: locks prior quarterly estimates before either future close and uses weighted shares for the IPO quarter 
   AssertionError: expected 11666242.333333334 to be 11666556.666666666 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/trading.test.ts:168:51
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/d
FAILED packages/sim/test/warehouse-corrections.test.ts: rejects changed lock and capacity even with a refreshed input check and no change in awards 
   AssertionError: expected 740033613 to be 739526311 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:129:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denov
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement false, competing false, retain true 
   AssertionError: expected 1320664219 to be 1320664230 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:157:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement false, competing false, retain false 
   AssertionError: expected 51555710 to be 51555981 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:157:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement true, competing false, retain true 
   AssertionError: expected 1219645101 to be 1219644026 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:157:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/warehouse-corrections.test.ts: ties actual installation, replacement true, competing true, retain true 
   AssertionError: expected 1219124458 to be 1219123723 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/warehouse-corrections.test.ts:157:18
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/den
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 0 
   AssertionError: expected 21.424219438928915 to be close to 21.42427337, received difference is 0.00005393107108631057, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:25:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    a
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 0.5 
   AssertionError: expected 21.424219438928915 to be close to 21.42427337, received difference is 0.00005393107108631057, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:25:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    a
FAILED packages/sim/test/wealth-corrections.test.ts: denominates six portable clients in households with large dollar share 1 
   AssertionError: expected 21.42421943892892 to be close to 21.42427337, received difference is 0.00005393107108275785, but expected 5e-7
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/wealth-corrections.test.ts:25:19
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at
FAILED packages/sim/test/dealer-corrections.test.ts: reserves the worse current file once and carries only the basic and sweep mandates 
   AssertionError: expected [ 3287019, 5589150, 8142792 ] to deeply equal [ 3287012, 5589147, 8142792 ]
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
SLOWEST 28.5s ery month of years of storms, goes on as it would have, and keeps no more than three years | 20.8s  their way > holds a new company’s hire past its month and lets it in once lifted, by hand | 19.5s heir way > holds a new company’s hire past its month and lets it in once lifted, by policy | 16.8s eir way > does the same for more closers at a company at work, whose people stay meanwhile | 14.7s  economy > passes every invariant for ten years under each setting, the same way each time | 13.8s  of the bank > draw a fan from random economies without using the game's own random months | 11.9s -beside.test.ts: by state (A2) > takes a refusal, and waits six months before asking aga
JOB plan success
JOB static success
JOB unit failure
JOB examples failure
JOB play success
JOB errors success
JOB chain skipped
RESULT FAIL
gh: HTTP 404
 [command]/usr/bin/git version
 Post job cleanup.
 ##[error]Process completed with exit code 1.
 EXAMPLE wealth-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.examples.0.view.wealth.statement.linked: 39.69759338850671 -> 39.697521070601404
 EXAMPLE wealth-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.mixes.0.cross: 21.42427336622139 -> 21.424219438928915
 EXAMPLE warehouse-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 4531374 -> 4531382
 EXAMPLE warehouse-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.peak: 1320664230 -> 1320664219
 EXAMPLE trust-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.view.trust.statement.inputs.media: 8530 -> 8531
 EXAMPLE treasury-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.corrections.beforeActivation.workload: 17.269637856897674 -> 17.269638801053787
 EXAMPLE title-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.study.commonCostsAMonth.0.revenue: 3276730 -> 3275945
 EXAMPLE syndications-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.timing.assets: 4001893760 -> 4001818814
 EXAMPLE shocks-example new, exit 0
 EXAMPLE servicing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.lifetime.1.net: -15758255 -> -15758502
 EXAMPLE securitization-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.equipment.0.close.funding.cash: 130936931 -> 130995836
 EXAMPLE sba-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.lifetime.1.net: -15820820 -> -15821067
 EXAMPLE processing-example new, exit 0
 EXAMPLE ndfi-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 4612401 -> 4612435
 EXAMPLE merchant-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.interruption.held: 322270861 -> 322270630
 EXAMPLE issuing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.reports.0.line.net: -24945757 -> -24936463
 EXAMPLE issuing-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.renewals.0.pretax: -3030889 -> -3030756
 EXAMPLE insurer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.group.insurance.tier1: 469902788 -> 469902868
 EXAMPLE equipment-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.reports.0.net: -6916996 -> -6916877
 EXAMPLE entity-books DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.bankCash: 273621138 -> 273617633
 EXAMPLE dealer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.study.paths.0.shared: 8011546 -> 8011121
 EXAMPLE dealer-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.positive.0.shared: 8011546 -> 8011121
 EXAMPLE customer-derivatives-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.detail.0.totals.net: -189925270 -> -189961760
 EXAMPLE customer-derivatives-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.control.history.0.tape.cash: 1898130399 -> 1898235339
 EXAMPLE correspondent-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 2196543 -> 2196541
 EXAMPLE correspondent-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.evidence.opening.results.0.pretax: -9068784 -> -9068708
 EXAMPLE community-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.limit.cap: 388422016 -> 388410708
