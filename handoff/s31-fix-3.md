# Stage 31, correction round 2 — handoff

From `6062a520`. No saved field, no config figure or study point, no pin.

## 1. The study's common costs
`bin/title-company-study.ts`: `wouldShare` on the example, over a year fixed beforehand (`MEASURED`, 18 months from the setup): four months until the closers are there, two of ramp and first files, twelve at work. The script stops if any of the twelve has a closer missing, a stop, a layoff or no closing. Each case bears the share of a company of its own kind and its own staff, one closer for 25 files: one at 10 and 25 files, three at 60.

| A month | One closer, revenue | One closer, risk weight | Three, revenue | Three, risk weight |
|---|---|---|---|---|
| With policies | $32,767.30 | $30,277.53 | $74,751.69 | $72,261.91 |
| Closings alone | $31,159.50 | $30,095.30 | $72,754.63 | $71,690.42 |

Base case, 25 files a month at the standard fee:
| Basis | Policies: files to break even; earned back | Closings alone |
|---|---|---|
| Own costs | 8; month 7 | 40; never |
| By revenue | 25 (25, 26, 29); never | 148 (148, 151, 160); never |
| By risk weight | 24 (24, 26, 27); month 73 | 146 (146, 151, 159); never |
| Beside them, on the share of three closers | 54 by revenue, 49 by risk weight; never | none up to 200 files |

72 cases against the bands frozen at first:
| Basis | Files within / below / above / never | Earned back within / soon / late / never |
|---|---|---|
| Own costs | 54 / 6 / 12 / 0 | 25 / 6 / 4 / 37 |
| By revenue | 0 / 0 / 56 / 16 | 2 / 0 / 3 / 67 |
| By risk weight | 0 / 0 / 56 / 16 | 4 / 0 / 2 / 66 |

**With the bank's common costs no case is inside its band of files.** The misses are kept.
Two limits. The share is held fixed along a case's curve while closers are added, so sizes far over 25 files look better than they would be. The example closes 13 to 15 files a month however many closers it has, so the three-closer share is that of an idle team. The year chosen moves a one-closer share by under $1,000 between 16 and 24 months.

Text corrected: the first handoff (two places) and the script. The config's text and the guidance named neither figure. The guidance now says that its break-even is on own costs and that a share of the bank's would take several times the files.

## 2. The Pacific places
The foreclosure table is no longer read as a list of states. What stops an invented one: as a save is opened, `elsewhere` works the company's places out again from the bank's own counties and must find the same; and no month and no license may name a place that is not among them, since a bank's counties are only ever added to. **A territory can be licensed and worked in like any state** (05 §1, "State/territory: legal/regulatory unit"; 02 §2.4, "playable"). As a home state it stays impossible, for every bank.

## 3 to 5
| Point | Test |
|---|---|
| Given economy: mistakes; license answers | people, "draws no mistake in a month made to follow an economy"; beside, "draws no answer" |
| Six months after a refusal, drawn by the game with the company at work | beside, "takes a refusal" |
| Warned bank waits a month longer | beside |
| Ceiling: license fee, closers coming, closers leaving, tax | orders, "knows of what the month ahead brings" |
| Both kinds in one save; a decider nobody chose | orders, "a save nobody could have made" |
| Change of style | orders |
| Terms beside a signed end | orders. **The line stays**: a runoff drops what is signed for the company, so terms signed after it would be taken and never carried out. Beside a restart it only makes the player wait a month |
| Partner's people | people. In the management accounts the company's people go from 1 to 0, and its floor space, reckoned from them, with it. No cost, capital, allocation or ledger figure |
| Guidance: by hand until the next change | orders, played in both orders of signing |

## Files
`title-company.ts` (places), `profit.ts` (partner's people), `selectors.ts` (three sentences), `bin/title-company-study.ts`, four test files, `probes/territory.mts`. `play.txt` 165 lines, `errors.json` 86.

## Results
| Check | Result |
|---|---|
| The stage's eight test files and seven it touches (authority, catalog, profit, entity books, policies, insurer study, save) | 327 passed |
| Deliberate errors | 17 new and one that followed its line: all 18 caught, each by its own test. Those of the file changed last were run again on its last version |
| `territory.mts`, 6 months | All five Pacific places, office first and company first: none bad, licensed in each |
| `pnpm sim:run --title-example`, twice | Same bytes. Against `6062a520` only the study differs, and its own-cost cases are the same |
| eslint on the changed files; types of `sim` | Clean |

Not run: the full suite, long play, the older deliberate errors.
