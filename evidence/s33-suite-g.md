run 51859310517	completed	failure
plan=success:5s static (lint)=success:48s examples (2)=failure:243s examples (0)=failure:139s static (list)=success:259s static (typecheck)=success:68s examples (1)=failure:136s errors (3)=success:148s errors (5)=success:91s errors (2)=success:168s unit (3)=success:220s errors (1)=success:181s errors (4)=success:132s errors (0)=success:104s unit (7)=success:216s unit (2)=success:227s unit (4)=success:315s unit (8)=failure:205s unit (5)=failure:223s unit (1)=failure:206s play (3)=success:74s play (0)=success:95s unit (6)=success:198s play (7)=success:79s play (10)=success:41s play (9)=success:69s chain (industry)=success:32s play (1)=success:78s chain (backtest)=success:25s chain (credit)=success:32s play (5)=success:75s chain (operations)=success:256s play (2)=success:93s chain (e2e1)=success:175s play (6)=success:95s chain (failures)=success:342s play (4)=success:113s chain (runs)=success:114s chain (run)=failure:107s play (8)=success:46s chain (stress)=success:35s chain (deposits)=success:22s play (11)=success:81s chain (browser-list)=success:25s chain (e2e2)=success:186s chain (web-build)=success:17s summary=failure:27s
wall 550 s
SUITE 1c62d6b64143b5e977cee8353e1ed47b1658688d Stage 33 after correction round 1
TESTS 4886 in 350 files, passed 4881, failed 5 (1 expected), not run exactly once 0
EXPECTED packages/sim/test/save.test.ts: golden hashes > reproduces the same state from the same seed and decisions at 24 and 120 months 
FAILED packages/sim/test/agency.test.ts: serves simultaneous trust, wealth, brokerage and insurance, carving annuities out exactly once 
   AssertionError: expected 16.004965132885673 to be +0 // Object.is equality
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/agency.test.ts:379:25
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_module
FAILED packages/sim/test/agency.test.ts: applies a separately signed replacement license with a single fee, wait and restart 
   Error: [36,{"business":{"action":"restart","month":36,"id":1}},{"ok":false,"issues":[{"control":"business","code":"notAllowed"}]},[["agency","suspended"]],{"month":35,"id":1,"message":"Agency placed 0 cents, renewals 0.00, refunds 22247 cents, complaints 0.00"}]
    at sign (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/bin/treasury.ts:51:11)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/agency.test.ts:631:3
    at file:///home/runner/work/Bank
FAILED packages/sim/test/agency.test.ts: independently reconciles every quote and the actual cohort acquisition and closed costs 
   Error: Missing signed book
    at auditAgency (/home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/bin/agency-corrections.ts:17:11)
    at /home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/packages/sim/test/agency.test.ts:757:13
    at file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:1695:35
    at 
FAILED packages/sim/test/equipment.test.ts: reconciles Batch A through runoff, an unfunded obligation and its cure 
   AssertionError: expected { id: 1, bank: false, …(13) } to match object { stock: +0, completed: null, …(1) }
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer/denovo/node_modules/.pnpm/vitest@5.1.2_@types+node@24.19.4_jsdom@31.0.1_vite@8.4.1_@types+node@24.19.4_esbuild@0.28.2_tsx@4.23.15_/node_modules/vitest/dist/chunks/index.D5jWOaqm.js:1767:10)
    at Proxy.<anonymous> (file:///home/runner/work/Bank-Analyzer/Bank-Analyzer
SLOWEST 22.3s ery month of years of storms, goes on as it would have, and keeps no more than three years | 16.5s lives or fails by its own figures, with every check of the books each month for four years | 15.6s lives or fails by its own figures, with every check of the books each month for four years | 15.5s d closed at random, two of them with one company, months on a given economy among them (3) | 15.1s heir way > holds a new company’s hire past its month and lets it in once lifted, by policy | 14.9s d closed at random, two of them with one company, months on a given economy among them (4) | 14.6s  economy > passes every invariant for ten years under each setting, the same way each time
JOB plan success
JOB static success
JOB unit failure
JOB examples failure
JOB play success
JOB errors success
JOB chain failure
TESTS browser 88 of 88, passed 88, each once: true
RESULT FAIL
CHAINLINE industry PASS: the first simulated quarter is within tolerance of the published figures.
CHAINMARK industry MISS  Net interest margin, community banks          3.66%   published 3.81%, within 0.15%
CHAINMARK industry MISS  Return on assets, without one-time items      1.27%   published 1.37%, within 0.10%
CHAIN industry ok exit 0 3 s, 2 marked: pnpm sim:calibrate --layer industry
CHAINLINE backtest PASS: every figure and every total meets the rule.
CHAIN backtest ok exit 0 11 s, 0 marked: pnpm sim:calibrate --layer agents --markets
CHAINLINE credit PASS: every product and every kind of loan is within its band.
CHAIN credit ok exit 0 19 s, 0 marked: pnpm sim:calibrate --layer credit
CHAINLINE operations PASS: the default bank wins its customers within appendix B §8’s anchors and stands between its size’s quartiles, a leased branch breaks even within 13 §7.2’s range, and the bank scripted to grow stands between the quartiles in the middle of its years (222 s; the profit by month 36 is the ten-year game's own check).
CHAINMARK operations December 2030      $193M  $100 million to $300 million      75.1%*  56.4%-74.8%    56.8%-73.5%      3.36%* 2.20%-3.17%
CHAINMARK operations December 2032      $457M  $300 million to $1 billion        71.9%*  54.8%-71.1%    56.4%-74.2%      2.83%  2.18%-2.99%
CHAINMARK operations December 2030      $116M  $100 million to $300 million      73.2%   56.4%-74.8%    56.8%-73.5%      3.46%* 2.20%-3.17%
CHAINMARK operations December 2031      $139M  $100 million to $300 million      63.8%   56.4%-74.8%    55.3%-73.6%      3.23%* 2.20%-3.17%
CHAIN operations ok exit 0 225 s, 4 marked: pnpm sim:calibrate --layer operations --markets
CHAINLINE e2e1 44 passed (2.7m)
CHAIN e2e1 ok exit 0 162 s, 0 marked: pnpm e2e --shard=1/2 --reporter=list,json
CHAINLINE failures PASS: failures come at the rates the bands allow, and every invariant held.
CHAINMARK failures FAILURES-1      3                    0     $0.0B         $0.0B (-)   3.74%    1.56%*        0.66%        36   4243
CHAINMARK failures FAILURES-1      6    (after)         2     $1.1B      $0.0B (2.4%)   3.84%    1.64%*        0.74%        18   4238
CHAINMARK failures FAILURES-1      9    (after)         0     $0.0B         $0.0B (-)   3.72%    1.64%*        0.56%        11   4233
CHAINMARK failures FAILURES-1     10    (after)         0     $0.0B         $0.0B (-)   3.75%    1.57%*        0.40%        17   4233
CHAINMARK failures FAILURES-3      5    (after)         0     $0.0B         $0.0B (-)   3.59%    1.57%*        0.47%        45   4239
CHAINMARK failures 9                         78.6%*        66.6%         62.8%         61.2%         58.2%         56.7%         56.9%         56.1%
CHAIN failures ok exit 0 319 s, 6 marked: pnpm sim:calibrate --layer failures --markets
CHAINLINE runs PASS: runs fall where they should, and a bank built to the pattern of 2023 fails as those banks did.
CHAIN runs ok exit 0 83 s, 0 marked: pnpm sim:calibrate --layer runs --markets
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 24 8e3a52ae74803e89
CHAINLINE run Default replay checkpoints (cents, decimal ROA) {"quarter36":5328759,"release45":41522157,"year5Income":198747215,"year5Assets":186291591472,"year7Provision":431882281,"provision":1520841576,"pretax":1144645708,"income":809353153,"roa":0.012802330803848789,"assets":39199011634,"loans":20884082405,"cet1":3659353153}
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 120 be67fe331b72f21d
CHAINLINE run State hash be67fe331b72f21d
CHAINLINE run Net income in the quarter to June 2029, the game's month 36: $0.05M.
CHAINPINS [{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":24,"hash":"8e3a52ae74803e89","ok":false},{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":120,"hash":"be67fe331b72f21d","ok":false}]
CHAIN run FAIL exit 0 94 s, 0 marked: pnpm sim:run --seed DE-NOVO --months 120 --industry --checkpoints --profit
CHAINLINE stress PASS: every kind of loan held to the band is inside it, the failures are within theirs, and every bank ties.
CHAIN stress ok exit 0 16 s, 0 marked: pnpm sim:calibrate --layer stress --markets
CHAINLINE deposits PASS: every beta and the shift out of checking meet the rule.
CHAIN deposits ok exit 0 10 s, 0 marked: pnpm sim:calibrate --layer deposits --markets
CHAIN browser-list ok exit 0 13 s, 0 marked: pnpm --filter @denovo/web exec playwright test --list --reporter=json
CHAINLINE e2e2 44 passed (2.9m)
CHAIN e2e2 ok exit 0 175 s, 0 marked: pnpm e2e --shard=2/2 --reporter=list,json
CHAIN web-build ok exit 0 3 s, 0 marked: pnpm web:build
 [command]/usr/bin/git version
 Post job cleanup.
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
 EXAMPLE processing-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.idle.cost: 17731900 -> 17731756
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
 EXAMPLE community-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.0.limit.cap: 388422016 -> 388264636
 EXAMPLE cards-example DIFFERS {"zeroRows":0,"zeroKeys":0} $.years.0.spend: 3422666.297056754 -> 3407521.0996575723
