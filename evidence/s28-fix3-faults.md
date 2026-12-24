# Stage 28, correction round 3, part 2 — inherited faults (the owner, 24 December 2026)

The owner: "Add addressing those older faults to the beginning of stage 29 unless stage 28 requires an additional correction round (in which case, can be included with correction round)".
This reopens customer swaps (25), syndications (26) and the trust and securitization code (24) for these faults alone. Nothing else in finished stages is reopened.

Faults (STATUS items of Stage 28; exact sequences in `s28/f1-handoff.md` N7, `s28/i1-handoff.md`, `s28/i1/syn.mts`, `s28/f2-handoff.md`):
1. Item 30: a save or a forecast packet is refused after the desk's own order and then a runoff, conversion or restart in the same month (customer swaps at the bank and at its subsidiary's
   office; syndications).
2. Item 30: a renewed agreement is lost when the desk is converted to a partner, and the partner is refused later (both lines).
3. Item 35: an entity order stops the game while the swaps office owes part of a bill, or while the bank keeps a trust's servicing rights.
4. Item 36: a swaps office left owing for years makes saves refuse to load.

For each: reproduce on the base first; fix as Stage 28 fixed the same fault in its own lines (`acceptable`, the renewed expiry in `lifecycle.ts`, `awaiting` in `settle.ts`); a test that fails without the fix; every pair
of orders for both lines with save, load, packet and identical continuation. Look for the same faults in every other line with a desk, a renewal or a subsidiary, and report what is found: fix those of the same four
kinds, list others. Item 31 (money left in other wound-down subsidiaries) is a rule to choose and not a fault: it stays with Stage 34.
Pins and the 38 examples must not move; if a fix must move one, stop and report. A separate builder and a separate reviewer. Part 1 of the round (records) is another builder's: do not edit docs/spec or denovo/README.md; put the text for STATUS 30, 35 and 36 and for any decision row in your handoff.
Also: F2 of `rX2-report.md` (a test for the `receipts` half of `awaiting`: play some months between the trust's sale and the order) and F3 (a test that only the capital markets family may name a security class).
