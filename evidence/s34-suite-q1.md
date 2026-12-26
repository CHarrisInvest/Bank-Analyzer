run 51892112541	completed	failure
plan=success:6s static (list)=success:266s examples (0)=failure:185s errors (3)=success:781s examples (2)=failure:244s examples (1)=failure:167s errors (2)=success:1001s errors (1)=success:921s static (lint)=success:55s static (typecheck)=success:87s errors (0)=success:1042s errors (5)=success:552s unit (4)=success:272s errors (4)=success:863s unit (5)=success:266s unit (8)=success:236s unit (3)=success:221s play (3)=success:752s unit (2)=success:321s unit (1)=success:197s unit (7)=success:345s play (2)=success:622s unit (6)=success:251s play (1)=success:322s play (6)=success:483s play (4)=success:665s play (5)=success:583s play (8)=success:788s chain (industry)=success:18s chain (runs)=success:133s play (10)=success:685s play (11)=success:598s chain (e2e2)=success:175s chain (backtest)=success:20s play (7)=success:522s play (9)=success:857s chain (e2e1)=success:181s chain (operations)=success:337s chain (deposits)=success:25s play (0)=success:601s chain (browser-list)=success:19s chain (stress)=success:26s chain (failures)=success:301s chain (run)=success:136s chain (web-build)=success:15s chain (credit)=success:49s summary=failure:20s
wall 1759 s
SUITE 7c11ef06e3b21cbd980e0c8a64b88d9bd7cb633a Stage 34, the rest: the finished version, whole chain
TESTS 5579 in 386 files, passed 5579, failed 0 (0 expected), not run exactly once 0
SLOWEST 19.3s -beside.test.ts: by state (A2) > takes a refusal, and waits six months before asking again | 18.9s  growing the same business: every save loads, and its first whole year is the first judged | 17.5s ery month of years of storms, goes on as it would have, and keeps no more than three years | 15.1s he engine wrote it: over a year’s end, with tax due, late or to come back, and in a packet | 14.4s  economy > passes every invariant for ten years under each setting, the same way each time | 14.0s  of the bank > draw a fan from random economies without using the game's own random months | 13.2s ing, finishes what is open, pays its people once and the last mistake, then sends all home
JOB plan success
JOB static success
JOB unit success
JOB examples failure
JOB play success
JOB errors success
JOB chain success
TESTS browser 88 of 88, passed 88, each once: true
RESULT FAIL
CHAINLINE industry PASS: the first simulated quarter is within tolerance of the published figures.
CHAINMARK industry MISS  Net interest margin, community banks          3.66%   published 3.81%, within 0.15%
CHAINMARK industry MISS  Return on assets, without one-time items      1.27%   published 1.37%, within 0.10%
CHAIN industry ok exit 0 4 s, 2 marked: pnpm sim:calibrate --layer industry
CHAINLINE runs PASS: runs fall where they should, and a bank built to the pattern of 2023 fails as those banks did.
CHAIN runs ok exit 0 120 s, 0 marked: pnpm sim:calibrate --layer runs --markets
CHAINLINE e2e2 44 passed (2.7m)
CHAIN e2e2 ok exit 0 164 s, 0 marked: pnpm e2e --shard=2/2 --reporter=list,json
CHAINLINE backtest PASS: every figure and every total meets the rule.
CHAIN backtest ok exit 0 7 s, 0 marked: pnpm sim:calibrate --layer agents --markets
CHAINLINE e2e1 44 passed (2.8m)
CHAIN e2e1 ok exit 0 168 s, 0 marked: pnpm e2e --shard=1/2 --reporter=list,json
CHAINLINE operations PASS: the default bank wins its customers within appendix B §8’s anchors and stands between its size’s quartiles, a leased branch breaks even within 13 §7.2’s range, and the bank scripted to grow stands between the quartiles in the middle of its years (316 s; the profit by month 36 is the ten-year game's own check).
CHAINMARK operations December 2030      $193M  $100 million to $300 million      74.8%   56.4%-74.8%    56.7%-73.5%      3.36%* 2.20%-3.17%
CHAINMARK operations December 2032      $457M  $300 million to $1 billion        71.4%*  54.8%-71.1%    56.3%-74.2%      2.83%  2.18%-2.99%
CHAINMARK operations December 2030      $116M  $100 million to $300 million      73.1%   56.4%-74.8%    56.7%-73.5%      3.45%* 2.20%-3.17%
CHAINMARK operations December 2031      $138M  $100 million to $300 million      63.7%   56.4%-74.8%    55.4%-73.5%      3.20%* 2.20%-3.17%
CHAIN operations ok exit 0 320 s, 4 marked: pnpm sim:calibrate --layer operations --markets
CHAINLINE deposits PASS: every beta and the shift out of checking meet the rule.
CHAIN deposits ok exit 0 13 s, 0 marked: pnpm sim:calibrate --layer deposits --markets
CHAIN browser-list ok exit 0 9 s, 0 marked: pnpm --filter @denovo/web exec playwright test --list --reporter=json
CHAINLINE stress PASS: every kind of loan held to the band is inside it, the failures are within theirs, and every bank ties.
CHAIN stress ok exit 0 12 s, 0 marked: pnpm sim:calibrate --layer stress --markets
CHAINLINE failures PASS: failures come at the rates the bands allow, and every invariant held.
CHAINMARK failures FAILURES-1      3                    0     $0.0B         $0.0B (-)   3.74%    1.57%*        0.66%        36   4243
CHAINMARK failures FAILURES-1      6    (after)         2     $1.1B      $0.0B (2.4%)   3.84%    1.63%*        0.74%        18   4238
CHAINMARK failures FAILURES-1      9    (after)         0     $0.0B         $0.0B (-)   3.72%    1.61%*        0.56%        11   4233
CHAINMARK failures FAILURES-1     10    (after)         0     $0.0B         $0.0B (-)   3.75%    1.53%*        0.40%        17   4233
CHAINMARK failures FAILURES-3      5    (after)         0     $0.0B         $0.0B (-)   3.59%    1.57%*        0.47%        45   4240
CHAINMARK failures 9                         78.6%*        66.6%         62.8%         61.2%         58.2%         56.8%         57.0%         56.1%
CHAIN failures ok exit 0 282 s, 6 marked: pnpm sim:calibrate --layer failures --markets
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 24 a6683bd91722f854
CHAINLINE run Default replay checkpoints (cents, decimal ROA) {"quarter36":6040454,"release45":41564311,"year5Income":200917990,"year5Assets":186257304007,"year7Provision":435549165,"provision":1526993462,"pretax":1181251820,"income":834330838,"roa":0.012944544069581228,"assets":39176636765,"loans":20866716236,"cet1":3684330838}
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 120 51a5881f26086403
CHAINLINE run State hash 51a5881f26086403
CHAINLINE run Net income in the quarter to June 2029, the game's month 36: $0.06M.
CHAINPINS [{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":24,"hash":"a6683bd91722f854","ok":true},{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":120,"hash":"51a5881f26086403","ok":true}]
CHAIN run ok exit 0 123 s, 0 marked: pnpm sim:run --seed DE-NOVO --months 120 --industry --checkpoints --profit
CHAIN web-build ok exit 0 3 s, 0 marked: pnpm web:build
CHAINLINE credit PASS: every product and every kind of loan is within its band.
CHAIN credit ok exit 0 38 s, 0 marked: pnpm sim:calibrate --layer credit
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
