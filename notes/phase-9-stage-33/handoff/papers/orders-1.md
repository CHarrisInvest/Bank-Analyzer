# Stage 33 (Shared shocks), unit 1: the storm and its counties
Checklist `s33/checklist.md`, FROZEN, the owner's answers at its foot over the rest: sections A and B, and of E, F and G whatever touches them (F1 to F3, F5 to F7, G1 to G5). Design `s33/design.md`: follow it, or say why not. Nothing of C (the bank's own loans, foreclosed property, offices: unit 2) or D (suppliers: unit 3). Leave both the seams they need and name them: `work.storms`, the record of what was struck, one figure for the owners' share, one place where a reader asks what struck a county.
Common rules: `s29/brief.md` to its end (paths of Stage 33 in place of 29's), `lessons.md` in full; 15 to 26 have failed three stages running.

Work in `/tmp/claude-0/s/672673455311/scratchpad/side/s33` alone (Stage 30 as committed with Stage 31 on top, dependencies installed). Not the main tree and no other copy.

1. Before any code that gives a result: `config/data/macro/shocks.json` with every silent figure of this unit, its reason and source, and the proof switch; hash it into the handoff. It is not changed after a result is seen; a figure that breaks an invariant is reported, not tuned.
2. First the smallest thing that runs end to end with its save: the nation's draw once a month, handed to the insurer, with the switch off giving the base's games to the cent. Then jobs and income, aid and its drawdown, rebuilding loans, the other banks, the forecast, selectors and the lines of `pnpm sim:run --shocks-example`.
3. Prove, on invented banks and fixtures (no supplied-data game: those are the coordinator's):
   - off = base: `save.test.ts`, `economy-game.test.ts`, every example with regional data; on: which inherited tests and examples move, each named with why. An inherited test that fails is reported with its reason, not edited.
   - a replay, a given economy and a forecast draw nothing; a forecast after a strike goes on with what has struck and never repeats a storm month's growth.
   - deposits by county equal the TAM, aid in = aid out to a dollar a storm, rebuilding once; a held bank; two storms overlapping; a county wholly destroyed; a bank failed and bought in a struck county.
   - an altered or stale record is refused, and no good save ever is: every month saved, loaded, packet and continuation, over years with many storms (raise the odds in a test's own config).
4. Speed: time a month and a forecast before and after on the same fixture, turn about, with one process: the year's strikes of 3,241 counties once an engine, a month reads the list. Report the slowest first-year month.
5. Lengthening `INCIDENT_KINDS` or any inherited list in the saves is not wanted (M1). Save version 116, rule 59 stand reserved for this stage; use the next numbers of your copy and say so.
6. Probes for GitHub in `s33/probes/` (lessons 14, 15, 21): random play with storms in every month, pairs of orders in a struck month, altered saves; `errors.json` with each key line.

Machine: 4 cores, others at work: one vitest worker, at most two processes, each with a time limit; commands of about a minute where they can be; no whole suite; no `rm -rf`, no `kill`; no commit, staging or records.
Handing over: `s33/u1-handoff.md`: what stands where, the config's hash and figures, the seams for units 2 and 3, defaults taken with the other course, what moved and why, checks with exits, open points, texts for the records. If something is the owner's (CLAUDE §2.9, W6, a new hard gate), stop there and say so. A checkpoint after step 2's smallest thing: write it in the handoff and go on.
