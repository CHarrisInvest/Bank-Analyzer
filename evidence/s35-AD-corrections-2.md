# Correction round 2, unit B3: R1 to R6 (AD-recheck-2), L3, L4, L6 (AD-lastword)
Paths under /home/user/Bank-Analyzer/denovo. No month, saved field, pin, `SAVE_VERSION`, digested file or refusal changed. The one line of the loop that changed lets a forecast stop once its asker has seen enough.

## R1: kept, by playing forward (the form was not taken out)
- **`packages/sim/src/businesses/pay-in.ts` (new), `engine.payIn(state, id)`.** The company is played on copies by the engine's own month, on the consensus with nothing drawn. Told: what it owes, holds of its own (not a title insurer's premiums or clients' deposits) and costs a month; when money works; the least that, paid now, does it in the first month any sum could; whether it may start again then. "Does it" means started again **and still at work as that month closes**: a dealer or an insurer that is a dollar over its minimum is stopped again at once.
- Where one payment cannot do it, the most the board or the owner's cash allows is paid month by month on the copy: how many payments, and which of the two holds it. Also told: that what it holds is enough, that a payment is signed and counted, that another company's order is signed, that nothing does it.
- **The sum in the form** is the least with a twentieth of a month's cost over, to the next $100 (a judgment, `ui/business-orders.json`, `payIn.cushion`), and says so: played on the browser's games the exact least fell short twice in 30, by $10 and by $3,172, since wages and clients move. The sum with it did not fall short once.
- `restart.ts`'s sentence, Allowed, "Start it again" and the form tell the same finding.
- The reviewer's case: owes $16,580; least $45,220; proposed $46,000; once; at work again in August 2032.
- The form also says that each month after costs as much again, or it falls short again. **That is still true: the least gets it started, no more.**
- **A company still open that cannot pay** is served by the same order, so it has the same form (8 of the 21 kinds never stop for a bill).
- Time: 0.15 to 0.3 s, a processor 1.2 to 2.2 s; asked for the business on the page alone, and only where it is short.

Tests: `pay-in.test.ts`, 20 of the 21 kinds of company starved, paid once, played, started again: the month told, none sooner, a cent less does not. For the broker-dealer and the processor, whose clients move a month's cost, "less" is 1% of a month's cost and the exact least is not asserted, only the sum proposed. A mortgage office never falls short: null. Browser: "starts a company again that could not pay its bills, with one payment of the sum its page asks" (`behind`: `desks` to June 2032).

## The rest
| | What changed | Held by |
|---|---|---|
| R2 | The restart's reasons stand only where they are the restart's alone; a signed order is itself the reason for the rest, "Withdraw the proposal" with them | `restart-words.test.tsx`, browser |
| R3 | Engine: `gone` on a step and on what it stands on; beside "closed for good" nothing is listed to mend. "Closed for good" in place of "Not yet" and "Not there yet". A line with another way in (servicing company) is not gone | `line-history`, `add-ons.test.tsx` |
| R4 | No month in which people start that is past, or for one that is stopped; what has run out is told without a date | `restart.test.ts` (every kind), `businesses.test.tsx` |
| R5 | With an order of its own signed, that alone is told | `restart-words`, browser |
| R6 | "Sign the payment in June 2032" | `restart-words` |
| L3 | The first capital is proposed at the most that is taken now, never under the least, with what holds it. Nothing is said of paying more in later: no form for it exists today, unless the company falls short | `pay-in.test.ts`: 21 kinds, two boards |
| L4 | "The company is to pay", "Its owner is to form the company, which then pays", "The bank is to pay" | `businesses.test.tsx` |
| L6 | The renewed date on a business's page; the later of two companies that are down | `partnerships.test.ts`; `restart.test.ts` (only 3 kinds rely on two) |

Existing tests changed: `addon-trees.test.ts` (new key `gone`), `businesses.test.tsx` (a past date is told without its month), `launch-ahead` and `start-business` (new key `held`), `business-orders-ui.test.ts` (the new sentences' own placeholders). `launch-terms-form.test.ts`: one case ("merchant buy") failed by round 2b's change that a purchase has no agreement to follow, not by mine; it now asks that a purchase has none, and holds every other way as before.

## Checks
- Orders taken and refused beside the base commit: `b3/same-lines.mts` 12,584 and `a2/same-refusals.mts` (seed 11) 1,950: no difference. `save` and `economy-game` pins hold.
- Vitest: 8 engine files 724 of 724 (pay-in, restart, line-history, launch-ahead, partnerships, standing, refusals, catalog). 35 more, all of `apps/web/test` with them: 2,826 of 2,829; the three that failed were expectations, mended as above, and their files pass (618 with one neighbor).
- Browser, on the tree before those three test edits (no source changed since): active-businesses, add-ons, partnerships, businesses, launch: 51 of 51.
- Types of sim, web and config; eslint on `apps/web`, the businesses' engine files and the tests I touched: clean.
- Looked at: the stopped page and the form in light, dark, touch at 1280, and at 200% text; the active list at 200%.
- Not run: the rest of the engine's suite, calibrations, the ten-year game's budgets. `payIn` is asked by the page alone and no month or forecast calls it.
