# Stage 31, small batch before the full review — handoff

From `1d65bda4`. What is accepted as it is signed is what settlement does. No saved field, no config figure, no other line's rule changed. New tests: `title-company-orders.test.ts` (74).

| Point | What was done |
|---|---|
| 1. Restart | Asks the lock's own test, `stops`, through `wouldStop`: file reviews, compliance, incident, anything due. Terms signed the same month count, so reviews may be switched on beside the restart |
| 2. Advance | Refused at signing while the lock would stop the company. Past its collateral it is still accepted and refused at settlement |
| 3. Dividend | Played on `1d65bda4` first: a cent over the ceiling, and one cent with nothing earned, were signed and came back "Trapped cash or deficit". Now one function, `dividendCeiling`, gives the view and the signing the same cent. It is nothing while the company is stopped, about to be, or winding down |
| The class | Eleven states by five orders, signed, played, saved, loaded and continued; the cure each stop names |
| Orders that undo each other | Dropping the reviews, or a change of who decides that drops them, is refused beside a signed restart, capital, advance or dividend, whichever comes second (`undoes`) |

**Where it is.** `titleOrderBar`, `dividendCeiling`, `wouldStop`, `undoes` in `title-company.ts`. `settle.ts`: one line beside `capitalBar`, asked at signing only (`permitted` takes `signing`, set by `submitEntities`). One line each in `lifecycle.ts` and `loop.ts`. `selectors.ts`: the ceiling, and two sentences of guidance.

**Two more of the same class, found on the way and mended for this company alone**
- Capital for a company the lock would stop with nothing due was signed and then "Authority unavailable". Refused now. So is more than the owner's free cash (`review.capacity`), which was tested only at settlement.
- A setup its cash no longer covers, after an advance took its fee, was signed and then "Unfunded commitment". Refused now.

**Default to add to the rows.** 21. The ceiling is the lesser of earnings kept and its cash less the coming month's certain bills (people, systems, audits, a license fee signed for, searches for a full month). It binds only on a company with little paid in. Other course: earnings and cash alone, which a month at a loss could turn into a refusal.

**What can still be signed and refused, and why**
- A dividend, where a costly mistake is found in the same month and little was paid in. Nobody can know it at signing. The guidance says so.
- An advance where the month's own bills take the last cash ("Outstanding operating arrears"): the same want of cash as its collateral.
- An advance of less than a dollar, whose fee rounds to nothing.
- Any order, where the bank's or the group's capital changes in the month: the rule every line has.

**Probes**: `orders.mts` (new; four lines of `play.txt`, now 164). `errors.json` 69: 14 new; two older ones follow the lines they break.

## Results
| Check | Result |
|---|---|
| The stage's eight test files and nine it touches (authority, catalog, profit, entity books, policies, agency, insurer tax and support, save) | 389 passed |
| The new tests on the code of `1d65bda4` | 19 of the 73 there were then fail. The rest hold what was already right |
| Deliberate errors | All 14 new and the two changed ones caught. One lived at first and has a test of its own now |
| `pnpm sim:run --title-example` | Same bytes |
| `orders.mts`, a twelfth part | 45 orders and pairs, none refused after signing |
| eslint on the changed files; types of `sim` | Clean |

Not run: the full suite, long play, the older deliberate errors.
