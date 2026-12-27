# Review of piece 1, part 2 (Use): FAIL
Copy rv2, port 5201. My games are made by the engine (`s36/rv2/*.mts`, saves in `s36/rv2/saves`), opened in the browser on the joined build. `s36/rv2/do.sh SAVE 'steps'` plays steps; the browser scripts are in `s36/rv2/put` and go back to `apps/web/e2e`. The copy is as it was.

| Row | Result | How I know |
|---|---|---|
| 1 | PASS | Renewed in the browser: trust (own and with a platform), agent cards, own cards, investment program, RIA, broker-dealer. From Partnerships where an outside company is part of it, from the page where none is. Refused while winding down. Private banking and `advisory`: not renewed on screen |
| 2 | FAIL | Signed, listed, withdrawn, played, stopped business renewed and restarted: all right. Renewed in its last month it never stops. But that month is told as already run out (B3), and a closing one as renewable (B4) |
| 5 | PASS | Syndications: a date ahead in April, "Waits for you" in May, the run stops there once with a link; left alone it stops once more in June; renewed, it goes on to its payment |
| 6 | PASS | Trust, custody, institutional: both orders of signing, at both levels of the chain, each with its own reason. Trust agreement against its own closing as well |
| 7 | PASS in part | Second lives of treasury with services, trust with custody, cards (three), own cards, investment program, RIA, broker-dealer, sponsor, HSA, settlement company; insurer closed and open again. The launch page is right. FAIL where a service is left behind (B1, B2) |
| 11 | FAIL | No "once" or "for good" of a line is left in the words. But see B1, B2, B5 |
| 12 | FAIL (no test) | At confidence 43 the handover, Structure and the page all say "it agrees to no sum, however small". The half about money home has no test (B6) |
| 15 | FAIL | B6 |

## BLOCKING
**B1. After a handover, a service is said never to start again; then the game starts it, for nobody.** `words.ts:60` (`isLeft`), `businesses.json` `left`, `closedLine`; `line-history.ts` `barMet` only renames the bar "Requires active trust", and `powers.ts:62` drops that bar as soon as any business of the line is at work.
- Hand the trust department (with custody, institutional, estate) to an outside company. For the months until the new one opens, Home and the service's page say "nothing starts it again", "it is to be closed as well". Once it is open, the same page says "What stopped it is cleared. It waits to be restarted" and Home "It is to be restarted, or wound down".
- Do as told: the restart is taken, custody is "Open", "It runs, and nothing interrupts it". It is still part of the old desk, which is winding down (2.9 accounts there); the new department has no custody, and a new one is refused: "The bank already has this business".
- The same with treasury: ACH and lockbox restart onto the closing desk. The handoff says the opposite ("never starts again, on the next host either: the refusal is `Worked through a closed <line>` (submit, restart view, standing)").
- The handover form says nothing of the services. Show: `make8.mts`, `make9.mts`, saves `conv_trustAt`, `conv_restarted`, `conv_leftBefore`.

**B2. A service only proposed when its host was closed is told to do what cannot be done.** `isLeft` knows `suspended` alone.
- Treasury closed with positive pay being set up. Home and the page: "August 2029: it may open"; then "Its approval is to be renewed, or the proposal withdrawn", stage "It must be renewed or withdrawn". It can never open, and the renewal is refused.
- The refusal says "It cannot be started again. Close it", and Close is not open either ("Only a business that is at work or stopped can be closed"). Only "Withdraw the proposal" works, and nothing says so alone. "Allowed" adds "It needs Treasury management at work first". Add-ons: "On its way".
- Since the line waits for this service, the player is held up by it. Saves `left1`, `left4`, `leftOver`; for trust, save `chain`, close business 1, play a month.

**B3. In the last month of an agreement, screens say it has run out while it can still be renewed without a stop.** `partnership-words.ts:34,43` and `endText`; `words.ts` `nextOf`.
- May 2029, business open, agreement to May: Partnerships says "It has ended. It ran out in May 2029"; Home and "Where it stands" say "Its agreement ran out". On the same page the new panel says "Its agreement ends this month, unless it is renewed". The panel is right: signed then, the business stays open.
- True of cards before, which could not be renewed; the six older families have had it. Saves `end_trust`, `end_trustP`, `end_agentCardsP`.

**B4. A closing business's agreement: "An order in any month makes it longer on the same terms".** `partnership-words.ts` `renewalText`, `endText`.
- Own cards winding down (save `ownClosing`), one panel: "The business is winding down, and the agreement ends with it"; "It ends in June 2035. The business then takes nothing new"; "An order in any month makes it longer"; "Not now. It is winding down, and its agreement is not made longer". Before, these lines said "It cannot be renewed", which was true. By the code the six older families read the same.

**B5. Performance names a second life "First".** `performance-words.ts:48-55` ranks only the rows shown.
- Third card program at work (save `cardsThree`), 12 months, by outside company: the second and third read "First: Card issuer 1" and "Second: Card issuer 1". The second business was "Second" in earlier periods. The rank has to be that among all the bank had of the line.

**B6. Item 147, money home: no test.** I took out both halves of the mend (`worded` in `settle.ts` `homeBar`, `boardSaid` in `business-words.ts`): group-money, owner-asks, business-words, exits-all-lines, closing-money and starting-again all pass (449). No other test names the sentence.

## NON-BLOCKING
1. The Home alert of a service whose host closed says "It needs the trust department at work first" while its page says it never starts again. An old sentence of the log; mend it with B1.
2. The page of a service says "The business it was part of is closed" while that one is still "Winding down".
3. A closed trust service keeps "Winding down" until the department itself is over; only the closing form says that it waits for that. Its page and the catalog could.
4. Structure lists a closed and an open Broker-dealer under one name, in the chart and in the orders for money; stage and open orders tell them apart. Reports adds "formed in".
5. In the last month of an approval Home says it runs out, and beside it "May 2028: it may open"; the page's "What waits" has only the second. True once renewed; inherited.
6. At low confidence the catalog still says "Ask for a smaller sum" of a launch: outside item 147's two places, the same fault.
7. A stopped business may be renewed for one month, which ends before it can be restarted. It costs nothing.
8. Test gap: the `runoff` line of `RenewLink` can be taken out and `agreement.test.tsx` passes (it asks a trust department, which has no row then). So can `!isPurchase` in `home-words.ts` (`home-words.test` alone was run).

## Also checked
- Money home from the first dealer while the second works: paid as told, the first leaves Structure. Launch of a third card program from the catalog to the signature.
- Existing tests: starting-again, partnerships, answer-stop, and by name seven of trust-wealth and launch, two of active-businesses: 18 pass. The changed app tests hold the old rule only where the rule changed.
- 200% text in both themes: the renewal panel on the page and Partnerships: nothing cut, the error is told at the field. Keyboard: to the field and the order by Tab alone in both places; every other act by focus and Enter; the focus lands on "Signed for".
- Errors of my own: 3 caught (last month's words, the month of Home's reminder, `againWith`), 3 survive (B6, NB 8). Two more ran out of time and prove nothing.
## Not run
CSV exports; a second life of guaranteed lending on screen (only its closing; it takes years); a second insurer at work; `advisory`; Policy and Delegated for a renewal (the forms do not read the mode, by the code); the forecast's agreement with the game (reviewer 1); 200% on other screens than the two; the whole suite. That the game took B1's restart at 2434a8d9 as well is likely from the code, and was not run.
