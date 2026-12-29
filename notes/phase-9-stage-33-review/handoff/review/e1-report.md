# Stage 33, units 1 and 2: early review (e1)

Candidate `side/w33b`, tree 53308197. Reading began on w33a; the two differ in how the storm tables are built and in one new test, checked by diff. `shocks/damage.ts` is the same in both, so the one probe run on w33a (cover.mts) stands.
Scripts are in `s33/e1/src/`, outputs in `s33/e1/*.out`, my copy for deliberate errors in `s33/e1/copy/`. The candidate was not edited.

**Verdict: FAIL, on two points.** I found no wrong cent in what units 1 and 2 add. What fails is that the checklist's evidence for led, titled and SBA loans is missing (B1), and that its line "interest missed = paid" is not true and no one has said so (B2). Both can be mended in one short round.
The allowance question is not blocking. It is the owner's (section 3).

## 1. Blocking

### B1. C3 asks for led, titled and SBA loans, and for named loans' own draw. Nothing tests them.
- Checklist C3: "a sold or led part tells its holders once"; evidence "County hit and not; led, titled, SBA". No test in `shocks-*.test.ts`, no line of `errors.json` and no order in `storms.mts` has such a loan.
- Proof, one error at a time in my copy, with 7 stage test files (46 tests: credit, forecast, offices, once, off, money, industry). `shocks-draw` and `shocks-save` were not in that run; neither has a loan in it.
  - `game/month/credit.ts` 78: the led path (`retained.act.credit`) is given no storm. **All 46 pass.** A bank with one led credit would then have none of its loans made late by a storm, and no test would say so.
  - `bank/material.ts` 591: every named loan struck goes to real trouble, instead of one in ten. **All 46 pass.**
- The code itself is right where I played it:
  - A led loan in a struck county, once cured and once charged off (`led.mts`). The participants' loss is 7.0000 times the piece's, as placed to kept, once.
  - A part sold by title (`parted.mts`, a business loan). The title falls by 0.6667 of the piece every month through default and collection.
  - An SBA desk with sold parts, struck twice with the damage forced (`sba-hit.out`). Every invariant holds and the save opens.
- How often: any bank that leads or sells parts of loans, in every storm in its counties.
- Mend: one test each for a led loan, a titled part (on real property if possible) and an SBA loan, struck and followed to its end; one for the named loans' tenth in trouble; the two errors above added to `errors.json`.

### B2. C2's evidence "interest missed = paid" does not hold: about half is never paid.
- Twin games with only the late part on, none in trouble, a tenth of the home county destroyed, $8.15M of loans struck (`interest.mts`): interest not earned while they stood missed is $83,864, and $44,797 is paid on catching up. That is **53%**; $39,000 is lost for good.
- Cause: a cure pays one month's interest however long the loan stood missed (`credit/delinquency.ts`, `curedInterest += back * monthly`; `material.ts`, `back(1)`), while cures run at 50% to 60% a month, so loans stay about two months. The led loan shows it by itself: two months behind, one paid.
- The rule is inherited, and against its own record (24 §7: "when it catches up it pays what it missed"). In calm months it is a few hundred dollars. The stage makes it show, and `shocks.json` says struck loans "catch up with their interest".
- The builder's test (`shocks-credit.test.ts`, "catch up with the interest they missed") looks at the first month's cures alone and allows 35%. The handoff does not mention the shortfall.
- How often: every storm that makes loans late. Size: about half a percent of the loans struck; 0.09% of all loans at a tenth destroyed, far less in an ordinary storm.
- Mend: do not change the inherited rule here, since games with storms off must equal the base. Record it as a known departure for the coordinator or owner to accept, beside the allowance, and make the test exact (one month per cure, and the total not paid stated).

## 2. Findings that do not block
1. **Allowance on loans one payment behind.** Section 3.
2. **`cover` is a ratio fixed on the day of the storm** (`damage.ts` 107, `loan-book.ts` 740). It is exact then, and drifts as prices move. Loss on default, engine against the loan's own collateral, a fifth of the cohort struck, prices then down 25%:

   | Kind, destroyed | Struck loan | Untouched loan |
   |---|---|---|
   | Home, 5% | 62.2% v 61.8% | 60.9% v 61.0% |
   | Home, 20% | 65.8% v 64.1% | 60.6% v 61.0% |
   | Home, 50% | 73.0% v 68.8% | 60.0% v 61.0% |
   | Construction, 50% | 77.4% v 70.8% | 52.2% v 59.2% |

   Only banks in two or more counties with named loans; 5% or more destroyed is 7 of 299 county strikes a year. The rule is better than leaving `cover` alone. **I accept it**; record the drift.
3. **The odds of a named loan still follow the cohort's collateral** (`credit/losses.ts` 120). `cover` mends the loss, not the odds, so a named loan in an untouched county has higher odds: 1% at 5% destroyed, 3% to 8% at 20%, 9% to 23% at 50% (a fifth of the cohort struck). This departs from M3 ("struck only there") and the handoff does not say so. Mend: carry the same correction to the odds, or log it.
4. **Lower collateral raises the odds as well as the loss.** This is the inherited shortfall term, and the handoff's table says so. It is how the model answers any fall in collateral (07 §7.1), not a fourth add-on. I accept it.
5. **Two records of where loans are.** Named loans get a county by number of offices (`month/lending.ts` 277); the pool is struck by the county's share of the market's loans (M3). In an invented bank with two counties the engine strikes 0.79 to 1.79 times what the county's own record holds (`named1.out`, `named2.out`). Nearly all of it is the inherited disagreement: the pool is about 3% of those kinds. The handoff's "taken out of the pool's part" is true of the amount, not of the county weights. Log it.
6. **The mark on months of a given economy.** Confirmed: a save with all its storms cut out and their months marked opens (`given.out`). Sixteen months on the county holds $4,763M of deposits instead of $4,486M and the bank $58.1M instead of $56.5M. It hides aid still to leave, rebuilding and shut offices; money already posted stays. A row cut out with no mark is refused. **Acceptable**: it takes tampering and harms only that player's game. But "nothing else in a save proves the month" is not so where the bank was hit: its journal still holds `operations.storms` for it. Refusing a mark on such a month is a cheap guard. The app never calls `playAlong`, so no player's own save carries a mark.
7. **A shut office improves the convenience part of satisfaction** where the bank has fewer offices than usual (−0.78 to 0 while shut, `twin.out`): the county is skipped (`satisfaction.ts` 377). Small, one to three months. The outage shock itself comes once.
8. **Two more errors no stage test catches**: loans on securities struck (the handoff's default 2), and a forecast that drops the storms of a queued office's county (`loop.ts` 637). Add a line each.
9. **Words.** `shocks.json` gives "a closed employer" as one reason for the 3× late share, which is the jobs cause (M4). `damage.ts` 106 has a branch for SBA severity that cannot be reached: only 7(a) loans carry it, and they are not on real property. The office alert speaks of clearing up even when nothing shut.

## 3. The allowance on loans one payment behind
**It is so.** `chargeOffOdds` gives a missed payment odds of nothing, and the lifetime pass takes such loans out of what is performing. I rebuilt the month's allowance from the books (it matches what is booked to 0.01%), then again with those loans counted as paying (`acl.mts`; invented market, home county struck in month 18; $42M of loans, $25.2M of capital):

| Destroyed | Missing, strike's month | A month later | Two months later |
|---|---|---|---|
| none | 0.6% of the allowance | 1.3% | 1.2% |
| 1% | 2.1% | 2.3% | 1.4% |
| 3% | 4.2% | 3.6% | 0.9% |
| 10% | **19.9%, $304,000** | 12.7%, $234,000 | 1.4% |

The builder's 24% is a fair upper estimate; I get 20%.
- **Against the spec it is wrong.** 07 §9 reckons on the whole balance times its remaining lifetime odds. A borrower who catches up can still default later, so such a loan needs about what a paying one carries, and lifetime reserving asks for no less. 24 §7 records the inherited rule as "the share of its stage that goes on to be charged off", which leaves the later default out.
- **What it does in a storm.** The allowance still doubles at a tenth destroyed ($0.73M to $1.53M) and the rest comes within two months, so it is late, not lost. $304,000 is 1.2% of capital and about a third of that month's provision. By itself, falling behind even lowers the allowance on 10 of 39 loan kinds (office −0.6%, SBA −2.4%, FHA/VA −5.8% at 3% destroyed, `bykind.mts`), because nine struck loans in ten then carry nothing.
- **How often it matters.** 5% or more destroyed is about 7 of 299 county strikes a year; at the likely default home, about once a century.
- **Judgment.** Not a fault of this stage: C5 is met (the allowance follows from C1 to C3, no overlay). A fix for storm months alone would be the overlay the checklist forbids; a fix for every game moves the base. **It is the owner's to decide, as a change of its own.** I recommend reserving loans one payment behind like paying ones. Put it to the owner before the stage lands, and state it in the record.

## 4. Verdict by row
| Row | Verdict | On what |
|---|---|---|
| A1 | Pass | 300 years drawn from the shipped odds: 295.2 county strikes a year against 298.8 from the raw columns, 7.04 against 7.2 of 5% or more, by hazard; largest county 3.2 standard errors off |
| A2, A3 | Pass, by reading and the stage's tests | |
| A4 | Pass | By hand: +5.0000 points and ln 0.9, fading at the county's own rates; the other county moves by people alone |
| B1 | Pass | 44 months by hand: ninths in, 27ths out, less what people leaving take |
| B2, B3, B4 | Pass | Stage's tests read; invariants on in every game I played. Rebuilding once |
| C1 | Pass | |
| C2 | **Fail** | B2, and the named tenth in B1. A loan late already is not struck again |
| C3 | **Fail** | B1 (untested); right where played |
| C4 | Pass | Code followed and stage's tests: written down once; a later sale is at the lower value |
| C5 | Pass | Rebuilt to 0.01%; section 3 for the inherited rule |
| C6 | Pass | 208 plays of every office order given 0 to 7 months before a strike, and close, sell, move and remodel with the strike in the month before, of and after: the entry is my own reckoning each time. $69,351.76 by hand, exact |
| E1, in part | Pass | Every ledger difference of the strike's month traced by source (`twin.out`). Two storms in either order, or one of their sum: no account differs by a cent |
| E2, in part | Pass | Storms together played; recession, fraud, run and order not played |
| E3, to 48 months | Pass | Half the home county destroyed: bank alive, cash positive, no figure under nothing |
| F1, F2, F4, F6 | Pass as far as these units go | A forecast repeats no storm. It is far above the game in this market with or without one, which is inherited |
| F3 | Pass, by reading | Replays draw nothing. Where a mark is written the state's hash differs, as the handoff says |
| F5 | Pass | Finding 6 |
| F7 | Pass | Twelve tables took 1.29 s here under load. About a second on the first save opened is acceptable; it proves everything |
| G1 | Pass on what I read | |
| G2 | Not mine | The coordinator reports off = base at 24 and 120 months and every fixed check passing with storms on |
| G3, G4 | From the GitHub run | |

## 5. Not covered
- No game on the supplied data, no whole suite, no calibration, no browser.
- A titled part on real property with `cover` above 1 (no bank took the part in the invented market).
- An SBA loan in a game with county markets (none is lent there): the damage was forced.
- A storm beside a recession, a run, a fraud or a consent order; a failed bank and its buyer (stage's test read, not repeated).
- Speed against the base.

**FAIL**
