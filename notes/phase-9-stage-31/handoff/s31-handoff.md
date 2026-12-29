# Stage 31 (Title, catalog 38) — handoff

Built on `204a2564c`. Nothing re-pinned, no version raised, no STATUS, log, OWNER_DECISIONS or README written. `CLAUDE.md` and `.claude/` untouched.

## What was built
A company of the holding company's that closes the bank's own first-lien home loans. Two scopes in `authority.json`: `settlement` (`bhc_sub`: closings alone, any holding company) and `title` (`fhc_sub`: closings and an outside title insurer's policies as agent). One at work for a group.
- `config`: `title-company.json` (each figure's reason in `source`), `title-company.ts`.
- `sim/src/businesses`: `title-company-book.ts` (files and money, pure), `title-company.ts` (orders, month, close, save checks), `title-company-economics.ts` (study, valuation).
- Month: lock (terms, closers, price, licenses) → files, fees and mistakes in `feesAndCustomers`, once the bank's loans have closed → bills in `opex` → entity orders in `corporate` → places by state in `reports`.
- Files are read from the bank's books by one selector, `flowOf`; `mortgage.ts` and `lending.ts` are not edited. They leave oldest first, as the bank's loans do.
- `pnpm sim:run --title-example`. No screen. Decision `titleCompany`, `engine.previewTitleCompany`, `titleCompany` in `businesses()`, projections and statements, guidance.
- In code: `titleCompany`, `titleCompanies`. No new account: HI 5.l is 7190, mistakes 8395, what is owed 2320.

## When the cash is not there
| Payment | What happens |
|---|---|
| Premiums owed to the title insurer | Always there: kept out of bills, mistakes, tax, dividends and collateral |
| Mistakes due | Paid as far as the company's own cash goes; the rest stays due |
| Bills, license fees, partner's part | After mistakes; the rest is owed |
| Income tax | Waits, as an insurer's does (9.29.63), and never uses the title insurer's money |
| Any of these unpaid | New files stop, open ones finish, a restart is refused until paid; the holding company may pay in |
| Advance from the bank | Secured on own cash alone, repaid before anything else at 11a |

## Decisions taken by default (rows 9.31.x)
| # | Taken | Other course |
|---|---|---|
| 1 | *Owner, 24 December:* closings for any holding company, policies for a financial one | – |
| 2 | Agent of an outside title insurer; bears its own mistakes only (M1, M2) | Underwrite title: power of ID 31 |
| 3 | Own mistakes: to the $10,000 deductible where it sold the policy, whole (never over the loan) where it sold none | A deductible for both |
| 4 | Only the bank's own first-lien closings; none for bought or partner-made loans (M3, M4) | Outside customers: no data |
| 5 | Files of $400,000 from the mortgage desk's `ticket`; five products listed in config (M5) | A size by product |
| 6 | Borrowers choose: half at a branch, a third online, a sixth through brokers; no referral fee (M6) | A new hard gate |
| 7 | Home license by the inherited filing (9.15.14); other states where the bank has a place, on a signed order, $2,500, three months, two years. The order is refused if the fee is not in its cash (M7) | Home state alone (9.15.2) |
| 8 | Money held for closings is a sentence in the guidance, on no books (M8) | A custodial memo figure |
| 9 | One company at work; a change of scope is a runoff and a launch (M9) | Convert in place |
| 10 | Files over what its people can open go elsewhere at once | A waiting line |
| 11 | No cancellation fee; the search is lost | A fee, if collected |
| 12 | A partner's office does the work and keeps its share of income; the company bears the mistakes | Share the mistakes |
| 13 | A policy hires by the last three months' average and may charge one step more after a losing quarter; a department head by the busiest month, and two after a losing half-year | – |
| 14 | 9.28.28 extended: once wound down it sends home all it has left | Leave the money in it |
| 15 | 9.29.63 extended: its income tax waits for cash | Pay with cash it has not got |
| 16 | No common cost charged, as 9.28.39; the study also stands on what it would carry by revenue and by risk weight, measured on the example (`s31-fix-3.md`) | Charge it |
| 17 | Mistakes are deducted for tax as they are booked | As they are paid, with a timing difference |
| 18 | While the financial standing is lost its owner may add no money, unlike the insurer (9.29.41) | Extend the owner's answer |

## Measured
Example, invented bank with ten times a small bank's home loans:
- Study, 72 cases, each agreed with an independent worksheet: break-even inside the band in 54, above in 12, below in 6; payback inside in 25, soon in 6, late in 4, never in 37.
- Base case (25 files, standard fee): with policies 8 files a month and earned back in 7 months. Closings alone 40 files, and never earned back at 25. With what one closer's company would carry of the bank's common costs, 24 to 25 and 146 to 148 (`s31-fix-3.md`).
- **Closings alone lose money below about 40 files a month.** That is the only form open to a holding company without financial standing.
- Rates down two points, then up three, half-years: refinancings 199 → 67 → 2 and result $127,860 → $16,090 → $30,035. The third closer leaves only in the last month of the rise.
- Bank's ledger, loans, staff and mortgage desk identical to the cent with and without files.

## Checks
See "Results" at the foot. `probes/`: `random.mts`, `pairs.mts`, `tax.mts`, `altered.mts`, `play.txt` (135 lines), `errors.json` (32 lines). `kit.mts` replaces the shared `probe.mts`: these import it, not `./probe.mts`.
Known limit: `history.cash` may be altered where it decides nothing (no mistake due, or more cash than was due).

## Shared files touched
`authority.json` (2 profiles at the end), `authority.ts` (import, key, two clauses), `config/src/{bank,index}.ts`, `config/src/agency.ts` (class `title` in the replacement filing's evidence), `bank/tax.ts` (**30 owns it**: one optional last parameter, `held`, on `payTaxFromCash`), `businesses/{agency,agency-license,powers,lifecycle,settle,books,entity-validation,validation,catalog,profit,health,selectors}.ts`, `insurer.ts` (`invalidTax` exported, optional `held`), `game/month/{business,parts}.ts` (`events` 13–15), `game/decisions/index.ts`, `game/loop.ts`, `save/save.ts` (one check on load), `bin/run.ts`.
In every chain the new name stands beside `insurer`.

## For landing
- Save and rule versions to raise; no account, so no pin should move.
- Records: rows above; STATUS items 31 (money home) and 48 (tax that waits) now cover this company too.
- To 33: joint shocks. 34: other banks' and outside title income. 35: screens. Phase 10: buying a title company.
- Source check for the owner: 12 CFR 225.28(b)(2) on settlement services is recalled, not read.

## Results
| Check | Result |
|---|---|
| Stage's six test files and every config test | 224 passed in 42 files, on the final code |
| 25 test files of what it touches (authority, profit, entity books, organization, holding capital, reporting, save, economy-game, mortgage, servicing, agency, four of the insurer's, tax geography) with all config tests | 634 of 635. The one failure was a test of this stage that looked a month late; it is mended and passes. No engine or config line has changed since |
| The four golden hashes | Unchanged, on versions 112 / 55 |
| eslint on every changed file; types of `config`, `sim` and `web` | Clean |
| `pnpm sim:run --title-example` twice | Same bytes |
| Deliberate errors | 32: 24 caught at first. Eight lived for want of a test; each now has one and is caught |
| Random play | 38 seeds, 40 to 70 months, a save and reload each month: none bad. Cash, files and loans reckoned again by the probe |
| Pairs | A sample only: 35 taken, none bad. The whole set is for GitHub (78 of the lines of `play.txt`) |
| Altered fields | A third and a quarter of the fields: only the known limit loads |

Not run: the full suite, other stages' examples, the insurer's other test files, `pnpm verify`, W13, any game on the supplied data, most of `play.txt`.

**Weak spots for a reviewer**: a file's date of closing follows the bank's loans oldest first, which is a reading where loans have waited; months before the last are proved against a mortgage desk's record and the company's ledger, but without a desk nothing else in a save holds them; an agency's `title` class is refused only because no agency contract can hold it.

**Time**, about an hour: reading 15 minutes, code 15, tests and probes 25, waiting 5.
