# Stage 33, q2: recheck of correction round 1

Candidate `side/w33g`, tree 1c62d6b6, unchanged. My copies are `s33/q2/g1` and `g2`; the deliberate errors were put back.

**Verdict: PASS for q2's part.** All four findings are mended. The new check never refused a good save. Three small points at the end; none blocks.

| Finding | Result |
|---|---|
| 1. An agency's other carrier left out of the register | **PASS** |
| 2. A failure that cost nothing deleted from a save | **PASS** |
| 3. A merchant line stopped a month early | **PASS** |
| 4. That a failure stops a line untested | **PASS** |

## The save check (point 4): can the game write what it refuses?
**By reading:** the check asks for a row only where a line counts today and its opening was paid for before the month. In the code a case comes to count once, its paid month is written once, and its signed terms do not change; a renewal must keep the company's name. So a line asked about was in the register in that month. Where an earlier draw may have had the company down, it lets the save pass.

**By play:** every month saved, loaded, and its forecast packet opened.

| Play | Good saves loaded | Refused |
|---|---|---|
| `rand.mts`, companies failing at 60% a year, 17 games | 1,009 | 0 |
| `rand.mts`, 25% a year, 16 games | 960 | 0 |
| `addon.mts`: nine treasury add-ons with partners, six games; an insurer beside an agency | about 275 | 0 |

- `rand.mts` opens 15 kinds of line, bank and affiliate, at random months, several on one company. It launches, renews, commits, restarts, converts, offers for sale and closes at random, down or not.
- It met 314 failures, 13 of them a second failure of a company as soon as it was back, 15 that cost nothing, and 80 months marked as spared by a given economy.
- An agency's other carrier has its appointment end in the course of these games.
- **Altered:** each standing failure taken out by itself, 307 times: all refused.

**The three gaps are stated fairly.** The third is real: replace the row by a mark that the month was spared and the save loads, and the agency works on (`alt2.mts`). It is the same limit the early review accepted for storms.

## The other three
- **Carrier:** `second` is in the register; when its draw comes up it fails, and the agency places nothing the next month. That the whole line stops is logged as default 9 with the other course.
- **Merchant:** a one-month failure in month 20: revenue in that month is $10,568.05 in both games, where it had been $0. Suspended at the close, nothing the month after. The new tests do the same for merchant, sponsor bank, fund finance, asset-based and warehouse, by a supplier and by the head office.
- **Tests:** my 13 errors are all caught, by `shocks-lines` alone, each by its own desk's case. Of the 24 new errors I ran 8 (both checks of the month, a line not opened, four on the save check, the mark of a given month): all caught.

## Small points, not blocking
1. **A month may be both failed and spared.** With the row of a cost-free failure kept and its month also marked spared, the save loads (`shocks-validation.ts`: the test for a contradiction reads the bank's books only). The line stays stopped, so nothing is gained. Mend: also refuse a spared month that has a row.
2. **A test title says more than the test.** `shocks-proof.test.ts` 57: "...is refused, and one that says the month was spared". Nothing in it tries that, and such a save is accepted. Reword the title.
3. **By reading only, not played.** A given month is spared for a company that a line names, and within four months the player signs an insurer of the group under that very name. The register then drops the name and the mark looks false, so a good save would be refused. Given economies are used by the tools alone, not by the app, so no player can meet it. The name rule itself is older than this round.

## Not covered
- The severe recession and both backtests run whole; the supplied data; the other 16 new errors; the browser.
- Off = base was not run again by me. The builder says it was, at four months.
- The older tests set again are q1's. I saw only that the asset-based bench plays with no company failing and that the syndication scene asks 4.99 times, as the brief says.
- Correspondent lines were not part of the random play, nor was the insurer in it: it had its own game.
