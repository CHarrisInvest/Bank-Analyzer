# Stage 29, whole-stage correction round 3 — handoff

Main tree `/home/user/Bank-Analyzer`. Nothing committed or staged; docs, README, the re-pins and `pins.ts` untouched. The way back is `s29/fw3/before/`.
Changed under `denovo/packages/sim`: `src/bank/tax.ts`, `src/businesses/{books,settle,insurer,insurer-policies,entity-validation,lifecycle,selectors}.ts`, `test/insurer-support.test.ts`. New: `test/insurer-tax.test.ts` (7 tests).

## Every payment out of the insurer's cash
Order of a month: what comes in, claims, tax owed is set aside, its people and old bills (fees and costs steps); bonds (11a, its close); an advance goes back, tax is paid, the owner's orders (11a, entities); the month's tax is booked. So cash is never under nothing at a close, and the check of the books refuses one that is.
| Payment | Where the cash is not there | What the check and the save say | Test, or why it cannot happen |
|---|---|---|---|
| Claims, at work, suspended, lapsed, winding down or under its state | Bonds are sold first. The rest is late, and first in line for the next cash; reinsurers and agents pay into the same | `late`, worked again from the cash of the close before | `insurer-support` "solvent company short of cash", `insurer-stress` |
| Commission, premium tax, refunds to policyholders, the agency's bill | They come off premium as it comes in. What that does not cover is a bill unpaid (`short`) | `short` and account 2320, to the cent | **New**, `insurer-tax` "waits in a company that winds down": $6,995.70 of refunds with no cash |
| Cover's premium, by the quarter | The same: a bill. Signing it asks for the first quarter's from the last close | the same | **New**, the same test: $225,000 with no cash; `insurer-cover` for signing |
| People, officers, vendor, outside review; notice and severance | Paid as far as cash goes beyond tax owed; the rest is unpaid and stops new policies. Under its state, with no bond left, the company ends a month later | `paid`, `unpaid` | `insurer-support` "a bill unpaid, a takeover and an end signed", `insurer-authority` (less than its notice costs) |
| Bonds bought | Only cash over three months of claims and costs, tax set aside | the trades worked again | `insurer-float`; cannot fall short |
| **Federal and state tax, by the quarter, and the last year's in January** | **Was the fault.** Paid as far as cash goes, the federal part first; the rest waits (`late` on the subsidiary's month) and is paid each month as cash comes, after claims and before its people. No new policies, no restart. No interest | `late` proved: what was due, who was paid, what stayed owed, and that no cash was left | **New**, `insurer-tax`, first five tests |
| Tax settled in April | A refund comes in first, then the quarter's tax | the same proof | **New**, the refund tests; `year.mts` |
| Advance paid back | It is kept out of every other payment, so it is always there; none is given beside an unpaid bill, late tax or a suspension | cash not under the advance | x1's `adv.mts`; `insurer-guards` |
| Advance's fee, setup, dividend | Refused where cash over tax, bills and policyholders' money does not cover it | an order that did not settle leaves no trace | `insurer-authority`, `insurer-first-months` |
| Costs of forming, filing and renewing the license | Never the insurer's: the bank and the holding company pay them | – | not its cash |
| Hand-over to its state | All it has goes, a tax refund due included; the tax it owes stays with the cash for it, and what is lacking is paid with the rest | the hand-over worked again from the close before | `insurer-support` "tax grew past its cash"; **new**, the refund tests |
| Money home at the end | No more than it has over the tax it owes; a refund that comes later goes home on another order | cash and equity | `insurer-authority` "winds down once" |
| An ordinary end with tax late | Cannot happen: with no bill, claim or policy left, late tax means less than nothing of its own, and its state takes it over at that close | – | `invalidTax` holds in ended companies too |

## The points
| Order | What changed | Test |
|---|---|---|
| 1. Tax past its cash | `payTaxFromCash` (`tax.ts`), used by `stage` for insurers alone; `payIncomeTax` does for every other subsidiary what it did, step by step. `taxDue` says what is due in a month to engine and check. `invalidTax` proves it. Late tax stops new policies and a restart, is told once, is shown (`taxLate`), and counts in what a parent may pay into a company winding down | x2's game played on to the tax paid and the company open again; the same winding down; money from the parent in the very month; saves altered |
| 2. The bank measured as the money moves | `safe`: with support the bank must be well or adequately capitalized on the month's own books, before and after | "is measured again as it settles": a real loss in the open month, the line found to the cent, both sides, and critically under |
| 3. The refund | `estateOf` takes account 1615 with the rest, and the return has nothing left to come. News and guidance say so | "goes to its state with all else": alone in January, and in February beside $79,772.85 of tax it had no cash for. What others pay equals its whole deficit; nothing comes in April; its equity is nothing; altered saves refused |
| 4. Two small ones | A restart with only a bill unpaid is refused. The advance in `estateOf`: a comment says why it cannot be there and why the clause stands | "is not opened again while a bill alone is unpaid" |
| 5. Probes | `storms.mts` (12 runs; storms by hand through `storm-hook.mts`, nothing in the tree changed), `crash.mts` goes on to the next seed that is licensed and calls a run without a game BAD, `errors.json` (16 more, one stale entry gone), `own.py` and `year.mts` know tax that waits | – |

**Other subsidiaries.** I found no game in which one of them pays tax with cash it has not got. They pay costs only from cash over the tax they owe, and may never send home what was paid in, so that stays as a cushion. Looked for in 99 months of an agency and of a municipal company, neither of which came to owe any tax, so that is reading more than proof. What to look at in Stage 34: a subsidiary whose cash is all in equipment or in bonds for sale when a quarter's tax falls due.

## Defaults taken
- No interest or penalty on tax that waits (other course: charge the rate on underpayments; small, and a rate the config has not got).
- The federal part is paid first (other course: in proportion).
- Tax comes after claims and before the company's people, as the engine already set it aside (other course: after its bills).

## Sentences for the records
- Tax: "Where an insurer's cash is out on claims when a quarter's income tax falls due, the tax waits and is paid as cash comes, after claims and before its people, without interest. It takes on no new policies until then, and the holding company may pay it in under the rules it already has."
- 9.29.41: "The bank's capital is asked for twice: as the order is signed, on its last close, and as the money moves, on the month's own books. At either, a bank that is undercapitalized or worse stops it."
- 9.29.39: "What the state takes includes an income tax refund due to the company, whether it has come in or not. It is counted before anything is charged to the guaranty fund. Nothing is left in the ended company, or in the group's capital."
- x1, finding 3: "Until the hand-over the group carries the whole deficit of a company its state has taken over, though the parent owes none of it, so the group's CET1 may fall for some months and come back when the state winds the company up. It follows from consolidation; Stage 34 looks at it again."
- Do not carry over the fw2 handoff's last paragraph: no advance of the bank's can stand at a hand-over.

## Checked
- Tests: `insurer-tax` 7, `insurer-support` 53, `-stress`, `-ends`, `-authority` (119 with `-support`), and the other insurer files with `insurer-tax` (226). Beside them, for the shared tax step: `entity-books`, `capital-markets-books`, `-exit`, `-cycle`, `securitization`, `servicing`, `lease-corrections`, `business-authority`, `save` with its pinned hashes, `tax-geography` (161): no figure of another subsidiary or of a pinned game moved. Typecheck of `sim` and eslint on the changed files: 0. The last small change (the tie of the return's state to its last month) was made while the 119 were running; `insurer-tax` and the 226 ran after it.
- Each repair taken out again in a scratch copy: 16 of 16 caught (`fw3/mut*.log`). Two lines have no test of their own and are left out of `errors.json`: that late tax alone stops new policies (a company at work with late tax always has a bill unpaid too), and that no cash is left beside late tax (no save can be altered in that alone).
- `storms.mts` here: 425 games, Build months 34 to 36 and 46 to 60, Lift-out 43 to 45 and 53 to 58, Partner 47 to 57: 0 bad. The other months are for GitHub. `year.mts` with `own.py`: 0 cents in both years tried (no tax waited in them). `crash.mts` with the seed `east`: 4 games played, none stopped.
- Not run here: `pairs`, `play`, `altered`, the rest of `crash` and `storms`, the study, the shipped data.
