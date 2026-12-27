# Handoff: piece 1 A, renewing (rows 1 to 6, 13 to 15; STATUS 123 first half, 139, 122)
Copy: `SP/side/p1-renew` (`git diff` plus 4 new files). Status: READY.

## Design
- An order `business: { action: 'extend', id, month, company | null, expires, accepted: true }`. It is on the business, not on its service desk: like an agency's new license, it is a dated entry of the case, `renewals: [{ month, expires }]`, optional, absent until the first. The signed terms, which the board approved, never change.
- `packages/sim/src/businesses/agreement.ts` holds all of it: `endsIn(b, month?)` and `asOf(terms, b, month?)` are the one place that knows the end of cards, issuing, trust and wealth. Readers moved to it: lock and recheck, trust and wealth bars, the broker's review, brokerage, dealer deliveries, card marketing, owner's payments, forward curves, views, next dates, restart, partnerships, conversion of a trust department, and the checks of each month's record (which ask the end as it stood in that month).
- Bars (`extensionBar`): set up, first month closed, at work or stopped, same company, longer than now, at most 120 months from now (`partnerships.json` `longest`), one a month, no other order beside it, not closing, company not down, broker not leaving at this month's review.
- Closing, handing over and restarting refuse beside it. A restart waits for the month after, as five of the six families do.
- Told in the log and the change list as the month is played; withdrawn like any order; a load checks each entry against the log.
- Screens: with an outside company, under Partnerships (`RENEWALS` gained `business`); with none (own trust, private banking, RIA, advisory) a panel "Renew its agreement" on the business's page (`PartnershipsView.own`, `family/agreement.tsx`, link `?order=renew`).
- 122: `renewedInVain` and `hostGoing` in `intake.ts`; the renewal is refused in `lifecycle.ts`, the closing or handover in `loop.ts`, each with its own sentence, up the chain (institutional, custody, trust). No add-on has an agreement of its own, so only approvals can meet this.
- 139: in an approval's last month Home lists it under "Waits for you" (`waits.renewalNow`), so the stop comes then.

## Choices by default (other course)
1. Case entry (a field on the service desk, as merchant).
2. No board vote and no cost (a vote each time).
3. A company that is down signs nothing until its successor is there (sign through it). The six families do not ask this; checklist row 1 does.
4. 139: a renewed approval does not stop again; one that is left stops once more as it runs out, since that is another thing to answer (one key for both, never again). Read from "not again when it lapses unless it is left": please confirm.
5. A proposed purchase stays a date ahead only, since none is completed (list it too).
6. Same-month renewal and closing of the five desk families (swaps and so on) stays accepted as before: outside my rows.

## SAVE_VERSION and proof
118 to 119 (`data-schema/src/save.ts`). If the other builder raises it too, it rises once. The version is no part of the state hash: no pin changes.
- Standard game: 24 months a6683bd91722f854, 120 months 51a5881f26086403, unchanged.
- Beside the base after 24 more months: 22 games of `every-line.ts`, 21 companies of `company-lines.ts`, 38 of `business-games.ts`, all equal. For the last, both trees proposed 120 months: these lines now propose 60 (row 11, from `ending: renewed`), which changes the signed terms and so the hash of games that launch them. I did not count which.

## Existing tests changed, with the reason
- `launch-terms-form` (taken from p1-again's copy, plus own agreements), `partnerships`, `restart`: held "cannot be renewed" for these lines.
- `home-words`, `figures-home`: held the last month as a date ahead. `answer-stop`: one test added; `business-games` `expired` takes `ahead`.
- `treasury-policies` (version), `business-authority` (type), `business-sentences` (one line).
- e2e `partnerships`, `trust-wealth`, `launch` (the last two share hunks with p1-again).

## Checks run
- `agreement-renewals.test.ts` (new, 82): 10 lines, each by itself, stopped, refused, in a forecast, in altered saves, 20 years, and month by month equal to a game signed for that long from the start; 122 in four pairs. `apps/web/test/agreement.test.tsx` (new, 4). Pass.
- 16 deliberate errors: 15 caught. The one that is not (`lockWealth` in `clearing.ts`) reads no date there.
- Vitest, all passing: about 45 files that name what changed, `save` and `economy-game` among them. Types of config, sim and web; eslint on changed files: clean.
- Browser, port 5202: partnerships, trust-wealth, cards, family-corrections, active-businesses, looks: pass. `launch`: one fails in this copy alone, "proposes an agreement of the usual length": it is p1-again's test and needs their removal of "once".
- Looked at, in the dark theme alone, at 1280: the trust department's renewal panel, the investment program, agent cards.

## Not run, not done
- Close, start again and close again with renewals: needs both halves joined. No joined tree was built.
- After the last small move of code in `partnerships.ts` and `validation.ts`: only types, `agreement-renewals`, `partnerships`, lint and the browser files active-businesses and looks were run again.
- Data-services, title-company-orders, visual. No look in the light theme, at 200% text, or at Home's new line and the Partnerships form (browser and unit tests cover their words). W13 not timed.
- Row 14's random play of orders was not run; pairs were tried by hand-written tests.

## Joining
Three-way merge against p1-again as of 20:40 UTC: one conflict, `settle.ts`: keep their `replacedByOwn(...)` line, and `(endsIn(b)??0)<=o.month+1` in the wealth and issuing lines beside it.

## Records need
STATUS 122, 139 closed and 123 first half; decisions 1 to 6; layout 119. Screenshots that differ: `business-own-cards`; possibly `business-trust`, `business-wealth`, `businesses-partnerships`, Home with a lapsing approval.
