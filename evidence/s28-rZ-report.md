# Stage 28, review rZ (the last small repair, and the final verdict on the whole stage): PASS

No blocking finding. Candidate: the uncommitted tree, git tree `c0d15a7722203d1806c622b3cafa32c445094c94`, over 5baa4604; the same tree at my start and end. Nothing in the repository was edited or staged (its objects folder gained unreferenced objects when I wrote the tree's hash through an index of my own).
I worked in `rZ/{cand,mut,prev}`: source copies made with `git archive`, each with its own offline install; `prev` is tree 151e5e55. No link under the main `denovo/node_modules` points into the scratch folder.
Order: brief, checklist, lessons, `fix4.md`, `fix4.diff`. The three reports and `f4-handoff.md` were opened together, before my own runs and not after them. My figures come from my own scripts (`rZ/p/`).

## Scope
- My own diff, 151e5e55 to the working tree, is `fix4.diff` byte for byte (`rZ/own.diff`): seven files, two of them engine files with one condition each. 79 files differ from the base; no `CLAUDE.md`, `.claude`, config, pin, workflow or inherited test is in this diff.
- Every changed line belongs to an approved point, F2's two tests and the STATUS 37 line included. One addition is outside the text: STATUS 37 also has rY1's F3. It is true and belongs there.

## F1: mended
`p/f1.mts`, a processor's renewal written into a save beside a waiting instruction:

| | Tree 151e5e55 | This tree |
|---|---|---|
| Beside a runoff, a conversion, an upgrade: save | loads, then stops the game | refused on loading, 3 of 3 |
| The same in a forecast packet | loads | refused, 3 of 3 |
| The save or packet without it | loads | loads |
| Reconciliation, then runoff; renewal, then restart | — | save and packet load, the same forecast, carried out, the same hash a month on |

The engine refuses each pair in both sequences when signed, so no right save is caught. Without the line, exactly the two new tests fail. Widened to every order, it fails the test of a runoff after a reconciliation.

## The first date: the allowance is gone, and no right save is refused
- **Play** (`p/play.mts`, `play-*.log`): 1,008 bank-months, 21 games, no fault. Swaps at bank and office, syndications, trusts at bank and office, municipal department and company. Invariants on; every month a save, a reload, a packet and an identical continuation; every second month the packet's forecast against the game's.
  49 renewals; 26 conversions, 13 in the month of a renewal; 914 months with a partner on file, 544 with its desk open; 48 renewals by partners; partners cancelled, refused, run off, and lines launched again. A book of dates kept by the script agreed with the engine every month. Not one renewal was taken by a desk that was ending.
- **Altered saves in that play:** the first date where the desk had renewed: refused 21 of 21 while the application waits, and 138 of 138 later where the renewal came before the conversion's month. For a renewal in the conversion's own month: 155 refused and 71 loaded, as STATUS 30 says a save then no longer proves the date.
- **Packets** let an altered date through where a save does not only for a partner that was cancelled or refused and is left out of a packet, or where the packet carries no history. Harmless.
- **"No committed build wrote a save of this version" is true:** every branch with the game holds save version 109 or 110; `save.ts:353` refuses these by number.

## Lines broken on purpose
7 of 7 caught: F1's clause taken out and widened, the allowance put back, each half of the date rule, a renewal in runoff for swaps and for syndications.
Of the guards STATUS 37 calls untested I broke seven (three in `swaps.ts`, two in `merchant.ts`, two in `managementProblem`): the nearest tests pass each time, so the sentence is true. A trust's renewal by another trustee, or to an earlier date, loads from a save: also as it says.

## Records: every changed sentence checked
| Statement | Source or run |
|---|---|
| $61M and $97M of deposits | `p/size.mts`, the example followed: $61.35M and $96.59M at the end. Shares $70,647.76 / $68,710.44 and $109,077.66 / $103,354.82, to the cent |
| Failures about $1,100 and $6,500 a year, no count changed | $1,089 and $6,504, on what the study's own mandates hold. Needed stays 39 / 62 / 61 and 9 / 14 / 13. The order's $6,600 is not what I find; the record is right |
| The same sum at every size; the new label, 36 and 9 | `bankOf` in the example takes one sum; the fewer of 36 and 43, and of the team's and nine |
| Owner's sentence on the inherited faults | Word for word as in `fix3-faults.md` |
| Trusts and merchant by the coordinator's order | `fix3-faults.md` ("Look for the same faults in every other line"), `u0-handoff.md` |
| 9.28.39 to 41 | 9.28.39 now agrees with 9.28.40 on `allocate`; 9.28.41 is cited for the refused pair alone |
| 36 cases; 831 bank-months; 12 of 12 and 41 of 41 | 36 counted; `u0-handoff.md`, `g3-handoff.md` |
| "The third reviews passed the records and failed one thing" | rY2 passed; rY1 and rY3 failed on F1 alone |
| "I approve both" | `fix4.md` and my order. See note 1 |

## Runs on this tree
| Check | Result |
|---|---|
| `desk-orders`, `merchant`, `business-service`, `customer-derivatives`, `swap-corrections`, `securitization`, `trust`, `save`, `economy-game` | 193 of 193, 9 files |
| `syndication*`, `syndications`, `capital-markets*`, `investment-bank*`, config's two | 405 of 405, 27 files |
| Every other test file of the engine that converts, renews or upgrades a mandate | 388 of 388, 20 files |
| eslint on the three code files; `pnpm typecheck`, every package | 0; 0 |
| 38 inherited examples | 38 exit 0; 33 byte for byte, five add only zero rows; all as rY1's |
| `--capital-markets-example` | exit 0, byte for byte as rY2's |

## Verdict by row, for this tree
The two engine lines only refuse a load or a month's books, so nothing they let through can come out otherwise; the examples and pins above confirm it. The other evidence of rY1, rY2 and rY3 therefore stands.

| Rows | Verdict | Evidence |
|---|---|---|
| A1–A5, B1–B5, C1–C3 | Pass | rY1, rY2, rY3 and the reviews they rest on; the stage's tests again here |
| C4 | Pass | rY2's rebuild; example unchanged; the two new figures here |
| D1–D7 | Pass | rY1–rY3; conversions, renewals, runoffs, packets and forecasts again here |
| **D8** | **Pass** | F1 refused in saves and packets; the first date refused; 1,008 months of save, reload and continuation |
| E1, E3, E4 | Pass | Invariants, lint, examples and pins here; no inherited test in this diff |
| E2 | Pass | Both pin files here; the supplied-data game is the chain's |
| E5–E8 | Pass | rY1–rY3; no decision taken in this repair |
| F | Pass | STATUS items carried; 30 and 37 corrected here |
| G | Coordinator | Final result, W13, chain, CI, STATUS row 28 |

No row is left without evidence for this tree.

## Notes, none blocking
1. `owner-approval-fix4.md`, named in my order, is not in the s28 folder. The owner's words on this repair stand only in `fix4.md` and in the log. Keep the original beside the other two approvals.
2. After the month of a conversion, a date altered to a **later** one also loads until the partner's desk opens, whenever the desk renewed (40 of 138 tries where it had renewed before). A save cannot tell it from a renewal in that month. STATUS 30 says this of such renewals alone; four words would complete it. Known since rY1.
3. The log entry is 100 lines where CLAUDE §8.5 asks for about 80, with rows still to be filled.
4. rY2's finding 4 (two right guards no test holds: `config/src/capital-markets.ts:40`, `catalog.ts:495`) is in no shipped record. It belongs with STATUS 37 for Stage 34.
5. `f4-handoff.md` counts config's two files in its 393; they are not in it. I ran them.

Not run: the whole suite on this tree (rY1 ran it on 151e5e55, 3,772 of 3,772), W13, the chain, browser tests, any game on the supplied data.
