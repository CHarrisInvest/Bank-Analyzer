run 51836224293	completed	failure
static (typecheck)=success:71s unit (1)=success:147s errors (3)=success:467s unit (8)=success:198s unit (6)=success:280s play (1)=success:834s static (lint)=success:49s errors (4)=success:469s chain (credit)=success:54s examples (0)=success:151s play (7)=success:783s static (list)=success:244s unit (5)=success:196s errors (1)=success:260s play (0)=success:672s examples (1)=success:125s play (4)=success:796s play (2)=failure:840s play (11)=success:733s unit (2)=success:163s play (10)=success:835s unit (4)=success:277s errors (5)=success:383s chain (backtest)=success:35s errors (2)=success:485s play (5)=success:734s play (3)=success:520s examples (2)=success:228s errors (0)=success:293s unit (3)=success:244s chain (industry)=success:40s chain (operations)=success:318s chain (deposits)=success:21s chain (e2e1)=success:197s play (9)=success:578s unit (7)=success:216s chain (run)=success:128s chain (stress)=success:21s play (6)=success:500s chain (runs)=success:124s chain (browser-list)=success:20s chain (e2e2)=success:210s chain (web-build)=success:35s chain (failures)=success:309s play (8)=failure:576s summary=failure:21s
wall 1216 s
SUITE fd8114cc1e9a044e54d9a12b0bcf728d94b4ec46 Stage 32 landed, trial of the chain on GitHub
TESTS 4710 in 333 files, passed 4710, failed 0 (0 expected), not run exactly once 0
SLOWEST 17.4s -beside.test.ts: by state (A2) > takes a refusal, and waits six months before asking again | 12.7s packages/sim/test/data-services-orders.test.ts: every state by every order > working | 12.2s s over what is left and ends; its last months load, and none of them can be told otherwise | 11.4s  economy > passes every invariant for ten years under each setting, the same way each time | 11.2s  a replacement or a close when a suspended desk’s runoff or restart follows it: swapOffice | 11.1s  their way > holds a new company’s hire past its month and lets it in once lifted, by hand | 10.9s  every payment, arrear, workout and loss of the bank’s own file, and pays the bank its fee |
JOB static success
JOB unit success
JOB examples success
JOB play failure
JOB errors success
JOB chain success
TESTS browser 88 of 88, passed 88, each once: true
RESULT FAIL
CHAINLINE credit PASS: every product and every kind of loan is within its band.
CHAIN credit ok exit 0 26 s, 0 marked: pnpm sim:calibrate --layer credit
CHAINLINE backtest PASS: every figure and every total meets the rule.
CHAIN backtest ok exit 0 11 s, 0 marked: pnpm sim:calibrate --layer agents --markets
CHAINLINE industry PASS: the first simulated quarter is within tolerance of the published figures.
CHAINMARK industry MISS  Net interest margin, community banks          3.66%   published 3.81%, within 0.15%
CHAINMARK industry MISS  Return on assets, without one-time items      1.27%   published 1.37%, within 0.10%
CHAIN industry ok exit 0 5 s, 2 marked: pnpm sim:calibrate --layer industry
CHAINLINE operations PASS: the default bank wins its customers within appendix B §8’s anchors and stands between its size’s quartiles, a leased branch breaks even within 13 §7.2’s range, and the bank scripted to grow stands between the quartiles in the middle of its years (298 s; the profit by month 36 is the ten-year game's own check).
CHAINMARK operations December 2030      $191M  $100 million to $300 million      75.5%*  56.4%-74.8%    56.8%-73.6%      3.38%* 2.20%-3.17%
CHAINMARK operations December 2032      $454M  $300 million to $1 billion        71.5%*  54.8%-71.1%    56.2%-74.3%      2.83%  2.18%-2.99%
CHAINMARK operations December 2030      $120M  $100 million to $300 million      72.9%   56.4%-74.8%    56.8%-73.6%      3.47%* 2.20%-3.17%
CHAINMARK operations December 2031      $134M  $100 million to $300 million      64.4%   56.4%-74.8%    55.4%-73.8%      3.30%* 2.20%-3.17%
CHAIN operations ok exit 0 302 s, 4 marked: pnpm sim:calibrate --layer operations --markets
CHAINLINE deposits PASS: every beta and the shift out of checking meet the rule.
CHAIN deposits ok exit 0 9 s, 0 marked: pnpm sim:calibrate --layer deposits --markets
CHAINLINE e2e1 44 passed (2.7m)
CHAIN e2e1 ok exit 0 165 s, 0 marked: pnpm e2e --shard=1/2 --reporter=list,json
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 24 f83a3d6d581c357b
CHAINLINE run Default replay checkpoints (cents, decimal ROA) {"quarter36":8392047,"release45":41775822,"year5Income":194686290,"year5Assets":184387115540,"year7Provision":406273479,"provision":1395938445,"pretax":1256945570,"income":921592410,"roa":0.012670275106577006,"assets":38368539232,"loans":20597804085,"cet1":3771592410}
CHAINLINE run Replay DE-NOVO 2026-06-30-ba8e91da0b 120 993d6f234de26eb9
CHAINLINE run State hash 993d6f234de26eb9
CHAINLINE run Net income in the quarter to June 2029, the game's month 36: $0.08M.
CHAINPINS [{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":24,"hash":"f83a3d6d581c357b","ok":true},{"seed":"DE-NOVO","data":"2026-06-30-ba8e91da0b","months":120,"hash":"993d6f234de26eb9","ok":true}]
CHAIN run ok exit 0 103 s, 0 marked: pnpm sim:run --seed DE-NOVO --months 120 --industry --checkpoints --profit
CHAINLINE stress PASS: every kind of loan held to the band is inside it, the failures are within theirs, and every bank ties.
CHAIN stress ok exit 0 10 s, 0 marked: pnpm sim:calibrate --layer stress --markets
CHAINLINE runs PASS: runs fall where they should, and a bank built to the pattern of 2023 fails as those banks did.
CHAIN runs ok exit 0 98 s, 0 marked: pnpm sim:calibrate --layer runs --markets
CHAIN browser-list ok exit 0 8 s, 0 marked: pnpm --filter @denovo/web exec playwright test --list --reporter=json
CHAINLINE e2e2 44 passed (3.1m)
CHAIN e2e2 ok exit 0 184 s, 0 marked: pnpm e2e --shard=2/2 --reporter=list,json
CHAIN web-build ok exit 0 3 s, 0 marked: pnpm web:build
CHAINLINE failures PASS: failures come at the rates the bands allow, and every invariant held.
CHAINMARK failures FAILURES-1      3                    0     $0.0B         $0.0B (-)   3.74%    1.56%*        0.66%        38   4243
CHAINMARK failures FAILURES-1      6    (after)         2     $1.1B      $0.0B (2.4%)   3.84%    1.64%*        0.74%        18   4238
CHAINMARK failures FAILURES-1      9    (after)         0     $0.0B         $0.0B (-)   3.72%    1.64%*        0.56%        10   4233
CHAINMARK failures FAILURES-1     10    (after)         0     $0.0B         $0.0B (-)   3.75%    1.57%*        0.40%        19   4233
CHAINMARK failures FAILURES-3      5    (after)         0     $0.0B         $0.0B (-)   3.58%    1.57%*        0.47%        44   4239
CHAINMARK failures 9                         78.6%*        66.5%         62.7%         61.2%         58.1%         56.6%         56.9%         56.1%
CHAIN failures ok exit 0 279 s, 6 marked: pnpm sim:calibrate --layer failures --markets
 Post job cleanup.
 [command]/usr/bin/git version
 EXAMPLE processing-example new, exit 0
/tmp/claude-0/s/672673455311/scratchpad/tools/suite.sh: line 23: unexpected EOF while looking for matching `''
