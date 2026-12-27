# F1a: a company that closes in debt and still serves clients (copy `side/f1`, under `denovo/`)
**The rule.** One function, `stepOf` (`packages/sim/src/businesses/closing.ts`, new), reads the company as the month finds it and says, in this order: (1) settle a held processor's statement, if the order is open; (2) hand on its clients, whenever it owes nothing, the engine takes the order, and it has the people and cash the month will ask for; (3) pay: what it owes, its bills until the clients can be handed on, that cost, and the last pay, less what it holds, never more than it owes. Where all it owes would still leave it a month behind for good, pay nothing and wait.
**Foretelling.** `followed` plays the engine's own months on a copy and asks `stepOf` in each (36 at most, config `closing`). An end is named only where that play came to one. No list of plans is left: `closed`, `closing` and the bisection of `pay-in.ts` are gone.
**What the page says.** "Its way to the end, this month" always stands open over the payment form. While the handing over is open it is said every month until signed, then that it is signed. No end is told, and why: an incident or a run on the bank lasts, the owner will not have the money, loans it is tied to, or none came.
**(e)** Incident: nothing told while it lasts. Signed handover: never "leave by themselves". **(f)** Form, "Funded" and "What waits": one sum; where more is asked than is lacking, each says how much is lacking and that the rest is for bills to come. A payment due now carries its month.
**No longer said:** "Even so it is not over within two years" (both), "Even $X, paid for two years, does not do it" of a closing, "It goes on winding down after that".

## Played: the page followed to the letter (scripts and logs: scratchpad `f1w/`, `follow.mts`, `new7.jsonl`, `old.jsonl`)
109 closings: the reviewer's 63 and 46 new ones (nine lines, up to five depths, invented and supplied data).
| | Before | Now |
|---|---|---|
| Over within the 60 months followed | 107 | 109 |
| Every end told, in every month, was the one that came | 101 | 107 |
| Over the 107 that ended both ways | | 16 months and $171,967 less |
| Slowest view | 6.9 s | 0.7 s (three runs at once) |
- The reviewer's three: (a) adviser told its true end at once or that none can be told during an incident; (b) said in the month and each after; (c) `w_merchantSub_10_3` settled first, over in 6 months with 2 payments, before never.
- **The two whose told end moved** (`c_advisory_9`, `c_ria_14`): people left the company by the game's own draw, which no projection sees. The page told the new end the month after, and that came.
- **Worse in 3 of 109:** `c_merchantCompany_5` one month and $8,530 (it waits a month for a margin of a twentieth; the former way was told wrong there). Two agencies $300 and $555, same month: the page hands on clients who would have left by themselves that month.
- **Signed a month late** (42 cases) and **an incident in the very month of the handover** (43): all over. Mostly 1 to 3 months later; 7 to 9 in five of each, where its cash ran out before the order was signed again. Told right again from the month after. These two runs were made just before the last change to what is said (not to what is done): no end told of any company in a month with an incident, and the owner's lack of money as a reason.
- `payIn` never moved a game's hash. No processor or servicing company came into debt with clients (10 tries): not played.

## Checks
- Vitest, final text: 13 files, 716 of 716 (`save` and `economy-game` pins, `closing-money`, `pay-in`, `holds`, `restart` untouched). Browser: active businesses and insurer, all passed on the final text; community and processing passed before the last two sentences. Types and lint clean. Looked at, light and dark: `F1a-look/`. Not looked at: 200% text, touch.
- New in `closing-clients.test.ts`: followed month by month (four lines, on time and a month late), the held statement with and without settling, the incident, one page one sum. In `business-frame.test.tsx`: the words of each.
- **Tests changed:** `business-frame` (the two "Even so" sentences are gone; `way` in the literal), `restart-words` (`way`), config `business-orders-ui` (placeholder `short`).
- No saved field, version, pin, digested file or refusal changed. `service.ts` gained `crewed`, read by views alone.

## Left
- For a moment, until `payIn` has answered, "What waits" still shows the old plain line ("is to pay in the $X it owes", no date), as before.
- Of F1 only this is built. For the records: item 137 closes with this and with F1b's capital into a dealer at work.
