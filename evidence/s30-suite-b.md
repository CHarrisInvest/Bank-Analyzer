# Stage 30 both units (tree c4d155fa2a2f1a891a099de43f770f50f05092b2), GitHub
```
run 51719156252	completed	failure
static (typecheck)=success:69s examples (2)=success:190s errors (4)=success:71s unit (7)=success:188s errors (0)=success:73s play (8)=success:789s errors (1)=success:81s unit (6)=success:218s examples (1)=success:177s static (lint)=success:36s static (list)=success:178s play (2)=success:950s play (5)=success:464s errors (2)=success:86s unit (2)=success:159s unit (4)=success:205s errors (5)=success:74s examples (0)=success:143s unit (8)=success:124s unit (3)=success:103s errors (3)=success:94s unit (1)=failure:113s unit (5)=failure:199s play (6)=success:802s play (4)=success:507s play (0)=success:702s play (3)=success:683s play (9)=success:729s play (11)=success:734s play (7)=success:556s pla
wall 1015 s
SUITE c4d155fa2a2f1a891a099de43f770f50f05092b2 Stage 30, both units
TESTS 4310 in 312 files, passed 4308, failed 2 (2 expected), not run exactly once 0
EXPECTED packages/sim/test/save.test.ts: golden hashes > reproduces the same state from the same seed and decisions at 24 and 120 months 
EXPECTED packages/sim/test/economy-game.test.ts: golden hashes, with an economy > reproduces the same state from the same seed and decisions at 24 and 120 months 
SLOWEST 14.1s  economy > passes every invariant for ten years under each setting, the same way each time | 11.1s  every payment, arrear, workout and loss of the bank’s own file, and pays the bank its fee | 9.6s  of the bank > draw a fan from random economies without using the game's own random months | 9.5s ame with titles > led on a property is, through its arrears, its note and every collection | 9.2s s over what is left and ends; its last months load, and none of them can be told otherwise | 8.7s  passes every invariant for 120 months under each management style, the same way each time | 8.2s e to a bank or to investors at the price they bid, and the parts sold before go on with it | 8.
JOB static success
JOB unit failure
JOB examples success
JOB play success
JOB errors success
RESULT PASS
 Post job cleanup.
 [command]/usr/bin/git version
 EXAMPLE warehouse-example only empty rows {"zeroRows":80,"zeroKeys":0}
 EXAMPLE ndfi-example only empty rows {"zeroRows":80,"zeroKeys":0}
 EXAMPLE correspondent-example only empty rows {"zeroRows":52,"zeroKeys":0}
 EXAMPLE community-example new, exit 0
 EXAMPLE abl-example only empty rows {"zeroRows":80,"zeroKeys":0}
0 survived [] 0 skipped []
0 survived [] 0 skipped []
PROBE community.mts play bank 14 90
PLAY seed 15: 90 months, active {"no form":5,"no restart":3,"ok takeOne":1,"ok delegated":3,"no renew":3,"ok placement":3,"ok stop":1,"no renewConsent":1,"ok offer":1,"ok takeAll":1,"ok staffing":1,"ok convert":1,"no runoff":3,"no takeTwo":
PROBE community.mts play cdc 12 90
PLAY seed 13: 90 months, active {"ok takeOne":1,"no commit":2,"no restart":2,"ok runoff":1,"no renewConsent":3,"ok freeze":1,"ok staffing":5,"no delegated":3,"no advance":2,"no policy":1,"no stop":3,"no alittle":1,"ok distribute":6,"no runo
PROBE community.mts play company 10 90
PLAY seed 11: 90 months, active {"ok form":1,"ok capitalize":1,"ok stop":1,"ok advance":1,"ok renew":2,"ok freeze":5,"ok runoff":1,"no takeAll":4,"no takeTwo":2,"no alittle":2,"no takeOne":2,"no offer":9,"no form":2,"no convert":3,"no renew
PROBE community.mts pairs both 6 10
PAIRS part 7/10: 187 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs group 2 10
PAIRS part 3/10: 200 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts play group 14 90
PLAY seed 15: 90 months, active {"ok otherOne":1,"ok freeze":4,"no takeTwo":1,"ok unwatched":1,"ok offer":2,"no cancel":3,"ok stop":1,"no convert":4,"ok otherOut":1,"no unwatched":2,"no empty":2,"no runoff":1,"no renewConsent":2,"no otherOn
PROBE community.mts play taxed 11 120
PLAY seed 12: 120 months, active {"no relaunch":2,"ok fund":1,"no form":3,"ok stop":2,"no takeTwo":4,"ok policy":2,"ok placement":4,"ok staffing":2,"ok renew":2,"no unwatched":4,"no renew":3,"ok delegated":1,"no fund":2,"no renewConsent":3,
PROBE community.mts pairs taxed 10 12
PAIRS part 11/12: 58 accepted and played, 0 bad; never accepted in this part: takeAll, cancel, commit, form, renewConsent
0 survived [] 0 skipped []
PROBE community.mts pairs bank 2 4
PAIRS part 3/4: 183 accepted and played, 0 bad; never accepted in this part: cancel, commit, form, renewConsent
PROBE community.mts pairs cdc 4 8
PAIRS part 5/8: 137 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs company 2 8
PAIRS part 3/8: 157 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs both 0 10
PAIRS part 1/10: 182 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts play both 12 90
PLAY seed 13: 90 months, active {"no takeTwo":5,"no relaunch":3,"no cancel":3,"ok otherOut":1,"no alittle":1,"no capitalize":4,"no delegated":3,"ok empty":3,"ok freeze":1,"no policy":1,"no stop":2,"no commit":6,"no restart":3,"no advance":3
PROBE community.mts pairs group 8 10
PAIRS part 9/10: 196 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts pairs taxed 1 12
PAIRS part 2/12: 63 accepted and played, 0 bad; never accepted in this part: unwatched, renew, cancel, commit, form, relaunch, renewConsent
PROBE community.mts play taxed 17 120
PLAY seed 18: 120 months, active {"ok takeOne":1,"ok policy":3,"ok takeTwo":1,"ok unwatched":3,"no takeAll":6,"no relaunch":3,"no form":3,"no takeOne":1,"ok offer":2,"ok delegated":1,"ok freeze":1,"no takeTwo":4,"ok placement":3,"no convert
PROBE community.mts play bank 11 90
PLAY seed 12: 90 months, active {"no relaunch":1,"no fund":3,"no form":3,"ok stop":2,"no takeTwo":5,"ok policy":2,"ok placement":1,"ok staffing":2,"ok renew":2,"no unwatched":3,"no renew":1,"ok delegated":1,"no renewConsent":3,"no restart":
PROBE community.mts pairs cdc 7 8
PAIRS part 8/8: 153 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts pairs company 5 8
PAIRS part 6/8: 145 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs both 3 10
PAIRS part 4/10: 176 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts play both 15 90
PLAY seed 16: 90 months, active {"no renewConsent":2,"ok empty":2,"ok freeze":1,"no renew":5,"ok capitalize":1,"no takeAll":3,"ok otherAll":1,"ok unwatched":1,"no capitalize":4,"no distribute":3,"ok restart":2,"no cancel":1,"no takeTwo":1,"
PROBE community.mts play group 11 90
PLAY seed 12: 90 months, active {"ok otherOne":1,"no restart":2,"no renewConsent":2,"ok stop":1,"no renew":4,"ok policy":1,"no cancel":2,"ok empty":1,"ok convert":1,"ok offer":1,"no takeOne":2,"no offer":2,"no delegated":1,"no otherOut":3,"
PROBE community.mts pairs taxed 4 12
PAIRS part 5/12: 59 accepted and played, 0 bad; never accepted in this part: cancel, commit, form, renewConsent
PROBE community.mts pairs taxed 7 12
PAIRS part 8/12: 61 accepted and played, 0 bad; never accepted in this part: unwatched, takeAll, renew, restart, cancel, commit, form, renewConsent
0 survived [] 0 skipped []
0 survived [] 0 skipped []
0 survived [] 0 skipped []
PROBE community.mts play bank 12 90
PLAY seed 13: 90 months, active {"ok takeOne":1,"no commit":4,"ok placement":2,"no fund":4,"no renewConsent":4,"ok convert":1,"no cancel":2,"no delegated":3,"ok staffing":5,"no restart":2,"no policy":1,"no stop":3,"ok offer":1,"ok freeze":4
PROBE community.mts play cdc 10 90
PLAY seed 11: 90 months, active {"ok form":1,"ok capitalize":1,"ok stop":1,"ok advance":1,"ok renew":2,"ok freeze":5,"ok runoff":1,"no takeAll":4,"no takeTwo":2,"no alittle":2,"no takeOne":2,"no offer":9,"no form":2,"no convert":3,"no renew
PROBE community.mts pairs company 6 8
PAIRS part 7/8: 162 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs both 4 10
PAIRS part 5/10: 184 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs group 0 10
PAIRS part 1/10: 195 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts play group 12 90
PLAY seed 13: 90 months, active {"no takeTwo":5,"no relaunch":3,"no cancel":3,"ok otherOut":1,"no alittle":1,"no capitalize":4,"no delegated":3,"ok empty":3,"ok freeze":1,"no policy":1,"no stop":2,"no commit":6,"no restart":3,"no advance":3
PROBE community.mts pairs taxed 5 12
PAIRS part 6/12: 62 accepted and played, 0 bad; never accepted in this part: stop, fund, cancel, convert, commit, form, relaunch, renewConsent
PROBE community.mts pairs taxed 8 12
PAIRS part 9/12: 59 accepted and played, 0 bad; never accepted in this part: takeTwo, takeAll, fund, cancel, commit, form, relaunch, renewConsent
PROBE community.mts play bank 10 90
PLAY seed 11: 90 months, active {"no relaunch":3,"ok convert":1,"no stop":3,"ok staffing":1,"no takeAll":5,"no cancel":5,"no fund":3,"no takeTwo":4,"no takeOne":2,"no offer":2,"no unwatched":4,"no runoff":8,"no renew":4,"no renewConsent":4,
PROBE community.mts pairs cdc 6 8
PAIRS part 7/8: 152 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs company 4 8
PAIRS part 5/8: 143 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs both 2 10
PAIRS part 3/10: 188 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts play both 14 90
PLAY seed 15: 90 months, active {"ok otherOne":1,"ok freeze":4,"no takeTwo":1,"ok unwatched":1,"ok offer":3,"no cancel":3,"ok stop":1,"no convert":4,"ok otherOut":1,"no unwatched":2,"no empty":2,"no runoff":1,"no renewConsent":2,"no otherOn
PROBE community.mts play group 10 90
PLAY seed 11: 90 months, active {"ok otherOne":1,"ok advance":1,"ok delegated":1,"ok empty":1,"no runoff":4,"ok runoff":1,"no alittle":4,"no restart":3,"no renew":3,"no takeAll":3,"no distribute":2,"no takeTwo":2,"ok freeze":4,"no otherOne"
PROBE community.mts pairs taxed 3 12
PAIRS part 4/12: 69 accepted and played, 0 bad; never accepted in this part: takeTwo, restart, cancel, commit, form, renewConsent
PROBE community.mts pairs taxed 6 12
PAIRS part 7/12: 58 accepted and played, 0 bad; never accepted in this part: takeAll, fund, runoff, cancel, commit, form, relaunch, renewConsent
PROBE community.mts pairs bank 0 4
PAIRS part 1/4: 182 accepted and played, 0 bad; never accepted in this part: cancel, commit, form, renewConsent
PROBE community.mts pairs cdc 2 8
PAIRS part 3/8: 152 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs company 0 8
PAIRS part 1/8: 159 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts play company 14 90
PLAY seed 15: 90 months, active {"ok form":5,"no offer":2,"ok takeOne":1,"ok unwatched":1,"ok convert":1,"no restart":4,"ok staffing":2,"no stop":3,"no cancel":3,"no renewConsent":1,"no unwatched":2,"no alittle":1,"no renew":1,"no advance":
PROBE community.mts play both 10 90
PLAY seed 11: 90 months, active {"ok otherOne":1,"ok advance":1,"ok delegated":1,"ok empty":1,"no runoff":4,"ok runoff":1,"no alittle":3,"no restart":3,"no renew":3,"ok alittle":1,"no takeAll":3,"no distribute":2,"no takeTwo":2,"ok freeze":
PROBE community.mts pairs group 6 10
PAIRS part 7/10: 198 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts altered company
ALTERED 649 fields, 20 still load
LOADS policy.total = 200000000
LOADS policy.each = 250000000
LOADS history.0.means.raw = 139750000
LOADS history.1.means.raw = 139500000
LOADS history.2.means.raw = 139250000
LOADS history.3.means.raw = 137020000
LOADS history.4.means.raw = 134790000
LOADS history.5.policy.total = 200000000
LOADS history.5.policy.each = 250000000
LOADS history.5.order.policy.total = 200000000
LOADS history.5.order.policy.each = 250000000
LOADS history.6.policy.total = 200000000
LOADS history.6.policy.each = 250000000
LOADS history.6.means.raw = 5712083
LOADS history.7.policy.total = 200000000
LOADS history.7.policy.each = 250000000
LOADS history.7.means.raw = 3864166
LOADS history.8.policy.total = 200000000
LOADS history.8.policy.each = 250000000
LOADS history.8.means.raw = 2016249
PROBE community.mts play taxed 15 120
PLAY seed 16: 120 months, active {"no form":3,"ok staffing":4,"no restart":3,"ok takeTwo":2,"no cancel":5,"no relaunch":1,"ok unwatched":1,"ok restart":1,"ok offer":5,"no fund":5,"no takeTwo":6,"no takeOne":2,"ok stop":1,"ok renew":1,"ok ru
PROBE community.mts pairs bank 3 4
PAIRS part 4/4: 191 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, form, renewConsent
PROBE community.mts pairs cdc 5 8
PAIRS part 6/8: 136 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs company 3 8
PAIRS part 4/8: 142 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts pairs both 1 10
PAIRS part 2/10: 175 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, renewConsent
PROBE community.mts play both 13 90
PLAY seed 14: 90 months, active {"no restart":5,"ok empty":2,"no offer":3,"ok alittle":2,"ok form":1,"ok otherOne":1,"no relaunch":1,"ok otherOut":1,"no advance":4,"no stop":1,"no convert":1,"no capitalize":2,"no empty":1,"no alittle":1,"no
PROBE community.mts pairs group 9 10
PAIRS part 10/10: 173 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, renewConsent
PROBE community.mts pairs taxed 2 12
PAIRS part 3/12: 67 accepted and played, 0 bad; never accepted in this part: cancel, commit, form, renewConsent
PROBE community.mts altered taxed
ALTERED 19 fields, 0 still load
ALTERED 254 fields, 5 still load
LOADS history.0.evidence.room = 249585011
LOADS history.0.evidence.cash = 2629487306
LOADS history.0.means.raw = 4168108852
LOADS history.1.evidence.room = 255242396
LOADS history.1.means.raw = 4271823855
PROBE community.mts play bank 15 90
PLAY seed 16: 90 months, active {"no form":2,"ok staffing":3,"no restart":2,"no takeTwo":6,"no cancel":3,"ok takeTwo":1,"no relaunch":1,"ok unwatched":1,"ok restart":1,"ok offer":3,"no fund":4,"no takeOne":1,"ok stop":1,"ok renew":1,"ok run
PROBE community.mts play cdc 13 90
PLAY seed 14: 90 months, active {"ok runoff":1,"no advance":2,"no cancel":4,"ok freeze":3,"ok empty":1,"no form":2,"no commit":3,"no runoff":4,"no renewConsent":2,"no capitalize":5,"no stop":1,"ok staffing":1,"no delegated":1,"no takeAll":1
PROBE community.mts play company 11 90
PLAY seed 12: 90 months, active {"ok form":4,"no runoff":2,"ok stop":1,"no takeAll":4,"ok policy":1,"no restart":3,"ok advance":1,"no cancel":2,"ok convert":1,"no unwatched":2,"no delegated":2,"no renewConsent":3,"ok offer":4,"no takeOne":3
PROBE community.mts pairs both 7 10
PAIRS part 8/10: 164 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, renewConsent
PROBE community.mts pairs group 3 10
PAIRS part 4/10: 174 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts play group 15 90
PLAY seed 16: 90 months, active {"no renewConsent":2,"ok empty":2,"ok freeze":1,"no renew":5,"ok capitalize":1,"no takeAll":3,"ok otherAll":1,"ok unwatched":1,"no capitalize":4,"no distribute":3,"ok restart":2,"no cancel":1,"no takeTwo":1,"
PROBE community.mts play taxed 12 120
PLAY seed 13: 120 months, active {"ok takeOne":1,"no commit":4,"no placement":1,"ok fund":1,"no renewConsent":4,"ok convert":1,"no cancel":3,"no delegated":4,"ok staffing":7,"no restart":3,"no policy":3,"no stop":4,"ok offer":1,"ok freeze":
PROBE community.mts pairs taxed 11 12
PAIRS part 12/12: 61 accepted and played, 0 bad; never accepted in this part: stop, fund, restart, cancel, convert, commit, form, relaunch, renewConsent
PROBE community.mts pairs cdc 1 8
PAIRS part 2/8: 156 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts play cdc 15 90
PLAY seed 16: 90 months, active {"no commit":3,"ok advance":2,"no offer":3,"ok takeAll":2,"ok freeze":2,"no relaunch":1,"ok unwatched":1,"ok staffing":3,"no alittle":3,"ok runoff":1,"no takeAll":5,"no runoff":3,"no takeTwo":2,"no stop":3,"n
PROBE community.mts play company 13 90
PLAY seed 14: 90 months, active {"ok runoff":1,"no advance":2,"no cancel":4,"ok freeze":3,"ok empty":1,"no form":2,"no commit":3,"no runoff":4,"no renewConsent":2,"no capitalize":5,"no stop":1,"ok staffing":1,"no delegated":1,"no takeAll":1
PROBE community.mts pairs both 9 10
PAIRS part 10/10: 171 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, renewConsent
PROBE community.mts pairs group 5 10
PAIRS part 6/10: 172 accepted and played, 0 bad; never accepted in this part: takeTwo, cancel, commit, renewConsent
PROBE community.mts altered cdc
ALTERED 624 fields, 23 still load
LOADS policy.total = 200000000
LOADS policy.each = 250000000
LOADS history.0.means.raw = 139750000
LOADS history.1.means.raw = 139500000
LOADS history.2.means.raw = 139250000
LOADS history.3.means.raw = 137020000
LOADS history.4.means.raw = 134790000
LOADS history.5.policy.total = 200000000
LOADS history.5.policy.each = 250000000
LOADS history.5.order.policy.total = 200000000
LOADS history.5.order.policy.each = 250000000
LOADS history.6.policy.total = 200000000
LOADS history.6.policy.each = 250000000
LOADS history.6.evidence.room = 282470481
LOADS history.6.means.raw = 32440000
LOADS history.7.policy.total = 200000000
LOADS history.7.policy.each = 250000000
LOADS history.7.evidence.room = 282131412
LOADS history.7.means.raw = 32312528
LOADS history.8.policy.total = 200000000
LOADS history.8.policy.each = 250000000
LOADS history.8.evidence.room = 281812862
LOADS history.8.means.raw = 32177584
PROBE community.mts play taxed 14 120
PLAY seed 15: 120 months, active {"no form":6,"no restart":3,"ok takeOne":1,"ok delegated":3,"no renew":3,"ok placement":6,"ok stop":1,"no placement":3,"no renewConsent":1,"ok offer":1,"no takeAll":3,"ok staffing":1,"ok convert":1,"no runof
PROBE community.mts play bank 13 90
PLAY seed 14: 90 months, active {"no fund":6,"ok staffing":3,"ok renew":1,"no cancel":4,"ok freeze":2,"no form":3,"no commit":1,"no renewConsent":2,"ok convert":1,"no policy":2,"no renew":3,"no convert":4,"no delegated":2,"no takeTwo":2,"no
PROBE community.mts play cdc 11 90
PLAY seed 12: 90 months, active {"ok form":2,"no runoff":2,"ok stop":1,"no takeAll":4,"ok policy":1,"no restart":3,"ok advance":1,"no cancel":2,"ok convert":1,"no unwatched":2,"no delegated":2,"no renewConsent":3,"ok offer":3,"no takeOne":3
PROBE community.mts pairs company 7 8
PAIRS part 8/8: 162 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts pairs both 5 10
PAIRS part 6/10: 171 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs group 1 10
PAIRS part 2/10: 175 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, renewConsent
PROBE community.mts play group 13 90
PLAY seed 14: 90 months, active {"no restart":5,"ok empty":2,"no offer":3,"ok alittle":2,"ok form":1,"ok otherOne":1,"no relaunch":1,"ok otherOut":1,"no advance":4,"no stop":1,"no convert":1,"no capitalize":2,"no empty":1,"no alittle":1,"no
PROBE community.mts play taxed 10 120
PLAY seed 11: 120 months, active {"no relaunch":3,"ok convert":1,"no stop":4,"ok staffing":1,"no takeAll":5,"no cancel":5,"no fund":3,"no takeTwo":4,"no takeOne":5,"ok offer":2,"no unwatched":4,"no runoff":9,"no renew":4,"no renewConsent":4
PROBE community.mts pairs taxed 9 12
PAIRS part 10/12: 61 accepted and played, 0 bad; never accepted in this part: takeTwo, restart, cancel, commit, form, relaunch, renewConsent
PROBE community.mts pairs cdc 0 8
PAIRS part 1/8: 153 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts play cdc 14 90
PLAY seed 15: 90 months, active {"ok form":2,"no offer":1,"ok takeOne":1,"ok unwatched":1,"ok convert":1,"no restart":4,"ok staffing":2,"no stop":3,"no cancel":3,"no renewConsent":1,"no unwatched":2,"no alittle":1,"no renew":1,"no form":3,"
PROBE community.mts play company 12 90
PLAY seed 13: 90 months, active {"ok takeOne":1,"no commit":3,"no restart":2,"ok runoff":1,"no renewConsent":3,"ok freeze":1,"ok staffing":5,"no delegated":3,"no advance":2,"no policy":1,"no stop":3,"no alittle":1,"no distribute":3,"no runo
PROBE community.mts pairs both 8 10
PAIRS part 9/10: 186 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts pairs group 4 10
PAIRS part 5/10: 196 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts altered bank
ALTERED 692 fields, 32 still load
LOADS policy.total = 200000000
LOADS policy.each = 250000000
LOADS history.0.means.raw = 2884277067
LOADS history.1.means.raw = 2772825342
LOADS history.2.means.raw = 2834470094
LOADS history.3.means.raw = 2897456830
LOADS history.3.offers.2.fund.paper.allocated = 2027
LOADS history.4.means.raw = 2963236868
LOADS history.5.policy.total = 200000000
LOADS history.5.policy.each = 250000000
LOADS history.5.order.policy.total = 200000000
LOADS history.5.order.policy.each = 250000000
LOADS history.5.evidence.cash = 2923579905
LOADS history.5.means.raw = 2986383536
LOADS history.5.means.free = 2934558161
LOADS history.6.policy.total = 200000000
LOADS history.6.policy.each = 250000000
LOADS history.6.evidence.room = 361292640
LOADS history.6.evidence.cash = 2916802782
LOADS history.6.means.raw = 2946132440
LOADS history.6.means.free = 2889395980
LOADS history.7.policy.total = 200000000
LOADS history.7.policy.each = 250000000
LOADS history.7.evidence.room = 257616815
LOADS history.7.evidence.cash = 2796457868
LOADS history.7.means.raw = 2876148099
LOADS history.8.policy.total = 200000000
LOADS history.8.policy.each = 250000000
LOADS history.8.evidence.room = 257297380
LOADS history.8.evidence.cash = 2821534959
LOADS history.8.means.raw = 2926071407
LOADS history.8.means.free = 2859814557
PROBE community.mts play taxed 13 120
PLAY seed 14: 120 months, active {"no fund":7,"ok staffing":4,"ok renew":1,"no cancel":4,"ok freeze":4,"no form":3,"no commit":2,"no renewConsent":2,"ok convert":1,"no policy":3,"no renew":3,"no convert":4,"no delegated":4,"no takeTwo":2,"o
PROBE community.mts pairs bank 1 4
PAIRS part 2/4: 186 accepted and played, 0 bad; never accepted in this part: cancel, commit, form, relaunch, renewConsent
PROBE community.mts pairs cdc 3 8
PAIRS part 4/8: 136 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts pairs company 1 8
PAIRS part 2/8: 161 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts play company 15 90
PLAY seed 16: 90 months, active {"no commit":3,"ok advance":2,"no offer":3,"ok takeAll":2,"ok freeze":2,"no relaunch":1,"ok unwatched":1,"ok staffing":3,"no alittle":3,"ok runoff":1,"no takeAll":5,"no runoff":3,"no takeTwo":2,"no stop":3,"n
PROBE community.mts play both 11 90
PLAY seed 12: 90 months, active {"ok otherOne":1,"no restart":2,"no renewConsent":2,"ok stop":1,"no renew":4,"ok policy":1,"no cancel":2,"ok empty":1,"ok convert":1,"ok offer":2,"no takeOne":2,"no offer":1,"no delegated":1,"no otherOut":3,"
PROBE community.mts pairs group 7 10
PAIRS part 8/10: 164 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, renewConsent
PROBE community.mts pairs taxed 0 12
PAIRS part 1/12: 64 accepted and played, 0 bad; never accepted in this part: runoff, cancel, commit, form, renewConsent
PROBE community.mts play taxed 16 120
PLAY seed 17: 120 months, active {"ok freeze":2,"no restart":2,"no relaunch":2,"ok unwatched":2,"no convert":3,"no placement":1,"no takeAll":3,"ok restart":2,"ok stop":2,"no takeTwo":4,"ok staffing":4,"ok placement":2,"no cancel":3,"ok poli
73 errors caught
```
