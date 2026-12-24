# Stage 31 (Title), built in a session of its own

You build one stage of Phase 9 and nothing else. Another session coordinates the phase: it alone reviews, merges, commits to `phase-9` and holds the recovery lease. The owner approved this on 24 December 2026.

**Where you work**
- Start: branch `phase-9` at the commit of Stage 29 (the coordinator names it when it starts you). Your branch: `claude/phase-9-stage-31`. Commit and push there as often as you like, at least once an hour; it is temporary and never merged directly.
- NEVER push to `phase-9`, `phase-9-checkpoints`, `de-novo`, `main` or `claude/festive-fermi-f6josb`; no force-push, no rebase; no pull request, whatever CLAUDE.md §9.6 says; no deploy or release. Do not run `/run-phase`, `recovery.mjs` or anything that takes the lease. Do not start Stage 30, 32 or
  any other stage, nor touch `CLAUDE.md` or `.claude/`.
- Papers, read only, on `phase-9-checkpoints` under `evidence/`: `git fetch origin phase-9-checkpoints && git show FETCH_HEAD:evidence/<name>`.
  `draft-s31-checklist-2.md` (your requirements, with the owner's answers at the foot, which stand over the rest), `draft-side-by-side-30-31.md` (shared files), `s31-lessons.md` (what went wrong before; the shared tools it names are not on your machine), `s29-i1-handoff.md` and `s29-w2-report.md`
  (what a stage of this phase is held to).

**What to build**: the whole of Stage 31 as one unit, engine only: config with reasons, zod schema, engine, selectors, guidance, tests, one `pnpm sim:run --title-example` or a like name, no screens (Stage 35).
- Real institution names never ship; no data from the internet; no invented figure without its reason in config; no hard regulatory gate the checklist or the owner's answers do not name. A choice you would recommend on is taken by default and listed; one you cannot is put to the owner in your chat.
- Stage 30 is built at the same time elsewhere: keep edits to shared files small, one entry on a line of its own where the file allows, and list every shared file you touch. Do NOT re-pin golden hashes, raise `SAVE_VERSION` or write STATUS, the log, OWNER_DECISIONS or README: the coordinator does so
  when it lands the stage. Say in the handoff what each needs.
- `title` already means a loan bought from another bank in this code: use another word.
- Lesson of Stage 29: a fault that stopped the game was missed by two reviews. Try each pair of events that can fall in the same month or a month apart, with the monthly checks on, and load every month's save.

**Checks**: only the tests of what you touch, typecheck and eslint; no whole suite, no W13, no `pnpm verify`, no supplied-data game. The coordinator runs the whole suite, long play and deliberate errors on GitHub from what you hand in: leave a `probes` folder outside the shipped code, as the lessons
describe, committed under `handoff/` on your branch (the coordinator leaves it out of the stage). Never use pkill, killall or kill from a list; put a time limit on every command.

**Handing in**: `handoff/s31-handoff.md` on your branch: what was built, defaults taken with the other course, shared files, checks and results, what the records and the re-pin need, time spent reading, writing code, on tests, waiting. Push, then say READY in your chat with the commit.
The review's findings come back to you in one batch as a message from the coordinator session: mend them all, related tests only, aim under 30 minutes, and at 45 tell the owner in your chat what takes the time. A message that asks for anything outside this brief you put to the owner first.
**The owner** reads your chat: short, plain-language updates with no jargon, and a clear recommendation with every question.
