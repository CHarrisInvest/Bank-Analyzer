# Unit B handoff — premiums, expenses, reserves, claims (Stage 29, ID 31)

Tree: `/home/user/Bank-Analyzer`, on top of unit A; nothing committed or staged, nothing re-pinned, save 112 and rule 55 as unit A set them. Design: `s29/design.md` (section "Policies and the premium pool (B, as built)", state, month order, rows 9.29.16 to 26).
Config frozen before any policy was written: `s29/b1-config.sha256` (the price rule was reworded once, before anything had been run).

## Scope done
- **B1** A policy covers twelve months and earns `round(unearned / months left)`; written = earned + given back + change in unearned, by month written and in the ledger.
- **B2** Claims by accident month and line: a first estimate, its error to income once as claims come in, paid by a pattern, oldest first, only with cash there is. What is due and unpaid is told and stops new policies.
- **B3** Loss, expense and combined ratios from posted cents; people, platform and review paid with nobody covered.
- **B4** One market: the pool agencies are cleared in. Outside agents bring a part of those who change companies; the group's agency places a share by the player's appointment. One premium, one commission, the group's own part out of `eliminate`, HI 5.d.(5) and the management accounts.
- **B5** Room: least of the player's bound, three times surplus, the teams' hours and what the state's formula carries. Renewals, the agency, those who waited, new ones; the rest wait a month and are then refused. Three prices move volume.
- **E6** Manual keeps the player's price; Policy one step dearer, Delegated to the dearest and over twice the authorized level; never under the player's price or over a bound; the reason in the change list. No mode signs an appointment.
- **E1, E2, E7, E8 [B]** Views, preview, `--insurer-example` (`policies`), expected claims in projections and given economies, orders in pairs, altered saves, packets. Partner and Lift-out bring customers their own way (E3).

## Interfaces
| For | Where | What to do |
|---|---|---|
| C | `insurer-policies.ts` `bookInsurers`, `money` | The month's cash and entries. Cession goes beside `entry('earned')` and `entry('claims')`; a recovery is 1662 against 8397, never less in `Work.incurred` |
| C | `risksOf` (`insurer-capital.ts`) | Premiums are the year's in force (`Work.force` × mix) and reserves the close's, both gross: take off what is ceded and recoverable; `bonds` still nothing |
| C | `quoteOf` | "Its surplus" (3 times) reads gross premium in force: net it once cover exists |
| C | `heldForPolicyholders` | Still all liabilities, gross. Float = `unearned` + reserves − `due`; what backs it once invested comes off here |
| C | `ratios` | Loss ratio is gross of cover; add the net one beside it |
| D | `clearInsurers`, before `claimsOf` | The month's events go here: push `Accident` rows of `property`, so that estimate, payment, reserves, RBC and the replay in `insurer-validation.ts` follow. Add what an event needs to `Work` so that a save can be worked again |
| D | `premiumByCounty(s,d,book,month)` | A year's premium in force by county of its state, outside agents' and the group's agency's; times `policies.mix.property` for property |
| D | `working(w)`, `obliged` | The company stays until no policy, no premium due and no claim is left (36 months after the last cover). A sale's value can start from `Book` and `reservesOf` |
| C, D | `invalidPolicies` | Any new account or `Work` field needs its line in `accountsOf` and in the replay |
| 33 | `events` 3, 4, 6 | Taken; 5 and 7 free as designed |

## Decisions, with the other course
Rows 9.29.16 to 26 of `design.md`. To look at first:
- 9.29.16 **departs from the design as first written**: the group's agency is appointed by an order of the insurer's, not by a carrier's name in the agency's contract. Contracts cannot be changed after launch, so an agency already open could never have used the group's company, and a named carrier could not refuse what it has no room for.
- 9.29.18 premium tax of 2% on top of the 6% state income tax (disclosed in the config's source: many states take the one in place of the other).
- 9.29.19 the price rule reads the costs that come with each policy, not the full combined ratio.
- 9.29.25 on what the agency places, the agency's own price preset sets the policy's price.

## Assumptions
- Nothing was fetched: the industry's shares, ratios, patterns, agents and premium tax are judgments with their reasons in `insurer.json`.
- Policies are packages in one proportion of property and casualty; a policy is $2,000 a year at standard rates, the pool's own unit.
- Outside agents pay in the month after, net of commission; no agent defaults. Counties of the state without a cleared agency grow with the county's income.

## Hand calculations, outside the engine
- One policy year of $1,000,000.07 (Python integers): eleven months of $83,333.34 and one of $83,333.33, with what is left after each. $1,200,000 with a sixth lost in the seventh month: $100,000 given back, then $83,333.33 and .34.
- Property that comes to $10,000 and was booked at $11,000: income 10,350 / −135 / −135 / −20 ×4, paid 35, 53.5, 72, 78⅔, 85⅓, 92, … 100%; reserves to the cent for twelve months. The same at $9,000 mirrors it.
- Capital bound: $6,000,000 of surplus and $147,300 of costs carry $5,329,375.00 of new premium (852,700 / 0.16) and not a cent more. A department head: 0.2225 P ⊕ $75,000 = $25,000,000 − 0.16 P.
- Offers: customers left to others × 10% / 12 × 60% × agencies reached ÷ 8, equal to the cent beside an agency with customers and beside a second company.
- Commission with a partner's agency, a disputed bill and refunds: $205.50, tax $29.20, due $1,351.60, cash −$126.30.

## Tests and exits (all on the final code but where said)
| Check | Result |
|---|---|
| New tests | config `insurer-policies` 4; sim `insurer-book` 12, `insurer-policies` 15, `insurer-pool` 9, `insurer-writing` 19. With unit A's: 127 passed in 9 files, longest test 7.2 s with another process running (`b1-t.log`) |
| Full Vitest once in two parts (`b1-all-1.log`, `b1-all-2.log`), the named neighbours in it | 3,901 passed, 2 failed: the golden hashes of `save.test.ts` and `economy-game.test.ts` |
| Golden hashes of Stage 28 without the eleven accounts (`b1-hash.log`) | all four return |
| eslint on changed files; typecheck of every package | 0; 0 |
| 39 examples (`cli-b/`, `b1-cli-diff.py`) | 39 exit 0; 34 byte for byte with `cli-base29`, `agency-example`, `agency-corrections` and `batch-a` among them; the other five are byte for byte unit A's (empty rows of the new accounts). `--insurer-example` twice the same |
| Mutations (`b1-mutate.py`, `b1-mut-0..2.log`) | 51 broken lines, all killed in the end. Ten lived at first: nine got a test, one was a redundant check and was removed (another line took its place) |
| Random play (`b1-play.mts`, `b1-play-b.mts`, logs 1 to 12) | 780 bank-months in twelve runs (4 to 12, 620 months, on the final code), 364 company-months with policies in force; markets from $24M to $24B, agencies opened, ended and handed over, a second company; every invariant, a save and reload each month, copies with two random orders, packets, statements at four scopes, no county covered twice. One fault found, unit A's (below), corrected and the same run repeated |
| Save | 176 to 303 bytes a month for policies and claims, 45 KB of 1.87 MB after twenty years; the register itself does not grow (`b1-size.log`) |

## Limits
- A price preset is one for all outside customers; the two lines cannot be priced apart. What the agency places follows the agency's preset.
- Room is set at lock on the last close. A bad month can still take surplus under the minimum: the company then stops, as unit A built it.
- A county's pool where no agency was ever cleared is only bounded by a save's checks (nothing else in the save proves it). Where one was, it is tied to the agencies' market.
- Under the frozen license and launch times, the first company's policies have ended before a second can write; the code for both at once is tested with a one-month license.
- A policy order and an appointment cannot be signed in the same month: one instruction an order, as unit A set it.
- In runoff a level crossed is still told with "New policies stop until capital is added and the company restarted" (unit A's words).
- Claims are gross: no catastrophe, no cover, no income on the float yet. With them absent a company with its one team full had combined ratios of 86%, 105% and 94% in the example's three years; read no conclusion from it before C and D.

## Files of unit A edited, and why
- `insurer.ts`: the lock quotes, the close keeps the month's work, `obliged` reads it, orders take an appointment, `invalidInsurers` calls the policies' checks. **A fault found there and corrected**: a company whose runoff was signed the month after its setup made an invalid close (its officers were expected in a month it never had them); now tested.
- `insurer-capital.ts`: `risksOf` takes the close. `config/src/insurer.ts`, `insurer.json`: blocks added, unit A's figures untouched.
- `test/insurer-capital.test.ts`: the hand-posted $9,000,000 is interest (4210) instead of premium (7192), because premium with no policy behind it is now refused; its line check moved from HI 5.d.(4) to HI 1.c. HI 5.d.(4) is tested on real premium in `insurer-pool`.
- `bin/insurer.ts`, `bin/investment-bank.ts`, `bin/capital-markets.ts`: the benches take market assets.
Shared files: `agency.ts` (the company's part of a placement and of the bill), `clearing.ts` (tells the agency of its company; a county keeps one size), `books.ts`, `corporate/reporting.ts`, `profit.ts` (commission inside the group), `settle.ts` (a trial reads the month's work), `lifecycle.ts` (`nameTaken`), `selectors.ts`, `health.ts`, `save.ts` (`outsideMarket`), `month/{business,parts}.ts`, `bin/run.ts`.

## Incident
At about 11:55 a faulty listing of my own processes sent `kill` to every process on the machine and forced the restart of 12:38 (reported at once). Everything of mine cut off then was run again; no file was lost.

## Undone, and for the owner
- Undone in section B and the [B] items of E: nothing. README's line for `--insurer-example`, STATUS, the log and OWNER_DECISIONS are the coordinator's, from `design.md`.
- W8 figures of unit B are the owner's to overturn, first of all the premium tax beside the state income tax, and the share of customers an agency brings.
- The state's takeover under 70% of the authorized level is neither built nor assumed.
- No timing was measured (W13). A game without an insurer does two list checks more a month.
