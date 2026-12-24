# Stage 29, whole-stage correction round 1 of 2 — everything in one batch, by the builder of unit D, on the main tree /home/user/Bank-Analyzer

By the owner's rules: run only the tests of these faults and of what they touch, typecheck and eslint on changed files; one test for each fault shown to fail without its repair; no long play, no broad errors, no whole suite, no inherited examples. Aim: under 30 minutes. The
records are another agent's: do not edit docs/spec or README.md; put the new figures and sentences in your handoff.

Must be mended
1. w1 finding 1 (`insurer.ts` `shortfall`): in a runoff, with the standing, the parent may also pay what claims are due and unpaid, not only unpaid bills and the lack of the minimum. The sentence "a company that cannot pay a bill owes more than it has" is false with a slow
   reinsurer: take it out of code comments, guidance and `design.md`. Without the standing the owner's limit stays: up to the legal minimum and not a cent more. Test: a slow reinsurer, claims due over the cash, surplus over the minimum, at the cent, both ways.
2. w1 finding 2 (`bin/insurer-disaster.ts:58,77`): the shares of common cost on both bases are those a working company of the base size would carry, not the last months of a suspended one. Choose the months by a rule fixed before you look at the result and say it; the counts,
   the base case and the misses again on all three bases, by both reckonings; the example prints them. Bands, points and figures do not move.
3. w2 finding 1: the test that a company under its state ends once it has paid everything (`insurer.ts:160`, `:336`). The reviewer's play: `w2/pr/rich.mts`.
4. w2 finding 2, support without the standing: the owner approved it "if the group loses its FHC standing", for the insurer alone, up to its legal minimum. So it must also work when the standing was lost because the bank is no longer well capitalized, which is the commonest
   cause. Keep it refused under a bank's consent order or a supervisor's restriction on the parent itself; say so in the guidance (the coordinator puts those two to the owner). `settle.ts:144`, `:235`, `powers.ts:66`. Tests at the cent for each cause.
Play findings (`play-findings.md`)
5. P1: `own.py` lacks forced bond sales (w2 finding 4): add them to it, so that `.8 .015` ties; confirm the engine is right by that.
6. P2, P3, P4: `hire`, the amount of a past storm, `moved`. Prove each from the rest of the save where it can be; where it cannot, say why and take it out of what the probe calls bad. A check only tightened must refuse no good save.
Small, in the same pass
7. The seven lines no test held (w2 finding 3): one assertion each, in tests there are. 8. w1 finding 4 (guidance text on a full team depends on rates: say it so) and finding 5 (storms under 0.25% of a county's buildings are never drawn: say it in the config's reasons, no figure
   moves). 9. w2 finding 6: the guidance says an order and an end in one patch are refused whole.
Leave: w2 finding 5 (the view's time: STATUS, Stage 35), w1 findings 3 and 6 and w2 finding 4 (records).
Hand over: `s29/fw1-handoff.md`, with each point, its test, the exact new sentences and figures for the records, and the `probes` folder corrected (split the three `altered` runs that met the limit).
