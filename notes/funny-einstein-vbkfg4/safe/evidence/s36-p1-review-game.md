# Review of piece 1, part 1 (the game), copy rv1: FAIL. Two blocking findings
| Row | | How known |
|---|---|---|
| 1 | PASS | `extensionBar` read; its tests run; in 8 random games (seeds 1 to 8, 80 to 90 months) each renewal the screen offers is taken by the engine and each it refuses is refused |
| 2 | **FAIL** | Finding 1: one reader of the end still takes the signed date. All others found by grep read `endsIn` or `asOf` |
| 3 | PASS | Renewed and unrenewed department with two services; my trust runs |
| 4 | PASS | Its tests; forecast of a packet equals the game's in the random games |
| 5 | PASS | Read, with its two tests (not played in a browser: part 2). The builder's reading of "once" (again if it is left) fits the row |
| 6 | PASS | No service has an agreement of its own, so approvals alone can meet it; four pairs, both ways, with withdrawal |
| 7 | **FAIL** | Finding 2, for services of a desk that is handed over. For the lines themselves: PASS, a line launched up to four times in my games |
| 8 | PASS | `line-history` tests; the bar on `cards` broken on purpose and caught |
| 9 | **FAIL** | Finding 2 again (which business a service belongs to). Money, desks, deposits, partner rows and results of two or three lives were right: sponsor desk with programs (3 lives), own cards with payables (2), own cards after a pool, two advisers' companies, where the first's $3,818,007.58 went home alone |
| 10 | PASS | A second treasury refused by its reviewer waited its months, then was taken; `heldBy` read |
| 13 | PASS | 38 business games and 22 line examples after 24 months: equal to 2434a8d9. Eight of the games open on other proposed terms, and are equal with 120 months put back. Beside them, 8 random games of today's orders on both trees (60 to 84 months, agreements that run out, handovers, closings): every month's hash equal. `save` and `economy-game` pass, pins untouched. Version 119, field absent until used |
| 14 | PASS | Random games with renewals, withdrawals, second and third lives: every invariant, a save and reload each month, each third played on beside the original. 20-year tests exist for renewals; I played none of 20 years |
| 15 | PASS, with gaps | 494 tests of six files pass. 20 deliberate errors: 14 caught, 6 not (non-blocking 1) |

## BLOCKING
**1. The broker-dealer's page reads the old end of a renewed agreement.** `packages/sim/src/businesses/delivery-view.ts` line 30: `(mine?.expires ?? 0) <= month || (own?.expires ?? 0) <= month` takes the signed terms, where the month itself (`dealer.ts` line 225) takes `endsIn`.
- *Shown* (`s36/rv1/t/deliv.mts`): dealer and program signed to month 36, both renewed to 90. From month 36 on `delivery.stop` is `work` for good. In month 38 it says so while the month then moves 28.648 units.
- *The player*: in months 37 and 39 nothing comes because sales are unsettled (the right word is `trades`: settle first, order again). The page says "Nobody would come: one of the two has too few people, or its systems, its cash or its agreement do not carry the move". That is untrue, and nothing the player does mends it.
- The test "accounts are still brought ... once the first end of both is past" asks the engine and never the page. `family-dealer-agency.test.ts` has the right check, but no renewal in it.

**2. A service whose desk is handed to an outside company belongs to the wrong desk.** The handoff's rule is that a service belongs to the business it was opened under, told by numbers (`openedUnder`, `line-history.ts` lines 110 to 114). A handover opens the next desk with the service still there, so the bar on proposing the line does not protect it. Treasury and trust alike.
- **a. A service on its way, set up after the handover (worse than 2434a8d9).** Lockbox signed, treasury handed over next month, approval renewed, paid. The engine puts it on the new desk (#3), where it serves 173 units. Its page takes the closed desk (#1) for its host.
  - The new desk's page lists no service (before: lockbox, working, $155.99 charged).
  - Its break-even says 0 customers, `idle` (before: 3, reached).
  - Closed desk #1 lists it as `coming`.
  - Meanwhile a proposal being set up is told "It works through Treasury management, which the bank has closed. It cannot be started again. It needs Treasury management at work first." It then opens and works.
  - *Show*: `conv2.mts` and `conv4.mts`, each with `treasury lockbox`; `conv2.mts` with `trust custody` gives the wrong host too.
- **b. A service at work when the desk is handed over.** Its page says "It takes nothing new and cannot be started again: it is to be closed as well" and "nothing starts it again".
  - Once the outside company's desk is at work the same page says "What stopped it is cleared. It waits to be restarted", and the restart is taken.
  - It then reads "Open", "It runs, and nothing interrupts it", but it is on the desk that winds down. The new desk has none of it, and a new lockbox is refused ("The bank already has this business").
  - The engine took such a restart before too. The promise that it never can is new, and `submitBusiness` does not hold it: `powers` asks for any treasury at work. *Show*: `conv.mts`, `conv3.mts`.
- **c. The remedy told for trust is untrue after a handover.** "Close it. A new one may be proposed once the bank has that line at work again." With the new department at work and custody closed, custody is refused as "still winding down" until the old department is over (`conv.mts`).
- *What mending has to settle*: the host of a service that is set up is the desk that has it (`partOf`); of one not set up, the desk it would join; and a restart is refused, or taken, as the page says. Tests with a handover are missing.

## NON-BLOCKING
1. **Errors no test caught**, in the six files run. The code is right in each; a later change could break it unseen.
   - `validation.ts` line 73: a save in which a line was signed again with a service of the first still open (`servicesOpen` taken out).
   - The first own cards read in place of the last by `powers.ts` (`commercialCards`), `treasury-validation.ts` line 68, `satisfaction.ts` and `securitization.ts` (`syncPositions`). I played two lives of own cards with payables: the counts were the second's (`pay2.mts`).
   - `loop.ts`, `renewedInVain` inside a withdrawal: I see no way to reach it, since a withdrawal adds no closing.
2. **`deskEconomics` of a closed brokerage or own-cards desk** (`economics.ts` lines 179 to 194) adds the line's rows on the bank's books, by then its successor's. Found by reading, not played; no screen shows the figure of a closed desk.
3. **A pool of the first cards that outlives them** would count in the second's `pooled` and lower its room (`syncPositions`). By reading; in my game the pool ended first.

## The inherited fault in `profit.ts`
It is the whole of it. I read every family that hands customers on: merchant, agency, wealth, trust and agent cards already count the sum, own cards did not, and treasury has no such check. Handovers of clients in the random games all saved and loaded.

## The choices by default
Each follows what the other lines do, or is a fair reading; none is a fault in itself. 4 of "starting again" (a closed trust service waits for its department) causes 2c.

## Not run
The whole suite, browser, `apps/web` beyond the words the findings quote, the supplied data, 20-year games of my own, W13, types and lint. The base was the renewal builder's extract of HEAD; I compared one file of it (`profit.ts`) with git.
Scripts and outputs: `s36/rv1/t` (`run.sh TREE SCRIPT OUT args`). My copy's files are back as they were (`git diff` is empty).
