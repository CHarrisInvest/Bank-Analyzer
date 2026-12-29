# Recheck of correction round 1 (rev1)

Copy judged: `side/rev1b`, not edited. Built and broken in `work/rev1/tree`, laid over with every changed file of it. Limited to the two round-1 patches and what they touch; the engine changes of other units in that copy were not reviewed.

**PASS: S1, L1 and points 1 to 5 are gone.** One thing must be put right before the commit: the joined record still tells the first mend (R1).

## To put right before the commit

**R1. The joined documents describe the wording that was taken out.** The units' own records are right; these were not carried over:
- `docs/spec/phase_9_acceptance.md:314` and `docs/spec/STATUS.md:931` (item 154): the question "now says 'Your changes are in force'" and offers to go on with them. It says that no longer, and it was false.
- `phase_9_acceptance.md:298`: "Bank: Tier 1 leverage ratio". The row reads "Bank tier 1 leverage".
- `phase_9_acceptance.md:47`: 179 tests. There are 186.
- What is changed after Apply and before the engine's answer is still dropped by the answer (`state/use-decision.ts`, `onApply`). It is older, and `record-C.md` says so, but I found it neither in STATUS nor in the joined record. A4 asks a home for each open item.

No other finding.

## S1, the open question

It now says only whether changes wait on the screen and how far Continue plays. Played on the new build (`e2e/recheck.rev.ts` in my tree, and the five tests of `on-its-way`):

| Order of events | What it says | True? |
|---|---|---|
| Applied, Continue, the answer comes | changes wait, then "No changes on this screen wait to be applied. Continuing now plays May 2029." | yes; Manual in force |
| Never applied, browser Back | none wait on this screen | yes; Manual not in force |
| Applied, Continue, Back, then the answer | none wait, before and after the answer | yes; Manual in force |
| Changed again after Apply, the answer drops it | none wait | yes; Manual in force |
| Two orders on their way, the first answered, Continue | none wait | yes; the month was played with the second, Delegated |
| Refused while the question is open | the refusal is told over it | yes |
| "Continue anyway" before the answer | "with only what you have applied" | yes; played with it (point 1 gone) |
| 12 months; to the quarter end | says each (point 2 gone) | yes |

## Points 3 and 4

- The mark is a triangle, 14 px (15 in touch), 28 and 30 px at 200%: measured in both themes and all three densities. Clear on the pictures looked at (four of twelve). No figure beside it is cut on Credit quality, the one page tried that shows it.
- Capital plan: the first column has its old width again and "Exposure" is where it was on the base. No name is cut in the twelve combinations of theme, density and 100% or 200%. The longest, "Group common equity tier 1", fits.

## L1 and point 5

`acceptance-lines.test.ts`: 186 of 186. Breaks, each put back:

| Break | Result |
|---|---|
| 12: servicing of government loans gone; the government step at the wrong term | each fails its own test |
| 28: the annuity step gone | fails its own test |
| 8: dealer loans told as consumer; 16: farm loans as commercial | each fails its book and the sum of the eight |
| 22: public deposits told as business deposits | fails its book |

My first break for 22 changed a line that product never reaches, and passed; the one in the table is the right one. Each book now has a row that earns, in a bank that has such customers, and the rows add up to the income statement by net income, interest and provision. 12 is played from approval to pooling and servicing, 28 to an annuity sold, with a twin that sells none. The sale is asked of every line, and a price asked moves no cent (point 5 gone).

## Run

`on-its-way`, `after-signing`, `just-signed`, `all-screens`, one worker: 24 of 24 (5.7 min). ESLint of the touched files: clean. In `after-signing` two lines read the new words and nothing is looser.
