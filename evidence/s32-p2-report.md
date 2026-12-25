# Stage 32 (Processing), full review, part p2: authority, contracts, orders, lifecycle, saves, who decides, tests, merge
Candidate `side/w32` (tree fd40256b, `s32/tree-m2`). It was not edited. Everything of mine is in `s32/p2/` (scripts, logs, `notes.md`, an experiment copy in `copy/`). p1's report was not read; I did see two of p1's probe scripts (`broke.mts`, `st.mts`) while looking for a pattern.

## Verdict: FAIL, two blocking findings, both small

### BLOCKING 1. A processor that has paid all it owes is still refused its restart, for the opening it paid long ago
- **What happens.** The stop's own message says: pay what is owed "before an explicit restart". `servicesOpened` (`businesses/data-services.ts:85`) says a restart "asks its owner for nothing more". But `deliberate` (`governance/consent.ts`) lifts only `cost > capacity`. The $2,000,000 opening still counts as `exposure = cost / equity`, against the 10% limit and in the board's `quality`. With under $20,000,000 of equity at the parent the board answers "Risk exceeds mandate. Reduce outlay…", and there is no outlay to reduce. `currentConsent` asks the same again at the lock.
- **Reproduce.** `p2/run.sh restart.mts 12000000 14` (log `restart.log`): $16M bank, holding company, shares placed. Launched with $24.2M at the parent. Month 44 stopped, $213,018 unpaid. Paid in over three months. Month 47: nothing due, `short` false, no bar, $2.6M free at the parent, equity $12.7M. Restart refused, `board.business`.
- **How often.** Every restart of a built processor (a lift-out costs less) while the parent has under ten times the opening. Launching needs $20M, and the opening and early losses are then taken from it, so a group that starts a few million above $20M is caught at its first stop. It holds for any cause of the stop, a supervisor's too, not only debt. Groups well above it, as in every test and example, never see it. The ways out are new shares or closing.
- **Mend.** `const exposure = paid ? 0 : cost / …`. Tried in my copy: the same game restarts in month 47 and is open in 48 (`mend.log`). Needs a test with a parent under $20M. No other line passes `paid`.

### BLOCKING 2. Taking staffing back by hand throws away the team the policy built
- **What happens.** 26 §1: "Switching to Manual keeps the current settings as the starting point (no reset)". The staffing area does this for the bank (`game/decisions/staffing.ts`, `takeBack`, which cites that line). For the processor `game/loop.ts:818` changes only `mode`, so the next month falls back to `policy.people`, a figure last set before the policy hired.
- **Reproduce.** `run.sh modes.mts` (`modes.log`): two clients, 67,872 accounts, 4 people hired by policy. `modes: {staffing: 'manual'}`, or the style `handsOn`: 2 of 4 people let go that month, $57,381 of severance, 28,096 accounts unserved the month after and bills down 41% ($203,952 to $120,000). Unserved work also gives each client cause to leave.
- **How often.** Every switch to manual, by area or by style, once the rule has hired past the figure last set by hand. That is the ordinary state of a policy-run processor with clients. A player who sends a desk order with the right number in the same patch avoids it; nothing tells them to.
- **Mend.** On policy or delegated to manual, set `people` to the last close's target, unless the patch says otherwise. The load check must be taught it: `invalidInput` and `invalidDataServices` hold the standing policy to the last close, and my one-line trial was refused there (`mend.log`). An existing test (`data-services-group`, "who decides") uses equal figures and does not see it.
- **Beside it, not this stage's:** the title company's `closers` is a bound under a policy and the exact number by hand, so there a switch hires up to the bound. For Stage 31 or later.

## Not blocking
1. **Rules no test holds.** 22 rules broken one at a time (`mut.log`, `mut2.log`, `mut3.log`): 14 caught, 8 lived. Two of the 8 change nothing (hires pending in a wind-down; the ceiling while a closing is pending) and one is harmless (a closing desk's mode). Five are real rules with no test: the cash for a step beside a contract signed with it (`data-services-book.ts`, `fits` call); failures and late payers rising in a downturn (two); a second notice to a client already leaving; the ramp. I checked all five by hand and **the code is right in each** (`rules.log`). Add the five tests in the same batch.
2. **A parent in default cannot get back what a closed processor holds.** The board refuses while it is restricted, though the money ($12.3M in `default.log`) would cure it, and the view still shows it as the most that can go home. The refusal is in the shared `deliberate`, which every line's sending-home order passes.
3. **Nobody ever closes a processor that is not rescued.** Over 13 years its unpaid bills grew to $52M (`years1.log`). Books, saves and forecasts stay right. No spec line asks for an end; the owner can always wind it down.
4. **A contract signed and then a closing in the same month:** both are taken, the contract is dropped without a word. The other order round is refused. Same as the other lines.
5. **For the landing.** The main checkout has four title-company tests that this tree lacks (`title-company-authority`, `-beside`, `-tax`, `title-company`) and newer `24`, `OWNER_DECISIONS` and `STATUS`. Land the change as a patch; copying these files over would lose Stage 31's last tests. The engine source differs only by this stage's changes.

## Rows
| Row | Verdict |
|---|---|
| A1 holding company, no FHC, no license | Pass (code and tests read) |
| A2 timing, refusal, expiry, suspension, restart | **Fail on restart** (blocking 1). The rest passes |
| A3 orders for money | Pass. Everything accepted was done, but for loans over Regulation W, which is asked at settlement as for every line |
| A4 contracts and papers | Pass |
| A5 volumes, client numbers | Pass by my tally every month. "Bank the same with and without" read in the test, not replayed |
| B1, B2, B3 | Pass at the edges I tried; test gaps in 1 above |
| C5 leaving, failure, downturn | Pass; two test gaps |
| D3 Build and Lift-out | Pass |
| D4 wind-down, second processor after the first | Pass |
| D8 who decides | **Fail** (blocking 2). It signs nothing by itself, stays inside the bounds |
| D9 forecasts | Pass, closed processor and failed bank included. Worker not run |
| D10 saves | Pass. 38 alterations and controls of mine: all that should be refused were. The five known tax support figures not repeated |
| E1 | Pass (search of the new files) |
| E3 | Pass: in existing tests only the two version lines changed |
| The merge | Pass, with note 5 |

## What I ran
| Run | Result |
|---|---|
| Random orders, 12 games of 60 to 90 months, calm, as shipped and rough, five in a moving economy; saved, loaded and money reckoned each month; every accepted order checked to have been done (`rnd1.log`, `rnd2.log`) | Nothing undone, nothing thrown. Most games end stopped or closed, and only two restarts were taken, so long healthy lives are thinner here |
| Insurer, title company, corporation and processor in one group, 2 games of 30 months (`group1.log`) | Sound |
| Bank fails with a live, a closing and a poor processor (`fail1.log`) | Saves, loads, statements, profit, post-mortem and forecast all stand; no order is taken after. The bank's costs were raised by giving the game to a second engine with dearer costs, not by play |
| Parent in default, processor stopped, then closed (`default.log`) | Sound; note 2 |
| Stopped and unrescued 100 months, then 60 of attempts (`years1.log`) | Sound; note 3 |
| Closed 45 months, packets and forecasts each month, then a second processor 30 months (`again.log`) | Sound |
| County markets with a moving economy, 5 years (`markets1.log`) | Sound: stop, cure and restart in 4 months |

**Timing.** The container restarted at 18:07. A new chain started at 18:08:57 and I did not look again, so my runs from 18:09 to 18:45 shared the machine with it. Its timed ten-year game (18:51 to 18:54) ran with nothing of mine. I stopped one task of my own at 18:45 through the tool that started it, and used no `kill`. If any other step of that chain was timed, its figure may read slow.

## Not covered
Offices in more than one county (the fixture bank stood in one); shipped data; the browser and the worker; games of ten healthy years; p1's part.

**FAIL**
