# Stage 31, correction round 1 — handoff

On `claude/phase-9-stage-31`, from `88e5690f`. Tests below are in `title-company-people.test.ts` unless another file is named.

| Point | What was done | Test |
|---|---|---|
| **F1** a freeze stopped the game | As the insurer and the dealers do: a freeze plans no hire, and holds one already planned past its month until it is lifted, when the team comes at once. One function, `staffed`, serves the lock and the check. Layoffs go on; a partner's office is not touched | "a hiring freeze while closers are on their way", four tests: before the plan, every month to the hire and after, by hand and by policy, and a later rise; lifted, saved and loaded each month |
| **F2** closers of a stopped company | Carried out. By hand those over the player's number go after two months, their notice paid once; by a rule all but one. A layoff under way goes on. Nobody is hired until it is open again. The change list says who goes, when and what waits | "the people of a company that is stopped": standing lost, license run out, bills unpaid; a stop cured in time; a rise ordered while stopped |
| F3 eleven rules | One assertion each | "rules no test held", and the freeze |
| F4 guidance | Says when nothing may be paid in: the company sells policies and the owner has lost its standing, winding down included | "is told plainly what may not be paid in, and it may not be" |
| F5 altered fields | Each month keeps the hire or layoff under way and whether hiring was frozen; the check works people again from the month before. Unknown fields are refused | "refuses a save whose hire, layoff, freeze or list of fields was altered" |
| F6 reasons | `horizon` and `most` in `source`. No figure moved | – |
| F7 stale consent | It now runs out, and is renewed | `title-company-authority.test.ts`, "last blocked and first working turn" |

**Not proved, and why.** A license's recorded odds: they come of the bank's condition at the lock, which the month then changes, so the save no longer holds it. They are held to 0 to 1, and above 0 where granted. Whether hiring was frozen in a month before the last: only the last month's decisions are kept. An altered one has to fit that month's closers.

**Defaults to add to the rows**
- 19. A stopped company hires nobody. Other course: hire for the day it opens again.
- 20. By a rule a stopped company keeps one closer. Other course: all, or none.

**Saved state**: a month holds `frozen` and, while people are on their way, `change`. No other stage's file changed. `mortgage.ts`, accounts and config figures are as they were.

**Probes**: `freeze.mts` (new), `pairs.mts` (four more states: third month, lift-out, partner, standing lost), `random.mts` (a freeze in one of the first four months), `play.txt` 160 lines, `errors.json` 55.

## Results
| Check | Result |
|---|---|
| The stage's seven test files, seven it touches (authority, catalog, profit, entity books, policies, insurer tax, save) and every config test | 400 passed in 50 files, on the final code |
| The new file on the code of `88e5690f` | 11 of its 20 tests fail, F1 with "Invalid title company close". The other nine hold rules that were right but untested |
| Deliberate errors of this round | 23 of 23 caught. A first run was thrown away: the machine was overloaded and a slow test timed out in place of the right one. That test was shortened, and all 23 run again |
| `pnpm sim:run --title-example` | Same bytes as before the correction |
| `freeze.mts` | Own team, closings and lift-out: 135 games, none bad. Partner had not finished when this was written; the test file covers it |
| `random.mts 40`, with a freeze | None bad, 40 months. One pair of a stopped company, none bad |
| eslint on the changed files; types of `config` and `sim` | Clean |

Not run: the 32 older deliberate errors, most of `play.txt`, the full suite. Time: about 25 minutes.
