# Stage 29, whole-stage correction round 2 of 2, the last — by the builder of unit D, on the main tree /home/user/Bank-Analyzer

The owner's rules as before: only tests of these faults and of what they touch, typecheck and eslint on changed files; each new test shown to fail without its repair; no whole suite, no long play here. Aim: under 30 minutes. Records are another agent's. Report: `s29/w3-report.md`,
scripts in `s29/w3/`.
1. BLOCKING, `insurer.ts:337`: a company already winding down, with a bill unpaid the month before, is taken over: the check wants it ended in the takeover's own month, the engine ends it a month later, and the game stops. The reviewer's repair (`m>d.seized&&`) is a proposal: satisfy
   yourself that engine and check say the same in every order of events. Test: that very case, played through to the end, saved and loaded each month.
2. BLOCKING, `powers.ts:68`: a bank under a consent order that is also undercapitalized lets support through, as `restrictionsOf` names one bar only. Refused whenever a consent order stands, whatever else does; so too for a supervisor's restriction on the parent beside another cause.
   Test with two causes at once, both ways round.
3. `insurer-support.test.ts:127`: assert what is refused and by which bar, so that a repair that returns no bar would be caught for the right reason.
4. The same class, because this is the last round. (a) Every place where the insurer's check, engine and saved record say when something ends or changes month: list the pairs of states that can fall in the same month or a month apart (unpaid bill, late claims, under the floor, takeover,
   notice, winding down, last claim, discharge, cover ending, partner leaving, standing lost), and try each once in a small table-driven probe with the monthly checks on, on a stormy shore, for Build, Lift-out and Partner. (b) Every other reader of `restrictionsOf` or a like "first cause only"
   answer that this stage added or changed. Mend what is a fault of this stage's code, each with a test; name anything inherited without touching it.
5. Add to `s29/probes/play.txt` the reviewer's `crash.mts` (48 games in parts, with other seeds of yours too) and the probe of 4(a), in runs of a few minutes; add this round's repairs to `errors.json`.
6. Support while the bank is undercapitalized with no consent order goes on being allowed for now, as built; one test says so to the cent. It has been put to the owner: keep the condition in one place, so that it can be turned round in one line.
Hand over `s29/fw2-handoff.md`: each point, its test, sentences for the records.
