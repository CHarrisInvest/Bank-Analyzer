# Stage 33, full review, q1: money, capital and "once"

Candidate `side/w33d`, tree d41fdb67, not edited. Scripts in `s33/q1/src/`, outputs beside them in `s33/q1/`; deliberate errors in my own copy, `s33/q1/tree`. Run a script from the copy's `packages/sim`: `pnpm exec tsx SCRIPT <copy>/denovo`.

**Verdict: FAIL, on two points.** One wrong charge, small and rare (B1). One piece of evidence the checklist names is incomplete (B2). Every other cent I traced went to one cause and one owner. Both can be mended in a short round.

## 1. Blocking

### B1. A line approved but never opened pays for its company's failure
- **What.** `companies.ts` (`register`, `COUNTED`) lists every case that is `effective`. A case is `effective` from its approval, before the bank commits a cent to it. `suppliers.ts` `costOf` then charges a quarter of the set-up price *as signed*, not as paid.
- **Proof** (`unpaid.mts`). A partner's servicing line at $80,000, approved in month 9 and never opened: no desk, no posting of the line in the ledger. Its partner fails in month 24. The bank books $20,000 to 8395, loses 2.98 and 1.99 points of satisfaction, and gets a mark against third-party risk. The save opens.
- **Against.** `shocks.json`, `suppliers.source`: "a quarter of what the bank *paid* to open with it"; the brief: what a failure costs is paid once, by the owner it falls on.
- **How often.** The bank can only commit once the line is approved, so every such line has at least one month in this state. The odds are 1% a year for each company, about 1 in 1,200 a month, for as long as the player waits. A line naming a company without a price costs the $10,000 least in the same way.
- **Right beside it.** In the month of the launch itself (`launch.mts`) the set-up price is paid once, the $20,000 once, and the line opens stopped until its successor is there.
- **Mend.** Leave a case out of the register until its opening is paid for (each desk keeps `paid`), and add a test with a line approved and not opened.

### B2. The joint table (E1) has no row for six of the owners the checklist lists
E1 asks for "one table, one test" in which each of its rows "takes a stated part or none for a stated reason".
- **No row of their own or stated nothing in `shocks-table.test.ts`:** reinsurer, other banks, satisfaction, sold and led parts, processor. Rebuilding loans are not named either ("lending" speaks of shut offices). Named loans and foreclosed property are folded into "the bank's loans".
- **The insurer** has no row; it is held by a separate test, which is sound.
- **The game played** (`what.mts`) has an insurer without cover, an agency and 136 named loans. It has no led, titled or SBA loan, no property held one by one, no lease and no processor. For the 17 files in `NOTHING` the test only reads their import lines, as the handoff says.
- **Desks with books of their own** (asset-based, fund finance, warehouse, correspondent) take nothing. That is default 2 of unit 2's handoff, but the table is silent on them.
- **Proof that it matters.** In my copy the processor was given an outage in every month a storm strikes anywhere in the nation (`business.ts`, `platformsDown(...)`). All 52 tests of `shocks-table`, `-together`, `-suppliers`, `-once`, `-lines` and `-parts` pass. That is one storm costing an owner a part nobody states.
- **What is covered elsewhere:** sold and led parts (`shocks-parts`), other banks (`shocks-industry`), satisfaction (`shocks-offices`). For these a row naming the test would do.
- **I found no wrong cent behind the gap.** It is evidence that is missing.
- **Mend.** Add the missing rows, each with its part or its reason. Add one twin month with a processor in it, and one with a reinsurer that bears something.

## 2. Findings that do not block
1. **Two of the four lines newly made to stop have no test.** Taking `stopped` out of `sba.ts` or out of `mortgage.ts` leaves all 54 tests of six stage files passing. With the line out of `sba.ts`, `sba.test.ts` too fails only two tests, as it does without the error (the two in the brief's known list). `errors.json` has the servicing and processor cases, not these; `failing.mts` prints and does not check. D4 is q2's row; I pass it on.
2. **Seven more kinds of line stay suspended after the company is back**, until the player orders a restart: insurer, underwriting, securitization, swaps, syndications, community and title.
   - Handoff default 1 names six others and says the rest start again by themselves.
   - Played for the insurer (`supp.out`): the core's provider fails in month 50 and is back in 52; the insurer is still suspended in month 54, its premium stopped.
   - The rule is inherited. What is wrong is the words: the alert says the line takes on nothing new "until a successor is in place", and the insurer's log line names every cause but this one.
   - Any group with such a line meets it when its core fails, 1% a year, or when a storm shuts the main office. Mend: correct the default and the two sentences.
3. **A platform that fails in month 0 costs $10,000 whatever its fees** (`m0.mts`), because no month's fees have been paid yet. Three months of the first month's fees would be $18,163 for the core and $20,568 for origination. About 0.25% of games. State it as a default, or use the coming month's fees.

## 3. What I checked and found right
| What | How | Result |
|---|---|---|
| Storm month of a group (bank, insurer, agency, parent), two seeds, three storms | Twin with no storm, every posting differenced (`group.mts`) | Only the sources the table names move |
| Insurer's storm loss | My own sum: damage × property premium in force × 140 × 60% | $253,270.64 exact; two storms in one month in one county, $419,352.08 exact |
| Agency | Contingent commission by county and carrier | None on the struck county, base commission untouched |
| Parent | Pickup of the agency and equity method of the bank | Each once, equal to the child's loss |
| Reinsurer | A year of cover signed, four storm months (`cover.mts`) | Reads the one list. Storm of $537,569.96 over a $500,000 retention: nothing borne at a first estimate under it, money collected later. The collection was not followed to its last cent |
| Core, digital, origination fail in a group | Twin (`supp.mts`) | Three months of last month's fee to the cent ($51,784.74, $13,881.15, $27,302.04), one entry, one mark, one shock. Tax and equity follow; nothing in the insurer, the agency or the months after |
| A company only an affiliate names | The agency's carrier | The bank pays nothing; the agency stops and starts again |
| Processor on a shared platform | Contracts reckoned by hand (`proc.mts`) | Core: credits $5,620.65, repair $152,676.50. Digital: $4,041.00 and $152,694.00. Exact and once. Origination: nothing. No second outage in the six months after; its clients are billed as before |
| Half or more of the home county gone, for a **group** | 70 months, a storm destroying at least half each time, suppliers failing at 20% a year (`half.mts`) | Counties destroyed 53%, 100% and 90%; the insurer is taken over in month 82; the bank fails by its own figures in 114. Every ledger sums to nothing, no figure under nothing, every save reopens the same, no forecast changes the game |
| Desks' own books and the storm's late loans | Read (`delinquency.ts`, `clearing.ts`) | Their balances are outside the pool and are not struck by accident |

GitHub's result (end of the brief) was read, not repeated. The 77 moved tests are the known class and no finding; neither blocking point is among what those runs check.

## 4. Not covered
- The combinations with a run, a fraud, a recession or a consent order: the stage's tests were read, not replayed. The insurer's takeover I played.
- A led, titled or SBA loan in a group's storm month (the early review and `shocks-parts` have them alone).
- Two insurers in one group; a group at the size where the parent's own capital rules bind.
- The supplied data, speed, screens, the full suite, and q2's rows.

**FAIL**
