# Stage 28, last small repair — APPROVED by the owner, 24 December 2026 ("I approve both")

1. `businesses/service-validation.ts:137`: a saved merchant renewal beside a waiting runoff is refused again: `d.merchant.action==='renew'&&b.pending==='runoff'||badOrder(...)`. Two tests in
   `desk-orders.test.ts`: beside a runoff, and beside the runoff a conversion puts on the old desk; both fail without the line. A restart after a renewal and a runoff after a reconciliation still load.
2. STATUS 30, the comment in `validation.ts` and its test: no committed build ever wrote a save of this version, so "so that earlier saves still load" protects nothing. Refuse a partner's first date
   where the desk had renewed, as this stage's lines did before, or say truly why it is let through..
3. Records: 9.28.39 "unchanged" against 9.28.40; the owner's own sentence on the inherited faults, and that trusts and merchant services were added by the coordinator's order to look for the same faults elsewhere;
   9.28.41's citation; `desk-orders` in README's test command; round 3's counts in the log; rY2's points 1, 2 and 5 (shared costs come of one bank of about $97M of deposits and are used at every size;
   the study leaves out issuer failures, about $1,100 and $6,600 a year; the label "there to be done").
Then: a fresh reviewer of these points alone and what depends on them, the diff against tree 151e5e55 proving nothing else moved, and one final verdict on the whole stage from the combined reports.

Notes for the builder. Point 2 is approved: remove the allowance on swaps, syndications and trusts, so that a save whose partner agreement carries the desk's first date where the desk had renewed is refused, as on this
stage's three lines. If some legitimate save of this very build needs it, prove that and keep it with a true reason. F2 of `rY1-report.md`: if `desk-orders.test.ts` is open anyway, add the main one (a desk running off takes no
renewal, swaps and syndications); the rest stays for Stage 34 and gets a line in STATUS 37. Leave "The result: to be filled by the coordinator", W13, chain and CI alone.
