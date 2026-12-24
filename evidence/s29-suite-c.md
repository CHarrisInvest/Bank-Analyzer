# Stage 29, units A to C: full suite on the temporary branch
Tree b61b3bca90e9f5d1b1b161050f7b3f3185a98be2, commit c80c797e3cc75104e97859cddb4642d22b73bc02
```
run 51627957707	completed	failure
static (lint)=success:41s examples (2)=success:172s static (list)=success:199s unit (8)=success:175s examples (0)=success:151s unit (3)=success:179s unit (1)=failure:145s static (typecheck)=success:59s examples (1)=success:116s unit (6)=success:167s unit (7)=success:135s unit (5)=failure:158s unit (4)=success:113s unit (2)=success:200s summary=success:7s
wall 215 s
SUITE b61b3bca90e9f5d1b1b161050f7b3f3185a98be2 Stage 29, units A to C
TESTS 3995 in 291 files, passed 3993, failed 2 (2 expected), not run exactly once 0
EXPECTED packages/sim/test/save.test.ts: golden hashes > reproduces the same state from the same seed and decisions at 24 and 120 months 
EXPECTED packages/sim/test/economy-game.test.ts: golden hashes, with an economy > reproduces the same state from the same seed and decisions at 24 and 120 months 
SLOWEST 15.9s  of the bank > draw a fan from random economies without using the game's own random months | 12.8s month > goes with new equity signed in the same month, in either order, and with a restart | 12.0s  economy > passes every invariant for ten years under each setting, the same way each time | 8.9s  a replacement or a close when a suspended desk’s runoff or restart follows it: swapOffice | 8.8s s the same with the desk effective at a cent below nothing, at nothing and at a cent above | 8.5s  every payment, arrear, workout and loss of the bank’s own file, and pays the bank its fee | 8.4s e to a bank or to investors at the price they bid, and the parts sold before go on with it |
JOB static success
JOB unit failure
JOB examples success
RESULT PASS
 Post job cleanup.
 [command]/usr/bin/git version
 EXAMPLE warehouse-example only empty rows {"zeroRows":144,"zeroKeys":0}
 EXAMPLE ndfi-example only empty rows {"zeroRows":144,"zeroKeys":0}
 EXAMPLE insurer-example new, exit 0
 EXAMPLE correspondent-example only empty rows {"zeroRows":100,"zeroKeys":0}
 EXAMPLE brokerage-example only empty rows {"zeroRows":1,"zeroKeys":0}
 EXAMPLE abl-example only empty rows {"zeroRows":144,"zeroKeys":0}

[exited with code 0]
```
