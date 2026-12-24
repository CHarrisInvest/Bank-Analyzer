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
Added about 21:06 UTC, from the play on GitHub of tree 3ee48ad0 (57 runs; 2,608 pairs, 980 months and all four storm years clean; 77,658 altered fields, seven kinds bad, all of a company that has ended):
7. `altered.mts`, states "ended by its state" and "closed": in a past close `work.worst.1` a hair off still loads (closed: `history.3`; ended by its state: `history.20` to `35`), and in the last record of a company ended by its state `queue` = 0 and `stock` = 0 load. By Build, Lift-out and
   Partner. Prove them from the rest of the save, or write them so that they carry nothing once the company has ended; refuse no good save. If one truly decides nothing and cannot be proved, say so in the handoff and in the probe, as you did for `hire`. A test for each that can be.
Owner, 24 December 2026, in place of point 6: the parent may NOT add capital to its insurer in any of three cases: the bank is under a consent order; a supervisor has restricted the parent; the bank is undercapitalized or worse. It stays allowed, up to the insurer's legal
minimum, when the bank has only slipped from well capitalized to adequately capitalized, and for the other causes (rating, CRA, formal agreement, the parent's own test). The guidance says all three. Tests: refused at the first cent under adequately capitalized, taken at that line;
each of the three alone, and two at once; an order signed while allowed and settling once blocked follows the rule for every order whose ground has gone. Record row 9.29.41 as the owner's.
