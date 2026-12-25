run 51845879727	completed	success
plan=success:5s static (list)=success:461s static (typecheck)=success:85s static (lint)=success:58s examples (1)=success:125s unit (6)=success:275s examples (2)=success:230s unit (3)=success:207s unit (1)=success:220s unit (2)=success:223s errors (3)=success:681s errors (2)=success:472s errors (5)=success:518s unit (8)=success:189s unit (5)=success:242s errors (4)=success:496s errors (0)=success:417s unit (4)=success:258s unit (7)=success:286s chain (stress)=success:36s examples (0)=success:162s chain (runs)=success:137s chain (industry)=success:29s chain (credit)=success:55s chain (failures)=success:347s chain (backtest)=success:34s chain (deposits)=success:32s chain (browser-list)=success:22s errors (1)=success:447s play (1)=success:642s play (3)=success:595s play (10)=success:686s play (0)=success:591s play (5)=success:645s chain (e2e2)=success:193s play (9)=success:623s play (6)=success:647s chain (run)=success:128s play (4)=success:508s play (8)=success:710s chain (web-build)=success:30s chain (operations)=success:255s play (7)=success:662s play (11)=success:582s play (2)=success:511s chain (e2e1)=success:179s summary=success:23s
wall 1678 s
SUITE a9150b80bd3281446a4beb646d32bb2755d54f0b Stage 32 final, with the chain
TESTS 4726 in 334 files, passed 4726, failed 0 (0 expected), not run exactly once 0
SLOWEST 18.8s  their way > holds a new company’s hire past its month and lets it in once lifted, by hand | 18.0s heir way > holds a new company’s hire past its month and lets it in once lifted, by policy | 17.6s -beside.test.ts: by state (A2) > takes a refusal, and waits six months before asking again | 16.9s  economy > passes every invariant for ten years under each setting, the same way each time | 15.9s eir way > does the same for more closers at a company at work, whose people stay meanwhile | 14.6s he engine wrote it: over a year’s end, with tax due, late or to come back, and in a packet | 14.2s  of the bank > draw a fan from random economies without using the game's own random mo
JOB plan success
JOB static success
JOB unit success
JOB examples success
JOB play success
JOB errors success
JOB chain success
TESTS browser 88 of 88, passed 88, each once: true
RESULT PASS
CHAINLINE stress PASS: every kind of loan held to the band is inside it, the failures are within theirs, and every bank ties.
CHAIN stress ok exit 0 10 s, 0 marked: pnpm sim:calibrate --layer stress --markets
CHAINLINE runs PASS: runs fall where they should, and a bank built to the pattern of 2023 fails as those banks did.
CHAIN runs ok exit 0 110 s, 0 marked: pnpm sim:calibrate --layer runs --markets
CHAINLINE industry PASS: the first simulated quarter is within tolerance of the published figures.
CHAINMARK industry MISS  Net interest margin, community banks          3.66%   published 3.81%, within 0.15%
CHAINMARK industry MISS  Return on assets, without one-time items      1.27%   published 1.37%, within 0.10%
CHAIN industry ok exit 0 5 s, 2 marked: pnpm sim:calibrate --layer industry
CHAINLINE credit PASS: every product and every kind of loan is within its band.
CHAIN credit ok exit 0 32 s, 0 marked: pnpm sim:calibrate --layer credit
CHAINLINE failures PASS: failures come at the rates the bands allow, and every invariant held.
CHAINMARK failures FAILURES-1      3                    0     $0.0B         $0.0B (-)   3.74%    1.56%*        0.66%        38   4243
CHAINMARK failures FAILURES-1      6    (after)         2     $1.1B      $0.0B (2.4%)   3.84%    1.64%*        0.74%        18   4238
CHAINMARK failures FAILURES-1      9    (after)         0     $0.0B         $0.0B (-)   3.72%    1.64%*        0.56%        10   4233
CHAINMARK failures FAILURES-1     10    (after)         0     $0.0B         $0.0B (-)   3.75%    1.57%*        0.40%        19   4233
CHAINMARK failures FAILURES-3      5    (after)         0     $0.0B         $0.0B (-)   3.58%    1.57%*        0.47%        44   4239
CHAINMARK failures 9                         78.6%*        66.5%         62.7%         61.2%         58.1%         56.6%         56.9%         56.1%
CHAIN failures ok exit 0 317 s, 6 marked: pnpm sim:calibrate --layer failures --markets
CHAINLINE backtest PASS: every figure and every total meets the rule.
CHAIN backtest ok exit 0 11 s, 0 marked: pnpm sim:calibrate --layer agents --markets
CHAINLINE deposits PASS: every beta and the shift out of checking meet the rule.
CHAIN deposits ok exit 0 11 s, 0 marked: pnpm sim:calibrate --layer deposits --markets
CHAIN browser-list ok exit 0 10 s, 0 marked: pnpm --filter @denovo/web exec playwright test --list --reporter=json
CHAINLINE e2e2 44 passed (3.0m)
CHAIN e2e2 ok exit 0 181 s, 0 marked: pnpm e2e --shard=2/2 --reporter=list,json
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 24 f83a3d6d581c357b
CHAINLINE run Default replay checkpoints (cents, decimal ROA) {"quarter36":8392047,"release45":41775822,"year5Income":194686290,"year5Assets":184387115540,"year7Provision":406273479,"provision":1395938445,"pretax":1256945570,"income":921592410,"roa":0.012670275106577006,"assets":38368539232,"loans":20597804085,"cet1":3771592410}
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 120 993d6f234de26eb9
CHAINLINE run State hash 993d6f234de26eb9
CHAINLINE run Net income in the quarter to June 2029, the game's month 36: $0.08M.
CHAINPINS [{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":24,"hash":"f83a3d6d581c357b","ok":true},{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":120,"hash":"993d6f234de26eb9","ok":true}]
CHAIN run ok exit 0 93 s, 0 marked: pnpm sim:run --seed DE-NOVO --months 120 --industry --checkpoints --profit
CHAIN web-build ok exit 0 2 s, 0 marked: pnpm web:build
CHAINLINE operations PASS: the default bank wins its customers within appendix B §8’s anchors and stands between its size’s quartiles, a leased branch breaks even within 13 §7.2’s range, and the bank scripted to grow stands between the quartiles in the middle of its years (241 s; the profit by month 36 is the ten-year game's own check).
CHAINMARK operations December 2030      $191M  $100 million to $300 million      75.5%*  56.4%-74.8%    56.8%-73.6%      3.38%* 2.20%-3.17%
CHAINMARK operations December 2032      $454M  $300 million to $1 billion        71.5%*  54.8%-71.1%    56.2%-74.3%      2.83%  2.18%-2.99%
CHAINMARK operations December 2030      $120M  $100 million to $300 million      72.9%   56.4%-74.8%    56.8%-73.6%      3.47%* 2.20%-3.17%
CHAINMARK operations December 2031      $134M  $100 million to $300 million      64.4%   56.4%-74.8%    55.4%-73.8%      3.30%* 2.20%-3.17%
CHAIN operations ok exit 0 244 s, 4 marked: pnpm sim:calibrate --layer operations --markets
CHAINLINE e2e1 44 passed (2.8m)
CHAIN e2e1 ok exit 0 166 s, 0 marked: pnpm e2e --shard=1/2 --reporter=list,json
 Post job cleanup.
 [command]/usr/bin/git version
 EXAMPLE processing-example new, exit 0
