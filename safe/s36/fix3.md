# Correction round 1 of piece 2
Your copy: SP/side/fx3 (HEAD 2434a8d9; index = pieces 1 and 2 with piece 1's corrections; `git diff` is your change). Port 5203. Read SP/s36/common.md, checklist.md rows 16 to 20, rv4-report.md whole, p2-handoff.md.
1. BLOCKING B1: after Apply or Discard by mouse the page stays where it is, on every decision screen, at 100% and 200%, and by keyboard the focus still lands where row 17 asks and is seen. A test over every decision screen: how far the page moved.
2. BLOCKING B2: the wanted cell is remembered (row and column) until that cell has the focus; no late effect of another row uses it up; the keys act on the row that shows the focus. Held by a test that is sure to fail without the mend (a slowed processor, or a unit test of the order of effects), at 100% and 200%. No timeout longer, no test weaker.
3. The one error not caught (alert names in a run's summary): a test. The non-blocking ones: mend where it is a line or two at the root, else say why not.
What was added last to mend something was where the next fault was in every round: change as little as possible, and look at every other table and page that uses the same component.
Hand in SP/s36/fx3-handoff.md, at most 30 lines.
