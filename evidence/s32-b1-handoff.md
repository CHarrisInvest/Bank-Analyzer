# Stage 32 handoff — data processing for other banks (catalog 40)

Side copy `/tmp/claude-0/s/672673455311/scratchpad/side/s32`, base cff85516. Nothing committed. Design: `s32/design.md`.

## Scope
Sections A–D of the frozen checklist, engine only, no screens, no game on the supplied data (its bank list was read once, to size the five bands of clients). No new account, no pinned hash moved, no existing test changed.
What is new in the saved state (version numbers are for the landing): `entityBooks.dataServices: Desk[]` and `terms.dataServices` on a business case. Rule changes: line `processing` takes a lift-out; a mandate opens a desk;
`events` entities 8–12 are drawn while a desk exists; `homeward`, `runoffFunding` and `discharged` know the line.

## New files
`packages/config/data/businesses/data-services.json`, `packages/config/src/data-services.ts`, `packages/config/test/data-services.test.ts`,
`packages/sim/src/businesses/data-services-book.ts` (the month as a pure function), `data-services.ts` (desk, order, lock, clear, postings, checks), `data-services-economics.ts` (register, margin, study, quote, valuation, view),
`packages/sim/bin/data-services.ts` (bench, example), `data-services-study.ts` (worksheet), tests `data-services.test.ts`, `-game`, `-group`, `-play`, `-study`.

## Shared-file edits (each on lines of its own unless marked ~, where a term was put into an existing line)
| File | What | Why |
|---|---|---|
| config/data/businesses/authority.json | ~ `liftout` in the `processing` profile | M4 |
| config/src/authority.ts | import; `dataServices:` in `terms`; `servicesTerms(t) &&` first in the refinement | mandate and its terms |
| config/src/bank.ts, index.ts | import, interface, object, export | config |
| sim/bin/run.ts | usage, option, call | `--processing-example` |
| businesses/agency-license.ts | block in `discharged` | the line may open again; money home |
| businesses/books.ts | import, field, packet copy; ~ claims, charges and what is owed in `eliminate` | consolidation, C3 |
| businesses/entity-validation.ts | import, loop over desks; ~ costs, owed, claims, charges | ties on load and each month |
| businesses/health.ts | import, `dataServices` closes with their margin | reports |
| businesses/lifecycle.ts | import, restart bar, exit; ~ offer look-up, `terms.dataServices \|\|` in the one-case-a-line rule | lifecycle |
| businesses/profit.ts | import, bank row `affiliate.<id>`, entity row, checks; ~ fee eliminated, claim look-up | attribution |
| businesses/selectors.ts | import, view, constraints; ~ available cash, ceiling, projected case, `breakEven` of the profile | views |
| businesses/settle.ts | import, funding of debts, desk at commit; ~ `homeward`, register of an advance | orders, Reg W |
| businesses/validation.ts | import, check; ~ offer look-up, one-case rule | load |
| game/decisions/index.ts | import, patch key `dataServices` | order |
| game/loop.ts | imports, register, submit, mode for all, `previewDataServices` | engine |
| game/month/business.ts | imports; lock after swaps, clear after swaps, bills after services, costs after services, settlement first at 11a | steps |
| game/month/parts.ts | `events` 8–12 named | draws |
At landing: Stage 29's steps go after Stage 28's and these after 29's. `settleDataServices` must stay before the first trial of the group in the corporate phase, or that trial reads a charge the sub has yet to pay (it ties either way: the row and the ledger move together).

## Decisions (default taken — the other course)
9.32.1. Own register, not `services.desks` — the shared desk with a new pool.
9.32.2. The mandate is optional; none keeps today's line — require it for every new `processing` launch.
9.32.3. No agreement expiry: the affiliate agreement runs with the subsidiary — a dated licence renewed like Stage 28's.
9.32.4. Clients under $10B only, five bands — any shipped size; bigger banks run their own systems.
9.32.5. No bank of the game is billed; clients do not appear among the 4,249 — Stage 34 joins them.
9.32.6. Capacity is rented, setup expensed — capitalize and depreciate the platform.
9.32.7. Conversion costs expensed as spent — defer and amortize over the contract (ASC 340-40).
9.32.8. A deposit at signing, refunded if the processor stops — no deposit, no refund.
9.32.9. Unserved accounts are not billed, and give cause to leave — bill in full and pay a penalty.
9.32.10. Outage credit capped at 35% of the month's bill — uncapped damages.
9.32.11. Outages are the processor's own; the bank's give clients nothing (M5) — linked now; Stage 33 does it.
9.32.12. Termination fee is income only when collected — bill it at notice with an allowance.
9.32.13. Outside bills are paid before the bank's charge; client deposits are kept apart — pay in proportion.
9.32.14. Unpaid charge counts against Reg W for new loans to affiliates; no loan to a processor that owes or holds deposits — treat the claim as ordinary trade credit.
9.32.15. Shared people stay on the bank's payroll; the bank's costs do not change — hire more people at the bank.
9.32.16. Every client signed by the player in every mode; policy and department head hire and order steps inside bounds — let a policy sign inside bounds.
9.32.17. Buy is a proposal; Partner is explained as unavailable (M4) — open a referral route.
9.32.18. No payment to clients when the processor closes during a term; they get their full notice — a penalty by month left.
9.32.19. What is left after a wind-down can go home (as 9.28) — trapped until liquidated by other means.
9.32.20. 6 of the study's steps and 120 months bound the break-even search — no bound.
9.32.21. The first platform step is part of the $2,000,000 opening and arrives four months after the commitment; a hired team pays the opening in its first month — paid by the signing price.
9.32.22. A paper refused for want of room or cash is not kept for later; the client asks once — a waiting list.
9.32.23. When the bank is short of the compliance programs' strength the subsidiary's intake stops, as at Stage 28 — a program of its own.
9.32.24. The affiliate's charge is raised 3% a year with the contracts — fixed for good, or indexed to the bank's pay.
9.32.25. A slip or an outage is told in the log and the change list; only a loss or an outage is a red alert.
9.32.26. A desk that owes anything is suspended and restarts on the player's word, as Stage 28's.

## Assumptions
- All figures in `data-services.json`, each with its reason in `source`, were written and frozen before the first run; none was changed after. (One sentence of the reasons was reworded before the first run.)
- Client sizes come from the shipped June 2026 banks: 4,081 under $10B with deposit accounts, in five bands by assets with their median accounts. Opening price $3.00 an account from appendix B §9.3.
- Pay follows the bank's own staffing curve and wage index; other costs follow the game's price level.
- The bank's shared people are already on its payroll. The charge is income to it and no new cost.
- Clients pay in the month after the bill. The seasons of card use are left out.

## Hand calculations (in the tests)
- Conversion of 30,000 accounts: 7 months, $265,000, $37,857.14 a month; deposit $135,000 covers the first bill of $90,000 and $45,000 of the second.
- Outage of 36 hours on a $60,000 bill: 32 hours over the target, 32%, $19,200; at 39 hours the cap of 35%; one cent under and over the cap; repair $150,000 + $0.50 × 20,000.
- Recession fee: half of 12 minimums of $45,000 = $270,000; at one month left, one month; at none, none; late four months, nothing.
- Month on both books: bill, payroll, platform, service and charge against every posting and balance, and the margin worked again from the journal.
- Break-even at $3.00: seven people and two steps, `ceil(fixed ÷ (bill − credits − lost bills − 77 cents − repair))`.

## Study (9.P1 common contract; `bin/data-services-study.ts` solves what the engine searches)
54 cases: 3 prices × 3 paces × calm or stressed × 3 bases (its own costs; the management accounts by revenue; by risk-weighted assets). Bands: 75,000–250,000 accounts, 36–120 months.
- Break-even at the usual price: 128,245 accounts on its own costs, 138,372 by revenue, 136,805 by RWA. At 15% less 169,126 to 186,506; at 15% more 85,949 to 94,414. All 54 inside the band.
- Steps: at $3.45 the second step (100,001) undoes a profit until 103,991–112,456; at $2.55 the third (200,001) until 200,761–213,361; single people (at 140,001 or 180,001) undo it for up to 5,000 accounts on the allocated bases.
- Payback at the usual price and pace: month 75, 78 and 77. Deepest hole about $10.2M to $11.1M, of which $2M is the opening.
- Misses, kept: 21 of 54 never recover in ten years. 3 calm ones at the lowest price and the slowest pace; 18 stressed ones (the low price at every pace, the usual price at 4 and 7 requests, the high price at 4, on the three bases).
  In 19 the business pays its way by the end but too late to recover the opening; in 2 (lowest price, slowest pace, allocated bases) it never fills the platform to its break-even. None is below or above a band by value.
- It sits far above what a small bank would try: at the usual price it needs about eight mean clients. $10B stays advice and locks nothing; the view shows the same study at the bank's own pay before and after a launch.

## Limits
- A forecast's outage cost is the average; its clients never leave unless notice was given.
- `stress`, the hiring freeze and draws that changed nothing are kept in the save but cannot be proved by it. Every other field of a close, changed by one, is refused on load.
- An advance from the bank is refused while the subsidiary holds client deposits or owes anything, with the inherited message "Outstanding operating arrears".
- A restart needs the board, which asks (as for every line) that the parent could pay the launch cost again: a parent with less than $2M in cash cannot restart its processor.
- Over many months the charge makes the bank a little larger, and pay and premiums that follow assets move with it. Test B4 therefore compares: the first month against the line with no mandate (identical but for the charge), and a year with clients against a year without (the whole bank identical).
- One client's unserved account in a month is cause enough for the 5% chance of notice.
- Conversion costs and platform setup are expensed (9.32.6–7).

## Handed on
Stage 33: vendor failure and joint events; the licensor's name is in the mandate and nothing reads it. Stage 34: real banks as clients, their replaced costs, their AI policy. Stage 35: screens (`businesses().cases[].dataServices`, `previewDataServices`). Phase 10: buying a processor.
C6 (†, the planner's reading): one client's share and the month without it are shown and tested. Confirm or drop.

## For the owner
Nothing blocks. Worth a look: 9.32.13–14 (who is paid first; unpaid charges against Reg W), 9.32.18 (no payment to clients when the processor closes during a term).

## Text for the records at landing
README: "`pnpm sim:run --processing-example` runs a processor for other banks through signing, conversion, billing, overload, outages and exit, with its break-even study."

## Checks (each run from `denovo/`, Node 24)
| Check | Result |
|---|---|
| `pnpm exec eslint` on every changed or new file | clean |
| `pnpm -r typecheck` (config, sim, ui, web, tools) | exit 0 |
| `pnpm exec vitest run --shard=1/2` | exit 0, 142 files, 2,015 tests |
| `pnpm exec vitest run --shard=2/2` | exit 0, 142 files, 1,838 tests |
| own tests, after the last edit | exit 0, 6 files, 81 tests |
| 39 inherited examples against `cli-base29` | 39 exits 0, 39 files the same byte for byte |
| `pnpm sim:run --processing-example` | exit 0, about 7 s; `s32/example.json` |
| Random play, scratch (`s32/wander.ts`): 24 games × 40 months, every invariant, a save and a reload each month | no failure; 13 exits, 7 discharged, 361 unpaid months, 33 outages |
| Mutations (`s32/mutate.py`, in a copy of its own): 41 key lines broken one at a time | all caught; five got through the first tests and each now has one |
Orders in pairs: nine kinds of order, each beside each other in one month, saved, loaded, packed and played on (`-game`).
The mutation copy has been deleted. While stopping a stale run I used a `pkill` by pattern that could have matched another builder's `cli.sh`; I checked, and none was running.
