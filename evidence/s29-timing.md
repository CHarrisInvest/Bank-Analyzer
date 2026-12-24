# Where the time went, from the agents' own logs (minutes)

```
S29 build A                total  107 | read    6 | code    2 | decide tests   14 | run tests   17 | wait on runs   65 | report    3 | other   0 | gaps   0 [] | calls {'read': 61, 'code': 7, 'test': 28, 'wait': 20, 'report': 3} whole-suite calls 1
S29 build B                total  240 | read    7 | code    6 | decide tests   16 | run tests   37 | wait on runs  122 | report   10 | other   0 | gaps  42 [42] | calls {'read': 45, 'code': 17, 'test': 49, 'wait': 61, 'report': 4, 'other': 7} whole-suite calls 0
S29 build C                total  111 | read    7 | code    4 | decide tests   12 | run tests   55 | wait on runs   29 | report    4 | other   0 | gaps   0 [] | calls {'read': 42, 'code': 15, 'test': 29, 'wait': 15, 'report': 2} whole-suite calls 0
S32 build                  total  103 | read    3 | code    3 | decide tests   14 | run tests   35 | wait on runs   43 | report    6 | other   0 | gaps   0 [] | calls {'read': 38, 'code': 13, 'report': 4, 'wait': 32, 'test': 36, 'other': 2} whole-suite calls 2
S28 last fix               total   16 | read    1 | code    0 | decide tests    3 | run tests    9 | wait on runs    3 | report    0 | other   0 | gaps   0 [] | calls {'read': 25, 'test': 7, 'wait': 3, 'code': 1, 'report': 1} whole-suite calls 0
S29 fix 1                  total   58 | read    2 | code    1 | decide tests    4 | run tests   49 | wait on runs    1 | report    1 | other   0 | gaps   0 [] | calls {'read': 28, 'code': 6, 'test': 22, 'wait': 1, 'report': 1} whole-suite calls 0
S29 fix 2                  total  115 | read    4 | code    4 | decide tests    7 | run tests   26 | wait on runs   73 | report    1 | other   0 | gaps   0 [] | calls {'read': 44, 'test': 30, 'code': 22, 'wait': 16, 'report': 1} whole-suite calls 0
S32 fix 1                  total  176 | read    6 | code   13 | decide tests    8 | run tests   65 | wait on runs   71 | report   13 | other   0 | gaps   0 [] | calls {'read': 40, 'code': 17, 'test': 28, 'wait': 18, 'report': 4} whole-suite calls 2
```
Busy machine, an estimate: the whole suite alone took 1,335 s with two workers (Stage 28 chain, 3,776 tests); in halves side by side during these builds 1,525 to 2,073 s. So a fifth to a third of test time was queueing.
