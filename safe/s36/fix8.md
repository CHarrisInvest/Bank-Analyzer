# Correction round 2 of piece 3 A: the last one
Your copy: SP/side/fx8 (HEAD 2434a8d9; index = all pieces joined; `git diff` is your change). Port 5217. Read SP/s36/common.md, checklist-3.md rows 21 to 25, 30, 31, rv9-report.md whole, rv6-report.md, fx4-handoff.md; scripts in SP/s36/rv9 and rv6 (copy, never edit); docs/spec/26_automation_and_delegation.md §1; OWNER_DECISIONS 9.34.72 and 9.34.73.
1. BLOCKING, and the non-blocking of own cards with it: one rule, term by term. By hand, each term is either what the player signed (since staffing came by hand, or in that month) or what was in force at the last close; the player's own figure of every term not signed is kept beside it until they sign that term, a rule decides again, or the desk closes. So an order that names one term changes that term and no other. Settle it in the code in one place (`ownAfter`, `termsByHand`), not desk by desk.
2. The title company's and the insurer's price and closers: the same mend, since play reaches it and the owner asked that older faults be mended where they can. If it needs more than the same field and the same function, stop at the rest and report it.
3. An altered save with the wrong kind of `own` is refused as it loads.
4. The six errors no test caught: a test each where a player or a save could be harmed. The other non-blocking findings: a line or two at the root, else why not.
5. The change list names what is kept, and what the player signed, truly, in every order of doing it.
Held by: rounds of head, rule and hand over every service desk and those two companies, an order of each single term in each of the months, withdrawn or not, saved and loaded each month; and rv9's random months.
**This round is the last**: what is left serious after it goes to the owner. In every round the next fault came from the mend itself. Change as little as possible. Games that never switch who decides staffing stay bit for bit the same (hashes of the 38 games and 22 lines).
Another builder changes `labels.ts` and `Overview.tsx`: keep out of those.
Hand in SP/s36/fx8-handoff.md, at most 30 lines.
