# Unit C, hand-off (READY, after correction round 1)

## Correction round 1 (`round1.patch`, against the joined tree d672d063: seven files)
- **S1:** the question of Continue no longer says that anything is in force. With no change waiting on the screen: "No changes on this screen wait to be applied. Continuing now plays May 2029." True whether they were taken, dropped, left by Back or withdrawn. The review's tests A and B are tests of `on-its-way.spec.ts` now, which has 5.
- **1:** pressed before the engine's answer, the month is played with the setting, as before; the words are true of it now ("with only what you have applied", "Continue anyway"). **2:** the question says 12 months, or to the quarter end. Both held by the fifth test.
- **3:** the mark is a warning triangle, 14 px beside 14 px text and 28 px at 200%. **4:** "Bank tier 1 leverage" in the column's old width; "Exposure" is where the base had it, seen in part at 1280.
- Left and recorded: a draft changed after Apply is dropped by the engine's answer (older, `use-decision.ts`).
- Ran: 60 of 60 browser tests (on-its-way, after-signing, just-signed, all-screens, game, corporate, capital-markets, interrupted), one worker, 15.2 min; the unit tests of ui and of Corporate's tables; eslint and typecheck of web and ui: clean.
- The figures and lists below are of the version before this round, but for the count of tests.

Tree: S/side/screens, detached at a1ee7088, nothing staged or committed. The record is `record-C.md`.

## Files changed
apps/web/e2e/recovery.spec.ts, apps/web/e2e/tour.ts, apps/web/src/components/IndustryCosts.tsx, apps/web/src/components/SaveList.tsx, apps/web/src/components/TableScroll.tsx, apps/web/src/labels.ts, 
apps/web/src/screens/Alco.tsx, apps/web/src/screens/Contingency.tsx, apps/web/src/screens/DepositFees.tsx, apps/web/src/screens/DepositViews.tsx, apps/web/src/screens/Funding.tsx, apps/web/src/screens/Hedges.tsx, 
apps/web/src/screens/Industry.tsx, apps/web/src/screens/IndustryRegulation.tsx, apps/web/src/screens/Liquidity.tsx, apps/web/src/screens/LoanPipeline.tsx, apps/web/src/screens/LoanSales.tsx, 
apps/web/src/screens/Markets.tsx, apps/web/src/screens/MaterialLoans.tsx, apps/web/src/screens/Portfolio.tsx, apps/web/src/screens/Programs.tsx, apps/web/src/screens/Securities.tsx, apps/web/src/screens/Shell.tsx, 
apps/web/src/screens/TierAllocation.tsx, apps/web/src/screens/TradeTicket.tsx, apps/web/src/screens/Workouts.tsx, apps/web/src/screens/corporate/Plan.tsx, apps/web/src/screens/corporate/Reports.tsx, 
apps/web/src/screens/customers/FeesFeatures.tsx, apps/web/src/screens/decision-table.module.css, apps/web/src/screens/marketing/MarketingViews.tsx, apps/web/src/screens/marketing/Overview.tsx, 
apps/web/src/screens/marketing/Planner.tsx, apps/web/src/screens/network/Offices.tsx, apps/web/src/screens/network/Planner.tsx, apps/web/src/screens/new-game/NewGame.module.css, 
apps/web/src/screens/operations/OperationsViews.tsx, apps/web/src/screens/operations/Staffing.tsx, apps/web/src/screens/operations/Technology.tsx, apps/web/src/screens/risk/CompliancePrograms.tsx, 
apps/web/src/screens/risk/Exams.tsx, apps/web/src/screens/risk/RegulatoryStatus.tsx, packages/ui/src/components/Panel.tsx, packages/ui/src/components/icons.tsx, packages/ui/src/index.ts, 
packages/ui/src/table/DataTable.tsx, apps/web/e2e/after-signing.spec.ts, apps/web/e2e/all-screens.spec.ts, apps/web/e2e/on-its-way.spec.ts, 

- **New tests, 18:** `all-screens.spec.ts` 10, `after-signing.spec.ts` 3, `on-its-way.spec.ts` 5. Browser tests in all: 394 + 18 = 412, no name twice.
- **`recovery.spec.ts`:** two lines read ", this game" where they read "This game". **`tour.ts`:** 10 more pages, 116 pictures.
- **`Shell.tsx`:** the words of the open question (154). **`TableScroll.tsx`, `Panel.tsx`:** a scroll box given no name takes its panel's title.
- **31 files, one mechanical change:** 79 plain scroll boxes became the shared one. Made by `codemod.mjs` here, not by hand.
- **`DataTable.tsx`, `icons.tsx`:** the mark beside an amber figure. `Plan.tsx`: names of the capital measures. `Reports.tsx`: five widths. `NewGame.module.css`, `Overview.tsx`, `labels.ts`, `SaveList.tsx`: the small mends.

No engine, config, saved field, budget, pin or timeout touched.

## Ran here, after the mends (one worker, invariants on, a plain file server)
- `all-screens` whole: 9 of 9 (4.8 min). The founding and the on-purpose tests again after their last edit; the tenth test, on reports, after the last build.
- 110 of 110 (18.6 min): on-its-way, just-signed, after-signing, recovery, save-list, corporate, corporate-words, every-screen, focus-kept, interface, operations, risk, treasury, game, touched-screens, lending, opening. The new refused launch passed after it, and `reports` 3 of 3.
- Vitest: 332 of 332 in 18 files of ui and web. eslint of web and ui, typecheck of both: clean.
- The widths of Reports were built after the 110 had run; only `reports`, the two new tests and the pictures followed.
- **Not run:** the official config with its own server, the whole suites. Please run them on GitHub, the three new files with --repeat-each=5.

## Decisions by default
- 154: the question claims less. Other course: Continue waits for the order; it plays a month from a press that asked nothing, and would break two lines of `just-signed.spec.ts` (116 and 174; by reading, not built).
- Seven pages say at 1280 that a table goes on, which moves what is under it by 37 to 58 px. It is the sentence you asked for; other course: the name without the sentence.
- Left: "Offer" in touch, the one entry of KNOWN in `all-screens`.
- Two findings of mine were wrong and are withdrawn: dates cut in Corporate in touch (my first test set the density on the page, not in Settings), and founding "wider than its window" at 200% (a table wider than its column of text, with room beside it).

## For the coordinator
- **Memory (C3) needs a decision:** the engine's worker sampled 597 MB of the 600 allowed, twice Phase 8's 307. Not a proven miss, not explained.
- No GitHub line need run again for its figures; the mends move none of them measurably. The visual pictures were taken before the mends, so those of the pages in C1's list differ now; their number does not.
- README: 116 pictures a tour, 462 images, 356 new. STATUS: 154 closed; 146 may be; 153 judged.
- Two pictures of the visual tests are taken while the page says "Calculating" (`business-approval-ran-out`, `corporate-parent`): theirs to mend before Windows takes them.
- No screen reader, Edge, Windows or graphics card was used. 160 of the 462 pictures (Vault) were not looked at; their Ledger twins were.
