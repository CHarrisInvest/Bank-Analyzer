# Last recheck of piece 1, copy rv5: FAIL. One blocking finding: one sentence, older than the piece
Both of rv3's blocking findings are gone. Scripts and outputs: `s36/rv5/t` (`run.sh TREE SCRIPT OUT args`); browser `s36/rv5/pw.sh`, looks in `rv5/look`. The copy is as it was (tree 9254c6c0).

| Point | | How known |
|---|---|---|
| 1. Two rows of one name, "Number 0" | GONE | rv3's saves `x_after`, `x_zero`, `cardsThree`. `names.mts`, 26 cases: 11 lines ran whole (withdrawn, open, handed over, closed, again, a third life): trust, treasury, merchant, private banking, agency, title, asset-based, guaranteed, servicing, mortgage, sponsor. Of the others, most ended where no handover is offered (cards, RIA, broker-dealer) and three never began. Every month, four spans, Performance and Health: no name twice, no number moved. Reports and the CSV use the same names (read). Browser: Performance, Health |
| 2. The handover form's sentence | TRUE of what opens | Read and signed in the browser; `a1.mts`, and fx2's `hand.out` for each service of both desks but integrated payables. The service's page the month after says which. For one signed that same month, see the blocking finding |
| 3. Home, recap, "never set up", last month | PASS | Recap has Home's words (`recap.mts`; browser, one month with the answer stop on). It costs one view of the businesses, some tens of ms, once a run and only where the news names a line. Six lines in their last month: closing or handover signed, Home lists nothing; closing withdrawn, it lists it again (`last.mts`) |
| 4. Random games | One fault | 11 games of 74 months, about 13,700 pages of a business (`rnd2.mts`, `r1` to `r11`): every order and renewal offered is taken, every other refused; every "renew", "withdraw", "close", "restart" holds. Only the finding below |

## BLOCKING
**The page of a withdrawn proposal says "It may be made again at any time" when it may not.** `businesses.json`, `outcomes.withdrawn`, said by `outcomeTexts` in `restart-words.ts`, which asks nothing of the line.
- *Replacement desk withdrawn after a handover*: the old desk still winds down and holds the line. With no order to hand its clients on, the line stayed shut 44 months more for trust, 41 for merchant, 37 for treasury, 2 for guaranteed lending. In the browser the page says "at any time"; the launch page of the same month says "The bank is closing this business".
- *Service signed in the month of the handover*: the game withdraws it. The new sentence of the form sends the player to its page, which says the same; the launch was first taken 5 to 6 months later, once the new desk was at work.
- *Same fault, refused proposal*: "It may be proposed again now", while a service of the old desk is still open (random game 10).
- *Show*: `wdn.mts`, `same.mts`; save `rv5/saves/w_trust.denovo`, business 2.
- *Weight*: no money or state is wrong, and the catalog and launch page tell the truth. The words are unchanged from 2434a8d9, where the line could be held shut as well (read, not played there). rv3 graded the case of a service non-blocking and round 2 let it stay. I grade it blocking by the letter of the rule: untrue, in a state every withdrawn handover reaches, and the guidance read before signing ("The line may be proposed again") does not warn of it.
- *Smallest way out, for whoever decides*: say only "The proposal was withdrawn." where the line is held or barred.

## NON-BLOCKING
1. Closing form and catalog, "every service that works through it is closed too": one not set up is withdrawn, not closed. The player loses nothing: its page and Home say to withdraw it, and the refusal of a launch names both.
2. Health, closing trust beside its successor under review: the one row carries the closing one's loss and "Not at work yet", which is of the new one.
3. A run stopped by the serious alert after one month shows no recap unless the answer stop is on. As designed; Home has the news.

4. A trust service closed by itself while the department works never comes to its end: custody was still closing 30 months on, so it cannot be had again. The builder's stated default (p1-again, 4); its page and the closing form say so.

## Checks
- 440 tests in 7 files and 7 in the round's 2 new ones pass on the clean copy. A first run of the 7 had 2 failures: my deliberate errors were in the files while it ran.
- Three errors of my own (rank without withdrawn ones; recap without Home's words; last month listed with the closing signed): all caught.
- In `packages/sim/src` the round changed `performance.ts` alone, a read model. I ran no hashes of my own: fx2's stand.
## Not run
The whole suite, the repository's browser files, types, lint, light theme, 200% text, a CSV opened, Reports by eye, the supplied data, W13. Recap cost was timed on a loaded machine, on a game without county markets.
