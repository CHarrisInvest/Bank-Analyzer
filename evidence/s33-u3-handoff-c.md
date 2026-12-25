# Stage 33, unit 3: suppliers, partners and the joint table — handoff (for the stage's one full review)

Branch `claude/phase-9-stage-33`; measured from f5e8101 (tree 096584692286b4a8163e3373b72e16d9537cc780). Read `s33-u1-handoff.md` and `s33-u2-handoff.md` first. The owner said "Start now" to unit 3 in this session's chat, 25 December 2026.

## Correction round 2, 25 December 2026: tests only
Measured from 87d371ad. No source, config or figure changed. The title in `shocks-proof` is the coordinator's.

**The eight points**, each with an error of its own in `errors.json`, seen caught with its rule alone taken out:
1. `shocks-projection` (new, 7 cases): the money comes in ninths and goes in twenty-sevenths, the bank with its share; the loans to rebuild, a thirty-fourth of a quarter of the damage a month, the bank with its share. The money and the loans of the county are reckoned by hand from the damage; the bank's share is measured apart from the projection, on the game's own cleared markets.
2. The same file: a struck county the bank is about to enter grows as the calm twin's, but for the county's part in the nation; deposits and loans after 34 months within 0.5% below and 5% above.
3. The same file: a bank shut for three months lends nobody anything in a projection until it opens, held beside the same bank with every product closed.
4. `shocks-offices`: seed `DRAWN-1`, months 13 and 38: shut, and nothing asked, in the very month.
5. 6. `shocks-offices`: a cash machine repaired and not cleared; a county with a loan office alone.
7. `shocks-credit`: a loan, and a property, in a county where the bank is not.
8. `shocks-lines`: sponsor bank, fund finance, asset-based, warehouse and correspondent, each beside its twin.

**Every line changed outside `src/shocks/`, taken out alone.** 84 more errors, by what the line does:
- money and loans of a storm in the clearing, in the clearing of shared loans, in the projection (24 with those above): eight got through at first and have tests now: rebuilding loans in the game's own clearing and on both roads for shared loans (three); what marketing brings in a month with a storm's money or loans in it (four); a drawdown larger than what moves, in a projection.
- the bank's own loans, offices, losses, satisfaction, alerts; the regional step; the economy's step; saves; the agency; the insurer: two got through and have tests now: businesses' satisfaction when offices shut, and the other banks' missed payments (the test asked only where there were any).
- the 37 places that ask `interrupted` and had no error of their own, each put back to the bank's own incidents: held by one test that no file of `src/businesses` reads `incidents.tail`. It shows that each asks the one question, not what each then does; what each desk does is in `shocks-lines`.
- four that no test can tell apart, and are not in `errors.json`: `mayStrike` (saves drawing in months where nothing can strike); the storms' model handed to the check of a worker's copy, which is not asked for them; and the count of loans newly behind, in the pool and one by one, which nothing in the game reads.
Not tried: declarations and types, comments, and the inside of the rewritten `eachStrike` but for its kept index (compared bit for bit with the old one in unit 1).

`errors.json`: 208 in all, 99 new, each finding its line. All 99 were seen caught on the code as it stands, ten of them after a test was added or made stronger; the 109 older ones were not run again.
Run: seven of the eight `shocks` files changed (all pass; in the eighth, `shocks-proof`, one title alone changed), types and lint. Not run: the other files, since no source changed.
Logged for Stage 34, not mended: a swap dealer can fail by its own draw and again as a supplier (`customerSwaps`, `swapOffice` are not in `OWN_DRAW`).

## Correction round 1, 25 December 2026 (the full review of f040d11)
No figure of `shocks.json` changed (sha256 as below).
1. **A line approved and not opened relies on nobody.** The register counts a case once its opening is paid for (`openedIn`: its desk, or its place in the desk it is an add-on of). `shocks-proof`: approved and not opened, six months at the highest odds, nothing; opened, a quarter of what was paid.
2. **The joint table** (`shocks-table`) has 18 rows of owners and 30 desk files that take nothing, each with its part or its reason; loans kept one by one, foreclosed property, led credits, titled parts and guaranteed parts stand by themselves. Five games are traced to the cent: the group; a reinsurer that bears something (the insurer is left what it keeps, to the cent); a processor at work (nothing moves, no outage); a credit led; the same with a part sold by title. A row no journal of these shows names the test that holds it, and the table checks that the test is there.
3. **An agency's other carrier is in the register**, and each carrier counts while its appointment stands. Default 9 below: either one's failure stops the whole line.
4. **A failure that cost nothing cannot be left out of a save.** For the platforms, and each company of a line in force and opened before the month, the draw itself is asked for the months that can still last. Months on a given economy say what they set aside (`shocks.spared`). `shocks-proof` plays 40 months at 70% a year in four games: two lines with one company signed, opened, renewed, closed and restarted at random, given months among them, a save and a load each month. What stays unproved: where an earlier draw may still have had the company down, a missing row is let pass (no good save may be refused); a company of a line closed since; and a month falsely marked as given, as with storms.
5. **The month of the failure is worked.** The check at the lock and the calendar asks about the month under way, the close about the next. Merchant, sponsor bank, fund finance, asset-based and warehouse, each by a supplier and by the head office: the same revenue as the twin in the month, suspended at its close, and nothing left to suspend for after one month down.
6. **Thirteen desks more in `shocks-lines`**, each beside its twin; an error for each. `equipment` is held by the rents it goes on collecting.
7. **Words**: default 1, the alert and the insurer's line.
8. A default to log: 10 below. 9. Blank lines at the ends of files gone.

Deliberate errors: 24 new, 109 in all. The 24 and the eight whose line this round changed were run on this code: 30 were caught at once, and two after a test was made stronger (a merchant line's own standstill; a booked failure of a line closed since). The other 77 were not run again; each still finds its line.
`probes/failing.mts` now begins to save in the tenth month after the odds are raised, since a save proves its failures by the odds: give it 20 months or more (22 if none is given).
Off = base, run again: with both switches off, state hashes at four months and a 24-month forecast equal phase-9's (41129b2).

## What was built
1. **One question for "is this line interrupted"** (commit 38a6595, by itself): `interrupted(s, id)` in place of 55 reads of `incidents.tail` in 24 files. All 30 `--*-example` outputs are the same bytes as on the base.
2. **Who relies on whom** (`shocks/companies.ts`): read from signed terms every time, never kept. The bank's three platforms ("Core provider 1", "Digital banking provider 1", "Loan origination provider 1"), a partner's route on any line, and the company each line's own terms name. `reliance` places every one of the 60 lines of the catalog: names somebody, partner's route only, draws that failure itself, or nobody (with the reason). A test holds the whole catalog to it, so a new line without a place fails.
3. **One failure** (`shocks/suppliers.ts`): each company has its own draw, by its name (events stream, from 2^31 up, above every small number). It fails once for everybody: one loss (`operations.suppliers`, to 8395), one outage to customers, one mark on `thirdParty`, one red alert (`supplierFailed`). It is down from the month after, for one to three months; every line that names it is stopped, and no other; the core's provider stops them all. A successor takes over on the same terms and the line goes on by itself.
4. **The head office shut by a storm** stops the lines too, kept as `shocks.headOffice` since the main office may be moved meanwhile.
5. **Lines that never read an interruption** (mortgage, SBA, servicing, processing) now stop for a supplier or a shut head office: reason "Supplier down or head office shut". Those four still ignore the bank's own incidents, as before; left alone.
6. **The processor** (Stage 32): when the core's or the digital platform's provider fails, that month is its outage, by its own rules and contracts, in place of its own draw (`outage[0]` set to 0): never two.
7. **The agency's contingent commission**: what it places in a county struck that month does not count towards it (`inputs.struck`, held to the record on load).
8. **Convenience**: in a county where any office is shut, all count as open (`satisfaction.ts`), so one opened meanwhile lowers nothing.
9. **The joint table** (`shocks-table.test.ts`): one storm month of a group with an insurer and an agency beside the same month without it. Every cent by which the bank, insurer, agency and parent differ is traced to one row; taking any row out fails.
10. `engine.shocks(state).suppliers`: who relies on whom, which lines, when back. `--shocks-example` has a `together` part.

## Config: frozen before any result
Block `suppliers` added to `macro/shocks.json`; no earlier figure moved. sha256 **baa67019be2460b4bea8ceffbff470d9743775f22485f7644eee7fe1164b2da3**.
1% a year each; down one to three months, each as likely; costs three months of a platform's fees, or a quarter of what the lines paid to open with a line's company, $10,000 at opening prices at the least. `drawn` false draws none.

## Off = base
With `suppliers.drawn` false: hashes of a stormy game with an insurer over 20 months and its 24-month forecast equal the base's; and `save.test.ts` (the pins at 24 and 120 months), `economy-game`, `sba`, `agency` and `business-service` pass untouched. Points 4, 7 and 8 are not behind that switch: they need a storm that shuts the main office, or strikes an agency's county, or an office opened beside shut ones.

## Inherited tests and examples that move (none edited but the one named)
All by a supplier failing in the seed, and all pass with suppliers off:
- `save.test.ts`, golden hash at 120 months (24 months is unchanged): **needs a re-pin at landing**.
- `sba.test.ts`, two tests (a right worth 8 and 48 cents less); `agency.test.ts`, "independently reconciles every quote" (cost 0.1%); `business-service.test.ts`, "pays staff, steps…" ($1.33).
- `--abl-example` stops with "Missing abl draw": in that game a provider fails in the first month, and the $10,000 leaves the bank just short of the free cash its launch needs. The other 29 examples run.
**The usual test seed has a provider fail in month 0**, so the full run may show a few more pinned cents. To tell one from a fault: set `suppliers.drawn` to false in `shocks.json` and run it again. Recommendation: re-pin them once at landing, and give `bin/abl.ts` a little more opening cash.
- `insurer-catastrophe.test.ts`: the one test you named now plays with the nation's storms off; nothing else in the file moved. It passes, all ten.

`--*-example`: 26 of the 30 move for the same reason (business, group, loan-market and mortgage do not).

## Defaults taken, with the other course
1. **Some lines start again by themselves** when the successor is there: mortgage, SBA, servicing, equipment, processing, treasury, cards, trust, wealth and the agency. The others are suspended by rules they had before, as by any interruption, and ask for a restart, refused while the company is down: sponsor bank, fund finance, asset-based, warehouse, correspondent, merchant (after its statement is settled too), insurer, underwriters, title and settlement, community development, syndications, swaps and securitization. Other course: every line starts again by itself.
2. The digital and origination providers stop no line; they cost the bank, its customers' patience and, for digital, the processor's outage. Other course: origination stops the lending lines.
3. A company only affiliates name costs the bank nothing and marks nothing; the lines stop. Other course: charge the affiliate.
4. "A quarter's fees" of a line's company is a quarter of its set-up price: no contract states a running fee in one place. A company named without a price costs the least.
5. A supplier fails in games with fixed rates too, and in none that follows a given economy, nor in a projection. One that is down stays down in a projection.
6. The licensor of the processor stops the processor; it is not its clients' outage (only the two shared platforms are).
7. The alert is red whoever fails.
8. Successors named in a run-off (a lease servicer, a trustee's successor) are not in the register: only what the line's terms name.
9. An agency with two carriers stops whole when either fails. Other course: only what is placed with the one that failed stops, and the whole line when no carrier stands; it changes how policies are placed, renewed and checked, and is no small change.
10. A platform that fails in month 0 costs the least, $10,000, since none of its fees has been paid yet. Other course: three months of the first month's fees ($18,163 for the core, the review's figure).

## Who takes nothing of a storm, and why
Servicing and trusts' loans (others'), leases (through the credit cycle), community holdings and funds (insured to their lenders), trusts and wealth, swaps, title and mortgage (through closings). The test holds their files to reading nothing of a storm but `interrupted`; it is a check on the code and not a played game of each.

## What was run
All 38 new deliberate errors are caught; two got through at first, and each got a stronger test (a projection in a game with fixed rates; an agency's struck counties hidden in a save). The other 47 were not run again, but each still finds its line.
New tests: `shocks-suppliers` (12), `shocks-lines` (5: equipment, agency, cards, servicing, and a restart), `shocks-table` (14), `shocks-together` (9: two storms, storm with supplier, frauds, run, recession, consent order, insurer's takeover, half the home county gone and 48 months twice); one more each in `shocks-save` and `shocks-offices`. All twelve files other than these pass.
Inherited files run: satisfaction, premises, customers, save, insurer-catastrophe, game, economy-game, incidents, technology, agency, sba, servicing, mortgage, six data-services files, supervision, business-authority, business-service, insurer-support, config/shocks. The failures are those above, and one time limit in insurer-support under load (it passes alone, all 53, in 142 s).
Speed: 60 months in the invented counties 19 to 25 ms a month here against 21 to 28 on the base, a 36-month forecast 304 to 354 ms against 316 to 402, other work running beside: no slower.
Not run: the whole suite, browser tests, supplied-data games, calibrations.

## Probes
`probes/failing.mts TREE LINE [ODDS] [MONTHS]`: a line opened as its example opens it, companies failing at 60% a year, checks, a save and a load each month, and every order tried on a copy in each month a company is down. All 22 kinds of line played whole for 14 months, and again for 8 with the orders. Only `runoff` was ever accepted there; a restart is refused while a company is down and taken after (`shocks-lines`). Before the fix it found the platform's fee taken for dollars (100 times too much).
`probes/errors.json`: 38 new errors, 85 in all; one older one reworded for the changed line.

## Found and left alone
- `tail` and the four lines of point 5: an incident of the bank's own does not stop them. Inherited.

## Texts for the records of the whole stage
**Design log (§7), entry.** Stage 33, shared shocks. Built: the nation's storms strike every bank's counties (jobs, income, deposits, demand for rebuilding, other banks' late loans); the bank's own loans, property and offices; outside companies that fail; one table of who takes what. Config: `macro/shocks.json`. Deviations: C2, a loan that catches up pays one month's interest however long it was behind (inherited); M3, a named loan's odds follow its cohort's collateral; no reserve on loans one payment behind, to change first in Stage 34 (the owner, 25 December 2026). Left out: small storms, title and mortgage losses beyond closings.
**STATUS.** Stage 33 built; full review and landing next. Owed: the screens of Stage 35 (suppliers and struck counties; `engine.shocks` serves both), the reserve change first in Stage 34, the re-pins above.
**OWNER_DECISIONS.** The defaults of the three handoffs, by default; "Handle as recommended" (the reserve) and "Start now" (unit 3) as the owner's own.
**README.** `--shocks-example`: one storm for three years, two years as drawn, and a storm with a supplier in one month.
**SAVE_VERSION and RULE_VERSION**: the save has new optional keys (`shocks.headOffice`, `shocks.suppliers`, an agency month's `inputs.struck`, a new alert) and games play differently: raise both once at landing.
