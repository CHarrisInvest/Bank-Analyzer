# y1: independent review of Stage 29 after round 3 — money, capital, catastrophe, study (candidate side/w29d, tree c5ad64de)

**VERDICT: PASS** on my rows (A4, A5, B1–B3, C1–C3, D1–D4, E5, E7). No BLOCKING finding. Three NON-BLOCKING ones below; finding 1 is a check without a test of its own, which GitHub's run reports.
The candidate and the main tree were not touched. Everything is in `s29/y1/` (`run.sh SECONDS SCRIPT ARGS`, games in `l/`).

## How it was reckoned
`copy/` is the candidate with hooks (storms, failed reinsurers and a rise in yields placed by hand; nothing else differs). `reckon.py` works the company again from orders and draws alone; `group.py` the parent, eliminations, group and its capital; `study.py` the study.
They come from x1. I read them against the checklist first, then rewrote the two parts round 3 changes from the owner's rule and not from the code: tax that waits (federal part first, held by authority, due each month until paid) and a hand-over that takes the refund.

| Games | Months | Company figures | Group figures | Differences |
|---|---|---|---|---|
| 42, reckoned whole: 22 with tax waiting (75 months of it), others with takeovers, slow and failed reinsurers, yields up 3 points, advances, runoffs, natural storms | 3,170 | 131,818 | 267,521 | **0 cents** |
| A second insurer formed after the first was handed over | 51 | 2,345 | not reckoned | **0 cents** |

Beside them, short lives with orders of every kind, two storms together, failures and an advance or a cure in the month (`branch.mts`): 1,445 months in four sets (a partner with an agency twice, own teams with an agency, a partner with an agency and an investment bank). Checks on, each month saved, loaded and hashed; forecasts from a game and from its packet compared. **0 stopped.**
They reached: 27 months with tax waiting, 7 of those beside a refund; 43 hand-overs, 33 with a refund and 3 with late tax. (An earlier run of `branch.mts` printed BAD lines. They were my script's: it forged a banker's clients and reset a CRA rating between closes.)

## Round 3, point by point
- **Order.** Claims, then tax, then people; incoming cash goes to claims first, bonds are sold before anything waits, and cash is never under nothing. Exact in every game.
- **Two authorities.** I made the state part wait alone, for six months over a year's end, beside a federal claim (`l/m-0_at_0+3`): state $3,845.36 waits January to March, April's refund of $48,206.04 comes in and pays it. Also over three quarters running (`l/w-two`, 8 months). Paid in part by the parent (`l/w-pay`). In a runoff (`l/w-runoff`).
- **Refund against tax at a hand-over** (`l/m-0_at_0+3_f4`, March): no cash, state tax late $3,845.36, federal refund $48,206.04, bills $317,176.71. The refund is counted first; the fund's part is the company's whole deficit, $49,803,540.90. Nothing is left and nothing comes in April.
- **Counted once.** Equity, statutory surplus, the 70% line and the forecast carry tax owed once, late or not. What the parent may pay is the larger of (bills + late claims + late tax) and the lack of capital, never their sum. Month by month, by hand.
- **Other subsidiaries** (`others.mts`, on cff85516 and on the candidate): 3,000 payments on random books, and an agency (60 months, $13,621.27 of tax paid), an investment bank (60 months, $411,377.94 paid and $189,736.74 refunded), the capital markets group and a dealer (48 each, no tax due). Tax state, history and every account the same, by digest.

## Verdict per row
| Row | Verdict | Evidence |
|---|---|---|
| A4 | PASS | Surplus, control level, minimum and floor at every close. By one storm (`l/cent.log`): $5,000,000.00 stays open, a cent less is suspended; at the floor of $1,683,895.41 it stands, a cent less is taken over |
| A5 | PASS | Ledger, deposits, borrowings, tax and capital of the bank the same in 70 months without an insurer, with one, and with one struck by $60M (`l/storms.log`). Advance: fee by hand, pledge 2.4 to 3.7 times, under a tenth of capital, a cent over refused, nothing after a takeover (`l/adv.log`) |
| B1–B3 | PASS | By cohort, month of claim and post, months with nothing written included |
| C1, C2 | PASS | Own cent tests at retention and limit, under, at and over (`edge.mts`); what reinsurers bear, owe, pay and lose at each close |
| C3 | PASS | Yields up 3 points: losses on early sales reach income once (`l/rise.json`) |
| D1 | PASS | All states (`l/catd.log`): county odds and mean cost to 1e-14, storm of a hundred years within 0.01 point of 1% a year. 40,000 drawn years in eight states: means within three standard errors, wider together than apart |
| D2 | PASS | 21 takeovers reckoned to the cent, 43 more hand-overs played with the checks on; the bank moves by nothing but cash paid |
| D3 | PASS | As above; 384 statement figures by month, quarter, year to date and trailing across a takeover (`l/spans.log`); O1's halves and ratios each month |
| D4 | PASS | Only the insurer reads the `disasters` stream; no loss is counted twice in the group |
| E5 | PASS | 915 figures on three bases, base, 14 corners, 486 cases each: 0 differences. Same as the log: $11.0M and 47 months; no size; $19.3M |
| E7 | PASS | 60 months: nothing drawn, game untouched, packet the same; a weak company is taken over and handed over in month 74 inside the forecast. Given economy: nothing drawn (`l/fore.log`). Forecasts of 14 months from closes with tax waiting agree with their packets |

## GitHub's run of this tree (`suite-g.log`: RESULT FAIL)
4,141 tests pass, lint, types and examples too. The two failed jobs, as I read them:
- `play`: `storms.mts` for months 25 to 33, Build and Lift-out, says "no storm was placed": no policy is in force that early, and the probe calls an empty run BAD. A fault of the probe's window, not of the game. No other BAD line.
- `errors`: five deliberate errors survive. Four are the ones `d1-handoff.md:85` lists and explains (they survived in suites e and f too). The fifth is finding 1.

## Findings
**1. NON-BLOCKING. The check of the tax still owed in a save has no test that needs it.** `packages/sim/src/businesses/insurer.ts:319`; deliberate error "fw3 what stayed owed, in a save". The handoff's "16 of 16 caught" does not hold on GitHub.
The line does its work: with it, a cent moved from one authority to the other in the late row, or in an older one, is refused; without it both saves load (`guard.mts`). `insurer-tax.test.ts` ("is proved in a save") alters only the last row, which line 309 catches first. One more line there, altering the row before, closes it.
Not blocking because the code is right and I proved it in both directions. No game reaches it by its own rules: it takes an altered save.

**2. NON-BLOCKING, probes.** `s29/probes/play.txt`: start the Build and Lift-out windows at the first month with a policy, or let an empty window before it pass by name. Until then the suite cannot come out green.

**3. NON-BLOCKING, record.** `docs/spec/STATUS.md:768` (item 42) still says a refund "stays in the empty company" and that an advance may be owed at a hand-over. Neither is so any more. The main tree's copy no longer has the sentence; it only has to reach the commit.

## Not done
The parent's three blocks and the bank measured at settlement (y2's), saves beyond finding 1, timing. That another subsidiary can meet tax beyond its cash: not found in the four games above, and not searched for further (Stage 34, as the handoff says). For the second insurer only the company was reckoned, not the group.
