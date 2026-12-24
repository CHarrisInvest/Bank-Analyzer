# Stages 30 and 31 built at the same time, and Stage 32 after them — DRAFT

**Allowed** by the owner's approval of 23 December (STATUS, "Phase 9 run"; 9.28.38): 30 and 31 beside each other once 29 is done. Neither needs the other in 9.P1. Reviews, corrections, W13, chain, commit and checks stay separate, in the table's order.
Start both from Stage 29's official commit, not before: both use its powers, relicensing, reserves and group capital. 30 on the main tree under the recovery tool; 31 in a side copy with its own `pnpm install --offline --frozen-lockfile`, saved by hand as a patch.
**Land 30 first.** It changes tax and capital, which every subsidiary's close goes through. Then make 31 again on top: new files as they are, shared files by hand, no textual merge of the long lines. Then 32. W13 and the chain have the machine alone.

## Shared files (from `git show --stat cff85516`, Stage 29's tree and `side/s32.patch`)
| File | 30 Community development | 31 Title | 32, as built | Keep apart |
|---|---|---|---|---|
| config/data/businesses/authority.json | 3 profiles at the end | 2 profiles after 30's | edits only the `processing` line | one line each; `source` by the coordinator |
| config/src/authority.ts | one key, one refinement; `ordinary` power | one key, one refinement; the FHC rule already takes `registered` | reflows the `terms` line, `servicesTerms(t) &&` | each key and clause on a line of its own, below 29's `insurer`; nobody reflows |
| config/data/accounting/coa.json | new accounts, right before 1350, after 29's | aims for none | none | never after 2377; pins move for 30 alone |
| config/src/{bank,index}.ts, sim/bin/run.ts | a line each | a line each | a line each | keep all |
| data-schema/src/save.ts, save/identity.ts, two version tests | 113 / 56 | 114 / 57 | 115 / 58 | set at landing |
| bank/tax.ts, bank/bank.ts, corporate/{validation,settlement}.ts | **30 owns**: credits in `accrueReturns`, new saved fields, checks | calls `accrueEntityTax` as it stands | same | 30 adds optional inputs at the end, so other callers do not change |
| bank/capital.ts, corporate/capital.ts | **30 owns**: credit carryforward deduction, items for its holdings | none | none | a diff by 31 or 32 here is a warning |
| bank/{liquidity,rate-positions,rate-risk}.ts, game/reporting.ts | 30: CDFI loans and deposits | none | none | as above |
| game/cra.ts, game/satisfaction.ts, config cra.json | **30 owns** | none | none | |
| businesses/mortgage.ts, game/month/lending.ts | none | read only, through one selector of files closed; ideally no edit | none | a diff that moves a cent of the bank's is a fault |
| businesses/{agency-license,powers}.ts | `powers`: owner and limit | several states' licenses in `licenseOf`, `schedule` | `discharged` | own branch each; 31 must leave 9.15.14 and the insurer's filing as they are |
| businesses/{lifecycle,settle,validation,entity-validation}.ts | register `community` | register `titles` | register `dataServices` | the worst collisions: long `terms.x \|\| terms.y` chains and desk look-ups. Add one name to each chain, by hand, and check that all of 29's, 30's, 31's and 32's are in every chain |
| businesses/books.ts | unpaid, reserves, tax of the CDC | unpaid, claims, premium owed | charge and claim in `eliminate`, `closeEntities` and the register of covered credit | sums of terms: each stage's on its own line |
| businesses/{catalog,profit,health,selectors}.ts | own blocks; after-tax credits on its row | own blocks | own blocks | the bank's `taxShare` must not also share out 30's credits |
| game/month/{business,parts}.ts, decisions/index.ts, game/loop.ts | steps after 29's | after 30's, and after lending has closed | after 31's | one patch key each |
| Draws | `credit` 23, 24 | `events` 13–15 | `events` 8–12 | taken: `events` 0–7, 16+, 32+; `credit` 0–22 and 10,000+; `disasters` 0 |
| STATUS, OWNER_DECISIONS, design log, README | 9.30.x | 9.31.x | 9.32.x | text handed over; the coordinator writes it at landing |
Names taken: `title` already means a loan bought from another bank (`bank/title-sales.ts`, `title-rates.ts`, `book.titles`). Use `titleCompany` / `settlement` in 31's code. `processor`, `insurer`, `underwriter` are taken too.

## After 31 lands on 30: test again
1. Typecheck, lint; both stages' own tests; authority, entity-books, business-*, organization, holding-capital, reporting, mortgage, servicing, agency, insurer, correspondent, cra, satisfaction, tax, save, economy-game.
2. A CDC, a title company, an insurer and an agency under one parent: capital, commitment, distribution and advance for all in one batch; parent cash for one only; Reg W 20% in all; one winding down while others work.
3. Tax with credits on the bank's return in use while the title company loses money: nothing crosses returns; quarter payments, December, April; group tax adds up.
4. Boundary of the 15% limit in a month when bank mortgages, title files and entity orders all settle. Lost FHC standing: the title line stops, the CDC does not.
5. Each stage's example byte for byte as before landing; pins of the 30 landing unchanged by 31, or explained. Pairs, random play and altered saves with both, by the shared tools, on GitHub.
6. Whole-stage review of 31 on the landed tree; an earlier PASS in the side copy does not count.

## Stage 32 when it lands (base Stage 28, tree `s32/tree2`)
- Its patch replaces the whole `terms` line and long chains as they stood at Stage 28: applied as text it would drop 29's, 30's and 31's names. Put its edits in by hand.
- It counts unpaid charges against Reg W first (`servicesCredit`): a CDC's or title company's advance must be tried after them, in the order `entity-validation.ts` checks. Test one advance to each with an unpaid charge standing.
- Its subsidiary closes through 30's changed `accrueReturns`: its own figures must not move a cent.
- It bills the bank's operations and technology people: the line rows of 30 at the bank must not carry the same people twice. Test all four subsidiaries and the CDC at the bank open together, one consolidation, both overhead methods.
- Its full review reads it whole at landing (`s32/landing-notes.md`), with W13 against Stage 31's commit.
