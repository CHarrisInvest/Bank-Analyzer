# m1: Stage 31 (Title) brought onto Stage 30 (Community development), ahead of time
Copy: `side/m31`, on Stage 30's tree `f2005aad` with Stage 31's `s31/tree-2`. Patch of the merge over Stage 30's tree: `s31/merged.patch`. Save version 114, rule version 57. No account, no figure, no pin, no records and no README changed.

## How it was joined
The 18 marked files were made again from Stage 30's version, with each of Stage 31's changes put in by hand after Stage 30's own, on a line of its own (`s31/m1/merge.py`). Then a count of every word and sign (`s31/m1/tok.py`): each file holds exactly Stage 30's change plus Stage 31's, but for the wording of one comment and one expression in `settle.ts`. The count found two entries I had left out, one bar in `recheck` and the rule of one title company at work; both are in.

| File | Marks | What stands now |
|---|---|---|
| config `authority.json` | 1 | 30's three profiles, then `settlement` and `title` |
| config `authority.ts` | 2 | `community` then `titleCompany` in the terms; a refinement each |
| config `bank.ts`, `index.ts`, sim `bin/run.ts` | 7 | One entry each, 30 then 31 |
| `agency-license.ts` | 1 | `licenseOf` knows a title license; `discharged` has a branch for each |
| `books.ts` | 4 | Both desk lists, both kept short in a packet; `eliminate` takes off 30's unpaid bills and `owedAt` |
| `catalog.ts` | 1 | `registerCommunity`, then `registerTitleCompanies` |
| `entity-validation.ts` | 6 | Both setups checked; `late` allowed for insurer, corporation and title company; costs, 2320 and the pledge take off both (`pledged` and `keptFor`) |
| `lifecycle.ts` | 8 | Both in every chain; 30's restart rule, then 31's |
| `settle.ts` | 6 | `runoffFunding`: 30's `wanting`, then `titleCompanySupport`. `homeward` for both. Free cash takes off promises (`earmarked`); the arrears test leaves out what a title company holds (`keptFor`). Tax waits for insurer, corporation and title company alike and never uses the title insurer's money |
| `validation.ts` | 6 | Community, credits, then title companies |
| `profit.ts`, `health.ts`, `selectors.ts` | 5 | A block each |
| `decisions/index.ts`, `loop.ts` | 7 | A key, a preview and a mode step each |
| `month/business.ts` | 4 | In every phase 30's step, then 31's; files still follow the month's closed loans, and both companies close their bills before the group is tried at 11a |

**Merged without a mark, read again:** `bank/tax.ts` (30's credits do not touch `payTaxFromCash`; 31's `held` is its last, optional input), `agency.ts`, `insurer.ts` (`invalidTax`), `powers.ts`, `save.ts`, `config/agency.ts`, `month/parts.ts` (`credit` 23 and 24, `events` 13 to 15: free). All right as merged. One comment in `books.ts` now names the title company beside the other two.

## Where the two stages disagree
1. **What a closed company may send home.** Both let it all go home (`homeward`). 31 also raised the view's `distributionCeiling` for it; 30 did not. See fault 2.
2. **Money while stopped.** 31 lets the owner pay in any sum while the title company is suspended, 30 exactly what the corporation lacked at the last close. Each keeps its rule. See fault 1.
3. **Lost standing.** With the financial standing lost a batch for insurer, title company and corporation is refused whole for the title company's part; the other two alone settle. As both meant.
4. A forecast leaves out the service markets while a title company's setup is pending; for a corporation's (as for an insurer's) it builds them. No effect on a result was seen.

## Faults of Stage 30, not of the merge (left for its builder)
Both shown on Stage 30 alone: `cd side/w30c/denovo/packages/sim && pnpm exec tsx s31/m1/stuck.mts <that denovo>` (full paths).
1. **A suspended corporation whose draw waits can never pay it.** The owner may bring only what was lacking at the last close (`wanting`, `community.ts:340`), and it comes in after the month's draws are tried. By the next try the team's bill ($22,350, less interest) has been taken from it, so it is short again by about that much. Example: $460,000 of capital and a promise of $250,000 in four draws. Over 18 months of paying in all that is allowed, a cent more is refused each month, $125,000 stays unpaid to the fund and a restart is never accepted. The same for `cdc` and `cdcCompany`. The only way out is a runoff, once the people have left. The test of B2 in round 1 has interest over costs, so it does not see this.
2. **The view says nothing may be sent home by a corporation that has wound down.** `selectors.ts`, `subsidiary`: `distributionCeiling` lists `underwriter`, `insurer` and now `titleCompany`, not `community`. Example: $2,289,500 left, ceiling 0, and the engine accepts the whole sum. The same function's `available` takes off neither a corporation's unpaid bills nor its promises.

## Where the two lines meet: `sim/test/title-company-with-community.test.ts`
Four tests, every invariant on. One parent owns an insurer, a title company that sells policies, a corporation of its own and an agency; the bank owns a fifth company, a corporation. Every month is saved, loaded and played on alike, but for the first four quiet months after setup.
| Test | Shows |
|---|---|
| The board, several in one month | All five filed in one month, funded in one batch and set up in one batch. The 15% limit refuses a batch whole for the bank's corporation and leaves the holding company's alone. With the holding company's cash gone by 11a (set by hand) neither of two is formed |
| All at work | Files closed, loans and draws paid, advances and capital to three at once. 2320 of each is its own debts to the cent; the pledge leaves out promises, premiums held and tax. Statements in four scopes and both ways of sharing costs tie; none of the bank's shared cost lands on a company. The change list names both |
| Each in trouble | Insurer under its minimum, title company without cash, a draw waiting, all standing at once. One batch brings what each lacks; a cent over refuses it. Lost standing stops money for the title company alone of the three. Two restart in the month the third winds down |
| All wound down in one month | One batch sends home what each has left |

**Not reached:** late income tax at a title company and a corporation in one month. Stage 30 never reached it by play for a corporation. Each has its own test, and the one shared line in `settle.ts` fails a test whichever of the two is taken out.

## Checks
| Check | Result |
|---|---|
| Typecheck: config, data-schema, ui, pipeline, sim, web | 0 |
| eslint on the 44 changed TypeScript files | 0 |
| Related tests: 97 files, 1,226 tests (community, tax credits, title company, insurer, agency, authority, profit, entity books, organization, capital markets, mortgage, servicing, correspondent, CRA, satisfaction, reporting, tax geography, save, economy-game, version tests, all of config) | 0 failed. My own test was then made stricter and passes again |
| Golden hashes | All hold, no re-pin |
| `--community-example` | The same bytes as Stage 30's tree (md5 ec350ef4…) |
| `--title-example` | The same bytes as Stage 31's tree (ea082a8d…) |
| Pairs of 23 orders on the five companies, each saved, loaded and played | 96 taken in 3 parts of 12, 0 bad. Not run: the other nine parts |
| Random play | 8 seeds, 30 months each, 0 bad, statements and both allocations each month |
| Title company and two corporations in county markets, commits and forecasts together | Sound over 15 months |
| Deliberate errors on the joined lines (`s31/m1/errors.json`) | 16 of 16 caught. One, the check of a pledge that forgets a promise, lived at first; the test was made stricter |

Not run: full suite, other examples, W13, any game on the supplied data.

## For landing
- `merged.patch` applies cleanly to `f2005aad` and gives tree `9b65de7d` (`s31/tree-m1`). If Stage 30 changes again, its repairs of the two faults fall in `community.ts` and in one line of `selectors.ts` that Stage 31 also changed.
- Still the coordinator's: rows 9.31.1 to 20, STATUS, log, README (`--title-example`), and Stage 31's review on the landed tree.
- Probes: `s31/m1/scene.mts` (makes the group), `joint.mts` (pairs, random), `market.mts`, `stuck.mts`.
