# Independent review w2 — Stage 29 (insurance underwriting): authority, lifecycle, saves, pool, who decides, config, tests

Candidate `side/w29` (tree-d), never edited. Rows: A1–A3, B4, B5, C4, E1–E4, E6, E8, F, and the recheck of `rB-report.md` 1 and 2 with round 2.
My expectations came from the checklist, 12 §3 row 31, 06 §4.4, 10 §7.1–7.2, 26 §4, the three owner's answers and the code. Handoffs and design were read after the first pass over the code.
Paths are under `denovo/packages/sim/src/businesses`. My probes: `s29/w2/pr`; logs beside them; experiment copies `w2/copy` and `w2/mut`.

**VERDICT: FAIL. One BLOCKING finding, a missing test. I found no wrong figure and no order or save that breaks the game.**

## BLOCKING
1. **Nothing tests that a company under its state ends once it has paid everything (D2, E4; the owner: "it pays out its remaining claims"). Unit D.** insurer.ts:160 (`over`, second half: `paidOff`) and its twin in the save's check, :336.
   Break: `over=d.seized!==undefined&&broke(prior)`. Such a company then stays open for ever with nobody to pay and nothing to do. I made that change and ran the fourteen insurer test files that play a company (all but `insurer-book` and `insurer-storms`, which are pure): every one passes (`w2/mut.log`, `mut2b.log`, `mut3.log`). It is not in `errors.json`.
   The two existing tests of an end under the state both run out of money first (insurer-stress.test.ts:60 says so in its comment).
   The code itself is right. `pr/rich.mts`: four teams, one storm that leaves 69% of the control level ($9.95M of $14.42M), taken over in month 46; last claim paid in 92, severance and the vendor's month once in 93 ($454,800), ended in 94 with $3,311,127.50 handed over, nothing sent home, no order taken; saves, packets and continuations checked on the way.
   Repair: that case as a test, with a save of its last months.

## NON-BLOCKING
2. **Support without the standing is refused for some of the reasons the standing is lost, and two texts say otherwise. Unit D.** settle.ts:144, :235 (`safe`), powers.ts:66, selectors.ts:202 (guidance), row 9.29.41.
   `pr/support.mts`, `support2.mts`: a company short of its minimum, `capitalize` for exactly `cureOf`, each cause set by hand:
   | Why the standing is lost | Order | Settles |
   |---|---|---|
   | CRA rating; management or composite rating; formal agreement; the parent no longer well capitalized | accepted | yes |
   | Consent order on the bank | accepted in the month it lands, refused after the next close | no: "Pre-action capital or supervisory restriction" |
   | The bank no longer well capitalized (flag set by hand) | refused by the board | – |
   | The parent restricted (`review.restricted`: insolvent, plan deficient, second interval) | refused, "Parent restricted" | – |
   This is not blocking, because the owner's answer speaks of a signed, voted order "as at any other time", and these checks (the board, the bank's capital, the parent's restriction) stand at any other time too. But the bank falling under well capitalized is the plainest way to lose the standing, and the owner was not told that support stops there.
   Wrong as written: row 9.29.41, "an order on the bank's activities … does not stop it" (true of a formal agreement, false of a consent order); and the guidance, "While the standing is lost the holding company may still add capital to the insurer", with no exception.
   Repair: correct both texts, and put the exceptions to the owner under "For the owner". If the owner meant every case, `safe`, the bar and the board's vote must let exactly `cureOf` through.
3. **Seven more of my nineteen broken lines lived.** Lines a to d, f and g were run again against more insurer files and lived there too. Each lacks a test. I ran a (it works); the others I judge right by reading:
   a. powers.ts:69, the bank's order beside the loss of the standing (unit D). With `[STANDING_LOST]` alone a formal agreement would stop the support that 9.29.41 promises. Eight insurer test files run, all pass.
   b. corporate/valuation.ts:80, the marks on the insurer's bonds in the group's all-in capital (unit C).
   c. insurer-capital.ts:98, what is owed to reinsurers (2384) in the cash held for policyholders (unit C).
   d. insurer-validation.ts:155, a cover signed with a reinsurer that had already failed (unit C).
   e. insurer.ts:113, cover signed in a runoff with nobody left to cover (unit C). The clearing drops such a cover anyway.
   f. insurer-validation.ts:204, what a month without a draw expected (unit D).
   g. settle.ts:294, the estate in the trial of the month's other orders (unit D).
4. **Records to correct at landing.** (a) Sending home all that is left uses 9.28.28, whose row says every other line stays as it was: a 9.29 row must extend it to the insurer. (b) `probes/year.mts .8 .015` prints BAD. That is the probe's limit, not the engine's: `own.py` has no forced sale of bonds, and the difference in month 57 ($387,920.33) is exactly the par the engine sold to pay claims in months 56 and 57. The run should be named, or `own.py` completed. (c) The 9.29 rows, the log entry, README and STATUS are not in this tree yet; I could not check them.
5. **The Businesses screen follows a whole study at every reading** (selectors.ts:221, `insurerWithOutlook`): 115 ms for `engine.businesses` with one insurer at a load of about 4. Nothing of it runs without an insurer. No budget names it. For the screens stage: keep the outlook until rates change.
6. Nits. Deleting `finding` where it was false loads, as changing it does in months closed to policies (known). The `hire` month before the team comes, one cent of a storm's first estimate, and the size of a county where nothing is offered also load; all are stated limits or rounding, and decide nothing on the books. An order for the company and an order to end it in one patch are refused whole, though each is taken by itself in the right turn: say so in the guidance.

## Recheck of rB's two blocking findings and round 2, as landed
| Point | Verdict | Evidence |
|---|---|---|
| 1. An end after a hired team came | Closed | `followers` reads the first close with seats. Ends and conversions from lift-out saves: my pairs, GitHub's so far (1,954 in all routes, none bad), `insurer-ends` |
| 2. Size of the market in a save | Closed, within its stated limits | `insurer-ends` changes the pool of an open company four ways, with and without a regional economy, and each is refused; I read the sum (`otherSize`) and found no other way in. In a closed company one county still loads (`book.pool.1` ×2, taken over): limit of 9.29.53 |
| Bank's own agency | Pass | Refused; 06 §4.4 asks for collateral. It is a new refusal, so row 9.29.50 should be among those the owner is shown |
| Severance in two parts, once each | Pass | `rich.mts`, and the exits of my pairs |
| Three times surplus | Pass | Binds a rule and a department head, warns by hand once; both halves broken on GitHub, both caught |

## Per row
| Row | Verdict | Evidence |
|---|---|---|
| A1 | Pass | `insurance` is one profile's power, fhc_sub only, enforced in the schema and in `powers`; refusals at order and at settlement tested; agency and insurer give each other nothing |
| A2 | Pass | Plan, notice, license of six months, six or three turns, veto, stale consent, refusal, cancel, expiry; a short license run out, filed for again and answered in my own play |
| A3 | Pass | Loss of standing, license and capital each stops new policies, what is in force goes on, only a restart reopens. Finding 2 on support |
| B4 | Pass | Below |
| B5 | Pass | Player's bound, teams, formula; waiting once; three prices |
| C4 | Pass | Cover's last month, the lock at which it ends, a gap, a renewal, an end signed with it. Ending is told; no mode renews |
| E1 | Pass | Strict config; decision, view, projection, preview, example. No screens |
| E2 | Pass | Late, early and repeated orders refused; the trial of other orders counts the open month |
| E3 | Pass | Three routes, Buy a proposal, conversion to a partner formed, set up and writing beside the old company |
| E4 | **Fail** | Finding 1. No activity, overload, adverse, severance and termination once, money home only after discharge, a valued sale with no buyer and a valued conversion hold. Nobody waits for ever |
| E6 | Pass | Price rule and bond terms inside the player's; causes in the change list; no mode signs a launch, cover, capital, dividend, appointment or exit |
| E8 | Pass | Below |
| F1 | Pass | No forbidden function in the unit's files; numbers left in code are solver tolerances and display. Every figure has a reason in `source`; no real company named |
| F2 | Pass | The four Stage 28 hashes return without the eleven accounts (my own run). Every step is behind `entityBooks.insurers` or an empty list |
| F3 | Pass | Only the two save-version lines changed in inherited tests; accounts right before 1350 |
| F4 | Pass, with finding 2 | Hard gates read one by one. Besides row 31 and the owner's answers there are the minimum surplus (9.29.1, named to the owner in the answer on support), one first payment (9.29.7), home state (M1), and the bank's own agency (9.29.50) |

**Decision rows opened:** 9.3.3, 9.5.2, 9.15.14, 9.17.3, 9.17.4, 9.17.9, 9.23.15, 9.28.19, 9.28.28, 9.28.39, and design rows 1–54. They say what is claimed, but for finding 2 (9.29.41) and finding 4a (9.28.28).

## The pool, with sums of my own (`pr/pool.mts`, `pr/pool2.mts`, `pr/group.mts`)
- Agency, outside agents, both and neither, through churn, refusal, takeover, exit and a second application: 336 bank-months, eight seeds, 246 closes of an insurer. In every month: no county over its pool; one size of one market in both books; the agency's rows with the company's name equal the company's register to the cent; `placed` equals the month's rows; the commission on both books is one figure.
- Group statements, 30 months with an agency, cover, bonds and storms, 60 checks: HI 5.d.(4) is premium less cover, HI 5.d.(5) is the agency's income less what the company paid it. **Largest difference 0 cents.**

## Runs of mine (two at a time, three for some minutes in all when a short script ran beside the two; the machine was shared)
| Check | Result |
|---|---|
| Orders in pairs, 33 orders of my own, from 22 states a route, and 24 orders from 12 states with cover, bonds, an agency and two companies | 530 accepted, saved, loaded, packed and continued: 0 bad. A sample: the whole set is for GitHub |
| The four golden hashes without the eleven accounts | equal to Stage 28's |
| Long play, a patient owner, 130 months, two seeds, reload each month | No fault. Save 1.31 MB, 40 KB of it the insurer's |
| Saved fields deleted, set to nothing, doubled, reversed (taken over: half of them; under its state: part of a half, stopped by its time limit; ended, at work and winding down: one in fourteen) | Only the nits above load |
| Broken lines, 19, none in `errors.json` | 11 caught, 8 lived: findings 1 and 3 |
| GitHub's report as far as it had come (266 lines) | 1,954 pairs, 0 bad; the loads it marks BAD are the nits above; four survivors as foretold |

**For GitHub, if wanted:** `s29/w2/probes`, 70 lines in `play.txt` (pairs of `mine.mts` and `calm.mts`, `pool2.mts`, `alter2.mts`, `long.mts`). `alter2.mts` needs about a second a field; raise its time limit or its step.

`mine.mts` and `calm.mts` need about two seconds a pair here; a part meets a ten-minute limit only on a loaded machine.

**Not done:** no W13 timing; the arithmetic, capital, catastrophe and study are w1's; pairs and altered fields at work only in part here.
