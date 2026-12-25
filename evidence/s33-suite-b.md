run 51825440312	completed	failure
static (typecheck)=success:56s examples (0)=success:110s play (7)=success:80s errors (0)=success:62s unit (1)=success:164s examples (1)=failure:149s static (list)=success:196s examples (2)=success:176s static (lint)=success:52s unit (4)=success:188s unit (8)=success:169s errors (4)=success:55s play (9)=success:42s play (6)=success:66s play (2)=success:95s play (8)=success:51s play (3)=success:73s play (0)=success:88s play (11)=success:41s errors (3)=success:64s play (1)=success:52s play (10)=success:29s play (5)=success:71s unit (6)=success:259s errors (5)=success:44s errors (1)=success:60s unit (7)=success:202s unit (3)=failure:440s unit (2)=success:193s errors (2)=success:67s unit (5)=failure:255s play (4)=success:83s summary=failure:20s
wall 549 s
SUITE 8efa343a2c7845b07fc2954bcc2fe5013bbeda1c Stage 33 parts 1 and 2
TESTS 4615 in 334 files, passed 4612, failed 3 (0 expected), not run exactly once 0
FAILED packages/sim/test/desk-orders.test.ts: customer swaps, at the bank and at its subsidiary > keep a policy, a renewal, a replacement or a close when a suspended desk’s runoff or restart follows it: swapOffice 
   TestTimeoutError: Test timed out in 20000ms.
    at task (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2763:43)
    at Object.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/de
FAILED packages/sim/test/desk-orders.test.ts: customer swaps, at the bank and at its subsidiary > refuse a saved order that could not have been given, with an instruction after it or none 
   TestTimeoutError: Test timed out in 20000ms.
    at task (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2763:43)
    at Object.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/de
FAILED packages/sim/test/insurer-catastrophe.test.ts: bank, insurer, parent and group through storms (D3, D4) > leave the bank as it is with no storm at all: its books, its capital, its own incidents, its loans and its offices 
   AssertionError: expected Float64Array[ 0, 5569234863, 0, …(203) ] to deeply equal Float64Array[ 0, 5621714261, 0, …(203) ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/insurer-catastrophe.test.ts:146:36
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///ho
SLOWEST 24.5s  a replacement or a close when a suspended desk’s runoff or restart follows it: swapOffice | 24.2s  refuse a saved order that could not have been given, with an instruction after it or none | 19.3s s an issue, a policy or a renewal through a save and a packet, whatever is signed after it | 19.0s refuses a saved order that could not have been given, with an instruction after it or none | 18.2s very other the case or the company can take that month, in either turn, and plays on alike | 18.0s replacement or a close when a suspended desk’s runoff or restart follows it: customerSwaps | 17.9s suspended and a restart, a runoff or an offer follows, and carries them out if it restar
JOB static success
JOB unit failure
JOB examples failure
JOB play success
JOB errors success
RESULT FAIL
 Post job cleanup.
 [command]/usr/bin/git version
 EXAMPLE title-example new, exit 0
 EXAMPLE shocks-example new, exit 0
 EXAMPLE insurer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.storms.bare.months added {"month":38,"storms":[{"cost":63474842,"first":79156067}],"inForce":80154857,"surplus":1247026499,"authorized":680002648,"required":680002648,"floor":476001854,
 ##[error]Process completed with exit code 1.
 $.storms.bare.surplus: 128893867 -> 708922066
 $.storms.bare.months lost {"month":38,"storms":[{"cost":245832236,"first":306564180}],"inForce":80154994,"surplus":1048901343,"authorized":680277373,"required":680277373,"floor":47619416
 $.storms.bare.months added {"month":49,"storms":[{"cost":174490444,"first":93600538}],"inForce":71670556,"surplus":950655510,"authorized":553856879,"required":553856879,"floor":387699816,
