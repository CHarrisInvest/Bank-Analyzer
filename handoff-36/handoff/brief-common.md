# For every agent of Stage 36's acceptance

You work on De Novo Phase 9, Stage 36, the acceptance, for a coordinator. The engine, screens and businesses are built (Stages 1-35 and Stage 36's first part). Your job is one unit. Read, in this order, in sections: `docs/spec/STATUS.md` from "#### Open items" to the end of "Stage 36, first part, handoff"; `CLAUDE.md` §§2, 4-6, 8.7; the plan 9.P1 in `docs/spec/24_design_decisions_and_realism_notes.md` (search "2026-12-18 — Phase 9 proposed plan"), its row 36 and evidence rules; `docs/spec/LESSONS_FOR_BUILDERS.md`; the frozen checklist `S/handoff/s36-acceptance-checklist.md`; `docs/spec/phase_8_acceptance.md` as the model of such a record. S is /tmp/claude-0/s/953809121399/scratchpad.

Rules
- Work ONLY in your own copy (given in your task), a detached worktree of commit a1ee7088. Never touch /home/user/Bank-Analyzer, another copy, `.claude/`, `CLAUDE.md`. Never commit, stage, push, open a pull request, use the network, or start other agents. Temporary files: a folder of your own under S/work/<unit>.
- `export PATH=/opt/node24/bin:$PATH` in every command (Node 24, pnpm 12.26.0).
- Four cores are shared by several agents: at most ONE heavy process of yours at a time (Vitest: `VITEST_MAX_WORKERS=1`). Put `timeout` on every run. Never `kill`, `pkill`, `killall`, `rm -rf`: make a new folder instead.
- A command of yours should end in a few minutes. Whatever plays for longer goes to GitHub through the coordinator: write a script, try it once briefly, and name the line to run in your hand-off (`S/work/<unit>/long.txt`: one `id<TAB>command` a line, each run from `denovo/` on a machine of its own, any number up to 15 at once; it prints lines beginning PLAY / BAD and exits non-zero on a fault). Tell the coordinator as soon as such a line is ready, by ending your turn with it; you will be resumed with the output.
- No figure in config is tuned, no test, pin, budget, tolerance or timeout loosened, no spec changed. No migrations, no saved field, no change to what a game does. A fault you find: write down how to show it, its size and age, and leave it, unless your task says to mend.
- No real bank's name anywhere. No model or tool names in files.
- New tests are meaningful, reckon their expectation apart from the code under test, and have names of their own (GitHub counts each name once). New code reads like its neighbours.
- Lint is strict: `pnpm exec eslint <files>`; types: `pnpm --filter @denovo/<pkg> typecheck`.
- Evidence of earlier stages is on another branch: `git show origin/phase-9-checkpoints:evidence/<name>` (list: `git ls-tree -r --name-only origin/phase-9-checkpoints evidence`), old scripts among it. The shared probes are in `S/tools/kit/`.
- Report misses as misses. A sentence in your record says only what was measured, with the command that shows it.
- Write long results to files in S/work/<unit>/ and finish with a short hand-off file `S/work/<unit>/handoff.md` (what was done, files changed, commands and results, decisions taken by default with the other course, faults found, what is left). Your last message: READY, CHECKPOINT or BLOCKED, the path, and at most 15 lines.
- Plain, short English. Pronouns: they/them for people.
