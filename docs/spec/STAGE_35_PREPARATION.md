# Stage 35 (dedicated screens): prepared for a fresh session

Written on 26 December 2026 at the owner's request: “prepare for stage 35 to be completed in a fresh session building one unit at a time but using the efficient methods established in this session.” **Stage 35 is not begun.** It begins when the owner starts it in a new session with the message below.

Beside this page: [the inventory](STAGE_35_INVENTORY.md) (lines, read models, orders, units, a draft checklist, questions), [how a phase is run](RUNNING_A_PHASE.md), [the tools](RUNNING_A_PHASE_TOOLS.md) and [the lessons](LESSONS_FOR_BUILDERS.md). The inventory is a draft on paper: whoever runs the stage checks it, asks the owner its questions, and only then freezes the checklist.

## The message that starts it

Open a new session on this repository, branch `phase-9`, and send:

> /run-phase 9
>
> Run Stage 35 only, then stop and wait for my word. Read `docs/spec/STAGE_35_PREPARATION.md` first: it says how to work. Build one unit at a time, in order, and use the methods approved in Phase 9 (`docs/spec/RUNNING_A_PHASE.md`), GitHub included. You may push to `phase-9`, to `phase-9-checkpoints` through the recovery tool, and to your own temporary branch for checks. No pull request, no merge, no deployment. Handle the seven questions of the inventory as recommended.

The last sentence answers the questions in part 6 of the inventory; leave it out, or change it, to answer them otherwise: the session then asks before it builds. The permission to push stands in the message because a cloud session may by itself push only to its own branch.

## Before the first unit
1. The startup of `.claude/commands/run-phase.md` and `.claude/phase-9/README.md`: status, acquire, restore. Stage 34 is DONE in the record and holds no lease. `phase-9` holds two commits of Stage 34, the second titled “correction”; the row of 34 in STATUS explains them.
2. Unpack the tools into the scratch folder. **Put the new session's own branch** in place of `claude/festive-fermi-f6josb` in two places: `suite.sh` (`B=`) and the head of `denovo-suite.yml`. Set `suite/.github/suite/base` to the last commit of `phase-9`, and `examples.txt` to the 45 examples of Stage 34 (`industry-lines-example` is the newest).
3. Check the inventory against the code, settle its questions (the message above answers them, or ask in one message), freeze `checklist.md` with the answers at its foot.
4. Record a figure for the start: W13 on the base (only a change of the engine can move it), the size of the built app, and the time of `engine.businesses` with nine lines (item 46).

## One unit at a time
The units are those of `run-phase.md`: A shared pieces, B catalog and active businesses, C add-ons and partnerships, D performance and health, E the desks by family, F Corporate, Risk and Plan, G Reports, exports, Home and Delegation, H journeys and accessibility. The inventory splits them into 27 parts (A1 to H2), each about one sitting, which are the “one unit at a time” of this page. In that order: everything after A stands on it. The parts of E do not need one another; a small one (E5 or E10) first tests the frame.

For each unit:
1. **One builder**, a fresh agent, with a brief of one page: the unit's rows of the checklist, the files to reuse, the lessons, what not to touch. No second unit is being built meanwhile.
2. The builder runs only what it touches: its Vitest files, `tsc` of one package, eslint on changed files, the browser file of the surface (`pnpm --filter @denovo/web exec playwright test e2e/<file> --trace off`), and looks at every changed screen itself, light and dark, by `DENOVO_LOOK` (`CLAUDE.md` §9.4).
3. The coordinator reads the difference and the images, saves, and puts the version on GitHub: all unit tests, types, lint and examples, and every browser test. **The next unit starts at once**; what GitHub finds goes back to the builder that made it.
4. **The owner sees two or three images of each finished unit**, with one plain line about each, and may redirect while it is cheap. That is not a gate, and no unit waits for it.
5. No review for each unit. An early one, by a fresh reviewer, only where a unit adds an order, changes what is saved or how money is reckoned; a screen that sends an order the engine already takes is not that.

At the end of the stage, as in Stages 32 to 34: one full review by two fresh reviewers who divide it (a proposal: one takes figures against the read models, orders, refusals and who decides; the other the use of it by keyboard, wording, guidance, both themes, 200% text, interrupted writes), corrections in one batch by the builders who wrote the unit, resumed by their number, at most two rounds, rechecks of the fixes alone, a fresh last word. Then the whole chain once, W13 and the timed game on the coordinator's machine, records, one commit by `publish`, six checks, DONE. Then stop. If the owner chooses three commits (question 7 of the inventory), the later two are titled “correction” and the record is brought up by `reconcile`, as in Stage 34.

## What is different in a stage of screens
- **The engine should hardly move.** A read model that is missing is added in the engine with its test, in the unit that needs it. Anything that changes a game's result is a fault or a new decision: stop and say so. The pinned games stay as they are, and `save.test.ts` proves it.
- **Browser tests alone on GitHub:** `CHAIN="web-build browser-list e2e1 e2e2" TESTS=no suite.sh push TREE "..."`, on four machines; without `TESTS=no` the unit tests run beside them. `PROBES` is wanted only if the engine changed.
- **Screenshots.** The committed ones are the owner's machine's (Edge on Windows). A cloud session never regenerates them: list what changed under “regenerate screenshots” in STATUS.
- **Guidance reads the config.** Items 13, 44, 57 and 79 each ask for a test that a changed figure changes the text. Build the way once, in A.
- **Money in logs and change lists** is raw cents for most lines. One formatter, in A.
- **Test data.** The two invented data sets of `apps/web/test/fixture-data.ts` have few banks and counties, and a group takes some 30 to 40 months to open all its lines by orders. A state opened once by `bin/company-lines.ts` and `bin/every-line.ts` and restored in each test, as `existingBank` does in `e2e/opening.ts`, saves minutes in every run. Build it in A.
- **A test waits for a heading, never for a time**, and names a region with `exact: true` (`CLAUDE.md` §8.7).
- `apps/web` imports only types from `@denovo/sim`.

## What the session before learned about its own time
- What held the stage up was building and review, then waiting for one thing at a time. Start the run on GitHub, the last reviewer and the records together.
- An older fault found late cost a third round: a screen that asks for a forecast meets it first. Play the case “one line at work, another being opened” in every unit that shows a projection (`pending-opening-forecast.test.ts`).
- A builder in another session took the owner's word only in its own chat. Agents of the coordinator's own session need no such step: with one unit at a time, use them, and keep further sessions for the reviews.
- The recovery record holds at most two correction rounds (`fixAttemptsUsed`); a third, by the owner's word, is written in `decisions` and the count stays at 2.
- The browser part of a run prints nothing of the scripts' own lines unless they begin with PLAY, PROBE or BAD.
- Never let the script that reads a transcript search for words it contains itself.

## Owed or waiting, not part of Stage 35
- Item 121, two rules for the owner: a closed company's last money that waits while the parent is restricted, and nine lines that lose the financial holding company standing after some six years. The screens must say why in both cases.
- Item 120, the speed of a bank with nine lines: accepted by the owner unless it can be made faster with the game the same to the last bit; Stage 36 asks how its acceptance check is to read.
- The questions for `CLAUDE.md` §8.7 at the foot of both Stage 34 handoffs, when the owner next edits it.
