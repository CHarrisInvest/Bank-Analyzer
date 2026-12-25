24-
25-## Not this stage's, and serious
26:**A bank that offers home construction loans stops the game, on Stage 30's commit, without a title company.** Supplied data, San Bernardino, `u1/vari.mts` on `base31` (7bb1b891):
27:- One ordinary order, `loanOffered: {construction_1to4: true}`: the monthly check stops the game in month 5 (commercial model) and month 7 (consumer model). "loans kept one by one are 14473630 cents of a construction_1to4 cohort that has 1206136 paying". The first is exactly twelve times the second.
28-- Cause, by reading: `formLoans` (`bank/material.ts`) records the loan at its whole size; `originateLoans` lends a twelfth on the day it closes. It happens when such a loan is large enough for a record of its own and its cohort holds little else.
29-- My two title games on supplied data that named no business model stopped the same way (months 19 and 43). A company with no files, or wound down, changes nothing. The same bank on Stage 30's code with no title company stops in the same month at the same cents. This stage changes no lending code.
30-- The player's build runs without those checks: I played one to month 8 and its save opened. What the wrong record does to provisions and limits I did not look at. `pnpm sim:run` as it is usually called does not offer these loans, so the chain does not meet it.
31-- It should be an item of its own for the coordinator. It does not count against Stage 31.
32-
33-## What I played, on what nobody had covered
34-| Looked at | Result |
35-|---|---|
36-| Three counties, two states, a mortgage desk, moving rates, drawn mistakes: three games of 60, 66 and 65 months (`long.mts`): own office twice, a partner's office once; policy, department head, by hand, Balanced; Nevada office and license; desk through three channels; advances, a dividend at its ceiling | 0 bad. 233 files closed in the first, 743 and 714 in the others. Saved and loaded after every order and month, files and cash rolled |
37-| **Supplied data**, consumer model: a California bank with a title company, a mortgage desk, offices in Nevada and Saipan, 32 months, styles Chair, Hands-on, Balanced (`supplied3.mts`) | 0 bad. Licensed and working in CA, NV and MP. 34 files opened, 30 closed; it lost $714,540, as a company far under its size should, and stopped when its bills went unpaid |
38-| **Forecast beside the same months played on the same economy** (`same.mts`): by hand, rule, department head; policies, closings alone, partner; with and without a mortgage desk | 108 months in 12 forecasts, **every recorded figure the same** |
39-| The same in county markets | Files differ by up to 3 a month, or 10 with small loans, because the bank's own lending does: a forecast holds the other banks still. No fault of this line |
40-| **Partner beside a mortgage desk** | 65 months in markets and 27 forecast months: 0 bad |
41-| **Group regulatory capital by hand** (`hand.mts`): common equity from the parent's ledger, what is owned and lent taken out, each company's cash and claims weighed, Tier 2 and the ratio | 299 months, title company at a profit, at a loss and with less than nothing of its own: 0 differ by more than a cent or two of rounding |
42-| **Change of owners** while it carries losses (`owner.mts`) | Limit $17,587.50 a year, 3.5% of the $502,500 it was worth the month before, by hand. Use of losses, year ends, runoff, saves and forecasts right for 24 months after |
43-| Beside an investment bank that signs and closes deals (`dealer2.mts`) | 16 months, 0 bad: its trial of the group's capital counts the title company |
44-| Who decides across a change of style | The company follows; terms, closers and price stay inside what was signed |
45-
46-The first and last months were met in these games: hiring with loans already under way (no file from them), first file, year ends, license ends, last month at work, and money home. t2 played a bank that fails, eight games, and I leaned on that.
47-
--
97-- Speed. The machine was shared, so I measured none.
98-- The money by a script of my own: I read v1's and t1's, checked their figures against the config, and rolled cash and files with t2's.
99:- What construction loans do wrong beyond the check that stops.
100-
101-**PASS**
