# Review of B2a: withdrawing an order signed this month. FAIL (two blocking findings)
Reviewed in `/tmp/claude-0/s/549235183359/scratchpad/side/review-b2a/denovo` (paths below are under it; `withdraw.ts` there is the main tree's to the byte). Files put back afterwards.

## Blocking
**1. A withdrawal can leave a game that cannot be played or opened again, and it answers "ok".** `packages/sim/src/businesses/withdraw.ts:262-264, 296-316, 78`.
- What stands on an order is found by signing the month's orders again on two copies, in the fixed order of `entries` (desk orders, then businesses by number, then money), not the order they were signed in. A closing of an old business (low number) is therefore signed again before a proposal of the month (high number). An add-on needs its host at work with nothing pending (`powers.ts`, "Requires active ..."), so it is refused on both copies: `had` is false, `sign(lacking) !== had` is false, and `if (had && proposes(e) ...)` is skipped. A copy that does not reproduce the month as it stands is taken for proof that nothing stands on the order.
- Shown: treasury at work (#1). Sign a proposal for the community corporation (#2, any line will do), then a lockbox (#3, an add-on of treasury), then close treasury. The bank takes all three. Withdraw #2: `{ ok: true }`, and the state is `businesses.next = 3` with cases 1 and 3. Continue throws "1 invariant failure at month 13: [corporate.ownership] Invalid business mandate, review or effective date". A save made then is written, and refused on opening with the same words. The game autosaves after a withdrawal, so the newest autosave, which a failed month returns to, is the broken one (read in `state/game.ts`, not played).
- The same with two add-ons and the closing. My random test met it 7 times in 286 withdrawals on a treasury bank.
- Same cause, the other way: with one add-on proposed and then its host closed, the **closing cannot be withdrawn** ("Another order signed this month stands on it", naming the add-on). Nothing stands on it: without the closing the bank takes the add-on, and the never-signed game is exactly the one asked for. 9 false refusals in the same run. The player is told to withdraw a good order to undo a slip, and with two add-ons that advice leads into the broken state.
- Must hold after the repair: (a) an earlier proposal is never taken out while a later number of the same month stands, whatever the copies say; (b) where the copy that has every order does not reproduce the month as it stands, that is not read as "nothing stands on it": another order of signing is tried (proposals before closings, for one), or the withdrawal is refused; (c) a test with an add-on, its host closed or handed over, and an unrelated proposal, every order of signing, saved, loaded and played. The builder's tests take pairs at most from one desk's list, and no add-on beside the closing of its host.

**2. Withdrawing a proposal on the business's own page loses the page, the word that it was done, and the focus.** `apps/web/src/screens/businesses/BusinessPage.tsx` (`SignedOrders business={business.id}`, "No such business"), `components/SignedOrders.tsx`.
- Shown in the browser (game `proposing`, `#/play/businesses/line/2`, by keyboard): after "Withdraw the order" the page reads "No such business. The bank has no business at this address.", no "Withdrawn. ..." is told, the focus is on BODY, and the tab still says "Municipal dealer in the bank". The panel that would say it goes with the business. A handover to a partner seen on its new number does the same (read in the code, not played).
- Why blocking: "Every unit" 0.7 asks for focus return, this is the commonest slip (a launch), and the handoff tells B2b to put this panel where a signed launch is told. The two browser tests cover a restart on the page, and proposals only in the Changes dialog, where it works.

## Not blocking
3. **Rows for orders nobody signed.** `withdraw.ts` `serviceOrders` (`known`, `changed`). A service desk run by hand apart from staffing (or with an exact number of people), and then only a change of style or of who decides on staffing: a row "Set its terms. It cannot be withdrawn. Its terms were replaced as it was signed" appears. `trust.test.ts:250` (staffing policy, desk manual with 0 people, `{ style: 'chair' }`), also merchant and fund finance. No harm to the state; it says something untrue. It will be frequent once each business shows a mode of its own (answer 5).
4. **The list of unlisted edits in the handoff is short by two.** Confirmed: brokerage or card terms under a rule (`brokerage.test.ts:163`, `dealer.test.ts:239`), a first sum for search. Also: on a desk with a mode of its own, a change of the mode alone (`known` copies the mode of today; own cards by hand under delegated staffing, set to policy); and terms signed for a desk already handed over (`d.completed`), which the engine takes and which do nothing. The player is not told of any of them, while the Changes dialog says "An order signed for the month to come can be withdrawn here until you continue" (`Shell.tsx`, the dialog's description). Until the owner answers, that sentence should say that some cannot.
   The five kinds named as not restorable are true: each overwrites, and I found no sixth that answers "ok" wrongly.
5. A refusal by the last net (`holds`) may name no order. The words then say "Withdraw that one first" without saying which. Never met in 6,471 askings; the path is there (`withdraw.ts`, `...(first ? ...)`).
6. On a forecast's copy (`loadForecast`) the log is cut, so a price asked over an older one is listed as withdrawable. No screen or tool asks a forecast's copy; a line of comment or a refusal there would do.
7. Two edits of one service desk in a month go together, as the handoff says and the dialog tells. Two edits that end where the month began leave no row, rightly.

## What holds
| Asked | Result |
|---|---|
| Every order signed by 46 test files (all desks, companies, transfers, licenses filed again, renewals, restarts, money, handovers) | 1,849 asked, 1,695 withdrawn and exact, 117 refused, each with cause (of the other 37, two are finding 3; the rest were signed before my recorder began, or differ by the sign of a zero that any save drops) |
| My random orders: 23 openings of banks (each desk of `every-line.ts`, companies in groups, own cards, agent cards), months stirred, 3 to 7 orders a month, one in five patches two orders or an order with modes, style, rates, marketing or boxes in one | 27,012 tried, 8,227 signed; 4,622 withdrawals asked, 3,762 exact, 7 broken and 9 false refusals (finding 1), the rest refused with cause |
| Compared by | the engine's hash, and my own comparison field by field, with a game that replays the month's orders without the one; 2,233 of them after a save and load in between |
| Then played a month | 2,690 pairs, all the same |
| All orders of a month taken back one after another, following the engine's "first" | 1,459 months, none stuck, the same as never signed (17 differ because the bench had signed an order before my recorder began) |
| Withdrawn state saved and opened | 5,022 opened, 7 did not (finding 1) |
| After each of some 6,200 stretches played | nothing listed |

- Money and the board: a batch or one order of it, minutes, `next` (but for finding 1), the group's books opened by an order, both desks of a handover, relicensing, consent and vote after a renewal or a restart, and overhead's sharing: exact. Minutes are found by what they say, never by place, so taking one out moves no reference.
- Orders before and after a change of who decides, and in one patch with it: exact, the other settings kept. The same order twice: refused by the engine at signing, but for a service desk (7). A closed bank: nothing listed, refused.
- A refusal moved nothing in any case. No saved field, `SAVE_VERSION` or pin is in the difference; `withdraw.ts` runs only when asked.
- Screen: two clicks in one instant with Ctrl+Enter: one withdrawal, no month played, the dialog closed and the row gone. Withdrawals wait in the store's queue; one that reaches the engine after the month is refused as played. A refusal takes the focus to "Close".
- Speed, nine lines entered and 11 orders signed: `signedOrders` 0.01 ms (worst 3 ms, the first call); a withdrawal 6 to 9 ms (worst 13); `businesses` 83 ms beside it.

## The owner's question: is course A sound?
Yes. `state.changes` is made anew at the lock (`game/month/decide.ts:107`) and no step before it reads it, so months are the same; the pinned games sign no such order. It would touch: the five places that sign; the readers between months (`views.ts:129` for the shell, `selectors.ts` `monthChangeList` and `delegationDigest`, `businesses/selectors.ts:716`, `automatedChanges`), which must skip the row; and the open month's hash. Four things to settle first:
- a later change of who decides must be applied to the kept value as well (`serviceHanded` for a desk, the mode of boxes), or "as if never signed" fails; it also loses an exact number of people;
- boxes: a changed contract moves to the end of the list, so its place is kept too;
- the first value of the month is kept, not the last;
- a game saved in an open month by an earlier build has no row: it is refused as now.
Written for every service edit, the row would also end findings 3 and 4 and the reckoning of `standingBefore`.

## Not run
`pnpm verify`, the economy game, visual tests, typecheck and lint again (the builder's are cited), and the builder's deliberate errors. Two test files of my replay were cut off by my time limit; what they had asked by then is counted. My scripts and outputs: `/tmp/claude-0/s/549235183359/scratchpad/review-b2a/` (`review-hook.ts` is the comparison, `rv-*.test.ts` the runs, `out/` the lines, `out/hosts.txt` and `out/corrupt.txt` finding 1, `out/pw.log` finding 2).
