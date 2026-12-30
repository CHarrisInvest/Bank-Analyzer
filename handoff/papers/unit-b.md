# Units B and F. Orders, authority and the regression gate: 1.2, 1.3, 3.5, 3.6, then F

B files: `packages/sim/src/businesses/lifecycle.ts`, `agreement.ts`, `settle.ts`, `trust-office.ts`, `line-catalog.ts`, `line-history.ts`; `governance/consent.ts`, `governance/validation.ts`; `corporate/instruments.ts`; `game/month/organization.ts`, `game/month/decide.ts`, `game/applications.ts`; `apps/web/src/screens/businesses/` (`Orders.tsx`, `StartBusiness.tsx`), `screens/corporate/Ticket.tsx`. Hand in B as `handoff/unit-b.md` and say so; then build F and hand in `handoff/unit-f.md`.

**1.2 A renewal, then a restart, in one month.** `extensionBar` refuses a renewal beside a pending order, but a restart ordered after a renewal is taken when the old agreement still has time left, and `invalidRenewals` then refuses the save. One predicate for "renewed this month, so no other order beside it", asked by the screen, the submission, the lock and the load. Check it for every action, not restart alone: runoff, convert, renew, cancel, an upgrade.
Tests: `kit/review-probes/biz-restart.mts`; every pair both ways round; the position after each single action still opens.

**1.3 Two board actions share one consent.** Both the answer to a support request (`filings`) and a voluntary contribution (`instrument`) have the kind `support`. `consentFor` takes the last of a kind, and a change of filings withdraws every consent of a filing kind.
- A consent is found by its exact proposal. The proposal is already saved with each minute, so no new saved field is expected; if you need one, ask first.
- A change of filings withdraws only the consents of filings that were changed or taken back.
- Both may stand in one month if the parent can pay for both (9.R.7). If it cannot, the second is refused when it is signed, not later. Look at every caller of `consentFor` and `authorizedFiling`.
Tests: tests 1 and 2 of `kit/review-finance.test.ts.txt`, kept as they are; both sequences; withdrawal of either; settlement of both, with the cash of each owner; an unrelated charter filing; save, load, forecast, month.

**3.5 An active securitization company cannot be given capital.** In `settle.ts` the arranger's line lacks `o.action === 'commit'`, which the lines beside it have. The check for a desk already set up belongs to setting up alone. Keep expiry, authority, capital and cash. The rule for an agreement about to run out is that of the other lines: no reason to refuse money to one at work. Look at the merchant line for the same fault and say what you find.
Tests: `kit/review-probes/biz-company.mts`, every line it names; months 25, 26 and 27; near expiry; a cure.

**3.6 Filing costs are quoted at base prices and posted at the month's.** Not trust alone: every line is quoted in `wayOn` at base prices, while `applicationCosts` and `officerExpense` post at the price level. One function gives the rounded total at the filing month's prices and divides it over the rows without losing a cent. Quote, payment, `refusalOf` and the applications list all read it. What is posted today is right: the postings must not move by a cent.
Tests: `kit/review-probes/biz-costs.mts` ($38,298.21); every line in the catalog; an early and a late launch.

**F. The regression gate.** A permanent test in the repository, on Units A and B (the coordinator sends you A's commit to lay under yours, or use its branch `claude/review-9-unit-a` once it is READY).
- One table of every order the engine accepts (`submitDecisions` and what it carries: securities, funding, hedges, filings, instruments, common stock, business orders, entity orders, services, transfers, loans). A test fails if a kind of order is in the engine and not in the table.
- Each alone and in ordered pairs, at the boundaries of a life: before setup, the first months, at work, suspended, winding down, closed; and a purchase, transfer and sale of securities.
- After every accepted order: the real checkpoint (`encodeCheckpoint`) and the forecast packet both load at once; both copies play the next month alike; state hash, ledger, titles, consents and cash by owner agree. With checks on and off.
- It must catch 1.1, 1.2 and 1.3, each with its mend taken out: show it.
- A bounded part of about a minute in the unit tests. The long part goes in `handoff/probes/` (`play.txt`, scripts whose first argument is the tree's `denovo` folder; form: `docs/spec/RUNNING_A_PHASE_TOOLS.md`).
- Any further fault it finds goes in one list with its size. Do not mend it.
