# Stage 32, recheck of part p2 after correction round 1
Candidate `side/w32b` (tree 26a39761), not edited. My scripts and logs are in `s32/p2/` (`rc-*.log`, `mut-r.log`; experiment copy in `copy2/`). GitHub passed the whole of this tree (`suite-d.log`: 4,723 tests, play, deliberate errors); I did not repeat it. I read the builder's paper only after my own pass over the difference.

## Verdict: PASS. Both blocking findings are mended; nothing new blocks
| Asked | Result |
|---|---|
| **Restart with the opening paid** (blocking 1) | Mended. The same game as before ($16M bank, $12.7M at the parent): refused in month 47 then, now taken and open in 48. `rc-restart.log`. A test catches the rule taken out |
| No other line's board rule moved | Right, by reading: one line changed in `deliberate`, for `paid` alone, and only the two calls in `lifecycle.ts` pass it, through `servicesOpened`, which asks for this line's agreement and a paid opening |
| **Staffing taken back by hand** (blocking 2) | Mended. 14 ways (by area, by style, there and back, in one patch or before or after a contract, a step, capital, a closing, a freeze) from 8 states, each saved, loaded, packed and played three months. The team in force stays, people on their way with it; nobody was let go unless the player gave another figure or bounds. Four of the 112 cells were not measured, slips of my script and not of the engine: a contract signed in a first month that has no requests (three), and a closing signed in the desk's first month (one). `rc-take.log` |
| The load check is stricter, and refuses no good save | Every state above loaded. Refused: one person more or fewer, the old figure, another most, manual without the team, hires left out, and a close and desk altered alike |
| **The market's price at signing and on load** | Launches in months 8, 9, 24, 84 and 164 of a moving economy: the least and twice it are taken; a cent under or over, for the person or the platform, and the 2026 figures later on, are refused. The view shows the same quotes. Each accepted one was played 16 months with a load every month and none was refused. `rc-market.log`. Tests catch the rule taken out at signing and on load |
| **The five rules' tests** | Step beside a contract, failures and late payers in a downturn: caught. The other two only in part, note 1 |
| Nothing else moved | Three more random games of 50 months, two in a moving economy: nothing undone, nothing thrown. `rc-rnd.log` |

## Not blocking
1. **Two of the five rules are tested in the month's arithmetic and not where the game applies them.** Both lines still live when taken out (`mut-r.log`), and both are in `businesses/data-services.ts`:
   - `acceptable`: a second notice to a client already leaving is refused as it is signed (`&&!x.leaves`).
   - `launchOf`: the ramp worked out from the months since the opening (`Math.min(1,(month-paid)/r.rampMonths)`).

   I played both in the game and the code is right (`rc-ramp.log`). My first report named the rules without saying which line, so the gap is partly mine. One expectation each closes it.
2. **The month's own load check of the standing terms has no test of its own** (`invalidInput`, the `handedTo` line). With people and mode left out of it no test failed. The check works: my altered close and desk were refused. One expectation closes it.
3. **A desk order wins over a take-back given after it in the same month.** If the player signs a desk order that names a policy, then takes staffing back by hand, the month and those after it run by the order's policy, though the screen says manual until then. It was so before this round, and it is the player's own order; for Stage 34's list of who decides.

## What I ran
12 deliberate errors on the changed and newly tested lines: 9 caught, 3 lived (notes 1 and 2). Five scripts, one at a time.

## Not covered
The bill of a month, the study and the old tax figures (p1); the whole stage again (v1); other lines' taking back by hand, which the builder lists for Stage 34.

**PASS**
