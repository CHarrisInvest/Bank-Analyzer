# The optional auto-advance stop (the owner's word, 27 December 2026; paths under denovo/)
On "stop, base" (7493cdc0, denovo 6d57f7c8). Nothing saved, no SAVE_VERSION, no pin, no existing test changed.

- **The choice**: "Stop when a business needs your answer", ticked in the menu beside Continue, under Play 12 months. Off until chosen; kept in the browser (`state/prefs.ts`). Its words say that what goes on waiting does not stop it again.
- **The rule** is Home's (`waitingOf`): `advance.ts` (`comesToWait`) sets what waits after a month beside what waited before it, in the loop, and keeps nothing. A sum that grows is the same thing; a stop that hardens (restart, then only wind down) is a new one.
- **Order**: failure, removal, serious alert, then this, then the rest (`stopReason`).
- **What the player sees**: the summary of the run names the business, what it asks, and links to its page; also where the run ends after one month.
- **Workers**: the engine's worker now loads the words of Home. `@denovo/ui/format` (new export) gives the money formats without the components; six files import it, `words.ts` by that one line. Without it `pnpm web` stopped the engine; the built app did not show it.

## Held by
- `packages/sim/test/answer-stop.test.ts` (3): coming, going on, coming again; order; the last month of a run. Three errors put in: all fail.
- `apps/web/test/answer-stop.test.ts` (7): five games, each month Home first lists something and no other; the same months with it on and off have one hash.
- `apps/web/test/worker-imports.test.ts` (2): the workers load no component and no style.
- `e2e/answer-stop.spec.ts` (2): by keyboard; a set-up payment falls due in the third month, the run stops, leads to the page, and does not stop for it again; and plays past it where the stop is off.
- Also run: game, interface, home-delegation, recovery browser files; host, home-words, business-words, recovery, automation and save tests; types; lint.

## For the records
- An owner's decision row: the stop, off by default. 26 §6: "a business that needs an answer" is now among the stops.
- With the stop on, each month reads the view of the businesses: 0.1 to 0.3 seconds a month on this machine under load, none where the bank has no business. Off, it costs nothing.
- Approval that is about to run out can be renewed in its last month, before it lapses. Home, and so the stop, tells it only once it has lapsed. A line for Home, if wanted: not changed.
- As before this: a run a serious alert stops after one month shows no summary.
