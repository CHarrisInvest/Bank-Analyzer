# Stage 33, q1: recheck of correction round 1

Candidate `side/w33g`, tree 1c62d6b6, not edited. Copies, scripts and outputs are in `s33/q1/g/`. Run a script with `pnpm --dir <copy>/denovo exec tsx SCRIPT <copy>/denovo`.

**Verdict: FAIL, on one point the round itself caused.** Both of my findings are mended and no cent is wrong. But four older tests fail on this tree (section 1), and three of them need more than new figures.

| Point | Result |
|---|---|
| B1, a line approved and not opened | **PASS** |
| B2, the joint table | **PASS** |
| Merchant line's months | **PASS** |
| Alternate carrier's default | **Sound as a default** |
| Older tests: only figures changed, notes true as written | **PASS** |
| Older tests: pass on this tree | **FAIL**, 4 tests in 2 of the 17 files |

## 1. Blocking: the older tests were set before the register changed
- **What.** The 17 files were set again on f040d11. The round then put an agency's alternate carrier in the register. In the seed `APPLICATIONS-1` the carrier `second` fails in month 35 and is back in month 39 (`seed.mts`), so the agency stops there. The older-tests paper says "no other company fails in any of them". That was true of f040d11 and is not true of this tree.
- **Proof.** I ran all 17 files: 15 pass (`older.out`, `older2.out`). With the alternate carrier alone taken out of the register in my copy, `agency.test.ts` (29) and `equipment.test.ts` (16) pass whole. The engine does what it should; the tests are out of step.

| Test | What fails | New figure enough? |
|---|---|---|
| `equipment`, "reconciles Batch A through runoff, an unfunded obligation and its cure" | unpaid 25049499 is now 22767681; it stops there, so later figures may differ too | Yes, as far as seen |
| `agency`, "serves simultaneous trust, wealth, brokerage and insurance…" | the queue should be 0 and is 16.005 | No: the check is that nothing waits |
| `agency`, "applies a separately signed replacement license…" | the restart in month 36 is refused, since the carrier is down | No: the scene cannot go on |
| `agency`, "independently reconciles every quote…" | stops with "Missing signed book" | No: there is nothing left to reconcile |

- **How often.** Every run of the suite. I ran only files on the older-tests list and `title-company-with-community`; GitHub's run will show whether there are others.
- **Mend.** Do not write 16.005 in place of 0, nor drop the restart. Give that bench an alternate carrier whose name does not fail in the seed, or play the bench without failing companies, as `bin/abl.ts` now does. Then set the figures again and correct the paper. The brief says the owner's leave covers the asset-based bench and the syndication scene. A change to the agency's bench is a third and should be named to the owner.

## 2. My findings, again by my own cases
**B1, PASS.**
- My case of an $80,000 servicing line approved and never opened: its partner is not in the register, so it is not drawn and costs nothing (`unpaid.out` stops because the company is no longer there to fail).
- In the month of the launch the price is paid once and a failure drawn that month costs nothing; the company counts from the month after (`launch.out`).
- All 22 worked examples of `failing.mts` give an opening month for every line they hold, add-ons too (`opened.mts`), so no opened line in them is left out by mistake.
- Taking the rule out fails `shocks-proof`.

**B2, PASS.** Every owner of the checklist now has a row, a test it names, or a stated nothing, the desks with their own books among them. The processor given an outage in every storm month, which passed 52 tests before, now fails two. Taking the stop out of `sba.ts` or `mortgage.ts` now fails one each.

My own twins (`q1-twins.test.ts` in `tree2`, `twins.out`, `reins.out`; another seed for the reinsurer):

| Twin | By my reckoning | Books |
|---|---|---|
| Reinsurer, storm first put at $1,524,612.80, $500,000 kept | reinsurer bears $1,024,612.80 | the same; the insurer and its parent bear $500,000.00 |
| Reinsurer, second storm two months later, $1,731,960.91 | $1,231,960.91 | the same over the twin; again $500,000.00 left |
| Processor, three storm months, up to 13% of a county destroyed | nothing | no cent differs in its books, no outage; the next month is the same too |
| Credit led, $12.3M, a sixth kept | strike's month: no principal moves; then a sixth of each loss | $2,014,782.09 to $742,017.52 beside $12,088,692.56 to $4,452,105.13, to the cent |
| The same with a part sold by title, two fifteenths kept | the same share every month | 38 changes of balance followed, each to the cent |

## 3. The merchant line in money (`merch.mts`)
- The core's provider fails in month 15 and is back in 18. In month 15 the line earns $1,272.47 and wins 19.24 clients, exactly as its twin. The only difference in its books or the bank's supplier entry is the failure's $25,497.81, once. It is suspended at that month's close.
- Months 16 and 17: revenue nothing, restart refused. Month 18: its statement is settled and what was held for its clients is released. Month 19: it works again.
- So a merchant line loses one month more than its company is down, because its statement is settled first. That is its inherited rule, and default 1 now says so.

## 4. The alternate carrier's default
Sound. D2 says one failure stops every line that uses the company, and the terms name both carriers. It is hard on the player: a carrier with a quarter of the business stops all of it, and an agency with two carriers stops for a carrier about twice as often, 2% a year instead of 1%. The default is logged with its other course. I would have the record state that doubling.

## 5. The older tests as written
- By script over all 17 files (`older.py`): only figures differ. No assertion was dropped, no bound or tolerance changed, and every old figure in the notes is the one that stood.
- "Loan origination provider 1" fails in month 0 and is back in month 2, as the notes say; neither other platform fails in 200 months.
- `syndication-conditions` now expects one cent where nothing stood. It is still exact, and the test still proves the six effects to the cent.
- `community-readers` (−0) and the 4.99 times in `syndication-reconciliation` are as described and weaken nothing.

## 6. Not covered
- Why the three largest figures moved: read, not traced again.
- The changed save check (q2's), the supplied data, speed and the full suite.

**FAIL**, on section 1 alone.

---

# Closing note: the agency bench's second carrier (candidate `side/w33h`, tree da7a7c05)

**Verdict on the difference: PASS. Section 1 is mended, and with it q1's part passes.** This stands over the FAIL above, which was for tree 1c62d6b6.

- **The difference.** Three files and nothing else: `bin/agency.ts`, `agency.test.ts` and `shocks-lines.test.ts`. No engine code, no config, no expected figure.
- **What changed.** The bench's alternate carrier is `other` in place of `second`, with the same share and end. In `agency.test.ts` the name changes in four places; the one assertion among them (`flow.placing`) is as strict as before. The queue that must be 0, the refused and then accepted restart, and the quote check stand as they were.
- **The reason given is true.** In that seed `second` fails in month 35 and is back in 39; `other` and `first` fail in none of 200 months (`h/seed.mts`).
- **The case that must fail is kept.** `shocks-lines` signs `second` for itself, with the same terms, and still shows the line stopped by its alternate carrier.
- **Run in my own copy:** agency, equipment, `shocks-lines` and `title-company-with-community`, 80 of 80 pass (`h/run.out`).

Two notes, neither blocking:
1. The older-tests paper should still say why the carrier was renamed: its "no other company fails in any of them" holds again only because of it.
2. I did not see the owner's answer itself. A search of the scratchpad for `owner-answer-agency-carrier.md` ran out of time without finding it, so I take the approval on the coordinator's word.

**PASS**
