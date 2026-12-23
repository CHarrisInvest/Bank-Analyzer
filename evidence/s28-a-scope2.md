# Stage 28 unit A, coordinator's rulings on builder a1's three questions (before any review; no correction round used)

1. syndication-reconciliation.test.ts asserts SAVE_VERSION 110. The version is raised under CLAUDE §8.6 and W9, and Stage 27
   (94f8b437) edited the same line 109 → 110. The number moves to 111 with a dated comment and version 110 joins the refused
   ones. The frozen checklist (E4) named one version assertion only; this second one was missed when it was written.
2. syndications.test.ts asserts that 2377 and 7187 are the chart's last accounts. No rule authorizes changing it and none is
   needed: the five new accounts go immediately before 2377. The test stays as it is.
3. The nonbank municipal dealer. 12 §3 row 33 names one legal gate for both entities, municipal securities dealer registration;
   row 27 names FINRA membership and net capital for an own broker-dealer. Adding them to row 33 would add a hard gate, which
   CLAUDE §2.9 reserves to the owner. Follow the spec as written: no FINRA filing and no statutory net capital for ID 33. The
   subsidiary's commitments stay bounded by its cash and by house limits on its own equity. netCapital stays for ID 32, whose
   row and Stage 28's checklist B1 and B3 require it. The stricter reading is logged for the owner to choose.
