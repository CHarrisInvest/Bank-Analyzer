# Correction round 1 of piece 3 A: READY
Copy SP/side/fx4 (`git diff`; new: `packages/sim/test/rule-and-back.test.ts`). Notes, scripts, logs: SP/s36/fx4.

**What was mended**
- BLOCKING 1. `serviceHanded` (`who-decides.ts`): a desk taken by hand by itself is offered the pace it had before its rule or its department head held it. Only staffing taken by hand keeps a stop (pace 0). Played with the form's own figures (`handed.manual`): fund finance and asset-based lending behind and with a draw, warehouse, correspondent banking, and an agency held by its head ("take the business by hand"). Each takes on more the next month. rv6's `told.mts`: room 4, 2, 10 and 25, as on the base.
- BLOCKING 2. By hand a desk goes on with what was charged, and keeps the player's own terms beside it (`own`). A rule that decides again works on the player's own, so no step, lower tier, stop or lean posture is put on twice. Own cards over six rounds: charged prime + 15% throughout, set at 13% (`cycle.mts`; discount 11% and 13%). The same for sweeps, concession, broker, pace, posture and the rent of safe boxes. `own` goes once the player signs others, a rule decides, or the desk closes.
- Named in the change list, in the month it is kept: "Kept as it was when staffing was taken by hand. ..." (one rule for it and one for the pace in `business-words.ts`).
- Finding 4: sweeps are not kept off where another of the desk's services stood still that month. Finding 5: a swap line not set up yet, whose dealer has failed, is neither renewed nor paid for, with the reason.
- Finding 6 and the five errors: 4, 5, 10, 16 and 19 each have a test now, and each is caught.

**Saved**: `own` on a service desk and on an office's boxes, optional, only while such terms run by hand; the save check reads it. SAVE_VERSION stays 119, which this uncommitted set raised already.

**By default, with the other course**
1. Given back to a rule, a desk has the player's own terms again, not those kept by hand. Other: kept for good, as the lines of 9.34.72 do; the next rule would then cut them again.
2. A desk alone taken by hand keeps a lean posture, as before. Other: the player's posture.
3. An exact number of people is still dropped once a rule decides (older, 9.34.72). It is the one term a round does not give back, unless staffing is handed back before the month is played.

**Existing tests changed**
- `terms-in-force` (Stage 35): a desk alone taken by hand from a head that held it went to pace 0. That rule made the page's advice untrue.
- `terms-by-hand` and `desk-policy-by-hand`: the states they build now say who decided on staffing.

**Checks**
- Recorded games (`business-games.ts`) and lines (`every-line.ts`), hashes at the start and after 24 months: equal to the base. `save` and `economy-game` pass, pins untouched.
- 20 deliberate errors, all caught, run one at a time. A first run overlapped with another on the same files and was thrown away; sources compared whole afterwards.
- Vitest: 47 files that touch what changed. 46 passed; `terms-in-force` failed on the old rule, was changed as told above and passes. After the last edit (a comment in `desk-terms.ts` and that test): `terms-in-force`, `rule-and-back` and `group-shocks` pass, 70 tests.
- Types of sim, web and config; eslint on every changed file. Browser, port 5217: 24 of 24 (cards, home-delegation, lending, treasury-desk, trust-wealth). None of them takes a held desk by hand: that rests on the engine test with the form's figures.

**Not run**: the whole suite, screenshots and looks (no layout changed), supplied data, long random play, a month of real trouble arising by itself under each line (trouble is set by hand, but for trust and wealth).
**Seen next door, not touched**: by reading, a title company's and an insurer's dearer price is kept as their own when taken by hand, and a rule may raise it another step later, up to the dearest. Their change lists also do not name what is kept. Those are the lines of 9.34.72, outside this round.
**The records need**: rows for defaults 1 and 2; 9.34.72's note that service desks keep the player's own beside what is in force; LESSONS: what is kept from a rule must not become the figure the next rule starts from.
