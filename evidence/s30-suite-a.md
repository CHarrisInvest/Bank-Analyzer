# Stage 30 unit a (tree 3f0147cbcf56582e211aa17773b7bd2379d87ef0), GitHub
```
run 51706216919	completed	failure
examples (2)=success:199s errors (0)=success:45s unit (7)=success:221s unit (1)=failure:131s errors (5)=success:48s errors (2)=failure:96s examples (1)=success:181s static (list)=success:200s examples (0)=success:112s play (0)=success:785s play (4)=success:438s errors (1)=failure:57s unit (8)=success:130s play (3)=success:753s unit (6)=success:209s errors (4)=success:54s play (8)=success:614s play (5)=success:413s unit (4)=success:168s static (lint)=success:47s errors (3)=success:35s play (10)=success:447s unit (2)=success:217s play (7)=success:498s play (1)=success:350s unit (3)=success:144s static (typecheck)=success:76s play (2)=success:459s unit (5)=failure:172s play (11)=success:490s pl
wall 815 s
SUITE 3f0147cbcf56582e211aa17773b7bd2379d87ef0 Stage 30, unit a
TESTS 4218 in 306 files, passed 4216, failed 2 (2 expected), not run exactly once 0
EXPECTED packages/sim/test/save.test.ts: golden hashes > reproduces the same state from the same seed and decisions at 24 and 120 months 
EXPECTED packages/sim/test/economy-game.test.ts: golden hashes, with an economy > reproduces the same state from the same seed and decisions at 24 and 120 months 
SLOWEST 19.8s  a month apart > at the cdc: every pair of orders is refused or plays on, saved and loaded | 13.3s  of the bank > draw a fan from random economies without using the game's own random months | 12.3s ame with titles > led on a property is, through its arrears, its note and every collection | 11.4s  economy > passes every invariant for ten years under each setting, the same way each time | 10.9s th titles > bought from another bank is the same saved every month, until it is discharged | 10.9s  every payment, arrear, workout and loss of the bank’s own file, and pays the bank its fee | 10.7s  passes every invariant for 120 months under each management style, the same way each time
JOB static success
JOB unit failure
JOB examples success
JOB play success
JOB errors failure
RESULT FAIL
 Post job cleanup.
 [command]/usr/bin/git version
 EXAMPLE warehouse-example only empty rows {"zeroRows":48,"zeroKeys":0}
 EXAMPLE ndfi-example only empty rows {"zeroRows":48,"zeroKeys":0}
 EXAMPLE correspondent-example only empty rows {"zeroRows":32,"zeroKeys":0}
 EXAMPLE community-example new, exit 0
 EXAMPLE abl-example only empty rows {"zeroRows":48,"zeroKeys":0}
0 survived [] 0 skipped []
0 survived [] 0 skipped []
SURVIVED loan never matures 
SURVIVED severance every month 
2 survived ['loan never matures', 'severance every month'] 0 skipped []
PROBE community.mts pairs bank 0 4
PAIRS part 1/4: 122 accepted and played, 0 bad; never accepted in this part: cancel, commit, form, renewConsent
PROBE community.mts pairs cdc 2 8
PAIRS part 3/8: 107 accepted and played, 0 bad; never accepted in this part: runoff, restart, cancel, convert, commit, renewConsent
PROBE community.mts pairs company 0 8
PAIRS part 1/8: 238 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts play company 14 90
PLAY seed 15: 90 months, active {"ok form":5,"ok staffing":3,"ok takeOne":1,"ok unwatched":1,"ok convert":1,"no cancel":5,"no stop":3,"no renewConsent":1,"no unwatched":2,"no advance":2,"no runoff":1,"no alittle":3,"no offer":3,"no renew":2
PROBE community.mts play both 10 90
PLAY seed 11: 90 months, active {"ok otherOne":1,"ok advance":1,"ok stop":1,"no commit":1,"no restart":5,"ok alittle":1,"ok runoff":1,"no alittle":4,"no renew":3,"no distribute":1,"no takeOne":3,"ok freeze":7,"no otherOne":2,"ok staffing":3
PROBE community.mts pairs group 6 10
PAIRS part 7/10: 177 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts altered company
ALTERED 595 fields, 20 still load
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
PROBE community.mts play bank 10 90
PLAY seed 11: 90 months, active {"no relaunch":3,"no offer":1,"ok stop":1,"ok freeze":2,"ok takeAll":1,"no takeAll":5,"ok convert":1,"no renew":2,"no takeOne":4,"ok offer":1,"ok staffing":2,"no unwatched":2,"no cancel":9,"no restart":4,"no 
PROBE community.mts pairs cdc 6 8
PAIRS part 7/8: 131 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs company 4 8
PAIRS part 5/8: 112 accepted and played, 0 bad; never accepted in this part: runoff, restart, cancel, convert, commit, relaunch, renewConsent
PROBE community.mts pairs both 2 10
PAIRS part 3/10: 194 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts play both 14 90
PLAY seed 15: 90 months, active {"ok otherOne":1,"ok freeze":3,"no takeAll":1,"ok unwatched":1,"ok staffing":4,"no convert":5,"no capitalize":2,"ok stop":1,"ok otherOut":1,"no unwatched":3,"no empty":1,"no runoff":3,"no renewConsent":2,"no 
PROBE community.mts play group 10 90
PLAY seed 11: 90 months, active {"ok otherOne":1,"ok advance":1,"ok stop":1,"no commit":1,"no restart":5,"ok alittle":1,"ok runoff":1,"no alittle":4,"no renew":3,"no distribute":1,"no takeOne":3,"ok freeze":7,"no otherOne":2,"ok staffing":3
SURVIVED limit binds the holding company 
1 survived ['limit binds the holding company'] 0 skipped []
PROBE community.mts pairs bank 3 4
PAIRS part 4/4: 111 accepted and played, 0 bad; never accepted in this part: cancel, commit, form, renewConsent
PROBE community.mts pairs cdc 5 8
PAIRS part 6/8: 186 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs company 3 8
PAIRS part 4/8: 159 accepted and played, 0 bad; never accepted in this part: runoff, restart, cancel, commit, renewConsent
PROBE community.mts pairs both 1 10
PAIRS part 2/10: 172 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts play both 13 90
PLAY seed 14: 90 months, active {"no cancel":5,"ok empty":2,"no offer":3,"ok alittle":2,"ok form":1,"ok otherOne":1,"no relaunch":1,"ok otherOut":1,"no advance":5,"no stop":1,"ok offer":1,"no alittle":2,"no empty":2,"no delegated":1,"no ren
PROBE community.mts pairs group 9 10
PAIRS part 10/10: 175 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
0 survived [] 0 skipped []
PROBE community.mts play bank 14 90
PLAY seed 15: 90 months, active {"no relaunch":2,"no cancel":5,"ok unwatched":1,"ok delegated":2,"ok restart":1,"ok runoff":2,"no stop":5,"no runoff":4,"no renewConsent":2,"no delegated":2,"ok staffing":1,"no takeAll":3,"no form":2,"ok rela
PROBE community.mts play cdc 12 90
PLAY seed 13: 90 months, active {"ok takeOne":1,"no commit":3,"no restart":4,"no renewConsent":3,"ok capitalize":1,"ok freeze":2,"ok delegated":2,"ok advance":2,"ok staffing":3,"ok policy":1,"ok stop":3,"ok distribute":2,"ok alittle":1,"no 
PROBE community.mts play company 10 90
PLAY seed 11: 90 months, active {"ok form":1,"ok capitalize":1,"ok stop":1,"ok distribute":2,"no runoff":4,"ok runoff":1,"ok freeze":4,"no renew":5,"no capitalize":1,"no takeAll":3,"no alittle":2,"no takeOne":2,"ok staffing":4,"no form":2,"
PROBE community.mts pairs both 6 10
PAIRS part 7/10: 176 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs group 2 10
PAIRS part 3/10: 185 accepted and played, 0 bad; never accepted in this part: cancel, commit, relaunch, renewConsent
PROBE community.mts play group 14 90
PLAY seed 15: 90 months, active {"ok otherOne":1,"ok freeze":3,"no takeAll":1,"ok unwatched":1,"ok staffing":4,"no convert":5,"no capitalize":2,"ok stop":1,"ok otherOut":1,"no unwatched":3,"no empty":1,"no runoff":3,"no renewConsent":2,"no 
PROBE community.mts play bank 11 90
PLAY seed 12: 90 months, active {"no relaunch":2,"ok renew":1,"no form":2,"ok stop":1,"no takeOne":2,"ok policy":1,"ok runoff":1,"ok staffing":3,"no runoff":2,"no restart":3,"no delegated":2,"no stop":2,"no renew":2,"no renewConsent":3,"no 
PROBE community.mts pairs cdc 7 8
PAIRS part 8/8: 104 accepted and played, 0 bad; never accepted in this part: runoff, restart, cancel, convert, commit, relaunch, renewConsent
PROBE community.mts pairs company 5 8
PAIRS part 6/8: 190 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs both 3 10
PAIRS part 4/10: 170 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts play both 15 90
PLAY seed 16: 90 months, active {"no renewConsent":2,"no commit":1,"ok empty":3,"no capitalize":4,"ok runoff":1,"no alittle":2,"no renew":5,"no otherAll":1,"no unwatched":2,"ok distribute":1,"no cancel":4,"no takeAll":1,"no stop":3,"no offe
PROBE community.mts play group 11 90
PLAY seed 12: 90 months, active {"ok otherOne":1,"no cancel":3,"no renewConsent":1,"ok stop":1,"no renew":2,"ok policy":1,"ok convert":1,"no empty":2,"ok offer":2,"ok staffing":2,"no takeOne":3,"no delegated":2,"no otherOut":3,"no capitaliz
0 survived [] 0 skipped []
PROBE community.mts pairs cdc 0 8
PAIRS part 1/8: 227 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts play cdc 14 90
PLAY seed 15: 90 months, active {"ok form":2,"ok staffing":3,"ok takeOne":1,"ok unwatched":1,"ok convert":1,"no cancel":5,"no stop":3,"no renewConsent":1,"no unwatched":2,"no advance":2,"no runoff":1,"no form":3,"no alittle":3,"ok offer":4,
PROBE community.mts play company 12 90
PLAY seed 13: 90 months, active {"ok takeOne":1,"no commit":3,"no restart":4,"no renewConsent":3,"ok capitalize":1,"ok freeze":2,"ok delegated":2,"ok advance":2,"ok staffing":3,"ok policy":1,"ok stop":3,"no distribute":6,"ok alittle":1,"no 
PROBE community.mts pairs both 8 10
PAIRS part 9/10: 182 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs group 4 10
PAIRS part 5/10: 180 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts altered bank
ALTERED 626 fields, 31 still load
LOADS policy.total = 200000000
LOADS policy.each = 250000000
LOADS history.0.means.raw = 2884277067
LOADS history.1.means.raw = 2772825342
LOADS history.2.means.raw = 2834470094
LOADS history.3.means.raw = 2897456830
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
LOADS history.6.means.raw = 2946090778
LOADS history.6.means.free = 2889354318
LOADS history.7.policy.total = 200000000
LOADS history.7.policy.each = 250000000
LOADS history.7.evidence.room = 257610556
LOADS history.7.evidence.cash = 2796416142
LOADS history.7.means.raw = 2875900861
LOADS history.8.policy.total = 200000000
LOADS history.8.policy.each = 250000000
LOADS history.8.evidence.room = 257260230
LOADS history.8.evidence.cash = 2821287281
LOADS history.8.means.raw = 2925621117
LOADS history.8.means.free = 2859364269
PROBE community.mts play bank 13 90
PLAY seed 14: 90 months, active {"ok renew":1,"ok freeze":2,"no restart":4,"ok convert":1,"no convert":3,"no commit":1,"no relaunch":2,"no form":3,"no renew":5,"no renewConsent":2,"no offer":5,"no policy":2,"no runoff":1,"ok staffing":4,"no
PROBE community.mts play cdc 11 90
PLAY seed 12: 90 months, active {"ok form":2,"no restart":3,"ok stop":1,"no renew":7,"ok policy":1,"no cancel":2,"ok advance":1,"ok convert":1,"no convert":3,"no unwatched":2,"no delegated":2,"no renewConsent":3,"ok staffing":4,"no takeOne"
PROBE community.mts pairs company 7 8
PAIRS part 8/8: 105 accepted and played, 0 bad; never accepted in this part: runoff, restart, cancel, convert, commit, relaunch, renewConsent
PROBE community.mts pairs both 5 10
PAIRS part 6/10: 173 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs group 1 10
PAIRS part 2/10: 170 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts play group 13 90
PLAY seed 14: 90 months, active {"no cancel":5,"ok empty":3,"no offer":3,"ok alittle":2,"ok form":1,"ok otherOne":1,"no relaunch":1,"ok otherOut":1,"no advance":5,"no stop":1,"ok offer":1,"no alittle":2,"no empty":1,"no delegated":1,"no ren
PROBE community.mts pairs bank 1 4
PAIRS part 2/4: 105 accepted and played, 0 bad; never accepted in this part: cancel, commit, form, relaunch, renewConsent
PROBE community.mts pairs cdc 3 8
PAIRS part 4/8: 157 accepted and played, 0 bad; never accepted in this part: runoff, restart, cancel, commit, renewConsent
PROBE community.mts pairs company 1 8
PAIRS part 2/8: 113 accepted and played, 0 bad; never accepted in this part: runoff, cancel, convert, commit, relaunch, renewConsent
PROBE community.mts play company 15 90
PLAY seed 16: 90 months, active {"ok form":1,"ok advance":3,"ok staffing":2,"ok renew":3,"ok freeze":4,"ok takeAll":3,"no relaunch":1,"ok unwatched":1,"no alittle":1,"ok restart":1,"no restart":3,"ok stop":1,"ok convert":1,"ok offer":1,"no 
PROBE community.mts play both 11 90
PLAY seed 12: 90 months, active {"ok otherOne":1,"no cancel":3,"no renewConsent":1,"ok stop":1,"no renew":2,"ok policy":1,"ok convert":1,"no empty":2,"ok offer":2,"ok staffing":2,"no takeOne":3,"no delegated":2,"no otherOut":3,"no capitaliz
PROBE community.mts pairs group 7 10
PAIRS part 8/10: 168 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, relaunch, renewConsent
PROBE community.mts pairs bank 2 4
PAIRS part 3/4: 127 accepted and played, 0 bad; never accepted in this part: cancel, commit, form, renewConsent
PROBE community.mts pairs cdc 4 8
PAIRS part 5/8: 109 accepted and played, 0 bad; never accepted in this part: runoff, restart, cancel, convert, commit, relaunch, renewConsent
PROBE community.mts pairs company 2 8
PAIRS part 3/8: 108 accepted and played, 0 bad; never accepted in this part: runoff, restart, cancel, convert, commit, renewConsent
PROBE community.mts pairs both 0 10
PAIRS part 1/10: 179 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, renewConsent
PROBE community.mts play both 12 90
PLAY seed 13: 90 months, active {"no takeAll":4,"no relaunch":5,"ok convert":1,"no cancel":3,"no otherOut":3,"no advance":3,"no alittle":1,"no delegated":3,"no commit":7,"no capitalize":4,"no policy":1,"no stop":2,"ok empty":1,"ok distribut
PROBE community.mts pairs group 8 10
PAIRS part 9/10: 180 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs cdc 1 8
PAIRS part 2/8: 112 accepted and played, 0 bad; never accepted in this part: runoff, cancel, convert, commit, relaunch, renewConsent
PROBE community.mts play cdc 15 90
PLAY seed 16: 90 months, active {"ok form":1,"ok advance":3,"ok staffing":2,"ok renew":3,"ok freeze":4,"ok takeAll":1,"no relaunch":1,"ok unwatched":1,"no alittle":1,"ok restart":1,"no restart":3,"no takeAll":3,"ok stop":1,"ok convert":1,"o
PROBE community.mts play company 13 90
PLAY seed 14: 90 months, active {"no restart":4,"ok advance":2,"ok convert":1,"ok freeze":4,"ok empty":2,"ok form":1,"ok commit":1,"no renewConsent":2,"ok capitalize":2,"ok stop":1,"no cancel":1,"ok delegated":1,"ok takeAll":1,"ok unwatched
PROBE community.mts pairs both 9 10
PAIRS part 10/10: 176 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs group 5 10
PAIRS part 6/10: 170 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts altered cdc
ALTERED 570 fields, 23 still load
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
LOADS history.7.evidence.room = 282106794
LOADS history.7.means.raw = 32312528
LOADS history.8.policy.total = 200000000
LOADS history.8.policy.each = 250000000
LOADS history.8.evidence.room = 281763988
LOADS history.8.means.raw = 32177584
PROBE community.mts play bank 15 90
PLAY seed 16: 90 months, active {"no form":3,"ok freeze":3,"no cancel":3,"ok takeOne":2,"ok convert":1,"no takeOne":5,"no renewConsent":1,"no delegated":1,"no convert":4,"ok staffing":3,"no renew":3,"no unwatched":2,"no stop":2,"no restart"
PROBE community.mts play cdc 13 90
PLAY seed 14: 90 months, active {"no restart":5,"ok advance":1,"ok convert":1,"ok freeze":4,"ok empty":2,"no form":3,"no commit":1,"no renewConsent":2,"no capitalize":5,"no stop":1,"no cancel":1,"no advance":3,"no delegated":1,"no takeAll":
PROBE community.mts play company 11 90
PLAY seed 12: 90 months, active {"ok form":4,"no restart":3,"ok stop":1,"no renew":7,"ok policy":1,"no cancel":2,"ok advance":1,"ok convert":1,"no convert":3,"no unwatched":2,"no delegated":2,"no renewConsent":3,"ok staffing":4,"no takeOne"
PROBE community.mts pairs both 7 10
PAIRS part 8/10: 169 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, relaunch, renewConsent
PROBE community.mts pairs group 3 10
PAIRS part 4/10: 170 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts play group 15 90
PLAY seed 16: 90 months, active {"no renewConsent":1,"no commit":2,"ok empty":3,"no capitalize":4,"ok runoff":1,"no alittle":2,"no renew":5,"no otherAll":1,"no unwatched":3,"ok distribute":1,"no cancel":4,"no takeAll":1,"no stop":4,"no offe
PROBE community.mts play bank 12 90
PLAY seed 13: 90 months, active {"ok unwatched":3,"no form":4,"ok renew":3,"no renewConsent":6,"no offer":4,"no convert":4,"ok stop":3,"ok freeze":8,"no cancel":1,"ok policy":3,"ok staffing":1,"no takeOne":4,"no commit":4,"ok delegated":1,"
PROBE community.mts play cdc 10 90
PLAY seed 11: 90 months, active {"ok form":1,"ok capitalize":1,"ok stop":1,"ok distribute":2,"no runoff":4,"ok runoff":1,"ok freeze":4,"no renew":5,"no capitalize":1,"no takeAll":3,"no alittle":2,"no takeOne":2,"ok staffing":4,"no form":2,"
PROBE community.mts pairs company 6 8
PAIRS part 7/8: 143 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs both 4 10
PAIRS part 5/10: 179 accepted and played, 0 bad; never accepted in this part: cancel, commit, renewConsent
PROBE community.mts pairs group 0 10
PAIRS part 1/10: 173 accepted and played, 0 bad; never accepted in this part: restart, cancel, commit, renewConsent
PROBE community.mts play group 12 90
PLAY seed 13: 90 months, active {"no takeAll":4,"no relaunch":5,"ok convert":1,"no cancel":3,"no otherOut":3,"no advance":3,"no alittle":1,"no delegated":3,"no commit":7,"no capitalize":4,"no policy":1,"no stop":2,"ok empty":1,"ok distribut
27 errors caught
```
