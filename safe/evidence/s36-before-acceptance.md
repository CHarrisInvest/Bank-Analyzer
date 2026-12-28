# Two small pieces before Stage 36's acceptance: prepared for a fresh session

Written on 27 December 2026, after Stage 35 was closed. The owner asked whether any open item should join the work just before Stage 36, was given the list below, and answered "proceed as recommended". **Neither piece is begun.** They begin when the owner sends the message that names this page.

This page stands in the recovery record and not in `docs/spec`, because a commit on `phase-9` after a closed stage makes the recovery tool stop (`DONE` is final). The first commit of the work carries it into `STATUS.md` and `OWNER_DECISIONS.md` (rows from 9.36.1).

## What is in
Read each item whole in `docs/spec/STATUS.md`, Open items.

**Piece 1, renewing and starting again** (rules of the game; the owner's 9.35.10)
- 123: cards, trust, wealth and the broker-dealer get an order that renews their agreement; closed lines that can be had only once get a way to start again.
- 139: Home asks for the player's attention while an approval can still be renewed, not once it has lapsed; so does the optional stop of auto-advance.
- 122: an add-on's renewal and its parent's closing signed in the same month refuse each other, whichever is signed first, with the reason.
- 147: at a low confidence of the board, "Hand it to an outside company" says that no sum is let go (one word for it: `DOUBT` in `pay-in.ts`), and money home under Corporate > Structure never shows the engine's own "Risk exceeds mandate".

**Piece 2, accessibility** (the owner's 9.35.78)
- 141: tables grow with the text at 200% (`height.ts`, every screen), and the six cut headings of Corporate's table of peers.
- 142: the focus stays where it was after "Set control modes" is applied by keyboard, on every decision screen.
- 140, in part: heading levels that skip from 1 to 3, chart labels that overlap at 200% text, and the alert that says "Wealth management" where the page says "Registered adviser". The terse sentences of Corporate stay where they are.
- 145 and 149: tests for figures, units and choices that are right today and that nothing holds.

**Left out, as told to the owner:** 143, 144, 146 and 148 (rough words and told limits; Stage 36 measures 146), 121, 130 to 134 and the other rules and balance (Phase 12), 138 (only if the owner misses it).

## How it is recorded
- Stage 35 is `DONE` with no lease. The recovery tool knows stages alone, so both pieces are recorded as the first part of Stage 36: `PLANNED` for 36, one commit by `publish` titled `Phase 9, Stage 36: ...`. The acceptance follows later, on the owner's word, as `Phase 9, Stage 36 correction: ...`, and `reconcile` closes the stage at its end, as it did for Stage 35. Say in the record and in STATUS that the acceptance is not begun.
- After the first commit the tool stays at PENDING_CI and can save nothing once a second commit is on `phase-9`; until then record the run of its checks in it.

## How to work
- Piece 1 first, whole, then piece 2: a builder, then a fresh reviewer, for each, at most two correction rounds each. If anything serious is left, stop and ask the owner. After both: one whole chain on the final version, W13 on the idle machine (piece 1 may touch a month), records, the commit, the six official checks. Then stop. The acceptance (units A to F of Stage 36) needs a word of its own.
- Piece 1 is freshly specified by its first builder in half a page (what a renewal costs, for how long, who approves it, what a second start keeps of the first) by the rules the other lines have already; ordinary choices are taken as recommended and recorded. Anything CLAUDE.md §2.9 names goes to the owner.
- The standard game should not move. If a new saved field cannot be avoided, `SAVE_VERSION` rises and the pins are set again with a dated comment, and every figure of the standard game is shown to be the same.
- Item 141 touches every screen with a table: look at each, in both themes, at 1280 and at 200% text.

## Learned in Stage 35's corrections
- Say less. In every round the next fault was in a sentence made more exact to mend the last. A sentence claims only what a play on a copy has just shown.
- Look next door before handing in: the same words in the other states (forming, stopped, closing, over, taken over), on the other screens that tell the same thing, and for the bank as for the holding company.
- Expected figures come from the ledger, the contracts or the config, never from the view. Recomputing Corporate's tables so found eight wrong or missing figures that every other test passed.
- Before handing in, find by search every test file that names what was changed, `packages/sim/test` included.
- A browser test that fails once is looked into, not run again: three were presses faster than a list moves the focus, one was a fault of the screen.
- An agent that waits at a permission prompt cannot say so. If its files have not changed for 20 minutes, look, and tell the owner which prompt to answer in the app.
- A check in the record is an object (`id`, `command`, `result`, `exit`, `evidence`), never a sentence.
- Working copies of trees, the join of several builders' patches and the tests on GitHub: the tools beside this page (`s35-tool-*.txt`), with the new session's own branch in place of the old one.
