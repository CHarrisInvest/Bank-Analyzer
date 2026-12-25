# Stage 30 [a] design (written before any code or result)
**Lines.** `communityDesk` (bank), `cdc` (bank subsidiary), `cdcCompany` (holding company subsidiary): power `ordinary`, no license, no FHC. Partner (a share of each offer a lead brings), Build, Lift-out (team, no clients: 9.28.34), Buy a proposal only.
**Kept.** `entityBooks.communities: Desk[]`, one per mandate (id, paid, expires, seats, hire, policy, pending, exit, completed, history). Each month's `Close` carries its whole register `book: Holding[]`
(id, kind `loan`|`deposit`, opened, months, draws, amount, funded, balance, rate, owed, late) and all that made it: evidence at lock, order, deals, refusals, luck, flows, costs, what settled. A close is a pure function of the one before and of its record (`community-book.ts`), so a load works it again.
`bank.community` is published from the desks (loans, late, allowance, deposits, unfunded, risk-weight items, positions) for the readers of the bank's books; a check ties it to the desks and the ledger.
**Seams for [b].** `holdingsOf` (one register by kind), `welfareCount` (what counts to 15%), `developmentHeld` (what meets the act's level), `Holding.draws/funded` (installments), `communityItems` (risk weights), `communityAccounts`. [b] adds kinds `lihtc`, `nmtc` at the bank only.
**Accounts**, right before 1350: 1132 deposits at CDFI banks (RC 1.b), 1476 loans to CDFI funds (RC 4.b, RC-C 9.a), 4142 and 4216 their interest (RI 1.a.(6), 1.c). Allowance and provision use the shared 1490 and 6110 with their own part tied (as equipment does), so Tier 2, deferred tax and RC 4.c need no second reader.
**Month.** Lock: order, hire, evidence, deals signed on last close. Clearing: luck (credit 24), nothing booked. 9: interest, principal, returns, charge-offs, provision. 10: costs. 11a: subsidiaries' desks, then entity orders, then the bank's desk: draws due first, then the month's new holdings, all or none. Then next month's offers (credit 23).
**Limit.** cap = floor(15% × total capital at last close). Count = bank desks' balances + unfunded + for each CDC of the bank the larger of the bank's money in it (net assets + advance) and its own balances + unfunded: no dollar twice, no commitment left out. An order (take, capital or advance to a `cdc`) is refused at signature and again at 11a if the count would rise and end over the cap. Nothing is sold and draws are paid whatever the cap does. A holding company's CDC: shown, never refused.

| Reader | What it does |
|---|---|
| Bank and consolidated statements, HC, average loans | accounts above; `loanLeaves` gains 1476, so loans, loans to deposits, plan and operations read them; per product schedules do not (no product) |
| Margin, earning assets | loans through `loans`; 1132 added |
| Risk weights, CBLR | loans 100%, 90 days late 150%, deposits 20%, claim on a failed bank 100%, undrawn × 20% (drawn within a year), at bank, looked through at a `cdc`, and at the group; undrawn in CBLR's off-balance test |
| Liquidity | undrawn in the stress draw and stable funding; loans at the loans' factor; deposits are no liquid asset; funding room reads cash only |
| Rate gap, EVE | loans fixed, level principal, `loans.specialty`; deposits `dueFrom` to their date; late ones have no rate |
| Tax | shared allowance is the timing difference, bank and child; no credit, no other change |
| Past due | assessments, exams and the credit view add 90 days late |
| Attribution | own row: income, provision, cost, RWA; bank row pays FTP on its life; a child none |
| County demand, product cohorts, deposit book, insured claims | read nothing: a named fund, never a borrower of a county (M9) |

**Silent figures, W8 judgment, fixed here (cents in `businesses/community.json`).**
- Offers: up to 4 a month, 2 on average (a regional CDFI market is thin), 35% deposits. Loans $250k, $500k, $1M, $2.5M (CDFI funds borrow in such lots), 60, 84 or 120 months, all at once or in four quarterly draws. Deposits $100k, $250k, $500k, $1M for 12, 24, 36 months. An offer stands one month.
- Rates: loan = Treasury of its term + 0.25 to 1.25 points (banks ask business borrowers about 3); deposit = Treasury − 0.25 to 0.75, never under nothing. That is the concession.
- Credit: a fund fails 1% a year, loses 40% ± a quarter of that; 3 months late, then charged down to the expected value; the rest comes 12 months later, more a recovery, less a further charge-off. A CDFI bank fails 0.4% a year; $250k insured is paid at once; a quarter of the rest is lost, the rest paid 6 months later without interest.
- Odds move with the output gap: 1 − 30 × gap, held to 0.75–4; the allowance uses the month's odds for 24 months, then the plain ones.
- Team: officer $110,000, analyst $70,000; own desk both, partner one analyst; two new holdings a month and 40 in hand for a team; platform $1,500 a month, partner $500; review $1,000 a month; $50 a holding a month, or 0.25% a year when a partner or, after an exit, an outsider services them.
- Department head: up to half the cap (or half a holding company CDC's equity), a tenth for one holding, none when the odds stand at 1.5 or more. A policy signs nothing until bounds are set.

**Defaults, with the other course.** Allowance before loss for deposits: none, loss when it fails (an allowance of a few dollars). Carrying amount for the count is before the allowance (after it, which is less strict). A partial draw is never paid: a draw waits whole until its holder has the cash, nothing new meanwhile (a default on the commitment). At an exit the team leaves at once and an outsider services the loans (the team stays ten years). No early withdrawal of a deposit. House lending limit binds each holding of the bank and its CDC (legal limit alone). Late tax of a CDC waits as an insurer's does (its cash is lent).
**Not here:** credits, funds, tax, CRA and brand effects, sale value, study and bands: [b].
