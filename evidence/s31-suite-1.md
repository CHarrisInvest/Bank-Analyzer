# Stage 31 as handed in (tree 1981b6c99b2a6c5bb993db1249dc2e8b6e1c00d2), GitHub
```
run 51708948200	completed	failure
examples (2)=success:219s errors (1)=success:66s errors (4)=success:128s static (typecheck)=success:58s unit (6)=success:139s unit (1)=success:128s unit (5)=success:246s unit (8)=success:122s unit (4)=success:146s errors (2)=success:51s unit (2)=success:167s errors (3)=success:62s play (8)=success:866s play (4)=failure:1387s examples (1)=success:182s play (3)=failure:1095s unit (3)=success:213s unit (7)=success:262s errors (0)=success:49s static (list)=success:193s examples (0)=success:112s play (10)=success:1145s play (5)=failure:1177s play (7)=success:1578s play (1)=failure:1524s static (lint)=success:51s play (9)=success:1129s play (11)=success:1429s play (2)=success:1088s errors (5)=succ
wall 1672 s
SUITE 1981b6c99b2a6c5bb993db1249dc2e8b6e1c00d2 Stage 31, as handed in
TESTS 4198 in 306 files, passed 4198, failed 0 (0 expected), not run exactly once 0
SLOWEST 17.5s  economy > passes every invariant for ten years under each setting, the same way each time | 12.4s ame with titles > led on a property is, through its arrears, its note and every collection | 11.9s ing, finishes what is open, pays its people once and the last mistake, then sends all home | 11.5s  a replacement or a close when a suspended desk’s runoff or restart follows it: swapOffice | 11.5s  for good, takes no order and no money, pays the last claim it can, and sends nothing home | 11.0s  of the bank > draw a fan from random economies without using the game's own random months | 10.9s th titles > bought from another bank is the same saved every month, until it is discharged
JOB static success
JOB unit success
JOB examples success
JOB play failure
JOB errors success
RESULT FAIL
 Post job cleanup.
 [command]/usr/bin/git version
 EXAMPLE title-example new, exit 0
0 survived [] 0 skipped []
0 survived [] 0 skipped []
0 survived [] 0 skipped []
0 survived [] 0 skipped []
PROBE random.mts 9 90
PLAY 9 orders 39 month 115 settlement:suspended
PROBE random.mts 21 90
PLAY 21 orders 37 month 115 settlement:runoff settlement:cancelled
PROBE random.mts 33 90
PLAY 33 orders 46 month 115 settlement:suspended
PROBE tax.mts 8 10
PLAY tax 8 none suspended
PLAY tax 9 none suspended
PROBE pairs.mts 1 6 first
PAIRS first 1 tried 2346 taken 110 bad 0
PROBE pairs.mts 1 6 hired
PAIRS hired 1 tried 2346 taken 117 bad 0
PROBE pairs.mts 1 6 closings
PAIRS closings 1 tried 2346 taken 117 bad 0
PROBE pairs.mts 1 6 poor
PAIRS poor 1 tried 2346 taken 117 bad 0
PROBE pairs.mts 1 6 runoff
PAIRS runoff 1 tried 2346 taken 1 bad 0
PROBE pairs.mts 1 6 closed
PAIRS closed 1 tried 2485 taken 13 bad 0
PROBE altered.mts 1 4 working
ALTERED working tried 132
LOADS history.cash
PROBE random.mts 5 90
PLAY 5 orders 42 month 115 settlement:suspended
PROBE random.mts 17 90
PLAY 17 orders 42 month 115 settlement:suspended
PROBE random.mts 29 90
PLAY 29 orders 17 month 115 settlement:runoff settlement:runoff settlement:cancelled settlement:cancelled
PROBE tax.mts 0 2
PLAY tax 0 none effective
PLAY tax 1 none effective
PROBE pairs.mts 3 6 formed
PAIRS formed 3 tried 820 taken 22 bad 0
PROBE pairs.mts 3 6 second
BAD second capitalize1 then freeze InvariantError: 1 invariant failure at month 30:
BAD second capitalize30000000 then freeze InvariantError: 1 invariant failure at month 30:
BAD second advance20000000 then freeze InvariantError: 1 invariant failure at month 30:
BAD second cheap then freeze InvariantError: 1 invariant failure at month 30:
BAD second none then freeze InvariantError: 1 invariant failure at month 30:
BAD second hand then freeze InvariantError: 1 invariant failure at month 30:
BAD second seen then freeze InvariantError: 1 invariant failure at month 30:
BAD second thaw then freeze InvariantError: 1 invariant failure at month 30:
PAIRS second 3 tried 2346 taken 114 bad 8
BAD exit 0: pairs.mts 3 6 second
BAD second seen then freeze InvariantError: 1 invariant failure at month 30:
BAD second thaw then freeze InvariantError: 1 invariant failure at month 30:
PAIRS second 3 tried 2346 taken 114 bad 8
PROBE pairs.mts 3 6 working
PAIRS working 3 tried 2346 taken 132 bad 0
PROBE pairs.mts 3 6 partner
PAIRS partner 3 tried 2346 taken 126 bad 0
PROBE pairs.mts 3 6 lapsed
PAIRS lapsed 3 tried 2346 taken 50 bad 0
PROBE pairs.mts 3 6 poorRunoff
PAIRS poorRunoff 3 tried 2346 taken 7 bad 0
PROBE pairs.mts 3 6 converting
PAIRS converting 3 tried 820 taken 3 bad 0
PROBE random.mts 4 90
PLAY 4 orders 37 month 117 title:runoff
PROBE random.mts 16 90
PLAY 16 orders 46 month 117 title:effective
PROBE random.mts 28 90
PLAY 28 orders 38 month 117 title:suspended
PROBE random.mts 40 90
BAD 40 30 freeze  InvariantError: 1 invariant failure at month 30:
BAD exit 0: random.mts 40 90
BAD 40 30 freeze  InvariantError: 1 invariant failure at month 30:
PROBE pairs.mts 2 6 formed
PAIRS formed 2 tried 820 taken 26 bad 0
PROBE pairs.mts 2 6 second
BAD second freeze then capitalize30000000 InvariantError: 1 invariant failure at month 30:
BAD second freeze then advance1000000 InvariantError: 1 invariant failure at month 30:
BAD second freeze then dear InvariantError: 1 invariant failure at month 30:
PAIRS second 2 tried 2346 taken 107 bad 3
BAD exit 0: pairs.mts 2 6 second
BAD second freeze then advance1000000 InvariantError: 1 invariant failure at month 30:
BAD second freeze then dear InvariantError: 1 invariant failure at month 30:
PAIRS second 2 tried 2346 taken 107 bad 3
PROBE pairs.mts 2 6 working
PAIRS working 2 tried 2346 taken 124 bad 0
PROBE pairs.mts 2 6 partner
PAIRS partner 2 tried 2346 taken 122 bad 0
PROBE pairs.mts 2 6 lapsed
PAIRS lapsed 2 tried 2346 taken 59 bad 0
PROBE pairs.mts 2 6 poorRunoff
PAIRS poorRunoff 2 tried 2346 taken 5 bad 0
PROBE pairs.mts 2 6 converting
PAIRS converting 2 tried 820 taken 3 bad 0
0 survived [] 0 skipped []
PROBE random.mts 11 90
PLAY 11 orders 27 month 115 settlement:runoff settlement:suspended
PROBE random.mts 23 90
PLAY 23 orders 38 month 115 settlement:runoff
PROBE random.mts 35 90
PLAY 35 orders 54 month 115 settlement:suspended
PROBE tax.mts 12 14
PLAY tax 12 none effective
PLAY tax 13 none effective
PROBE pairs.mts 3 6 first
PAIRS first 3 tried 2346 taken 114 bad 0
PROBE pairs.mts 3 6 hired
PAIRS hired 3 tried 2346 taken 132 bad 0
PROBE pairs.mts 3 6 closings
PAIRS closings 3 tried 2346 taken 132 bad 0
PROBE pairs.mts 3 6 poor
PAIRS poor 3 tried 2346 taken 132 bad 0
PROBE pairs.mts 3 6 runoff
PAIRS runoff 3 tried 2346 taken 2 bad 0
PROBE pairs.mts 3 6 closed
PAIRS closed 3 tried 2485 taken 12 bad 0
PROBE altered.mts 3 4 working
ALTERED working tried 132
LOADS history.cash
PROBE random.mts 6 90
PLAY 6 orders 43 month 113 title:runoff settlement:cancelled settlement:cancelled settlement:cancelled title:review
PROBE random.mts 18 90
PLAY 18 orders 46 month 113 title:effective
PROBE random.mts 30 90
PLAY 30 orders 25 month 113 title:runoff title:effective
PROBE tax.mts 2 4
PLAY tax 2 none suspended
PLAY tax 3 none suspended
PROBE pairs.mts 4 6 formed
PAIRS formed 4 tried 820 taken 26 bad 0
PROBE pairs.mts 4 6 second
BAD second freeze then capitalize1 InvariantError: 1 invariant failure at month 30:
BAD second freeze then advance20000000 InvariantError: 1 invariant failure at month 30:
BAD second freeze then closersAll InvariantError: 1 invariant failure at month 30:
BAD second freeze then none InvariantError: 1 invariant failure at month 30:
BAD second freeze then seen InvariantError: 1 invariant failure at month 30:
PAIRS second 4 tried 2346 taken 101 bad 5
BAD exit 0: pairs.mts 4 6 second
BAD second freeze then none InvariantError: 1 invariant failure at month 30:
BAD second freeze then seen InvariantError: 1 invariant failure at month 30:
PAIRS second 4 tried 2346 taken 101 bad 5
PROBE pairs.mts 4 6 working
PAIRS working 4 tried 2346 taken 108 bad 0
PROBE pairs.mts 4 6 partner
PAIRS partner 4 tried 2346 taken 100 bad 0
PROBE pairs.mts 4 6 lapsed
PAIRS lapsed 4 tried 2346 taken 46 bad 0
PROBE pairs.mts 4 6 poorRunoff
PAIRS poorRunoff 4 tried 2346 taken 4 bad 0
PROBE pairs.mts 4 6 converting
PAIRS converting 4 tried 820 taken 2 bad 0
PROBE random.mts 8 90
PLAY 8 orders 22 month 117 title:runoff title:cancelled settlement:cancelled title:cancelled settlement:effective
PROBE random.mts 20 90
PLAY 20 orders 31 month 117 title:runoff title:cancelled
PROBE random.mts 32 90
PLAY 32 orders 26 month 117 title:runoff title:cancelled settlement:cancelled title:cancelled title:effective
PROBE tax.mts 6 8
PLAY tax 6 none effective
PLAY tax 7 none effective
PROBE pairs.mts 0 6 first
PAIRS first 0 tried 2346 taken 113 bad 0
PROBE pairs.mts 0 6 hired
PAIRS hired 0 tried 2346 taken 126 bad 0
PROBE pairs.mts 0 6 closings
PAIRS closings 0 tried 2346 taken 126 bad 0
PROBE pairs.mts 0 6 poor
PAIRS poor 0 tried 2346 taken 126 bad 0
PROBE pairs.mts 0 6 runoff
PAIRS runoff 0 tried 2346 taken 2 bad 0
PROBE pairs.mts 0 6 closed
PAIRS closed 0 tried 2485 taken 14 bad 0
PROBE altered.mts 0 4 working
ALTERED working tried 132
LOADS history.cash
PROBE random.mts 2 90
PLAY 2 orders 42 month 113 title:suspended
PROBE random.mts 14 90
PLAY 14 orders 39 month 113 title:suspended
PROBE random.mts 26 90
PLAY 26 orders 30 month 113 title:effective
PROBE random.mts 38 90
PLAY 38 orders 36 month 113 title:effective
PROBE pairs.mts 0 6 formed
PAIRS formed 0 tried 820 taken 26 bad 0
PROBE pairs.mts 0 6 second
BAD second capitalize500000 then freeze InvariantError: 1 invariant failure at month 30:
BAD second advance1000000 then freeze InvariantError: 1 invariant failure at month 30:
BAD second distribute100000 then freeze InvariantError: 1 invariant failure at month 30:
BAD second closersAll then freeze InvariantError: 1 invariant failure at month 30:
BAD second dear then freeze InvariantError: 1 invariant failure at month 30:
BAD second every then freeze InvariantError: 1 invariant failure at month 30:
BAD second freeze then capitalize500000 InvariantError: 1 invariant failure at month 30:
BAD second freeze then distribute100000 InvariantError: 1 invariant failure at month 30:
BAD second freeze then cheap InvariantError: 1 invariant failure at month 30:
BAD second freeze then every InvariantError: 1 invariant failure at month 30:
BAD second freeze then hand InvariantError: 1 invariant failure at month 30:
BAD second freeze then freeze InvariantError: 1 invariant failure at month 30:
PAIRS second 0 tried 2346 taken 111 bad 12
BAD exit 0: pairs.mts 0 6 second
BAD second freeze then hand InvariantError: 1 invariant failure at month 30:
BAD second freeze then freeze InvariantError: 1 invariant failure at month 30:
PAIRS second 0 tried 2346 taken 111 bad 12
PROBE pairs.mts 0 6 working
PAIRS working 0 tried 2346 taken 126 bad 0
PROBE pairs.mts 0 6 partner
PAIRS partner 0 tried 2346 taken 116 bad 0
PROBE pairs.mts 0 6 lapsed
PAIRS lapsed 0 tried 2346 taken 48 bad 0
PROBE pairs.mts 0 6 poorRunoff
PAIRS poorRunoff 0 tried 2346 taken 7 bad 0
PROBE pairs.mts 0 6 converting
PAIRS converting 0 tried 820 taken 4 bad 0
PROBE altered.mts 2 4 erring
ALTERED erring tried 224
LOADS history.cash
PROBE random.mts 10 90
PLAY 10 orders 46 month 113 title:suspended
PROBE random.mts 22 90
PLAY 22 orders 37 month 113 title:suspended
PROBE random.mts 34 90
PLAY 34 orders 52 month 113 title:effective
PROBE tax.mts 10 12
PLAY tax 10 none suspended
PLAY tax 11 none suspended
PROBE pairs.mts 2 6 first
PAIRS first 2 tried 2346 taken 108 bad 0
PROBE pairs.mts 2 6 hired
PAIRS hired 2 tried 2346 taken 124 bad 0
PROBE pairs.mts 2 6 closings
PAIRS closings 2 tried 2346 taken 124 bad 0
PROBE pairs.mts 2 6 poor
PAIRS poor 2 tried 2346 taken 124 bad 0
PROBE pairs.mts 2 6 runoff
PAIRS runoff 2 tried 2346 taken 2 bad 0
PROBE pairs.mts 2 6 closed
PAIRS closed 2 tried 2485 taken 12 bad 0
PROBE altered.mts 2 4 working
ALTERED working tried 132
LOADS history.cash
PROBE random.mts 12 90
PLAY 12 orders 36 month 117 title:effective
PROBE random.mts 24 90
PLAY 24 orders 20 month 117 title:runoff
PROBE random.mts 36 90
PLAY 36 orders 39 month 117 title:suspended
PROBE tax.mts 14 16
PLAY tax 14 none suspended
PLAY tax 15 none suspended
PROBE pairs.mts 4 6 first
PAIRS first 4 tried 2346 taken 102 bad 0
PROBE pairs.mts 4 6 hired
PAIRS hired 4 tried 2346 taken 108 bad 0
PROBE pairs.mts 4 6 closings
PAIRS closings 4 tried 2346 taken 108 bad 0
PROBE pairs.mts 4 6 poor
PAIRS poor 4 tried 2346 taken 108 bad 0
PROBE pairs.mts 4 6 runoff
PAIRS runoff 4 tried 2346 taken 1 bad 0
PROBE pairs.mts 4 6 closed
PAIRS closed 4 tried 2485 taken 13 bad 0
PROBE altered.mts 0 4 erring
ALTERED erring tried 225
LOADS history.cash
PROBE random.mts 3 90
PLAY 3 orders 28 month 115 settlement:runoff settlement:effective
PROBE random.mts 15 90
PLAY 15 orders 37 month 115 settlement:suspended
PROBE random.mts 27 90
PLAY 27 orders 45 month 115 settlement:suspended
PROBE random.mts 39 90
PLAY 39 orders 30 month 115 settlement:runoff
PROBE pairs.mts 1 6 formed
PAIRS formed 1 tried 820 taken 20 bad 0
PROBE pairs.mts 1 6 second
PAIRS second 1 tried 2346 taken 110 bad 0
PROBE pairs.mts 1 6 working
PAIRS working 1 tried 2346 taken 117 bad 0
PROBE pairs.mts 1 6 partner
PAIRS partner 1 tried 2346 taken 104 bad 0
PROBE pairs.mts 1 6 lapsed
PAIRS lapsed 1 tried 2346 taken 50 bad 0
PROBE pairs.mts 1 6 poorRunoff
PAIRS poorRunoff 1 tried 2346 taken 4 bad 0
PROBE pairs.mts 1 6 converting
PAIRS converting 1 tried 820 taken 5 bad 0
PROBE altered.mts 3 4 erring
ALTERED erring tried 224
LOADS history.cash
0 survived [] 0 skipped []
PROBE random.mts 1 90
PLAY 1 orders 35 month 115 settlement:runoff
PROBE random.mts 13 90
PLAY 13 orders 40 month 115 settlement:suspended
PROBE random.mts 25 90
PLAY 25 orders 17 month 115 settlement:runoff
PROBE random.mts 37 90
PLAY 37 orders 19 month 115 settlement:runoff settlement:cancelled settlement:expired
PROBE tax.mts 16 18
PLAY tax 16 none suspended
PLAY tax 17 none suspended
PROBE pairs.mts 5 6 first
PAIRS first 5 tried 2346 taken 111 bad 0
PROBE pairs.mts 5 6 hired
PAIRS hired 5 tried 2346 taken 127 bad 0
PROBE pairs.mts 5 6 closings
PAIRS closings 5 tried 2346 taken 127 bad 0
PROBE pairs.mts 5 6 poor
PAIRS poor 5 tried 2346 taken 127 bad 0
PROBE pairs.mts 5 6 runoff
PAIRS runoff 5 tried 2346 taken 2 bad 0
PROBE pairs.mts 5 6 closed
PAIRS closed 5 tried 2485 taken 12 bad 0
PROBE altered.mts 1 4 erring
ALTERED erring tried 224
LOADS history.cash
PROBE random.mts 7 90
PLAY 7 orders 39 month 115 settlement:runoff
PROBE random.mts 19 90
PLAY 19 orders 39 month 115 settlement:suspended
PROBE random.mts 31 90
PLAY 31 orders 36 month 115 settlement:runoff
PROBE tax.mts 4 6
PLAY tax 4 none suspended
PLAY tax 5 none suspended
PROBE pairs.mts 5 6 formed
PAIRS formed 5 tried 820 taken 22 bad 0
PROBE pairs.mts 5 6 second
PAIRS second 5 tried 2346 taken 111 bad 0
PROBE pairs.mts 5 6 working
PAIRS working 5 tried 2346 taken 127 bad 0
PROBE pairs.mts 5 6 partner
PAIRS partner 5 tried 2346 taken 126 bad 0
PROBE pairs.mts 5 6 lapsed
PAIRS lapsed 5 tried 2346 taken 63 bad 0
PROBE pairs.mts 5 6 poorRunoff
PAIRS poorRunoff 5 tried 2346 taken 5 bad 0
PROBE pairs.mts 5 6 converting
PAIRS converting 5 tried 820 taken 2 bad 0
32 errors caught
```
