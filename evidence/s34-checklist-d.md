# Phase 9 Stage 34 — Industry and group reconciliation — checklist, FROZEN 25 December 2026, 19:35 UTC

Lands on Stage 33's commit; coordinator fills in SHA, inventory, versions, pins. Numbers in [brackets] are rows of `inventory.md`. No game was run. Read beforehand, and to be said in the record: the shipped income columns (`s34/seeds.mjs`), and Stage 33's standard game with storms ($53,287.59 in the quarter to month 36, $8,093,531.53 in ten years; `evidence/s33-game-1.md`).

## Decided already by the owner (25 December)
Four repairs, first and by themselves, one review, one reset of the standard game's results, each change shown apart before and after: (1) loans one payment behind are reserved like paying ones; (2) a borrower who catches up pays all the interest missed; (3) home construction loans kept one by one are recorded at what is lent; (4) what a company the bank itself owns owes, and its allowance, go back into the bank's risk-weighted assets on five lines, and the load check is plain again.

## For the owner
- **Q1. May the four repairs be finished, checked and saved to `phase-9` as a step of their own, before the rest of Stage 34?** *Recommend yes.* The rules allow one save a stage. The rest of the stage is about how 4,249 other banks earn money. If both land together, nobody can later tell which of them moved a figure. Stage 27 had a small extra step of this kind. It costs one more full check, two to three hours.
- **Q2. The rest of Stage 34 will move the standard game's results a second time. May they be reset once more, with a before and after table?** *Recommend yes.* Your approval covers the four repairs. Today every other bank's fee income is a fixed share of its size, so a bank that keeps its profits earns ever more fees without one new customer. That is why five banks ended with 83% of their group's fees. Mending it changes the other banks in every game. Switched off, the game will match to the cent. *Other course:* change the other banks only where the player has a competing business: the standard game stays, and so does the fault.
- **Q3. May the other banks have working businesses only where their own reports show the business?** *Recommend yes.* Their reports show five kinds: account charges, trust, brokerage and insurance together, mortgage banking, and trading. Cards, merchant services, title, processing, swaps, sponsor banking and community funds are mixed in one line, "other", or not shown. Those banks would keep today's total for them, with the reason written down. We ask because the plan says "every line". *Other course:* guess who does what, which you ruled out in December (9.P1e).
- **Q4. May this stage play more long games on the real data than the usual six?** *Recommend yes: six for the repairs, six for the rest, and one 20-year comparison of four economies, before and after.* Four changes shown apart need five games by themselves.
- **Q5. Should repair 4 also correct the leverage ratio?** The same debts are missing from the assets that ratio divides by, and it is the ratio a new bank must keep at 8%. *Recommend yes, in the same step.* It can only lower the ratio, and only for a bank that owns a company with debts. *Other course:* only the ratios you named, with this one written down.

No new hard limit is proposed.

## Ambiguous or missing, with the course recommended (defaults to log)
- M1. "Like paying ones": the whole lifetime loss, in the same pass. The other late stages keep their own odds.
- M2. "All the interest missed": what the loan would have earned in each month it stood behind, at that month's rate, half a month at each end as accrual has it. It is income when paid. Charged off, forgiven, put on modified terms or taken by foreclosure: never paid, as today.
- M3. In every game means the player's bank and titles to its loans. The other banks' own books earn their filed rate on the whole balance, late loans in it (`industry/month.ts` 446, 573–574), and their allowance follows filings (`bookProvision`): neither changes, so both backtests must not move by a byte. The desks with books of their own (cards, leases, funds, asset-based, warehouse, correspondent, community): each checked in a table; one that already collects all is left alone.
- M4. A construction loan's record keeps the bank's share of the whole commitment beside what is drawn. Limits, the threshold for keeping it apart, and selling a part read the commitment; losses, reserve and late balances read what is drawn.
- M5. Each such loan draws a twelfth of **its own** commitment in each month it pays. A cohort's drawn share blends loans of three months (`blendUse`), so scaling a loan with its cohort would leave the older one lent half as much again (I). See design.
- M6. The group's own ratio is right today. Only the bank's moves; the group's must stay to the cent.
- M7. Common costs: one rule. Each company of the group at work weighs the bank's pools by its people and work, and its line's row at the bank carries the share, as catalog 27's does (9.17.9). A company's own books, cash, tax and capital do not move. The studies already print these figures. *Other:* leave all but one uncharged.
- M8. Half a point on what cannot be repaid early [35]: take off 0.15, keep 0.35.
- M9. Money left in a wound-down company goes home on every line [36]; a broker-dealer's only once discharged. The bar while the bank is undercapitalized stays [37], and so does a seized insurer's deficit in the group until hand-over [38].
- M10. Families of the other banks and what moves them: account charges by domestic deposits; trust by client assets where filed (412 banks); brokerage and insurance by households' wealth and premiums in the bank's counties; mortgage banking by home lending there and in the nation; trading by trading assets. At the opening each gives the filed figure exactly.
- M11. The 463 trust filings without balances stay on their filed yield (item 3). "Other" stays a share of assets, shown apart; fitting it is Phase 12's (P75.10.5).
- M12. Costs of a family: a paid-out share moves with its income at once, people by the quarter, the rest with assets. At the opening they add up to the filed costs.
- M13. Entry and exit once a year, from what the bank knew the December before; at most one start a bank a year; none while under an order, short of capital, or in a replay. Losses for two years running lead to a wind-down over a year. No bank sells a business (Phase 10).
- M14. A forecast has no other banks, so none of this enters it.

**Silent figures** (W8 judgment, reason in the config, frozen before any result): payout by family, people per dollar of income, step sizes, odds of a start by size and pool, ramp, exit test, how fast a volume may move.

## Sources, units, tolerances
24 §7 9.P1 contract, row 34, "Evidence required"; 06 §§3–4; 07 §§5, 8–10; 09 §6; 10 §§3–5; 12 §§3–7; 14 §§2–5; 20 §5; 22 §§3–4; 26 §§1–2; 9.P1a, e, f; 9.4.2, 9.17.9, 9.27.18–22, 9.28.28, 9.28.39–40, 9.30.50; P75.10.5; W6–W9, W11–W13; STATUS items as in `inventory.md`.
Player's books whole cents, exact, no plug. Other banks |difference| < $1; family fees plus the rest = the month's fee line to $1 a bank. Shares ±1e-9. Capital to the cent. Replay bit-identical. W13: 20% slower fails; allowance 1.5× of 1,500 / 3,000 / 150 / 300 ms; save ≤ 40,000,000 bytes.

## A. The four repairs [1–4; part 1, early review]
| ID | Requirement | Evidence |
|---|---|---|
| A1 | Loans one payment behind reserved like paying ones | Rebuilt by hand for a home, a business and a card cohort; all late, none late; sold and led parts; the shortfall of a storm month closed; roll-forward ties |
| A2 | Interest missed = paid at the cure + still owed + never owed again | Own ledger beside the engine, monthly, 24 months; loans one to five months behind; a rate that moves meanwhile; a quarter's roll; storm |
| A3 | A named loan and its holders: the same, once; `led`, `titled`, SBA, bought | Each kind through a cure from 30, 60 and 90 days; holder's receipt = its share; a save made while interest is owed |
| A4 | Desks with books of their own | Table of all, each with its test or its line of code |
| A5 | Construction loan from closing to last draw | Three loans made in three months of one quarter: each ends at its own commitment; drawn sum = cohort every month; missed draw while late; default half drawn; participation; limit at a cent over; bank of only such loans; saved and loaded monthly; 24 months, checks on |
| A6 | What the wrong record had done | One bank before and after, checks off before: losses, reserve, limits, cash |
| A7 | Bank's ratios with owned companies, five lines | By hand from both ledgers: debts, allowance, advance (once), tax claim, worth under nothing; the two cases of 9.30.50 (103.65%, 160.3%); a financial subsidiary as deducted |
| A8 | Group's capital unchanged; every reader of the bank's ratio followed | To the cent on each line; buffer, limits on affiliates, 15%, growth room, dividends |
| A9 | Load check plain | `leastOther` gone; good saves of five lines load over 60 months; altered row refused |
| A10 | Each change apart | Table: base, +1, +2, +3 and +4, for the standard game, the pinned games and the fixed checks. 3 and 4 must leave the standard game's money the same to the cent |

## B. The other banks' businesses [5–20; part 2]
| ID | Requirement | Evidence |
|---|---|---|
| B1 | Every filed fee dollar and its costs placed once at the opening | Sum by bank and family = filed, 4,249 banks; `industry` start check passes unchanged |
| B2 | Income replaced, not added; the wealth desk's own replacement joined | 9.4.2's $60 − $20 + $50 = $90; a bank by hand 12 months; player with a trust desk takes from the same stock once |
| B3 | Monthly competition: what one wins others lose, outside providers in it | County pools tie; player with and without a desk |
| B4 | Quarterly capacity and people; payouts at once | One boom and one bust by hand; costs follow with a lag |
| B5 | Yearly entry and exit by kind of bank | Frozen odds checked by drawing; none for a barred bank; an exit to its last cost |
| B6 | A failed bank's lines go to its buyer once, or end | Buyer, payoff, two failures in one month |
| B7 | Policy or reason for each of catalog's 42 lines | Table by test: no line missing or in two families |
| B8 | Off = base; replays and the severe recession untouched | Hashes at 24 and 120 months off; both backtests and `stress` byte for byte |
| B9 | The five-bank figures | FAILURES-4 to year 20 before and after: group, five banks, by family volume, price, cost, payout and residual; 82.94% and 83.032% shown and explained; high returns counted, not tuned |
| B10 | Loan market beside filings | By kind: volume, price over face, gain, against `incMortgageBanking` |

## C. The group [21–44; part 2]
| ID | Requirement | Evidence |
|---|---|---|
| C1 | What is signed is what settles, all lines | Lesson 23's table: every state × every order, singly and in batches on one purse; limit and a cent over |
| C2 | Trust mandate; the six desks' one rule; the treasury keeps back promised money | Each played; default Balanced style for the last |
| C3 | Tax with no cash; a suspended office cured; a restart; Pacific places | Each kind of company; never below nothing |
| C4 | Totals: examiners, insurance, Home, Workouts, Concentrations | Against the ledger with leases, securitized loans, four desks and a bank loan |
| C5 | One rule for common costs; early repayment | Rows of a pool sum to the pool, both methods; studies printed again, bands unmoved, misses kept |
| C6 | Exits on every line | From first month, before a first hire, suspended, seized; money home to the last cent |
| C7 | Rate gap and value of an owned company | Bank with and without the company, by hand |

## D. Together, and the common contract
| ID | Requirement | Evidence |
|---|---|---|
| D1 | Combined shocks and exits | Storm, supplier, recession, run, fraud, seized insurer and an order on one group; every ledger difference traced |
| D2 | Long run | 20 years, supplied data, group at work: month, forecast, load, size; no figure under nothing |
| D3 | Versioned config, strict Zod, selectors, alerts, `pnpm sim:run --industry-lines-example`, tests; no screens |
| D4 | Who decides: 24 and 25 in Manual, Policy and Delegated; no new control |
| D5 | Saves: altered, stale, corrupt refused; identical continuation; no good save refused; versions raised, no migration |
| D6 | Streams: new entities named, none taken; order of banks fixed; no Math.random, Date.now, `**`; no bank named in config |

## E. Gates
| ID | Requirement |
|---|---|
| E1 | **Expected to change in part 1:** the standard game's two pins; the pins of `save.test.ts` and `economy-game.test.ts` (their banks lend); tests that hold a rule now overturned, each named and edited only on the owner's words: `credit.test.ts` 601–616 (odds of nothing), the cures of 1, 2, 3 months in the led and title tests, `owned-company-bills.test.ts`, examples with owned companies or late loans |
| E2 | **In part 2:** the two pins once more (Q2); `community-totals.test.ts` (it says so itself); studies of five lines |
| E3 | No other test, band, budget or timeout moves. A fixed check that fails: stop, show the owner; nothing is tuned |
| E4 | Handed on: 35, 36, Phase 10 and Phase 12 as in `inventory.md` E |
| E5 | Coordinator, each part: W13 against the commit it lands on, one chain, discovery, ten-year report, one commit, push run, exactly-once. W8: Q4 |


## The owner's answers, 25 December 2026 (they stand over the rest)
"Yes to all as recommended": Q1 the four repairs are a step and a commit of their own, before the rest; Q2 the standard game may be set again a second time for the other banks' fee income, before and after shown, and with the switch off it matches to the cent; Q3 the other banks have a working business only where their reports show one (account charges, trust, brokerage and insurance, mortgage banking, trading); Q4 six long games for the repairs, six for the rest, one 20-year comparison of four economies before and after; Q5 the leverage ratio is mended with the others. A fixed check that fails stops the work and goes to the owner; no figure is adjusted to pass. The switch in config is for proof and is no choice of the player's. M1 to M14 are defaults to log.
- **Added, the owner, 25 December, 20:37 UTC ("Handle as recommended"):** part 2 also mends the desks with books of their own that still lose missed interest on catching up: warehouse parcels; securitized pools; asset-based, fund and bank-to-bank lending after nonaccrual (row A4; `s34-p1-handoff.md`, open point 1). With unit U4.
- **Added from Stage 32's correction (f2, section 4):** staffing taken back by hand drops the setting in force on other lines; proved for the title company (1 closer becomes 3). With unit U4. An order that names a policy, signed in the month staffing is taken back by hand, wins over the hand (p2-recheck, 3).
- **Added from the early review of part 1:** home loans serviced for others earn no servicing fee for the months missed when a borrower catches up (servicing-economics.ts, `collect`): with the three desks, unit U4.
- **Added, the owner, 25 December, about 21:00 UTC ("Yes, fix both in the second part of Stage 34"):** the tangible equity ratio is measured against assets with the debts of the companies the bank itself owns in them (10 §4); the allowance on those companies' loans joins the bank's Tier 2 up to the limit of 10 §2, and the group's by the same rule. Each shown apart, by hand on the five lines. With unit U6.
- **Added, the owner, 25 December, about 23:25 UTC ("Yes to both as recommended"):** a draw or an installment the bank has promised to a community development investment counts on the same credit lines that lending counts on, in the month it falls due (U6's handoff, section 4). With unit U6.
