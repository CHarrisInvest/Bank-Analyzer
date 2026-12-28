# Review 2, "Use, F" (tree a4d8ffc7 over bd74c75c): FAIL
Played on eleven invented games of my own (seeds REV2-*, `rev-final-2/games`) and one listed bank taken from an existing test, in the browser, port 5200; pictures and texts in `rev-final-2/shots` and `text`. The copy is put back: tree a4d8ffc7 again.

| Row | Verdict | How I know |
|---|---|---|
| F1.1 Structure: companies, five businesses paid in one signing, dealer helped by the link, money home | PASS | Done on `mix` and `mix3`: five orders signed, all five paid; dealer's largest issue $89.5K to $2.07M; $359,260 sent home, the row gone |
| F1.1 what the holding company owes, paid as told | **FAIL** | 1 and 2: the way told works and comes in the month told; once signed, the page says the opposite |
| F1b raw data gone, nothing lost | **FAIL** | Every closed table on eight tabs and Capital plan opened on a listed bank and a group: 3 |
| F1a closing in debt, by its page | PASS | One adviser: Home's line, sum, signing, the month after ("What it holds will do", which H2 never saw); I did not play its last two months |
| F2.1 Capital, Limits, Concentrations, Applications, CRA | PASS | Eight desks, one closing; seven proposals over seven months, one refused, each answered in its month |
| F2.2 Disasters | PASS, with 7 | A storm of the engine's own draw: office December, head office January, restart open in January; dealer closed instead: its row goes |
| F3.1 Forecast | **FAIL** by 4, an older fault | Rows add up in five games (first period, by hand); closing, stopped and unpaid lines told |
| F3.1 Industry > Businesses | PASS | With and without a month played |
| Keyboard alone | PASS | Structure (choose, type, sign, withdraw, focus kept), Disasters, Forecast, Industry |
| Themes, 200% | PASS | 30 screens, light, 200% light, 200% dark at 1440: no fault measured; two sheets of six looked at |
| Changed tests | PASS | business-frame, restart-words, business-orders-ui, corporate.spec as strict as before |

## BLOCKING
**1. The right order signed, the page tells the player to close a company** (F1b; `packages/sim/src/businesses/group-money.ts`, `ownerDebts`; `Group.tsx`, `Owed`; `group-money.json`, `owed.none`). Game `bills` (owes $54,956.18, restricted): the sale of 68,000 shares, "free again from December 2030", chosen, reviewed, authorized. From that moment, and in the two months until it settles, the panel reads "It sells new shares to a few investors. The order is not open now. No order open now would bring it cash. It can close a company and wait for what is left to come home." Nothing says the sale is signed or pending; the debt was paid in December 2030, as first told.
 The advice is also untrue: while the holding company is restricted nothing may go home. Followed in the engine: the settlement company closed, over after two months, its $57,064,789 still waiting 28 months later (the rule of STATUS 121). A player who obeys closes a sound company for nothing.
**2. The same with money home** (same function: the ways are tried on a game that already holds this month's order, though the comment in `groupMoney` says none is). Game `bills3`: "Settlement company sends money home ... free again from December 2029". Signed, it becomes "it is not free again within the 6 months followed here", and the dividend beside it, which the bank cannot pay (its own review: "omitted"), becomes "Following this order alone ... free again from December 2029", in the next month too. It came in December, by the first. The existing test (`group-money.spec.ts`) signs and plays four months without reading the panel between.
**3. Ratings a hundred times too small** (F1b; `corporate/record-tables.ts:218`, `inputText`). "What the agency read: Assets $2,804,684" of a bank with $280M, and the scale "$1,000,000 to $500,000,000" for the config's $100M to $50B: the figure is in dollars and is divided by 100 again. Corporate > Ratings, both closed tables, every rated bank. Two names there are untrue as well: "Largest concentration, of its limit" is the largest family's share of loans, and "Lines of business" counts kinds of loans (`corporate/ratings.ts`, `bankInputs`).
**4. "Forecast unavailable" for the whole month** (older: the same on bd74c75c; `businesses/cards.ts:36`, "Expected one card mandate", from `clearing.ts`; no unit of F to H, but it empties F3's page and is reached by F1b's form). Pay to set up the agent card program while treasury management, an adviser, a trust department or merchant services is at work: 4 of 7 neighbours tried, on both kinds of invented data. Until the month is played every forecast throws: Plan > Forecast, and "Preview unavailable" beside a draft on Marketing. Retry does not help. The month itself plays. Cause seen: the forecast has a card market and no card desk yet, so no bid. The preview beside the order still works before signing.

## NON-BLOCKING
5. F1b: "Owes now: Nothing" and "The bank can lend it nothing now. The company has bills past their date" of one adviser on one page (`mix`, a month on): the arrears are those of the month to come. The refusal is right, the words are a month early.
6. F1b: an investment bank that is stopped is told "It can sign no issue its clients bring: $12,568,000 more ... would carry the smallest", above "No capital can go in now" (`fhc`; `companyOf` leaves out only closing ones). No order follows from it.
7. F2: in the storm's own month Disasters says the dealer is "Stopped until the head office's people are back"; its page, Active and Home say "Open", and Home "Nothing waits for you now". A month later all agree. Also "The rest take up their work again by themselves" under "No business waits".
8. G2: Home is silent on two things only the player can do: a company at work with bills unpaid ($31,030, then $129,901; one alert, then nothing under "Waits for you"), and $359,260 left in a company that is over. The company's page says "Funded: No" and names no way to pay either; Structure has both.
9. G2: five money orders read "the board agreed to a new line of business" five times on Home (`home.json`, `business`).
10. F1b: the rating stands at BBB- with 83.7 points where the new scale table gives A for 79. The rule (a step at a time) was in the raw data and is said nowhere now. "Watch: false" and "88.930855" beside it are older.

## Not run
Failed bank: Structure alone seen (it opens, "Bank closed. Read-only history."). The supplied data. A preferred or note payment missed by the holding company. Outside limits past their mark. Touch and compact. Whole suites, the pins, timing. No deliberate errors planted.
