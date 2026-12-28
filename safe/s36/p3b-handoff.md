# Piece 3 B: handoff (rows 26 to 29, and 32; copy SP/side/p3b, `git diff` without HEAD, and 7 new files)
No rule of the engine, saved field or SAVE_VERSION moves. `packages/sim` changes in one read model, `standing.ts` (below). `save.test` and `economy-game.test` pass unchanged.

**Row 26.** `NumberField.tsx`: `asPercent` writes every decimal a share has, so `readPercent` reads the same share back; `asBps` the same for basis points. The ends of a range allow for the tail of 0.07 x 100. All fields of a percent use the pair now: Funding, Securities, the band to lend within, Fees (earnings credit), Offices, Marketing, and the families. Found besides: a placement with an insurer typed 33.35 was *signed* as 33.4; a launch's 9.45% was read back as 9.5%. A share the player set is told as given, to two decimals (`formatShareSet`), on Limits, ALCO, Concentrations, CRA, Compliance, Deposits, the change list and the reasons in it.
**Row 27.** Each in turn:
- *Nothing*: `business-words.ts` leaves out what came to nothing or says it in a word; a sum under a dollar keeps its cents. "queue 0, refused 0" is the engine's news that a trouble ended: "Nobody waits to be served, and nobody was turned away."
- *Months*: written whole everywhere; the short form stands under the axis of a chart alone (`monthOnAxis`), its readout and table are whole.
- *17001*: "community development fund 1 of December 2027" (`askedIn`: the engine's number is month and place), for dealers' and investment banks' clients too.
- *Card program*: `LastClose.halted` (optional field) says the head office was shut, a company was down, or an incident; for insurance, trust and wealth desks too. "Controls not ready" no longer blames controls for a storm.
- *"next month"*: as Home, "As things stand its owner can pay in what it lacks next month". *Closing page*: "played on as things stand, its owner could not pay in all it needs in time. It may be able to pay in more than that shows."
**Row 28.** `corporate-words.ts`, its words in `ui/corporate-records.json` (`reasons`, `words`), used by alerts, Home, refusals, minutes, tickets and every table of Corporate. The change list showed what the board agreed to as the raw code and JSON; now "The board: raising money, Agreed to". `corporate-words.test.ts` reads the engine's code and fails on a sentence with no words.
**Row 29.** `CapitalPath.tsx`: on the ticket and in the window before signing, a chart of common equity tier 1 on both paths; its "Show data table" has every month: capital, leverage, cash, and what the holding company can spare. Figures are the forecast's (`engine/corporate.ts`, `path`); the test sets them beside Capital plan's own projection before and after signing.
**Row 32.** `outcomeTexts` takes the line as the catalog has it now (`businessCatalog`, asked by the page of one that is over): "may be proposed again now" only where `open`; else "The line cannot be proposed now." and the launch page's first reason; nothing until the catalog has answered. A refusal still in its wait: "It may not be proposed again before {month}". Closing form: "... only once nothing is left of it, and every service that works through it is closed, or withdrawn where it is not set up." Guidance points to the catalog. `had-again.test.ts` holds each to a launch signed on a copy.

**Join.** Small edits in files your last corrections touch: `home-words.ts` (`because`, one import, `ended` gone), `words.ts` (one line in `answersOf`, `nextOf`'s refusal), `business-orders.json` (`again`, `againWith`, `busyNext`, `signedShort`, `owner`; not `handsOver`), `Shell.tsx` (month names). p3a also edits `standing.ts`, elsewhere in the file.

**Choices by default (other course)**
1. Full precision in a field, two decimals in text (round what is typed to two).
2. The news that a queue is gone stays, in words (drop the alert in the host).
3. Clients are named by kind, month and place, since CLAUDE.md forbids names in config (a shipped list of names: the data pipeline, the owner's machine).
4. Months whole in tables too, some columns 8 to 36 px wider (short in narrow columns).
5. Where a line is held, the page gives one reason and not all (only what happened).

**Existing tests changed, each for a sentence or form that changed**: `held-choices`, `capital-markets`, `family-news`, `news-faults` (month and names); `record-figures`, `record-figures-market` (Corporate's sentences); `business-words` ("Room to sell $0" to "No room to sell loans"); `restart-words`, `owner-asks`, `closing-clients`, `business-frame` (rows 27, 32); `format.test` (short month). Browser: `corporate`, `game`, `visual`, `looks`, `capital-markets`, `active-businesses`, `starting-again`, `journeys`.

**Checks**
- Types of ui, config, sim, web; eslint on all changed files: clean.
- Vitest: every file of `apps/web/test` in batches, `packages/ui/test`, `packages/config/test`, and in sim `save`, `economy-game`, `business-standing`, `partnerships`. All pass on their last run. After row 32 only the 10 web files that hold its sentences and config ran again.
- Browser: every file but `visual`, in batches; all pass on their last run. `percent-fields.spec` applies a two-decimal value to every percent field of the decision screens (25 screen and mode pairs); it and three unit tests fail with the old helper put back.
- `visual.spec` ran only to draw this machine's images (SP/s36/p3b/visual; Corporate: SP/s36/p3b/look). I looked at seven pictures, all dark, 1280.
**Flaky, seen once each under load, passed when run again**: `journeys` "takes back a change made to several businesses" (reads the list before it is drawn anew) and `looks` "bankers" at 200% (a table not yet reachable by keyboard). Neither was mended.

**Not run**: the whole suite; state hashes of `business-games` and `every-line` beside the base (the only engine file changed is a read model no month reads: `standing()` is called by selectors, partnerships and break-evens); 1440 and light theme by eye; mutations beyond row 26's.
**Not proved by play**: the refusal in `had-again.test` is written into the case by hand, since no seed was looked for; so is "not before" its month.

**Records need**: close 138, 140, 143, and the percent fault of p2's handoff; the five choices; row 32. **Committed images**: nearly all 106 differ, since the bar at the top now writes the month whole: regenerate all on the owner's machine.
**Found and left**: the engine rounds the shares of a securities rule to whole percents in the change list (`mixText`), so 45.25% to 45.4% shows no line. Interest-rate risk ignores a deposit beta or life typed to a third decimal (compared to 0.005). Corporate's own labels (EPS, TBVPS, "Non-objection not indicated") are terse, and are the app's, not the engine's.
