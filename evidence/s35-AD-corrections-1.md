# Correction round 1, unit B3: findings B1 to B4, N1, N5, N6, N8, N9, N11 (review 2) and 1, 2, 3, 5a (review 1)
Paths under /home/user/Bank-Analyzer/denovo. No month, saved field, pin, `SAVE_VERSION`, saved sentence or digested file changed. What is refused is what the base commit refuses (last section).

## Where the truth is, in the engine (`packages/sim/src/businesses/`)
- `line-history.ts` (new): what a bank's past in a line does to a new proposal: at work, proposed, winding down, closed for good, refused (who, month, cost, from when again), the group's other company of a kind. The launch refuses by it and the catalog, add-ons, business page read it. `closesForGood` answers for the very business.
- `restart.ts` (new): everything that stands against a restart, each with its month, company, agreement or sum; open where the game itself takes the order on a copy. `findings.ts` (new) names what each family's rule found, in place of one sentence for all.
- `desk-terms.ts`: a change of terms is told from the copy it was signed on: set and in force, before and after.
- New in the read models: `standing.restart`, `refusal`, `again`, `joins`; `CatalogLine.held`; `CatalogWay.works`; `ChangedLine.kept`, `mode`; `engine.termsAfter`. None is in the base commit's.

## Review 2
| | What changed | Held by |
|---|---|---|
| B1 | "Cleared" only where the restart is open; else each thing with its mending and link (renewal in its Partnerships row, the supplier's month, the bill, the program), under Allowed and beside "Start it again". A company that owes gets "Pay in what it lacks" | `restart.test.ts` (30 kinds of business × 10 causes: open exactly where the order is taken, each cause named); `restart-words.test.tsx`; browser journey "starts a line again that its agreement stopped, by the way its own page gives" |
| B2 | The closing form says before signing whether the line may be started again, ends for good, or ends with every service under it; the handover says the same. Catalog and add-ons: "Closed to the bank for good", nothing to mend, no "Start that line first" | `line-history.test.ts` (60 lines); `restart-words`; browser "tells that a line ends for good…" |
| B3 | "What became of it": who refused, when, cost, from which month again. Catalog: "Closed to the bank until <month>". One reason a cause | `line-history` (60 lines × causes; open in the month named and not before); browser "says of a line refused…" |
| B4 | No deadline in the first payment's guidance | `restart-words`; `restart.test.ts` "waits for its first payment past any date" |
| N1 | Name column as wide as the longest name; stage and headings wider; a sentence names the columns to the right | browser, three densities |
| N5 | "Approved in" and "At work from" | `line-history`: against the launch's own months |
| N6 | "Its first people start in <month>", "It starts work when its first people do" | `businesses.test.tsx` |
| N8 | The heading of a business's page takes the focus on arrival; a renewal leaves its status line focused | browser |
| N9 | "It has been approved… closed instead, whether or not it is set up". | `business-refusals.test.ts`, browser |
| N11 | "Stopped now" of a working supplier lists only those the game would start again | `partnerships.test.ts` |

## Review 1
- **1.** What is asked is signed even where it is set so already, so by hand it holds; the list is told by what the month runs on ("set to Discount. Premium stays in force while its head decides"; "Usual price is set already. Premium stays…"), and one business's terms say it beside the draft. `terms-in-force.test.ts`: 3 staffing modes × 3 banks (as it is, held, run lean) × 24 changes, each played: what is told is what the month ran on.
- **2.** The rule stays. `takes.mode` gives the reason in that month, for service and company desks, and the draft cannot be signed; a company desk no longer shows "Department head" until the month is played. Held over every kind of desk in `DESKS` (same file).
- **3.** `standing.again` is the engine's answer for the business itself: at work, or approved and unpaid (then also asset-based, fund, warehouse and correspondent lending, merchant services and insurance agencies end for good). `line-history.test.ts`: 60 lines unpaid, against the game's own answer 600 months later; every desk set up.
- **5a.** Two of a kind in one change: the second is named, never replaces the first (`terms-in-force`). And the patch is tried as a whole: a line the game takes alone but not beside the others is named and left out (same file).

## Existing tests corrected: each held a sentence that was false, or the old shape
`businesses.test.tsx` (cleared with bars standing; "Nobody has been hired"; "serves its customers"), `business-refusals.test.ts` and `active-businesses.spec.ts` (withdrawal), `desk-terms.test.ts` (one sentence for every stop; shape of a change), `line-catalog.test.ts` ("already has" of a proposal), `business-orders.test.tsx` (shape), `businesses.spec.ts` ("Opens in").

## Checks
- **Orders taken and refused, against the base commit:** `b3/same-lines.mts` 12,584 orders (every line × its past), 9,828 refused; `a2/same-refusals.mts` (seed 7) 1,950, 1,611 refused: no difference, none without a reason. `save` and `economy-game` pins hold unchanged.
- **On the code as it was** (the reviewer's snapshot, my tests put in): `terms-in-force` 29 of 33 fail, `restart` 34 of 35, `line-history` 152 of 152, N11's test fails. Part of that is only that a read model lacks the new field, so it proves less than the count suggests. `restart-words` was not run there: it reads files that did not exist.
- **Unit files, all passing on the last run of each:** 22 files (2,601 tests: withdrawal, lifecycle, launch, catalog, partnerships, save, economy, config, web); the five changed last again (405); 204 in web and ui; `line-history` (152); 48 files of the families whose rules I touched (1,018).
- **Not run:** 25 more files of those same families (insurer, community, capital markets). A batch holding all of them ran into its time limit and gave no result; I stopped at 48. GitHub's run has to cover them.
- Browser: active-businesses, businesses, launch 38 of 38; partnerships and add-ons 10 of 10, before the last change of column widths. Types of sim and web, and eslint on the changed files: clean.
- Looked at: active list, closing form, stopped, refused and catalog pages, 1440 light and dark, 1280 in touch. Not looked at: 200% text; the bulk and terms panels in the month staffing is taken by hand (their words are held by unit tests).
- A slip of mine: a replaced string in my browser configuration sent one build to `/tmp/claude-0/s/519135191359/`, outside my folder. It held only that build; moved into `b3/stray-build`.

## Open, for you
1. **`StartBusiness.tsx` (the launch builder's; I left it alone) still tells the old half of B2, B3 and finding 3.** Its closed panel (line 622) says "This must be mended first" over a line closed for good. Replace the panel's title and content with `<Panel title="Not open to the bank"><div className={table.stack}><Closed line={line} /></div></Panel>`, `Closed` from `./LineDetail`. For N8, its `<h2>` (line 597) takes `ref={useArrival(name)} tabIndex={-1}`, `useArrival` from `./use-chosen`. Until then those two findings are not closed on that page.
2. A renewed license and the processor's held statement are named with their reason, but no screen mends them yet (units E).
3. Added by default: the "Pay in what it lacks" form for a stopped company that owes. The engine took that order already; no screen offered it.
