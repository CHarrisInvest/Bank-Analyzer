# Piece 3 A, rows 21 to 25, 30 and 31: READY
Copy SP/side/p3a (`git diff`; new: `terms-by-hand.test.ts`, `leaving-pay.test.ts`). Base for comparison: SP/s36/p3a/base (its index as given). Notes and scripts: SP/s36/p3a. SAVE_VERSION stays 119.

**What was built**
- 21. `processorEnds` (`merchant.ts`) is the month a processor's agreement ends in, for the lock, the stop and the owner's money. Renewed in its last month by a business at work, it goes on; signed earlier, or while stopped, as today. The sentence "Processor renewed from next month" is gone; the business's page tells the renewed date.
- 22. `termsByHand`, `boxTermsByHand`, `ruleHolds` (`who-decides.ts`). Staffing taken by hand, a service desk keeps what was in force at its last close: sweeps and concession, the cards' tier, lines and rate, a broker's rate, credit and research, the rent of safe boxes; and where a rule took no bids, it takes nobody new (pace 0, as after a head's stop) until the player says so. The screens show it before the month; it is written as the month opens (`followHand`, moved up before the change list is made anew).
- 23. `stopReason` (`interrupted.ts`): mortgage banking, servicing, guaranteed lending and processing stop for the bank's own incidents, for the month after, and go on by themselves. No line differs any more. The pages said so already.
- 24. The way that works is to close and start again. The proposal names the first dealer that has not failed (it named the failed one, which signs nothing); a launch or a handover on a failed dealer is refused with the reason. The swap page, its hold, Partnerships and the mortgage page's "Closing it" say that the line may be started again. Played from the failure to a new swap signed with dealer 2. Mortgage banking had again, with loans of its own, is played in piece 1's `starting-again`.
- 25. 19: `leavingMonths` (profit.json) for swaps, syndications, securitization and leasing. 29: a forecast after `playAlong` takes the consensus anew from where the economy stands (`consensusFrom`), and touches no state. 124: `mortgage.rural` stays: 07 §13 and 12 §3 no. 12 ask for it, and it is in the terms of every mortgage game; the reason is at the field.
- 31. `homeward` money goes home past a restriction or default of the owner and a bank short of capital (`Relief` 'home' in `consent.ts`; `lets`, `homeBar`, the settlement in `settle.ts`). The board's own confidence still stops it. An order batch with anything else in it is held as today. Structure, Home, the closing page, the ways to pay the owner's debts and the guidance follow.

**Saved**: nothing new in a played month. One optional mark, `said`, on the month's kept row of a service order (`kept.ts`), written only where the order itself names card or broker terms after staffing was taken by hand; the lock drops it. Without it, the player's own old tier signed again could not be told from no order.

**By default, with the other course**
1. A desk's client terms are kept when staffing is taken by hand, not when one desk alone is set to manual by its own order. Other: both.
2. An order of the month that names client terms stands as signed, whichever was first. Other: held inside what was in force (9.34.73 does so for a policy).
3. The rent of safe boxes follows the same rule; item 118 does not name it. Other: the player's rent at once.
4. A launch on a failed dealer is refused. Other: taken, and dead from its first month.
5. A desk whose bids a rule stopped has pace 0 by hand, so people may be fewer as the work calls for. Other: keep the pace and stop bids some other way, which no word on the screens tells.
6. The owner's worth under zero does not stop money that comes home either (row 31).

**Existing tests changed** (each held the old rule)
- `left-services` (a merchant renewed in its last month stopped). `desk-lines` (the new reason).
- `data-services-game`: signs in a month without an incident before it. `equipment`, Batch A: below.
- Of 9.34.80: `exits-all-lines` (bank short, parent in default or restricted), `untested-room` (group short of capital), `group-shocks` (consent order), `capital-markets-exit` (bank short), `owner-asks` (Home). `owner-debts`: a real default added.

**What moved**
- Nothing in the recorded games: the 38 of `business-games.ts` and the 22 of `every-line.ts`, state hashes at the start and after 24 months, equal to the index as given (`t/b-*.txt` beside `t/f-*.txt`, final code). `save.test.ts` and `economy-game.test.ts` pass, pins untouched.
- Batch A (`bin/batch-a.ts`, an incident set before month 63), row 23: that month mortgage banking has capacity $0 (was $3.2M) and locks nothing (was $1,384,528.87); servicing takes on nothing (was $1,066,101.04) and its rights are $156,320.86 (was $168,072.46); guaranteed lending takes no application (was $296,837.97). Later: guaranteed loans held $162,453.59 (was $192,108.27), the agency's unpaid bills $257,193.30 (was $257,192.23). Whole lists: `t/ba.txt`, `t/bn.txt`.

**Checks**
- Vitest, file by file, 118 files that name what changed: all pass on the final code or on code that differs from it only in tests (`qa.txt` to `qh.txt`). Two files failed on what rows 23 and 31 changed (`equipment`, `capital-markets-exit`), and `owner-asks`: changed as told above, run again, pass.
- 34 deliberate errors in single lines, all caught, four only after a test was added (`mut.py`, `mut.txt`).
- Browser, port 5214: 84 tests of 13 files pass (family-corrections, partnerships, group-money, cards, swaps, treasury-desk, trust-wealth, active-businesses, lending, community-processing, home-delegation, starting-again, launch).
- Types of the three packages, eslint on every changed file. Looked at, dark: Structure of a restricted holding company.

**Not run**: the whole suite, the other browser files, light theme, 200% text, the supplied data, W13, long random play, games of 20 years.
**The records need**: rows for the six defaults, 9.33.43 and 9.34.80 marked as replaced (27 December 2026), 9.28.28's note; STATUS 19, 29, 104, 118, 133 closed, 124 with its reason, 121's first half; LESSONS: the month's signed orders are read before the change list is made anew.
**Committed screenshots that differ**: none found; I looked at the images of `ownerOwes` and `lenders` alone.
