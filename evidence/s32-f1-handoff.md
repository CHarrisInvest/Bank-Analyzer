# Stage 32 handoff, correction round 1 — data processing for other banks (catalog 40)

Side copy `/tmp/claude-0/s/672673455311/scratchpad/side/s32`, base cff85516. Nothing committed. Orders: `fix1.md`. Design brought up to date: `design.md`. Probes, copies and logs: `s32/f1/`.
No inherited test, pin, version, `CLAUDE.md` or `.claude/` changed. The stage's own tests changed where the rule they held was the fault (listed at the end).

## Blocking findings
**B1. The charge.** (`businesses/data-services.ts`: `sharedCosts`, `shareOf`, `coverOf`, `lockDataServices`, `settleDataServices`)
- It is now only a **recovery of two named costs of the bank**: what it paid its operations and technology people the month before (account 8110, pay with loading), and the fees of its core and digital platforms (8310). No more people than agreed or than those functions have, and no more in all than each cost.
- Time is billed at the market's $9,000, or at what a person costs the bank if that is more, never over the signed price. Reason: a small bank's people cost it $6,600 each, and billing under the market would favour the affiliate (06 §4.4, "Require market terms"; checklist A3). So a small bank bills fewer hours, never more than its payroll. Billing at cost is the other course (9.32.15).
- The cost stays on the bank's own payroll line, because the checklist (B4) asks that the bank's operating lines be the same with and without the business. In the management accounts it does move: the row is weighed by the people really lent.
- An unpaid charge may stand only inside 10% of the bank's capital (20% with other affiliates) and covered at 130% by that month's bills to outside clients. The rest is taken back off both books in the same month. While the processor owes anybody, or after a charge taken back until it has cash for the next, the bank lends nobody and bills nothing. So a claim never exceeds one month's charge.
- A standing claim also counts first when any affiliate asks for an advance, at the trial, in the group's elimination and on load.
- The reviewer's case (`share2.mts`, 200 people at $18,000 signed, bank of 1.9 such people):

| | Before | After |
|---|---|---|
| Charge a month | $3,610,000 | $22,540 to $24,009 |
| Owed after seven months | $18,510,000 (twice the 20% limit, no cover) | 0 |
| Bank's total capital, seven months | $28.77M to $44.79M | $25.34M to $24.96M |

  A processor run dry with no client: the $25,679 charge is taken back whole and the bank bills nothing after. With a client: $28,840 stands, covered by $182,400 of bills, and nothing is added in later months.

**B2. Termination fee.** (`data-services-book.ts`, `work`) Months are counted to the end of the term the client was in when it gave notice. `probe1.mts`, term of 36: notice with 7 and 6 months left, two and one month's fee as before; with 5 left, none; with 4, 3, 2 and 1 left $295,036 before, $0 now. A term it did renew counts as signed.

**B3. Lift-out.** (`config/src/data-services.ts`, `servicesTerms`; `solicit`) Config `lift`: one client a person hired, $100,000 of signing pay and guarantees for each, twelve at most, reasons in `source`, written before any run. The launch is refused otherwise: 130 clients at one cent, before 130 requests and 2.1M accounts, now refused; twelve at their price bring 296,480 accounts. Clients are numbered in the order they ask (`book.asked`), and no number is given twice.

**B4. Compliance.** A program under 0.75 is told once, with its name, its standing and what it may cost (examiners' rating, the odds of a civil money penalty from the config, a hold), shown under `controls` in the view and in the guidance. It stops nothing. 9.32.23 changed. The consequences named are the game's own; no new mechanic.

**B5. Tests.** Nothing is drawn on a given economy (beside the same months in the game, which do draw). The pre-action check: a loss on the bank's open books to the cent where leverage meets 8%: the paper and the step stand at that cent and both fall at the next.

## Non-blocking (numbers of the review)
| | What was done |
|---|---|
| 1 | Conversion cash is checked at the month's prices ($185,000 at 1.34: $247,900.02, to the cent), and the view shows it so |
| 2 | No outage before the first step stands, or after the contracts end |
| 3 | The $10,000 minimum follows the price level |
| 4 | A lift-out without the agreement is refused, as before the stage |
| 5 | 9.32.27, with 9.17.9 and 9.28.39 opened; a test of the row |
| 6 | A reason for every figure in `source`. No value changed. Written after the first study, and the text says so |
| 7 | Below, for the record |
| 8, 9 | The study's two shared people and team of two are config; the guidance takes its figures from config and names all four things that stop new clients |
| 10, 11 | For the owner, and limits |
| 12 | Any field the engine does not write is refused, on a desk, a close, its inputs or draws |
| 13 | The swallowed error is gone; all four spans are read |
| 14 | Each miss names its price, pace and downturn |
| 15 | All six lines now tested |
| 16 | Suite run again (below) |

## The same kinds of fault found and mended
- A client on the monthly minimum was billed part of it for accounts nobody worked: 2,000 accounts, none served, $4,000. The bill now falls with the part that waited.
- Cash promised to conversions under way was counted again for the next contract. It is set aside now.
- A hired team told to close before its first month paid $2,000,000 for a platform it never opened and $360,000 to be let out of it. Neither now.
- A client under notice in a downturn was still asked for a fee when the processor itself was closing (9.32.29).
- A processor that could not pay the bank could be stuck: suspended, owing nothing, and barred from capital. It may be given capital now, and a restart waits for the cash.

## Study, run again
54 cases, bands kept, worksheet agrees. 54 inside the accounts band; the same 21 never recover. Figures move only because the charge is smaller ($23,536 a month in the example, was $28,000):
| Usual price and pace | Own costs | By revenue | By RWA |
|---|---|---|---|
| Break-even, accounts (was) | 126,264 (128,245) | 133,615 (138,372) | 132,299 (136,805) |
| Recovered in month (was) | 74 (75) | 76 (78) | 76 (77) |
| Deepest hole | $10.07M | $10.66M | $10.55M |

For the record: the hand estimate behind the months band named $2.5M of opening costs and early losses. It was wrong, by about four times. The band was not moved.

## Decisions changed or new
- 9.32.13, 14: default kept, put to the owner below. 14 now holds the claim itself to Regulation W.
- 9.32.15. The charge recovers the bank's own cost of the people and platforms it shares and no more, at the market's price; they stay on its payroll and its own work costs the same — hire more people, or bill at cost even when under the market. 9.3.2–4, 06 §4.4.
- 9.32.23. A weak compliance program warns — stop intake, as Stage 28 does. Checklist: control minimums are soft.
- 9.32.27. In the management accounts the bank's row of the line bears common costs by the people lent, and overhead by the charge or the claim. The subsidiary's own people and accounts weigh nothing: 9.28.39's course for the investment bank, not 9.17.9's for catalog 27 — weigh them too, or charge the row nothing. In the example $40,100 a month by revenue and $37,100 by RWA, against a charge of $23,500.
- 9.32.28. A charge neither paid nor covered is taken back and not owed later — keep it as a debt off the books.
- 9.32.29. A client under notice owes no fee once the business is closing — ask it all the same.
- 9.32.30. A lift-out's promise is refused at the launch when the team or its price cannot answer for it — take it and bring fewer.

## Two questions for the owner
1. **Who is paid first (9.32.13).** When the processor is short, its outside suppliers are paid before the bank that owns no part of it but lends it people. *Recommendation:* keep it: suppliers can stop the service to clients, and since this round the bank can lose at most one month's charge, held to Regulation W.
2. **No loan while it holds client deposits (9.32.14).** A processor that owes nobody is still refused a loan from the bank as long as it holds a client's deposit, because an older rule counts any accrued debt as arrears. *Recommendation:* keep the refusal, as the parent can send capital instead, and correct the message, which says "Outstanding operating arrears", when that shared rule is next opened.

## Shared files edited in this round (all lines this stage had already added, unless ~)
`books.ts` (claims first in the register ~), `entity-validation.ts` (the same ~), `settle.ts` (claims beside the register in `apply`, and in `safe` ~; capital while suspended), `lifecycle.ts` (restart bar), `profit.ts` (people lent; the charge less what was taken back), `selectors.ts` (funding). All read nothing where there is no processor. Saved state gained `book.asked`, `book.short`, `input.lent`, `struck`.

## Left, and why
- A forecast's first four months: the study counts a small average outage cost ($500 a month) before the platform stands; the engine does not. Kept, since both the study and the worksheet are the frozen ones.
- The bank's own work is no slower while its people are lent (B4 asks for that). With both functions lent out whole this is generous to the bank.
- The restart asks that the parent could pay the $2,000,000 opening again: an inherited rule of the board. It bites here.
- In a save, draws that changed nothing, the hiring freeze and `stress` cannot be proved. The split of the charge between people and platform is bounded by the signed prices and the bank's payroll and data processing lines, not proved.
- The message in question 2.

## Own tests changed, and why
Unpaid charge (it no longer piles up); compliance (a warning); numbers of clients; the hand invoice (charge from the bank's payroll, worked by hand); the wording of the misses; `close` and `book` cases of the altered-save test split to stay under 20 seconds.

## Checks (Node 24; the machine stood at a load of 10 to 14 on 4 cores)
| Check | Result |
|---|---|
| Own tests on the final tree, the usual 20 s limit | exit 0 and exit 0: 6 files, 96 + 25 = 121 tests |
| Neighbours (authority, entity books, profit, catalog, dealer, capital markets books and exit, agency) | 123 pass; dealer and agency first failed on their 10 s setup limit under load, and pass with a longer one (`near2.log`) |
| Full Vitest in 8 parts, run before your message | 3,876 tests on the final source (production code unchanged since, `tree.txt`): 7 parts exit 0; part 4 exit 1 on one new test of mine whose sum was wrong. Mended, in the 121 |
| 39 inherited examples, run before your message | 39 exits 0, 39 the same as `cli-base29` byte for byte |
| `pnpm -r typecheck` | exit 0; the simulation's again after the last test edits, clean |
| eslint on every changed or new file | exit 0 |
| `pnpm sim:run --processing-example` | exit 0, `f1/ex.json` |
| Random play (`f1/wander.mts`), a dealer or leasing beside it, moving economies, every invariant, a reload each month and a packet each third | 360 bank-months on the final source, 920 on the one before the last cash repair: no stop, no difference on reload or packet. 36 charges taken back; of the 9 on the final source, 3 were older claims that lost their cover |
| Orders in pairs (`f1/pairs.mts`) | 454 in ten states (live, converting, short, owing, cured, weak program, runoff, runoff short, last month, done): no difference |
| Altered saves (`f1/alter.mts`) | 905 single changes. What loads is what cannot be proved: draws, the freeze, and a policy changed everywhere at once by the probe's shared copy. Extra fields are refused |
| Mutations (`f1/muts.py`, own copies): 47 lines, each repair among them | all caught, each with the reason read; four controls without a change pass |

Two mutations of the first pass had slipped through or been caught by a faulty test of mine: "lent again without cash", "claim over the limit on load". Each now fails for its own reason.
The random-play test is now 24 games of ten months instead of 12 of twenty, and the pair test is in two halves, so that neither comes near the time limit on GitHub.
Not run here on the final test files: the whole suite and the examples, by your order.

## Text for the records at landing
README line: as in `b1-handoff.md`. Row 9.32.23 and the new rows 9.32.27 to 30 as above; the open message in question 2 as an open item.
