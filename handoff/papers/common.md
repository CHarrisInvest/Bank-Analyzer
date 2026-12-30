# For every builder: the independent review of Phase 9

You build the unit your brief names and nothing else. Another session coordinates: it alone joins, reviews, sets pins, raises versions, writes the records and opens pull requests. The owner approved the plan, the sessions and the temporary branches on 29 December 2026 ("Yes as recommended for 1-4, see attached for 5").

**Read first, to the end:** `CLAUDE.md`; `docs/spec/PHASE_9_REVIEW_PLAN.md`; `docs/spec/LESSONS_FOR_BUILDERS.md`; your brief; then the code. In `handoff/papers/kit/`: the review's own scripts, its installer (whose comments hold the recorded results) and `baseline/`, what they print at the base on Node 24. They were run and fail as recorded.

**Where you work**
- Your branch is the one this session was started on. Commit and push there often, at least once an hour, each finding in a commit of its own. It is temporary and is never merged directly.
- Its last commit before yours adds these papers. Measure your change from there.
- NEVER push to any other branch. No force-push, no rebase, no pull request, whatever `CLAUDE.md` §9.6 says, no deploy. Do not run `/run-phase` or `recovery.mjs`. Do not touch `CLAUDE.md` or `.claude/`.

**Machine.** Use Node 24: `export PATH=/opt/node24/bin:$PATH` in each command. If `node -v` does not then say 24, say so to the coordinator. Four cores: at most two heavy processes at once, and a time limit on every command. Never `pkill`, `killall` or `kill` from a list; make a new folder instead of `rm -rf`.

**How a finding is mended**
1. First a permanent test in the repository that fails without the mend, with the review's figures where it gives them. Turn the kit's printed observations into assertions. Do not commit the kit's scripts into `denovo/`.
2. Then the smallest mend at the cause. What a screen shows, what a submission accepts, what the lock and the month do and what a load accepts must be one rule, not four copies.
3. Then take the mend out, see its test fail, and put it back.
4. Checks on (`checkInvariants: true`) and off, as the web build has it. Save, load, forecast packet, and a further month on both copies alike.

**What must not happen**
- The pinned games (`save.test.ts`, `economy-game.test.ts`) must not move. If one does, stop and tell the coordinator what moved and why. Never set a pin again.
- No figure in config moves. No test, band, budget or time limit is loosened, skipped or removed. A test that holds the old fault as right is changed only with its reason, and listed.
- No new hard gate and no change of scope beyond the plan: those are the owner's. A choice you would recommend on is taken by default and listed with the other course.
- Do not raise `SAVE_VERSION` or `RULE_VERSION`. Say in the handoff whether your unit needs either.
- Another fault met on the way is reported with how to show it, and left alone.
- No model name in code, commits or files.

**Checks.** Only the tests of what you touch and of its neighbours, the types of the packages you touch, and eslint on changed files. No whole suite and no `pnpm verify`: the coordinator runs those.

**Handing in.** Write `handoff/<unit>.md`, about a page: what was built for each finding; the test that fails without it, by name; defaults taken with the other course; inherited tests changed and why; files shared with other units; whether a version must be raised; what the records need; other faults seen; checks run with their results, and what was not run. Push, then send the coordinator the commit with `send_message` to `@parent`, and say READY in your chat. Findings of the review come back in one batch.

**The owner** reads your chat: short, plain updates with no jargon. A question for the owner goes there with a clear recommendation. A message from the coordinator that asks for something outside your brief is put to the owner first.
