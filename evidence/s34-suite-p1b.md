run 51869011887	completed	failure
plan=success:8s examples (1)=failure:198s examples (2)=failure:196s static (list)=success:328s errors (1)=success:68s examples (0)=failure:113s errors (5)=success:85s static (typecheck)=success:84s static (lint)=success:50s errors (3)=success:64s errors (2)=success:70s unit (2)=success:209s unit (5)=failure:234s errors (0)=success:81s unit (1)=success:266s unit (7)=success:334s unit (6)=success:313s unit (4)=failure:261s unit (3)=success:204s unit (8)=success:204s play (7)=success:55s play (4)=success:71s play (9)=success:51s play (5)=success:62s errors (4)=success:72s chain (backtest)=success:36s play (6)=success:32s chain (credit)=success:43s play (1)=success:61s play (3)=success:66s play (0)=success:73s chain (e2e2)=success:203s play (8)=success:30s play (2)=success:44s chain (browser-list)=success:39s play (11)=success:41s play (10)=success:34s chain (operations)=success:204s chain (deposits)=success:44s chain (failures)=success:381s chain (industry)=success:17s chain (stress)=success:20s chain (runs)=success:127s chain (run)=success:102s chain (web-build)=success:18s chain (e2e1)=success:230s summary=failure:21s
wall 578 s
SUITE c0ecfedc9f514fb12eb60069ba003ff3d82b2829 Stage 34, part 1 on the committed Stage 33
TESTS 4999 in 356 files, passed 4997, failed 2 (0 expected), not run exactly once 0
FAILED packages/sim/test/data-services-study.test.ts: keeps each miss of the bands with its cause 
   AssertionError: expected 251837 to be 251854 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/data-services-study.test.ts:96:32
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_mo
FAILED packages/sim/test/syndication-lifecycle.test.ts: leaving the desk (C6) > sale: a dated proposal with no buyer changes no book and brings no proceeds, early or late 
   AssertionError: expected 7300685 to be 7300686 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/syndication-lifecycle.test.ts:606:28
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/no
SLOWEST 27.9s ery month of years of storms, goes on as it would have, and keeps no more than three years | 22.1s lives or fails by its own figures, with every check of the books each month for four years | 21.6s lives or fails by its own figures, with every check of the books each month for four years | 20.5s  their way > holds a new company’s hire past its month and lets it in once lifted, by hand | 19.9s d closed at random, two of them with one company, months on a given economy among them (3) | 19.6s -beside.test.ts: by state (A2) > takes a refusal, and waits six months before asking again | 19.5s heir way > holds a new company’s hire past its month and lets it in once lifted, by poli
JOB plan success
JOB static success
JOB unit failure
JOB examples failure
JOB play success
JOB errors success
JOB chain success
TESTS browser 88 of 88, passed 88, each once: true
RESULT FAIL
CHAINLINE backtest PASS: every figure and every total meets the rule.
CHAIN backtest ok exit 0 8 s, 0 marked: pnpm sim:calibrate --layer agents --markets
CHAINLINE credit PASS: every product and every kind of loan is within its band.
CHAIN credit ok exit 0 27 s, 0 marked: pnpm sim:calibrate --layer credit
CHAINLINE e2e2 44 passed (3.1m)
CHAIN e2e2 ok exit 0 187 s, 0 marked: pnpm e2e --shard=2/2 --reporter=list,json
CHAIN browser-list ok exit 0 8 s, 0 marked: pnpm --filter @denovo/web exec playwright test --list --reporter=json
CHAINLINE operations PASS: the default bank wins its customers within appendix B §8’s anchors and stands between its size’s quartiles, a leased branch breaks even within 13 §7.2’s range, and the bank scripted to grow stands between the quartiles in the middle of its years (190 s; the profit by month 36 is the ten-year game's own check).
CHAINMARK operations December 2030      $193M  $100 million to $300 million      74.8%   56.4%-74.8%    56.8%-73.5%      3.36%* 2.20%-3.17%
CHAINMARK operations December 2032      $457M  $300 million to $1 billion        71.4%*  54.8%-71.1%    56.4%-74.2%      2.83%  2.18%-2.99%
CHAINMARK operations December 2030      $116M  $100 million to $300 million      73.3%   56.4%-74.8%    56.8%-73.5%      3.48%* 2.20%-3.17%
CHAINMARK operations December 2031      $137M  $100 million to $300 million      63.6%   56.4%-74.8%    55.3%-73.6%      3.24%* 2.20%-3.17%
CHAIN operations ok exit 0 193 s, 4 marked: pnpm sim:calibrate --layer operations --markets
CHAINLINE deposits PASS: every beta and the shift out of checking meet the rule.
CHAIN deposits ok exit 0 17 s, 0 marked: pnpm sim:calibrate --layer deposits --markets
CHAINLINE failures PASS: failures come at the rates the bands allow, and every invariant held.
CHAINMARK failures FAILURES-1      3                    0     $0.0B         $0.0B (-)   3.74%    1.56%*        0.66%        36   4243
CHAINMARK failures FAILURES-1      6    (after)         2     $1.1B      $0.0B (2.4%)   3.84%    1.64%*        0.74%        18   4238
CHAINMARK failures FAILURES-1      9    (after)         0     $0.0B         $0.0B (-)   3.72%    1.64%*        0.56%        11   4233
CHAINMARK failures FAILURES-1     10    (after)         0     $0.0B         $0.0B (-)   3.75%    1.57%*        0.40%        17   4233
CHAINMARK failures FAILURES-3      5    (after)         0     $0.0B         $0.0B (-)   3.59%    1.57%*        0.47%        45   4239
CHAINMARK failures 9                         78.6%*        66.6%         62.8%         61.2%         58.2%         56.7%         56.9%         56.1%
CHAIN failures ok exit 0 366 s, 6 marked: pnpm sim:calibrate --layer failures --markets
CHAINLINE industry PASS: the first simulated quarter is within tolerance of the published figures.
CHAINMARK industry MISS  Net interest margin, community banks          3.66%   published 3.81%, within 0.15%
CHAINMARK industry MISS  Return on assets, without one-time items      1.27%   published 1.37%, within 0.10%
CHAIN industry ok exit 0 5 s, 2 marked: pnpm sim:calibrate --layer industry
CHAINLINE stress PASS: every kind of loan held to the band is inside it, the failures are within theirs, and every bank ties.
CHAIN stress ok exit 0 10 s, 0 marked: pnpm sim:calibrate --layer stress --markets
CHAINLINE runs PASS: runs fall where they should, and a bank built to the pattern of 2023 fails as those banks did.
CHAIN runs ok exit 0 114 s, 0 marked: pnpm sim:calibrate --layer runs --markets
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 24 9aaa62698bcc7af5
CHAINLINE run Default replay checkpoints (cents, decimal ROA) {"quarter36":6043716,"release45":41583927,"year5Income":200962557,"year5Assets":186327396937,"year7Provision":435775652,"provision":1528070501,"pretax":1182518276,"income":835259890,"roa":0.012942544808992207,"assets":39213400963,"loans":20884736746,"cet1":3685259890}
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 120 82fa7f8c5c0cf6d1
CHAINLINE run State hash 82fa7f8c5c0cf6d1
CHAINLINE run Net income in the quarter to June 2029, the game's month 36: $0.06M.
CHAINPINS [{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":24,"hash":"9aaa62698bcc7af5","ok":true},{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":120,"hash":"82fa7f8c5c0cf6d1","ok":true}]
CHAIN run ok exit 0 85 s, 0 marked: pnpm sim:run --seed DE-NOVO --months 120 --industry --checkpoints --profit
CHAIN web-build ok exit 0 3 s, 0 marked: pnpm web:build
CHAINLINE e2e1 44 passed (3.6m)
CHAIN e2e1 ok exit 0 215 s, 0 marked: pnpm e2e --shard=1/2 --reporter=list,json
 EXAMPLE wealth-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.examples.0.view.wealth.statement.inputs.media: 4831 -> 4830
 EXAMPLE wealth-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.mixes.0.cross: 20.75205004991548 -> 20.751997795044357
 EXAMPLE warehouse-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 4521373 -> 4521381
 EXAMPLE warehouse-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.peak: 1320611885 -> 1320611877
 EXAMPLE trust-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.view.trust.statement.inputs.media: 8246 -> 8247
 EXAMPLE treasury-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.corrections.beforeActivation.workload: 16.972310352056244 -> 16.972310868355713
 EXAMPLE title-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.study.commonCostsAMonth.0.revenue: 3276368 -> 3275614
 EXAMPLE syndications-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.timing.assets: 3999133659 -> 3999058755
 EXAMPLE shocks-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.oneStorm.4.bankDeposits: 2.68 -> 2.69
 EXAMPLE servicing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.lifetime.1.net: -15760996 -> -15761243
 EXAMPLE securitization-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.equipment.0.close.funding.cash: 130762021 -> 130820901
 EXAMPLE sba-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.lifetime.1.net: -15823537 -> -15823784
 EXAMPLE processing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.idle.charge: 2383226 -> 2383225
 EXAMPLE ndfi-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 4601826 -> 4601860
 EXAMPLE merchant-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.interruption.held: 322270861 -> 322270630
 EXAMPLE issuing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.reports.0.line.net: -25580348 -> -25573779
 EXAMPLE issuing-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.renewals.0.pretax: -3022645 -> -3022515
 EXAMPLE insurer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.group.insurance.tier1: 469913817 -> 469913897
 EXAMPLE equipment-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.reports.0.net: -6916908 -> -6916789
 EXAMPLE entity-books DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.bankCash: 273483066 -> 273479564
 EXAMPLE dealer-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.study.paths.0.shared: 7992853 -> 7992416
 EXAMPLE dealer-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.positive.0.shared: 7992853 -> 7992416
 EXAMPLE customer-derivatives-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.detail.0.totals.net: -189971592 -> -190008056
 EXAMPLE customer-derivatives-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.control.history.0.tape.cash: 1895634048 -> 1895738972
 EXAMPLE correspondent-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.active.payroll: 2196381 -> 2196379
 EXAMPLE correspondent-corrections DIFFERS {"zeroRows":0,"zeroKeys":0} $.evidence.opening.results.0.pretax: -9068860 -> -9068783
 EXAMPLE community-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.limit.cap: 388264636 -> 388253336
 EXAMPLE cards-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.years.0.wins: 79.47876927809459 -> 79.47874659921717
 EXAMPLE capital-markets-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.capital: 0.6250035163904364 -> 0.6254293888373725
 EXAMPLE brokerage-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.close.payroll: 3570229 -> 3570209
