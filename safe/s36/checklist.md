# The two pieces before Stage 36's acceptance: checklist, frozen 27 December 2026 before any code
The owner: "Can you fix/implement those items before stage 36 now? Then after I'll start stage 36 in a new session." Built in the session that closed Stage 35. Recorded as the first part of Stage 36; the acceptance (units A to F) is not begun here. Sources: STATUS open items by number, OWNER_DECISIONS 9.35.10 and 9.35.78, `s36-before-acceptance.md`.

## Piece 1 A, renewing (items 123 first half, 139, 122)
1. `agentCards`, `ownCards`, the trust department, and every line that rests on a wealth agreement (private banking, RIA, networking, broker-dealer, advisory services with one) have an order that makes the agreement longer: same company, same terms, a later month, 120 months from now at the most, in any month the business is at work and has closed its first month, stopped as well where the other families allow it; never while it winds down, is seized, or its company has failed or left. By the rules the six families have already (`RENEWALS`, `renewalOf`).
2. A renewal is the player's own act in every mode; it is signed, told in the change list, withdrawn within the month, locked with the month, and kept by a save and a reload; the agreement then lasts to the new month everywhere anything reads its end (stops, forecast, dates ahead, partnerships, the page, launch-ahead, a conversion's terms). A business stopped for an agreement that ran out can be renewed and started again as the six families' can.
3. Services that stand on the agreement of another line (custody and others on trust) go on with it. The annual fee, the clearing company, the partner's share and a co-brand stay as signed.
4. A forecast knows the renewal that is signed. No renewal is ever assumed.
5. Item 139: while an approval can still be renewed (its last month), Home names it among what waits for the player, leads to it, and the optional stop of auto-advance comes then; once, not again when it lapses unless it is left.
6. Item 122: an add-on's renewal (of its approval, and of an agreement) and an order that ends the business it is part of, signed in the same month, refuse each other whichever is first, up and down the chain, with the reason in plain words.

## Piece 1 B, starting again (items 123 second half, 147)
7. Every line may be proposed again once nothing is left of the business closed in it: the one definition is `discharged`, told for each family by its own books (no customers, balances, receivables, payables, staff or vendor notice, reserves or claims left; every service of it over too). `closesForGood` and "for good" go where they are no longer true; a line approved and never set up comes back as well (`UNPAID` of line-history.test).
8. The groups of one (`mortgage`, `cards`) free the group once the closed one is discharged. The two cases that stay barred while one is at work or proposed are unchanged.
9. The second business is a new one: new number, new application, reviews, cost, setup, capital, staff; nothing of the first (customers, brand of the desk, license, discount) comes to it; the first one's record, results and history stay as they were, and both live side by side in books, saves, lists, performance, reports and shares to the last cent. An owned company that is over and holds money sends it home as today.
10. Reapply waits, group limits, powers and every other bar are asked as at any launch.
11. The words: launch form, closing form, catalog, add-on trees, products, partnerships and guidance say what is now true and nothing more. The proposed length of an agreement (9.35.25: 120 months for lines of one life) follows the rule of the others where the line can be renewed or had again.
12. Item 147: at low confidence of the board the handover order says that no sum is let go, by the one word there is (`DOUBT`); money home on Structure shows no engine word. The handover asks the engine as it does today; no refusal changes.

## Both halves
13. The standard game and every recorded example stay as they are: a game that signs none of the new orders and starts no line twice comes out bit for bit the same (state hash; the pins may change only if the save's version alone is part of them, with proof). A new saved field is optional, absent until used; a change of saved state raises SAVE_VERSION by one (CLAUDE §8.6) and that is said.
14. Invariants every month, saves and reloads in the middle, withdrawals, forecast against game, a 20-year game of each family with renewals, and one that closes, starts again, closes and starts again.
15. A test for each row, that fails without the change; existing tests changed only where they hold the old rule, each named with the reason.

## Piece 2, accessibility (items 141, 142, 140 in part, 145, 149)
16. 141: at 200% text a table grows with its rows as at 100%: the same number of rows seen before it scrolls (`height.ts`), on every screen with a table; no page wider than the window; the six headings of Corporate's table of peers read whole at 1280 and 1440 at 100%, and at 200% are whole or wrapped, never cut.
17. 142: after "Set control modes" is applied by keyboard the focus is on a sensible place in the same page (the control, or the line that says it is done), on every decision screen.
18. 140: no heading level skipped on any screen; the labels of column charts do not overlap at 200% text; the adviser's alert carries its page's name.
19. 145, 149: tests that hold the units of Corporate's record tables, the color of "Of its limit", the desk's page beside its limit with smaller lines, and the three choices of `group-money.ts` and `group-words.ts`.
20. A browser test for 16, 17 and 18; every screen with a table looked at in both themes at 1280 and at 200%. The committed images that change are listed.

## Reviews and gates
One fresh review for piece 1 (both halves joined) and one for piece 2, two correction rounds each at most; what serious is left goes to the owner. One whole chain on the final version, W13 against 2434a8d9 (20% rule), records (rows from 9.36.1), one commit on phase-9, six official checks, then stop.
