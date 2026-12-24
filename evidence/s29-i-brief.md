# Integration of Stage 29, on the main tree /home/user/Bank-Analyzer

The engine is under review in a frozen copy: do not touch engine code, config figures or this stage's tests.
1. Re-pin once: `save.test.ts` and `economy-game.test.ts` with a dated comment; `beforeInsurance` innermost in every chain, every older proof kept. `bin/run.ts`: print "Without insurance accounts" as Stage 28 did for its own. Not `tools/verification/pins.ts`: the
   coordinator plays the supplied game.
2. Records, short: docs/spec/24 §7, one entry "2026-12-24 — Phase 9 Stage 29 — Underwriting", 80 lines at most; OWNER_DECISIONS "Phase 9 Stage 29 — Underwriting", 9.29.1 onward from `design.md` in the form of Stage 28's, the owner's answers marked as the owner's with
   his words (three files in `/tmp/phase9-W3WptQ/evidence/`), the rest "Taken by default"; STATUS: row 29 "Built and in review; checks PENDING", a Stage 29 handoff (what to preserve, versions, seams for 33 and 34, the interface for Stage 33 from `d1-handoff.md`), open
   items added (each: why safe, where it lands, how closed), 6, 8 and 26 pointing to the measurements, the owner's changes to the process on 24 December in the "Phase 9 run" section in one short list (`owner-approval-process2.md`, `-process3.md`, `-rounds.md`,
   `owner-correction-rules.md`, `owner-answers-takeover-rechecks.md` point 2), and the source checks owed by the owner; `denovo/README.md`: a section "Underwriting" with commands, worked examples, the study on all three bases with its misses, a verification table with the
   coordinator's rows marked "to be filled by the coordinator".
3. To be said plainly: the premium a cover is priced on was changed after a first print-out (c1-handoff.md); the study's bands were set after a rough sum in the builder's head (d1-handoff.md); the least group that can form an insurer; that the accounts charge an insurer
   none of the bank's common costs.
4. Open every decision and section you cite. Then `python3 /tmp/claude-0/s/672673455311/scratchpad/tools/records.py /home/user/Bank-Analyzer 29 <the example's output>`: no ERROR but the coordinator's blanks, and look at every LOOK. No `CLAUDE.md`, no `.claude/`.
Verify: the two pin files, eslint on changed files, typecheck, `pnpm sim:run --insurer-example`.
