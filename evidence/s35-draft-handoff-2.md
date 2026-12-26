#### Stage 35 handoff

**Stage 35, parts A to D, 26 December 2026.** The section Businesses: a catalog of all 60 lines, a launch in five steps, a page and orders for each business, one change for several, add-ons, partnerships, performance and health; and any order signed this month can be taken back until Continue. [Decisions 9.35.1–34](OWNER_DECISIONS.md#phase-9-stage-35--dedicated-screens), the [log entry](24_design_decisions_and_realism_notes.md#2026-12-26--phase-9-stage-35-parts-a-to-d--dedicated-screens-the-businesses-section), the [evidence](../../denovo/README.md#stage-35-parts-a-to-d-verification).

Preserve:

- No screen reckons what the engine can say. What is open is tried on a copy (`ordersOpen`, `changeTerms`, the add-ons), and its reason is the engine's.
- `proposedTerms` is the one source of terms, for the catalog, the launch, the add-ons and the studies. `fieldsOf` and `beyondUsual` are the one place that bounds a draft: a family's own form uses both.
- Whoever wants what a month changed reads `monthChanges(state)`, never `state.changes`. An order that replaces something as it is signed is kept by `keep()` (`game/kept.ts`), called once in `submitDecisions`.
- A withdrawal is accepted only if the player could have reached that game without the order and a save of it would open.
- What a bank's past does to a line is told by `line-history.ts`, and what stands against a restart by `restart.ts`: one sentence for each cause.
- Every cut of `engine.performance` equals the income statement of the same books and months, or shows no figure.
- A new sentence or control of the engine needs its words: `business-words.test.ts` reads the code and fails without an example.

Found the hard way (for `CLAUDE.md` §8.7 when the owner next edits it):

- A reason with three causes in one sentence is false for two of them. Tests did not see it; a player did.
- Two copies that both fail to reproduce a month prove nothing by agreeing.
- A term equal to what is *set* may differ from what is *in force*: compare with the second.
- A button that is off while something loads loses the press. Let the next step say that it waits.
- A test that types into a list waits for the option before it presses Enter.
- Tests made by `it.each` need names of their own: GitHub counts each name once.
- A sum a player is told to pay must be proved by paying it: played forward, once, and the thing done. A debt is not what a company lacks.
- Whatever a correction adds is new and needs its own look: the worst fault of round 2 was in what round 1 had added.
- A version sent to GitHub while a builder is at work may hold half an edit.

**For part E.** The slots are `FAMILY_PANELS` and `FAMILY_TERMS` in `screens/businesses/families.ts`; items 13, 23, 25, 44, 56, 57, 79, 91, 125 and 129. **For part F.** Items 57, 100, 119 and 127. **For part G.** Items 57, 128 and 129. **Before Stage 36.** Item 123.
