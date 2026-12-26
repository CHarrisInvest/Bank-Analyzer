# Correction round 1, part b: the launch (B2b). Paths under /home/user/Bank-Analyzer/denovo
No month, saved field, pin, digested file or `SAVE_VERSION` changed. One read model grew: `launchReview().reviews[]` has `odds` (new key), and the projection's answer `launch.purchase` (new key).

## Second review
- **N2.** "Approvals and dates" has a column of odds, from `businessOdds`, the function that decides each review in the month it falls due and that Risk, Applications reads. Under the table, in words: they are today's, each is decided by itself on the bank as it stands then, one refused ends it; the board has no odds, nor has completing a purchase. A barred bank reads "Barred".
- **N4.** At "Review and sign" a purchase starts with "No purchase is completed in this game", and what filing it costs. The projection says the same whatever else would have stopped it: never capital, cash or the board. It also no longer says how such a business "is run", nor promises an opening after a renewal.
- **N7.** Basis points are "bps" everywhere of mine (review, catalog, the words of the two fields, which say what one is in dollars).
- **N10.** New `apps/web/src/components/LeaveDraft.tsx`: Back, Forward, a link and the section keys ask "Leave without signing?"; staying keeps the draft, leaving goes where that would have gone. Not asked where nothing is drawn up, nor once signed. The router's own `useBlocker` could not serve: it undoes Back by counting entries, and our plain links add unnumbered ones. Closing the tab is as before (no question).
- **"Next" stays on** while terms are drawn up: held by a browser test that holds the engine's answer back.

## First review
- **4.** Held in the one place (`ui/launch-fields.json`, `beyondUsual`), each with its reason: own cards' interest over prime (most 13%), the share of business cards (most 20%), and interest on brokerage clients' idle cash (least 2%). The yearly fee is a fact the player is told ("Cardholders pay no yearly fee"), not a field held from $0 to $0.
- **7.** Tests: an order that a month did not settle is signed again and told once; a first capital under the least is refused, now in a function of its own (`firstCapital`) that the form uses.

## Every free field, both ends (`measure-fields/`: 672 forecasts of 54 months, staffing by policy; result of the line, then the bank's equity at the end)
| Field | At the end that earns most | Verdict |
|---|---|---|
| Cards: yearly fee $1,000 | line +$1,688,000, equity +$1,976,000, customers 761 to 759 | **held** |
| Cards: interest +30 | +$439,000, +$515,000, none lost | **held** |
| Cards: all for businesses | +$875,000, +$276,000, 761 to 759; capital ratio 2.9 to 2.5; in the severe recession still +$171,000 | **held** |
| Idle cash: 0% (with sweeping added) | +$62,000, +$78,000; no client lost, deposits −0.2% | **held** |
| Cards: no rewards | +$247,000, +$209,000; spending and balances −9% | free: volume lost. Doubt 1 |
| Cards: tier 1; line ×0.25 | +$401,000; +$104,000, but equity lower and customers −61%; balances −39% | free |
| Cards: tier 5, line ×2, premium, 2% cash back | all lose | free |
| Advisers: all in own funds | +$42,000, +$76,000; none lost; half in them −$62,000 (a fixed yearly cost) | free. Doubt 2 |
| Advisers: models | −$166,000 | free |
| Held in shares: all (wealth, networking) | +$11,000 to $20,000, +$13,000 to $25,000; loses in a slump (−$1,200 at 24 months of the severe path) and wins after it | free. Doubt 3. Trust: no effect in a forecast |
| Brokerage: free research; lent 70% | −$8,000; +$17,000 on more credit | free |
| Home loans to the agencies | +$88,000, only since it opens, at a loss, a month later | free |
| Length of the agreement, 120 months | nothing | free |
| The same, 12 months | "gains" where the business loses money and so ends sooner | free |
| People, 2 and 10: 35 to 40 built, 34 to 39 hired teams | never a gain; −$290,000 and more at 2 (two companies built: the same). Eight hired companies at 10 lose less because the setup empties them and they never work | free |
| People of a treasury service, 2 and 5 | −$1.0M and −$1.8M; for remote deposits and international wires +$6.8M on a bank that lacked what they stand on, see below | free |
| Bank's staff used (processing) | the line +$195,000, the bank −$124,000 | free |
| Servicing, programs, swaps, leases, credit lines, bonds, insurance, community | the same to the dollar: a forecast makes no loan, lease or trade | by the line's study only: larger lines and larger parts reach break-even at fewer customers, on as much more credit and capital. Free |

- **Doubt 1, rewards.** Little is lost for what is saved. I recommend leaving it free: a plain card is a real choice, and it does lose volume.
- **Doubt 2, own funds.** It pays only for all, or for a large book, and the game asks a yearly cost. I recommend leaving it free and noting it for Phase 12.
- **Doubt 3, shares.** More risk for more income, as it should be. Free.
- **Found on the way, now mended:** the people proposed for a service of the treasury desk. See "The team of a treasury service"; the cause I first gave for the $6.8M was half wrong.

## For the records, Phase 12
Card customers hardly answer to price: neither a $1,000 fee nor 30 points of interest loses 1% of them. It is a rule of the game and stays.

## For E2
The same terms can be ordered later on a running card desk (`issuePolicy`), where this rule does not reach: its screen should take its bounds from `fieldsOf` and ask `beyondUsual` with the case's terms (also in `B2b-handoff.md`).

## Checks
- Types of sim and web and eslint on my files: clean. Vitest, ten files (launch, catalog, handover, words, config): 1,797 of 1,797. Playwright `launch.spec.ts`: 13 of 13. Deliberate error (an unsettled order kept): its test fails. Looked at the changed steps in both themes.
- Not run: whole suites.
- New tests, all with names of their own: launch-ahead 3, launch-terms-form 1, start-business 5, launch.spec 5.
- Existing tests changed, all of B2b: `start-business.test.tsx` ("15 bps"; a draft that typed a yearly fee now types a credit line, and the fee is dropped; the projection's fixture has `purchase`), `launch.spec.ts` (the row of a review now has its odds; after a renewal is signed B3's panel stays and says so, where the test asked that it go), `launch-terms-form.test.ts` (four more held terms measured, the fee among the facts).
- Files: `config/data/ui/launch-fields.json`; `sim/src/businesses/line-catalog.ts`; `apps/web/src/{components/LeaveDraft.tsx (new),engine/api.ts,engine/host.ts}`, `screens/businesses/{StartBusiness.tsx,launch-words.ts,catalog-words.ts}`; the tests above.

## The team of a treasury service (the last order of this round)
**Cause.** A service the bank builds caps the whole desk at 100 customers for each of its people, and at a third of that in the first of three months. One was proposed whatever the desk had.
- **I had the $6.8M half wrong.** That bank had 32 customers as it signed, 96 as the service opened, 89 after the cap. And it did not offer basic remote deposit (or had no domestic wires): such a service does nothing and halves the desk, whatever its team. So two traps, and both are told now.

**Mended.** New `packages/sim/src/businesses/service-lane.ts`, asked by `proposedTerms` alone and so by the catalog, the launch, the add-ons and the studies: people = the desk's customers, over what one person serves in the first month. The month reckons with the same function (`laneCapacity`, taken out of `lockTreasury` unchanged). $5,000 a person as before.
- **By default, another course than "today":** while the desk still gains customers (or has none yet) the team is for what the desk's own people have room for. The service opens four to five months on: for the 32 customers of today one person is enough, and by the opening it is not. The other course is one condition in that file (`gaining`).
- **On the form**, beside the field: the desk's customers, how many so many people serve in the first month and at full pace, and that it is too few. Fewer is allowed (`beyondUsual` names nothing), at $5,000 for each.
- **What it lacks** (basic remote deposit, domestic wires, cards for businesses) is said in the terms and again before signing. The default launch still loses customers there, as the game has it: 96 to 72 in 24 months in place of 57.

| Desk, 24 months after signing | Before | After |
|---|---|---|
| 32 customers, any of the seven that need nothing | 1 person: 96 at the opening, down to 82, held at 89; queue of 88 | 3 people: 96, then 193; no queue |
| 193 customers | 1 person: down to 115; queue of 1,053 | 6 people: 193, then 261; no queue |
| Money over 54 months, remote deposit, 193 customers | line -$26.9M, equity $30.1M | line -$3.9M, equity $40.9M |
| The same, 32 customers | line -$5.6M, equity $25.2M | line -$7.1M, equity $24.6M: it keeps three times the customers, and the desk loses on each. Without any service it is -$8.8M |

**Other add-ons beside a desk at work.** No other has the trap:
- Trust services: the game never reads their people; the department's do the work.
- Merchant steps: a step up is a new business that hires for the merchants it has; one, two or four people give the same merchants for 20 months.
- Servicing kept beside home loans: it opens with none and carries 2,000 loans a person, far beyond what the lenders make.
- Taking over an agent's cards is not on the form.
- With an outside company no service caps the desk; what it lacks holds the desk back all the same, and is told.

**Tests.** New `service-lane.test.ts` (12: the nine services on a desk with none, few and many; the same team in catalog, launch, add-ons and study; customers kept, and lost with one person); one in `start-business.test.tsx`; one in `launch.spec.ts`. No existing test changed for this.
**Checks.** Vitest: 2,066 of 2,066 (proposals, catalog, add-ons, launch, handover, pinned saves), 429 of 429 (treasury, services, studies, performance), and the three files touched last again at the end. Playwright: launch, add-ons, businesses and active businesses 43 of 43, so the three that had failed while B3's words changed pass. After the last change of words, four launch tests again. Types and lint clean. Looked at in both themes.
**Files.** New `service-lane.ts` and its test; `treasury.ts`, `proposed-terms.ts`, `line-catalog.ts`, `sim/src/index.ts`; `config/src/launch-fields.ts`, `launch-fields.json`; `StartBusiness.tsx`, `TermFields.tsx`, `launch-words.ts`. New keys of read models: `launchProposal().lane`, `launchReview().lane`. No month, save or pin moved.

## The last two edits of `StartBusiness.tsx`
- A line that cannot be proposed is told by the engine's cause, with the catalog's own `Closed`, under "Not open to the bank": at work, proposed, refused until a month, closed for good. Tests: `start-business.test.tsx` over all 60 lines and causes; `launch.spec.ts` on treasury, trust and lockbox. One existing test has the panel's new title.
- N8: the page's heading takes the focus on arrival, and Tab goes on from it (`launch.spec.ts`). It is a component of its own (`Heading`), since `useArrival` moves the focus once, as it mounts, and the page reads the game first.
- Final tree: types and lint clean; Vitest 1,255 of 1,255 (start-business, business-catalog, restart-words, business-words); Playwright launch, businesses, active-businesses 39 of 39.
