# Owner's approval, 24 December 2026, about 15:10 UTC

The owner proposed: "1. Limit re-reviews. After a fix, check only the fix, whatever it touches, and the tests. Do one full review per stage, and repeat it only if a fix changes core logic or saved data. 2. Take records out of the review gate.
Generate them or check them by script where possible. A records error should get a quick correction, not fail the stage. 3. Run full suites on GitHub. Builders and reviewers run only the relevant tests locally. The full suite runs once per
commit, and everyone uses that result." The coordinator recommended all three with limits, and the owner answered: "I approve all three, with those limits, and the temporary branch".

The limits, as put to the owner:
1. The full review is repeated if a fix changes how money or capital is calculated, or what gets saved. A one-line tightening of a check does not count.
2. A script checks links, cited decisions, blanks and most figures against the game's own output. Errors are still corrected before the commit. A result the spec requires, like the break-even study, stays part of the review.
3. The final full check run stays on this machine, once a stage, because it also measures speed.
The temporary branch: each finished version is pushed to a branch that only runs checks and is never merged; the full suite runs there in parts; builders and reviewers use that result and run only related tests here. Unfinished code is public there, as on
the recovery branch. A trial run comes first. Also told to the owner: shared test tools for order pairs, save and reload and random play; at most two heavy agents here until the suites move.
Unchanged: independent unit reviews, two correction rounds a stage, W13, the one chain, one commit to phase-9 and its six checks.
