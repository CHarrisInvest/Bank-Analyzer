run 51823161337	completed	failure
examples (2)=success:154s errors (0)=success:47s errors (5)=failure:78s examples (1)=failure:156s static (lint)=success:48s play (10)=success:41s play (1)=success:72s static (typecheck)=success:73s errors (3)=success:60s errors (4)=success:55s play (0)=success:89s unit (1)=success:126s unit (6)=success:205s static (list)=success:247s unit (5)=failure:164s errors (2)=failure:60s examples (0)=success:112s unit (7)=success:290s errors (1)=failure:77s play (2)=success:71s unit (3)=success:258s unit (8)=failure:124s play (7)=success:71s unit (2)=success:253s play (6)=success:77s unit (4)=success:182s play (4)=success:66s play (5)=success:53s play (9)=success:30s play (3)=success:77s play (11)=success:33s play (8)=success:36s summary=failure:10s
wall 308 s
SUITE b173f662d93f3efbd5f912cd45256d51f880fbc1 Stage 33 parts 1 and 2 in progress
TESTS 4613 in 334 files, passed 4611, failed 2 (0 expected), not run exactly once 0
FAILED packages/sim/test/insurer-catastrophe.test.ts: bank, insurer, parent and group through storms (D3, D4) > leave the bank as it is with no storm at all: its books, its capital, its own incidents, its loans and its offices 
   AssertionError: expected Float64Array[ 0, 5569234863, 0, …(203) ] to deeply equal Float64Array[ 0, 5621714261, 0, …(203) ]
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/insurer-catastrophe.test.ts:146:36
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///ho
FAILED packages/sim/test/shocks-forecast.test.ts: a projection draws nothing, changes nothing and goes on with what has struck: the money that is to leave leaves, once 
   AssertionError: expected 5607740.8999999985 to be less than 5493041.67
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/shocks-forecast.test.ts:30:29
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_mo
SLOWEST 15.9s  of the bank > draw a fan from random economies without using the game's own random months | 14.0s he engine wrote it: over a year’s end, with tax due, late or to come back, and in a packet | 13.1s -beside.test.ts: by state (A2) > takes a refusal, and waits six months before asking again | 13.1s ery month of years of storms, goes on as it would have, and keeps no more than three years | 13.0s ing, finishes what is open, pays its people once and the last mistake, then sends all home | 12.8s ame with titles > led on a property is, through its arrears, its note and every collection | 12.2s  passes every invariant for 120 months under each management style, the same way each time
JOB static success
JOB unit failure
JOB examples failure
JOB play success
JOB errors failure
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
