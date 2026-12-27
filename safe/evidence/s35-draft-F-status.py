# run from the repository root; applies parts F to H to docs/spec/STATUS.md. ROW is filled by the coordinator.
import re
p='docs/spec/STATUS.md'; s=open(p,encoding='utf8').read()
def sub(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:80],s.count(a)); s=s.replace(a,b)
sub("part E is built in three lanes, then F to H.","part E and then F to H followed on 27 December: Stage 35 is done.")
sub("dedicated screens, is under way** by the owner's word of 26 December 2026, in three commits: parts A to D the first, part E, a page for each business, the second ([handoff](#stage-35-handoff)).","dedicated screens, is built** by the owner's word of 26 December 2026, in three commits: parts A to D, part E, a page for each business, and parts F to H, the other screens ([handoff](#stage-35-handoff)), each reviewed.")
ROW="""@@ROW@@"""
i=s.index("| 35 Dedicated screens |"); j=s.index("\n",i); s=s[:i]+ROW+s[j:]
def item(n):
    m=re.search(r'^'+str(n)+r'\. .*$',s,re.M); assert m,n; return m
def close(n,text):
    global s
    m=item(n); s=s[:m.start()]+str(n)+'. *Closed, Stage 35 parts F to H.* '+text+s[m.end():]
def note(n,text):
    global s
    m=item(n); s=s[:m.end()]+' '+text+s[m.end():]
close(57,"The guidance reads its figures from the config, the act's screen sets the level beside what is booked, the returns grid of Reports adds up to income tax, and every risk-weighted item has a name. Checked by `reports.test.ts` and `risk-lines.test.tsx`.")
close(91,"Plan > Forecast shows each line's part of the result, each closed company's only in the months it is of, and with everything else they are the statement's net income. A contract that a closing drops is told. Checked by `lines-beyond.test.tsx`.")
close(100,"Economy > Disasters shows the counties struck with money and loans to come, the offices shut and until when, what is to be started again and when, and who is relied on. Checked by `risk-lines.test.tsx` and `risk-lines.spec.ts`.")
close(119,"What bars a company's money, what waits and what supports it stand under Corporate > Structure, the other banks' businesses under Industry > Businesses, and the reason of a refused order on its page. Checked by `group-money.test.tsx` and `lines-beyond.test.tsx`. That banks compete harder with a wealth desk where there are many offices is an older rule, for Phase 12.")
note(121,"*Stage 35 parts F to H:* Corporate > Structure says why the money waits, and names each reason a standing is lost for and the companies it stops. The two rules are unchanged and the owner's.")
close(127,"Corporate > Structure signs money for several businesses at once, and terms that would undo one of them are refused by its name. Checked by `group-money.spec.ts` and `journeys.spec.ts`.")
close(128,"Delegation names the area that decides for each of the four, with a link. A mode of their own would be a rule of the game (9.35.5). Checked by `home-delegation.spec.ts`.")
close(129,"The board's minutes, dividends, ratings and orders are told in sentences on Home and in the change list. Checked by `home-words.test.tsx`.")
close(135,"Corporate > Structure gives the sum past its date, the sum that clears it with a year of bills, and each way to it with the month the bar is gone. Checked by `group-money.spec.ts`, which follows it.")
close(136,"Checked by `looks.spec.ts`.")
close(137,"One rule says each month what to do now, and an end is named only where playing it on came to one (9.35.60). A dealer too small to sign an issue is led to more capital and what it carries is proposed. Checked by `closing-clients.test.ts` and `group-money.spec.ts`.")
last=max(int(x) for x in re.findall(r'^(\d+)\. ',s,re.M) if int(x)<200); m=item(last)
new=[
"The proposed capital path's month-by-month figures stand nowhere: the raw table that held them on the order ticket is gone, and the ticket shows both ends (9.35.65). Safe: the path in force is under Plan > Capital plan. The owner. Closed by the owner's word, or a table of the months.",
"An approval about to run out can be renewed in its last month. Home tells its date among the dates ahead, but not as a thing that waits for the player, so the optional stop of auto-advance comes only once it has lapsed. Safe: Home and its page give the date. Phase 12, or the owner's word sooner.",
"Small and older, on the screens: headings go from level 1 to level 3; column charts overlap their labels at 200% text (their tables are there); some sentences of Corporate that the engine writes are terse; an adviser's alert says \"Wealth management\" where its page says \"Registered adviser\". Safe: none misleads. Phase 11 or 12.",
"**Before Stage 36's check of accessibility, on the owner's word (9.35.78).** Tables keep their height at 200% text while their rows double (`height.ts`, every screen), so a table of one row shows its heading alone until it is scrolled, and six headings of Corporate's table of peers are cut (whole on hover and in the Columns menu). Safe: nothing is lost, and the fault is older. Closed by a browser test at 200% and a look at every screen with a table.",
"Focus falls to the page after \"Set control modes\" is applied by keyboard, on every decision screen. Older than the stage. Safe: the next Tab starts from the top. Stage 36's check of accessibility.",
"Words, true but rough: alerts of nothing (\"0 customers waiting\"); months written \"Aug 2029\" beside 19 §7's form; \"community development fund 17001\"; a card program that a storm stopped says that its records do not say why; the form's \"next month\" lacks Home's \"as things stand\" (one payment did it in 84 of 86 played); a closing page reckons what a bank's own company may be given on this month's floor alone, and may say for months that the money is not there where it comes. Safe: no order is taken or lost by them. Phase 12.",
"A desk's limits are those the last month opened with (9.35.75), so an order just inside may be refused, about one month in twenty near the limit. Safe: the page says when they are of, and the refusal says why. The owner, or Phase 12.",
"No test holds a column's unit in Corporate's record tables, nor the color in \"Of its limit\", nor the desk's page beside its limit where lines are smaller than the largest. Safe: each is right today, recomputed by a reviewer. Stage 36.",
"Corporate > Structure takes 0.8 to 1.9 seconds on the supplied data to follow a holding company in debt, and Home up to 2 seconds to judge several companies whose bills wait. Safe: drawn at once and filled in after, other screens open meanwhile, and no month or forecast asks for it. Stage 36 measures it.",
@@NEW@@]
s=s[:m.end()]+''.join('\n'+str(last+1+k)+'. '+t for k,t in enumerate(new))+s[m.end():]
a="**For part F.** Item 137 first of all"
i=s.index(a); j=s.index('\n',i)+1
s=s[:i]+"""**Stage 35, parts F to H, 27 December 2026.** The screens there were tell the businesses too: Corporate > Structure, Risk, Capital, Disasters, Plan > Forecast, Industry > Businesses, Reports, Home, the change list and Delegation; and the journeys and the last look. [Decisions 9.35.57–78](OWNER_DECISIONS.md#phase-9-stage-35--dedicated-screens).

Preserve:

- What a closing company is to do comes from `stepOf` (`businesses/closing.ts`), in the monthly advice and in what is foretold; no later payment or month is named where no end was found.
- Home names no sum to pay for a closing company: its page alone does.
- A desk's figures stop at its last month (`asLeft`), and a projected row of a business that is over says `over`.
- The engine's worker loads words and never a component: `@denovo/ui/format`, held by `worker-imports.test.ts`.

Found the hard way:

- A page that is drawn anew after every order loses what it has just said, and the focus: keep the last answer until the next is read (`useKept`).
- `?with=1` is read as a number: a link by number needs a reader that takes one.
- A cost kept in dollars beside others in cents is shown a hundred times too small, and a score out of 100 a hundred times too large as a share.
- A new table names its own width at 200% text (`TableScroll`), and a figure keeps its sign (`Whole`); `looksRight` in `e2e/looks.ts` finds what does not.

**Before Stage 36, on the owner's word.** Item 123 (9.35.10). **Stage 36** begins on the owner's word alone.
"""+s[j:]
sub("No image of the new screens is committed yet: part H adds them.","**Parts F to H** list every image to take (Edge, on the owner's machine): each picture inside a game changes, for the rail and the links under the tabs, 90 of the 106 committed; and `visual.spec.ts` asks for 78 new names, two images each.")
open(p,'w',encoding='utf8').write(s); print('items',last+1,'to',last+len(new))
