# Stage 29, correction round 1 of 2 — unit A (from `rA-report.md`)

In the side copy `side/r29f` (unit A as reviewed, tree 0bd2ee25). Keep it small and contained; another builder is adding unit B on the main tree and your change will be landed on it by a three-way patch, so touch only the lines needed.
1. BLOCKING 1: a runoff or conversion signed in the month right after the setup is paid (every route) closes and saves cleanly. Test each route by runoff and conversion in the first, second and third month, with reload and packet.
2. BLOCKING 2: capital signed, voted and paid from settled parent cash is not refused at 11a because the month's own costs had already taken the insurer under its minimum. Decide by the balance the payment leaves, and keep "a late rescue
   fails" as 9.P1 row 3 and the house rule in settle.ts mean it: read them and say in the handoff how the two differ. Test one cent short, at the minimum and one cent over; a payment too small to cure; suspension and restart after it.
3. Finding 7: tests for the hiring freeze, the license about to lapse and the insurer's bars at the lock.
4. Finding 8: refuse an altered `finding` in a runoff close if the save can prove it; otherwise say why not.
5. Findings 3 to 6 are words: the guidance text on the smallest group that can form an insurer in one payment under the board's 10% limit (compute it: about $51-55M of equity); the handoff's list for the coordinator.
Look for the same kind of fault in the first months of the other lines this stage's code shares (report, do not change them).
Verify: insurer tests, entity-books, business-authority, desk-orders, capital-markets-authority, investment-bank-authority, holding-capital, organization; eslint; every typecheck; 200 bank-months of random play that starts orders in the first months.
