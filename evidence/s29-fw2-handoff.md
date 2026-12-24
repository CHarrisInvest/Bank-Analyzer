# Stage 29, whole-stage correction round 2 — handoff

Main tree `/home/user/Bank-Analyzer`. Nothing committed or staged; docs, README, the re-pins and `pins.ts` untouched. The way back is `s29/fw2/before/`.
Changed: `insurer.ts`, `insurer-policies.ts`, `insurer-validation.ts`, `powers.ts`, `selectors.ts` (all in `packages/sim/src/businesses`), and `packages/sim/test/insurer-support.test.ts` (now 52 tests, about 90 seconds).

## The points
| Order | What changed | Test (`insurer-support`) |
|---|---|---|
| 1. The game that stopped | `invalidInsurers`: a company ends in the month after its takeover at the earliest, whatever it owed before. The engine was right: it decides the hand-over as a month opens, on the last close | "a bill unpaid, a takeover and an end signed, in every order": Build, Lift-out, Partner; takeover in the month of the bill, one or two months after; end signed the month before the bill, with it, with the takeover, or by its state. 27 games, loaded after each month. "Ended with the takeover" is refused |
| 2. Consent order hidden by another bar | `standingBars` lets one bar on the bank through, a formal agreement, and no other. Whichever of `consent` and `pca` is named, the money is refused | consent with an undercapitalized bank, order first and capital first; consent beside its record and its rating; a restriction on the parent beside its record, a formal agreement, an adequately capitalized bank, an undercapitalized one, a consent order |
| 3. Which bar | The tests list what stands against the money: `consent`, `pca` or `Parent restricted`, and that `standingBars` is the loss of the standing alone. A repair that returned no bar fails | the same |
| 4a. Changes of month | See below. **One more fault found and mended:** a company its state ends in a month in which its tax grew past its cash. The hand-over left the tax with too little cash, and the game stopped when the tax was paid ("Invalid subsidiary books"). `estateOf` now hands over that lack too, so the guaranty fund's part is larger by it | "a company its state ends in the month its tax grew past its cash": the hand-over to the cent, the tax paid, nothing left; and the probe `months.mts` |
| 4b. First cause only | See below. No other fault found | – |
| 5. Probes | `play.txt` has `crash.mts` (24 shores with and without help, and three other seeds) and `months.mts`; `errors.json` has this round's errors, two old entries replaced by them (101 in all). `altered.mts` takes a filter of fields. `bench.mts`, own check "it waits with bills unpaid", had fault 1 too: mended | – |
| 6. The owner's answer, in place of the old point | No capital goes in while the bank is under a consent order, while the bank is undercapitalized or worse, or while a supervisor has restricted the parent. It goes in, up to the legal minimum, for a bank that has only slipped to adequately capitalized and for the other causes. The guidance names all three. The old test is gone. One line: `bar === 'formal'` in `standingBars` | "goes in at the last cent of an adequately capitalized bank, and not at the first cent under it"; each case alone and two at once; "is cancelled with its consent when it was signed before ... and would settle after", for each of the three |
| 7. Records of an ended company | All proved: see below | "the last records of a company that has ended" |

### Point 7
- `queue`, `stock` in the last record of a company its state ended: must be 0, as it has no policies.
- `worst.1` of a closed company: once a company winds down and covers nobody it faces no storm, so **none is recorded** (engine and check alike). It multiplied a premium of nothing before, so no figure of any game moves.
- `worst.1` of the last close before its state hands it over: it decided that month's required capital, so it had to be proved. The last record now keeps **`places`, a year's premium by county of the policies handed over**. They must add up to the premium in force at that close, and the storm of a hundred years is worked again from them. This adds one short list to such a company's last record, in a save version no build has shipped.

### 4a. Where a month is said, in the engine and in the check, and what I found by reading both
| What | Engine | Check | Same in every order |
|---|---|---|---|
| End signed (`exit`) | lock; its state signs it in the lock after the takeover | after setup; at most the month after the takeover; no hire after it | yes |
| Under the floor, taken over (`seized`) | at the close, once, unless the company ended in that close | first close found under the floor, unless it ended there | yes |
| Handed over (`estate`) | decided at the lock on the last close: a bill unpaid and no bond left, or paid off | the same on the row before, **and only after the takeover** | mended (1) |
| Ended by itself (`completed`) | at 11a: nothing owed, unpaid or paid out that month; never once taken over | the same on the last row | yes |
| Notice to its people | underwriters in the month of the end, the rest in the first month with nothing left | `costOf`, `live`, `gone`, `stays` on the two rows before | yes |
| Cover over | the lock after its last month, its reinsurer's failure, or nobody covered in a runoff | the same from row to row | yes |
| Support, orders | none signed after the takeover; one settled in the takeover's own month stands | no order in any later month | yes |
| Standing lost | the group's review at the close; read afresh at the order and at settlement | not part of the insurer's record | yes |

A partner of the company itself never leaves it in this build (no code path); in its place the probe takes a reinsurer that fails, and the group's agency that is ended or loses its appointment.

### 4b. Readers of "first cause only"
`standingBars` was the only one that used the name of a bar. `powers`, `subsidiaryBar` and `capitalBar` name one cause where there are several, but whatever they name refuses the order; a restriction on the parent is named before a lost standing, so it is never hidden (tested). `lifecycle.ts` and `agency-license.ts` read `action`, which is never hidden. The rest (`applications.ts`, `organization.ts`, `network.ts`, `loop.ts`) ask only whether there is a bar. Nothing inherited to name.

## Sentences for the records
- 9.29.41 (the owner, 24 December 2026): While its standing is lost, the holding company may add capital to its insurer only up to the legal minimum, and not at all while the bank is under a consent order, while the bank is undercapitalized or worse, or while a supervisor has restricted the holding company. A bank that has only slipped from well to adequately capitalized does not stop it, nor do its examiners' rating, its record under the Community Reinvestment Act, a formal agreement or the parent's own capital test. An order signed before one of the three and due after it is cancelled with its consent.
- Takeover: the state ends a company at the earliest in the month after it takes it over, also where a bill stood unpaid before.
- Hand-over: where the tax of its last months is more than the cash it has left, the guaranty fund's part covers the difference, and the tax is paid.
- Saves: the last record of a company its state ended keeps where its policies lay, by county, to prove the storm it last had to be able to bear. A company that winds down and covers nobody records no such storm.

## Checked
- Tests: `insurer-support` 52 (all pass); `insurer-stress`, `-catastrophe`, `-beside`, `-authority`, `-policies`, `entity-books`, `organization`, `business-authority`; and, before the owner's answer and the tax repair, all 16 other insurer files (285). Typecheck of `sim` and eslint on the changed files: 0.
- One assertion of this stage's own `insurer-stress` was rewritten, not only added to: "what is short stays short" in the hand-over said the very fault mended under 4a. It now gives the new figure to the cent.
- Each repair taken out again in a scratch copy: a test failed each time (`fw2/mut*.log`). One, the total of `places`, survived at first; it has an assertion now.
- `months.mts`: 334 games, 5528 months here, 128 different pairs met of 17 events, one bad (the tax fault), mended and played again. The rest of the pairs is for the long play: 36 runs in `play.txt`. `crash.mts`: 6 games here, none stopped; 30 runs in `play.txt`.
- `altered.mts` on ended and closed companies, Build and Partner, on the fields of point 7: 0 bad.
- Not run here: the rest of `altered.mts`, Lift-out in it, `pairs.mts`, `play.mts`, `year.mts`; the study (no figure of it is touched).
- `bench.mts` changed, so use the new `probes/` folder as a whole.

## For the coordinator to weigh
Where an advance of the bank is still owed at the hand-over and the cash is short, the lack covers that advance as well as the tax, as the books refuse a company with less cash than it owes the bank. Claims never spend that cash, so it can only happen by the tax of the last months.
