# Stages 29 and 32 built at the same time — DRAFT

## Flags
- **Not allowed as the runner stands.** It says stages 26–36 in sequence, one stage and one agent at a time in the same tree, and a contiguous DONE prefix.
  Needs the owner's word: (1) building 32 beside 29; (2) landing 32 before 30 and 31, or holding it until 31 has landed. Recommend (1), and holding.
- The recovery tool saves one working tree under one lease. The second copy is not saved by it: save it by hand as patches in evidence.
- By 9.P1 needs, 32 (18, 22–23) and 29 (15, 22–23) do not depend on each other. Both wait for 28 to pass: they change the same files.

## Set up
Two worktrees from Stage 28's official commit, each with its own `pnpm install --offline --frozen-lockfile`. Land 29 first. Then make 32 again on top of 29:
apply its new files as they are and put its edits to shared files in by hand; no textual merge of the long lines. The runner forbids merge and rebase.
W13 and the chain need an idle machine: pause the other copy while they run.

## Shared files (from what Stages 23, 26 and 28 changed)
| File | Both touch | Keep apart |
|---|---|---|
| config/data/businesses/authority.json | last profile, `source` | 29 adds its profile after Stage 28's last; 32 edits only the `processing` line there is |
| config/src/authority.ts | `terms` and its refinement (one long line); the rule that an FHC subsidiary has power `agency` | 29 (or 28's unit B) widens the FHC rule; 32 does not touch it. Each adds one optional key and one refinement on a line of its own |
| config/data/accounting/coa.json | chart order | 29's new accounts right before 1350. Not between 7189 and 2377: Stage 28's tests read places −7 to −2, and an inherited test holds 2377 and 7187 last. 32 adds none |
| config/src/bank.ts, index.ts | import, interface, object, export | One line each; keep both |
| config/src/service.ts, data/businesses/service.json | service pools | 32 only, if it uses the shared service desk as Stages 18, 22, 23 do |
| data-schema/src/save.ts; sim/src/save/identity.ts | layout, rules | Numbers go by order of landing (28 has 111 / 54): the first takes 112 / 55, the second 113 / 56. Set at landing |
| sim/test/treasury-policies.test.ts; syndication-reconciliation.test.ts | exact layout number | The only expected edits to old tests; redo at landing |
| sim/src/businesses/catalog.ts; game/loop.ts | register, submit, preview | One function and one call each, at the end |
| businesses/{lifecycle,settle,validation,entity-validation,agency-license}.ts | very long desk look-ups and `terms.x \|\| terms.y` chains | The worst collisions. 29 has its own register (`insurers`); 32 lives in `services.desks` and needs few of the chains |
| businesses/books.ts | `eliminate`, `closeEntities`, bounded copy | 29: unpaid, reserves, tax. 32: affiliate charges. Same sum of unpaid claims: retest together |
| businesses/{profit,health,selectors,economics}.ts | attribution, capital, views | Own blocks; 29 sets statutory capital, 32 the fee-business proxy |
| corporate/{books,capital,reporting}.ts | group view | 29 only, unless 32's HI 5.l needs a line |
| bank/{capital,tax,rate-positions,rate-risk}.ts | bank measures | Neither should change them: both sit under the parent. A diff here is a warning |
| game/reporting.ts; previous-books.ts | earning assets; removal of empty accounts | 29 only |
| game/incidents.ts, satisfaction.ts, operations.ts | losses, scores, bank costs | 32 may read; 29 should not touch |
| game/month/{business,parts}.ts; decisions/index.ts | step order, draw numbers, patch key | 29's steps go after Stage 28's, 32's after 29's. 29 draws on stream `disasters` and `events` 3–7; 32 on `events` 8–12 (0–2, 16+, 32+ are taken) |
| sim/bin/run.ts; tools/verification/pins.ts | option, usage; pins | One line each; pins move once for each landing, by the coordinator |
| STATUS, OWNER_DECISIONS, design log, denovo/README | rows, 9.29.x and 9.32.x | Builders hand over text; the coordinator writes it at landing |
Names in use already: `underwriter`, `underwriters`, `underwriting` (Stage 28), family `insurance` (agency), `processor` (cards, merchant), `processing` (a cost field).
Use `insurer` and `dataServices`.

## After the second lands: test again
1. Typecheck, lint; both stages' own tests; authority, entity-books, business-*, agency, dealer, capital-markets, merchant, correspondent, save, economy-game.
2. Both open under one parent: capital, commit, distribution of both in one batch; parent cash for one only; Reg W aggregate 20% with both; one month with a
   catastrophe, an outage and the bank's own incident; one in run-off while the other grows. Every invariant, save, reload, forecast packet, worker.
3. Unpaid claims of both in one consolidation; group capital with the insurer's treatment and the processor's assets; separate returns, no pooling.
4. Each stage's example byte for byte as before landing. The default game with neither line open: pins of the first landing, or explained empty accounts.
5. Random play with both; altered saves of one while the other is live; bounded packets.
6. Whole-stage review of 32 on the tree as landed: an earlier PASS in the side copy does not count (any change voids it). W13 with 29's commit as the baseline; a
   full chain of its own. The six supplied games and two correction rounds are counted for each stage.

## Stages 30 and 31 beside each other after 29
Yes by needs: 30 takes 18 and 29; 31 takes 6, 15 and 29; neither names the other. Same owner's word needed. Their cores differ: 30 is in tax, capital (15% of
capital and surplus), CRA and brand, 31 in mortgages, agency and licenses. They meet in the shared files above, in `corporate/reporting.ts`, and in powers by entity.
Both need 29's landed answers on FHC powers, group capital and claims reserves. Land 30 first: it changes tax and capital, and 31 then retests on it.
Not three at once: every landing repeats the retest, and 33 waits for 29 and 32 anyway.
