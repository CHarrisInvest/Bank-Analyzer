run 51851674379	completed	failure
plan=success:3s static (lint)=success:73s examples (2)=success:197s examples (0)=success:109s static (typecheck)=success:77s static (list)=success:258s examples (1)=failure:155s unit (2)=failure:180s unit (3)=success:280s unit (5)=success:263s unit (8)=success:191s unit (4)=success:292s unit (1)=failure:171s unit (7)=success:246s unit (6)=failure:229s chain=skipped:0s play=skipped:0s errors=skipped:0s summary=failure:6s
wall 315 s
SUITE 8548836e3822f9a4146709f0206fff73e3b89376 Stage 33 with suppliers off
TESTS 4843 in 349 files, passed 4828, failed 15 (0 expected), not run exactly once 0
FAILED packages/sim/test/shocks-together.test.ts: two shocks in one month (E2) > a storm and a supplier: each loss once, one mark, and customers shaken by each 
   AssertionError: expected 247091 to be greater than 247091
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-together.test.ts:44:28
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/v
FAILED packages/sim/test/shocks-together.test.ts: storms and suppliers beside > frauds, a break-in and outages 
   AssertionError: expected [ false, true, true ] to deeply equal [ true, true, true ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-together.test.ts:105:42
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/
FAILED packages/sim/test/shocks-together.test.ts: storms and suppliers beside > a run 
   AssertionError: expected [ false, true, true ] to deeply equal [ true, true, true ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-together.test.ts:105:42
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/
FAILED packages/sim/test/shocks-together.test.ts: storms and suppliers beside > a recession 
   AssertionError: expected [ false, true, true ] to deeply equal [ true, true, true ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-together.test.ts:105:42
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/
FAILED packages/sim/test/shocks-together.test.ts: storms and suppliers beside > a consent order 
   AssertionError: expected [ false, true, true ] to deeply equal [ true, true, true ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-together.test.ts:105:42
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2949:64
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/
FAILED packages/sim/test/shocks-lines.test.ts: equipment 
   AssertionError: expected 0 to be greater than 13
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-lines.test.ts:65:17
    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
    at async file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
FAILED packages/sim/test/shocks-lines.test.ts: agency 
   AssertionError: expected 0 to be greater than 27
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-lines.test.ts:65:17
    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
    at async file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
FAILED packages/sim/test/shocks-lines.test.ts: cards 
   AssertionError: expected 0 to be greater than 34
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-lines.test.ts:65:17
    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
    at async file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
FAILED packages/sim/test/shocks-lines.test.ts: servicing 
   AssertionError: expected 0 to be greater than 25
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-lines.test.ts:65:17
    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
    at async file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2864:20
FAILED packages/sim/test/shocks-lines.test.ts: a line whose own rules ask for a restart is suspended at the close of the month of the failure, refused one while the company is down, and may have it when it is not 
   Error: Missing underwriting evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/bin/capital-markets.ts:22:80)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-lines.test.ts:88:17
    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
    at async file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19
FAILED packages/sim/test/shocks-suppliers.test.ts: one failure (D2) > in a game is one loss, one outage to customers and one mark against third-party risk, beside the same game without it 
   Error: Missing underwriting evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/bin/capital-markets.ts:22:80)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-suppliers.test.ts:112:17
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:
FAILED packages/sim/test/shocks-suppliers.test.ts: what stands of a failure (F2, F5, G2) > is in a save, and a row that no draw made is refused, as is one left out, changed, or kept past its end 
   Error: Missing underwriting evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/bin/capital-markets.ts:22:80)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-suppliers.test.ts:151:17
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:
FAILED packages/sim/test/shocks-suppliers.test.ts: what stands of a failure (F2, F5, G2) > goes on in a projection, which draws no other, and in a worker’s copy of it 
   Error: Missing underwriting evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/bin/capital-markets.ts:22:80)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-suppliers.test.ts:172:17
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:
FAILED packages/sim/test/shocks-suppliers.test.ts: what stands of a failure (F2, F5, G2) > is told by the engine: who relies on whom, and until when a company is down 
   Error: Missing underwriting evidence
    at need (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/bin/capital-markets.ts:22:80)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-suppliers.test.ts:224:59
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:
FAILED packages/sim/test/shocks-suppliers.test.ts: the processor on the bank’s platforms (D3) > is down once when a platform it shares fails, credits its clients by their own contracts, and is not when one it does not share does 
   AssertionError: expected 0 to be greater than 0
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-suppliers.test.ts:240:25
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.
SLOWEST 17.7s ery month of years of storms, goes on as it would have, and keeps no more than three years | 16.2s  economy > passes every invariant for ten years under each setting, the same way each time | 14.4s -beside.test.ts: by state (A2) > takes a refusal, and waits six months before asking again | 13.2s lives or fails by its own figures, with every check of the books each month for four years | 13.0s lives or fails by its own figures, with every check of the books each month for four years | 12.8s packages/sim/test/data-services-orders.test.ts: every state by every order > working | 12.2s heir way > holds a new company’s hire past its month and lets it in once lifted, by policy | 12.
JOB plan success
JOB static success
JOB unit failure
JOB examples failure
JOB play skipped
JOB errors skipped
JOB chain skipped
RESULT FAIL
gh: HTTP 404
 Post job cleanup.
 [command]/usr/bin/git version
 EXAMPLE shocks-example new, exit 0
 EXAMPLE processing-example new, exit 0
 EXAMPLE insurer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.storms.bare.months added {"month":38,"storms":[{"cost":63474842,"first":79156067}],"inForce":80154857,"surplus":1247026499,"authorized":680002648,"required":680002648,"floor":476001854,
 ##[error]Process completed with exit code 1.
 $.storms.bare.surplus: 128893867 -> 708922066
 $.storms.bare.months lost {"month":38,"storms":[{"cost":245832236,"first":306564180}],"inForce":80154994,"surplus":1048901343,"authorized":680277373,"required":680277373,"floor":47619416
 $.storms.bare.months added {"month":49,"storms":[{"cost":174490444,"first":93600538}],"inForce":71670556,"surplus":950655510,"authorized":553856879,"required":553856879,"floor":387699816,
