# Trial of play and deliberate errors on the temporary branch, 24 December 2026
Tree b61b3bca90e9f5d1b1b161050f7b3f3185a98be2, commit 8c6b387dca702c78c69c3216388eb3c82c218838, run 51645133974, 227 s. Play and error jobs 22 to 62 s each beside the full suite. The harmless change was reported as surviving, as planned; so was a real gap (tax assets counted as surplus), passed to the unit D builder.
```
PROBE insurer.mts pairs 1 4
PAIRS part 2/4: 15 accepted and played, 0 bad; never accepted in this part: distribute, restart, cancel
PROBE insurer.mts play 1
PLAY seed 2: 24 months, active {"ok policy":1,"no restart":1,"ok runoff":1,"no runoff":1,"no convert":1,"ok distribute":2,"no advance":1,"no policy":3,"no capitalize":1}
PROBE insurer.mts pairs 2 4
PAIRS part 3/4: 12 accepted and played, 0 bad; never accepted in this part: distribute, restart, cancel
PROBE insurer.mts play 2
PLAY seed 3: 24 months, active {"ok advance":1,"no capitalize":1,"ok runoff":1,"ok staffing":2,"ok distribute":1,"no runoff":1,"no restart":1,"no policy":1}
SURVIVED HARMLESS wording, must survive 
1 survived ['HARMLESS wording, must survive'] 0 skipped []
0 survived [] 0 skipped []
PROBE insurer.mts pairs 0 4
PAIRS part 1/4: 13 accepted and played, 0 bad; never accepted in this part: distribute, restart, cancel
PROBE insurer.mts play 0
PLAY seed 1: 24 months, active {"ok convert":1,"no restart":1,"ok distribute":2,"no convert":2,"no policy":3,"ok staffing":1,"no cancel":1}
PROBE insurer.mts pairs 3 4
PAIRS part 4/4: 14 accepted and played, 0 bad; never accepted in this part: distribute, restart, cancel
PROBE insurer.mts altered
ALTERED 15 fields, 0 still load
0 survived [] 0 skipped []
SURVIVED tax assets count 
1 survived ['tax assets count'] 0 skipped []
0 survived [] 0 skipped []
0 survived [] 0 skipped []
2 errors caught
```
