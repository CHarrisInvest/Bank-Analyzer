0 survived [] 0 skipped []
0 survived [] 0 skipped []
0 survived [] 0 skipped []
0 survived [] 0 skipped []
0 survived [] 0 skipped []
0 survived [] 0 skipped []
PROBE p1-late.mts 2
PLAY seed 2: 48 months, active {"ok sell":4,"no sellHome":3,"no restructure":2,"no rateCut":2,"ok share":5,"ok pool":4,"ok letGo":3,"ok forgive":1,"ok note":2,"ok homes":3,"ok secure":1,"ok defer":2,"ok restructure":3,"no shareHome":4,"no cutLarge":3,"ok notes":1,"ok rateCut":2,"ok sellLate":1}
PLAY seed 2: 12 months, active {"ok cutLarge":34}
PROBE p1-owned-saves.mts leasing
PLAY leasing: 60 months, 52 of them owing, active, 0 bad
PROBE u37-play-lines.mts 8 36
PLAY seed 8: 36 months, active {"ok runoff":9,"ok quiet":12,"ok premium":12}
PLAY seed 8: 68 contests tied, 1 banks closed, at most 1 growing and 0 winding down at once
PROBE u5-desks.mts abl 1 24
PLAY seed 1: 24 months, active {"ok files":20,"no files":4,"no runoff":32,"ok runoff":1}
PLAY abl seed 1: 2 borrowers caught up and paid what they missed
PROBE u5-desks.mts banks 2 24
PLAY seed 2: 24 months, active {"no runoff":34,"ok files":16,"no files":6,"ok runoff":1}
PLAY banks seed 2: 8 borrowers caught up and paid what they missed
PROBE u6-costs.mts insurer 2 24
PLAY seed 2: 24 months, active {"ok runoff":3,"no capitalize":6,"no runoff":2,"no renew":2,"no advance":2,"ok distribute":1,"ok method":1,"no restart":1}
PLAY insurer seed 2: 1 months at work, 23 without
PROBE u6-speed.mts 
PLAY month 15.9 ms, forecast fastest 106.0 median 115.8 ms, save 354022 bytes, hashes bd86102cc09657d5 07e1a7921dca4170 e7da59aebf9739dc 2c1ebaa29c0b6e19 e70b3e7a57ba33d3
PROBE u4-companies.mts 0 1 securitizationOffice
PLAY companies part 1/1: 1469 tried, 270 taken and played, 0 bad [["a large sum in",12],["runoff",28],["staffing to a policy",50],["staffing to a department head",50],["staffing by hand",50],["a cent in",12],["a cent over it in",8],["commit",4],["a small advance",4],["an advance on half its cash",4],["a cent home",12],["all it may send home",12],["all its cash home",12],["restart",4],["what it owe
PROBE u4-group.mts 13 48
PLAY seed 13: 48 months, active, 5 companies, 0 bad {"ok money":4,"no money alone":50,"settled":14,"no runoff":10,"ok money alone":10,"no money":30,"weak compliance":6,"ok restart":9,"ok runoff":5,"ok who decides":7,"no restart":1}
PROBE u4-group.mts 25 48
PLAY seed 25: 48 months, active, 5 companies, 0 bad {"ok money":6,"no money alone":48,"settled":29,"ok who decides":11,"no money":34,"ok money alone":23,"weak compliance":3,"ok restart":3,"ok runoff":3,"no runoff":4,"no restart":19}
PROBE f1-bench.mts muniDealer
PLAY muniDealer before the order month 40 packet loads
PLAY muniDealer with the opening signed month 40 packet loads
PLAY muniDealer the month after month 41 packet loads
PROBE long-run.mts 4 240
PLAY month 12: assets $175.3M, parent’s cash $0.0M, customerSwaps building, equipment building
PLAY month 24: assets $211.9M, parent’s cash $25.9M, settlement review, ria review, processing building, muniDealerCompany review, customerSwaps effective*, equipment effective*
PLAY month 36: assets $270.9M, parent’s cash $42.5M, cdcCompany effective*, settlement effective*, ria effective, insurer review, processing effective, muniDealerCompany effective, customerSwaps effective*, equipment effective*
PLAY month 48: assets $294.0M, parent’s cash $39.5M, cdcCompany effective*, settlement effective*, ria effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 60: assets $372.9M, parent’s cash $37.9M, cdcCompany effective*, settlement effective*, ria effective*, agency review, insurer review, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 72: assets $465.9M, parent’s cash $30.6M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 84: assets $603.3M, parent’s cash $44.5M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY forecast of month 84 beside the year played: assets $821.8M beside $764.8M, deposits $636.9M beside $620.7M, income $8.28M beside $-42.00M
PLAY month 96: assets $764.8M, parent’s cash $37.8M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 108: assets $942.3M, parent’s cash $30.3M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY month 120: assets $1175.8M, parent’s cash $44.0M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY at month 120: a month 1485 ms, the slowest of 24 1752 ms (budget 1500); a forecast of 24 months 401 ms (budget 150); the save 28.69 MB (budget 40)
PLAY month 132: assets $1482.6M, parent’s cash $40.8M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY month 144: assets $1768.4M, parent’s cash $32.4M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 156: assets $1801.8M, parent’s cash $30.7M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 168: assets $2362.9M, parent’s cash $49.3M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany suspended*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance | formal
PLAY month 180: assets $2941.5M, parent’s cash $37.2M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany suspended*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance | Resolve monitoring, cash and term findings before explicit restart.
PLAY month 192: assets $3882.5M, parent’s cash $27.7M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance | Resolve monitoring, cash and term findings before explicit restart.
PLAY forecast of month 191 beside the year played: assets $4815.9M beside $4607.4M, deposits $4402.7M beside $4200.7M, income $60.17M beside $59.95M
PLAY month 204: assets $4566.7M, parent’s cash $47.0M, cdcCompany suspended*, settlement suspended*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: Resolve monitoring, cash and term findings before explicit restart. | formal | FHC powers require capital, management and CRA clearance
PLAY month 216: assets $5962.0M, parent’s cash $38.9M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance | Resolve monitoring, cash and term findings before explicit restart.
PLAY month 228: assets $7157.6M, parent’s cash $32.0M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance | Resolve monitoring, cash and term findings before explicit restart.
PLAY month 240: assets $8651.9M, parent’s cash $51.2M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance | Resolve monitoring, cash and term findings before explicit restart.
PLAY at month 240: a month 5223 ms, the slowest of 24 5849 ms (budget 1500); a forecast of 24 months 409 ms (budget 150); the save 37.51 MB (budget 40)
PLAY long-run seed 4: 240 of 240 months, active, 9 lines opened, 0 bad {"ok ceiling on loans to deposits":1,"ok holding company":1,"no holding company":1,"no launch agency":12,"ok launch customerSwaps":1,"no launch cdcCompany":4,"no launch insurer":9,"ok launch equipment":1,"no launch settlement":3,"no launch processing":3,"no financial holding company":38,"no launch ria":3,"no launch muniDealerCo
PROBE p1-late.mts 11
PLAY seed 11: 48 months, active {"ok homes":5,"ok notes":4,"ok sellHome":2,"no rateCut":1,"ok secure":2,"no note":3,"ok letGo":2,"no defer":6,"ok shareHome":3,"no forgive":2,"ok share":5,"ok sell":2,"no cutLarge":3,"ok pool":1,"ok sellLate":1}
PLAY seed 11: 12 months, active {"no cutLarge":19,"ok cutLarge":11}
PROBE u37-play-lines.mts 5 36
PLAY seed 5: 36 months, active {"ok premium":8,"ok quiet":11,"ok runoff":14}
PLAY seed 5: 70 contests tied, 0 banks closed, at most 1 growing and 1 winding down at once
PROBE u37-sales.mts 6 120
PLAY seed 6: 119 saves loaded, 15 whole banks sold, 1 closed otherwise {"growing to none":1,"none to standing":3,"standing to growing":3,"none to growing":8,"standing to standing":3,"growing to growing":2,"losing to growing":3,"losing to losing":1,"none to losing":3,"growing to losing":3,"closing to closing":2,"growing to standing":2,"none to closing":4,"closing to standing":1,"none to none":6}
PROBE u5-desks.mts warehouse 2 24
PLAY seed 2: 24 months, active {"no runoff":34,"ok files":16,"no files":6,"ok runoff":1}
PLAY warehouse seed 2: 16 borrowers caught up and paid what they missed
PROBE u6-costs.mts investmentBank 1 24
PLAY seed 1: 24 months, active {"no renew":2,"ok capitalize":7,"no distribute":4,"no restart":2,"ok method":3,"no advance":2}
PLAY investmentBank seed 1: 24 months at work, 0 without
PROBE u6-promised.mts 5 36
PLAY seed 5: 36 months, active {"no renew":6,"no restart":5,"no take":4,"ok target":8,"ok restart":1,"no two":7,"ok two":3,"ok bounds":8}
PLAY promised seed 5: 6 months kept back beside a purchase, 0 with a draw waiting, 1875000 dollars paid out
PROBE u4-companies.mts 0 1 advisory
PLAY companies part 1/1: 1469 tried, 356 taken and played, 0 bad [["a large sum in",24],["runoff",28],["staffing to a policy",52],["staffing to a department head",52],["staffing by hand",52],["a cent in",24],["a cent over it in",20],["commit",4],["a small advance",12],["an advance on half its cash",12],["a cent home",20],["all it may send home",20],["all its cash home",20],["restart",4],["what it 
PROBE u4-companies.mts 0 1 processing
PLAY companies part 1/1: 1469 tried, 349 taken and played, 0 bad [["runoff",28],["staffing to a policy",51],["staffing to a department head",51],["staffing by hand",51],["a cent in",28],["a large sum in",24],["a cent over it in",24],["commit",4],["a small advance",16],["a cent home",20],["all it may send home",20],["all its cash home",20],["what it owes in",12]]
PROBE u4-group.mts 22 48
PLAY seed 22: 48 months, active, 5 companies, 0 bad {"ok money":3,"no money alone":52,"settled":25,"no money":35,"ok money alone":22,"ok runoff":2,"no restart":62,"ok who decides":7,"ok restart":2,"no runoff":1}
PROBE u4-group.mts 34 48
PLAY seed 34: 48 months, active, 5 companies, 0 bad {"no money":32,"no money alone":47,"ok restart":7,"ok money":7,"settled":23,"ok runoff":4,"ok money alone":16,"weak compliance":4,"ok who decides":10,"no runoff":7,"no restart":13}
PROBE p1-late.mts 4
PLAY seed 4: 48 months, active {"no rateCut":2,"no cutLarge":3,"ok sell":2,"no forgive":4,"ok pool":2,"ok sellLate":6,"ok rateCut":2,"no shareHome":4,"ok letGo":5,"ok restructure":2,"ok secure":2,"no defer":1,"ok notes":4,"ok share":3,"ok note":1,"ok defer":1,"no sellHome":2,"ok homes":2}
PLAY seed 4: 12 months, active {"no cutLarge":3,"ok cutLarge":32}
PROBE p1-owned-saves.mts swaps
PLAY swaps: 60 months, 30 of them owing, active, 0 bad
PROBE u37-saves.mts 10
PROBE u5-desks.mts abl 3 24
PLAY seed 3: 24 months, active {"ok files":19,"no runoff":28,"no files":9,"ok runoff":1}
PLAY abl seed 3: 9 borrowers caught up and paid what they missed
PROBE u5-pacific.mts 24
PLAY supplied data: 24 months, active, offices in MP AS FM MH PW, 40945256 lent in one of them, 0 orders refused
PROBE u6-costs.mts title 2 24
PLAY seed 2: 24 months, active {"ok runoff":5,"ok capitalize":5,"no renew":2,"ok advance":2,"no distribute":1,"ok method":1,"no capitalize":1,"no restart":1}
PLAY title seed 2: 24 months at work, 0 without
PROBE u4-companies.mts 0 1 merchantCompany
PLAY companies part 1/1: 1469 tried, 369 taken and played, 0 bad [["a large sum in",28],["runoff",28],["staffing to a policy",51],["staffing to a department head",51],["staffing by hand",51],["a cent in",28],["a cent over it in",24],["commit",4],["a small advance",16],["an advance on half its cash",16],["a cent home",20],["all it may send home",20],["all its cash home",20],["what it owes in",12]]
PROBE u4-companies.mts 0 1 muniDealerCompany
PLAY companies part 1/1: 1469 tried, 341 taken and played, 0 bad [["a large sum in",24],["runoff",28],["staffing to a policy",51],["staffing to a department head",51],["staffing by hand",51],["a cent in",24],["a cent over it in",20],["commit",4],["a small advance",12],["an advance on half its cash",12],["a cent home",16],["all it may send home",16],["all its cash home",16],["restart",4],["what it 
PROBE u4-group.mts 15 48
PLAY seed 15: 48 months, active, 5 companies, 0 bad {"ok money alone":24,"no money alone":70,"no money":42,"settled":28,"ok money":4,"ok who decides":3,"ok restart":9,"ok runoff":2,"no restart":21,"weak compliance":3,"no runoff":2}
PROBE u4-group.mts 27 48
PLAY seed 27: 48 months, active, 5 companies, 0 bad {"ok money":9,"no money alone":56,"settled":31,"ok who decides":9,"no money":34,"ok money alone":22,"weak compliance":2,"ok restart":5,"ok runoff":2,"no runoff":2,"no restart":5}
PROBE f1-bench.mts customerSwaps
PLAY customerSwaps before the order month 40 packet loads
PLAY customerSwaps with the opening signed month 40 packet loads
PLAY customerSwaps the month after month 41 packet loads
PROBE p1-late.mts 5
PLAY seed 5: 48 months, active {"ok homes":3,"no restructure":1,"no cutLarge":3,"ok share":3,"ok notes":2,"no defer":3,"ok shareHome":6,"ok secure":3,"ok forgive":2,"no note":2,"ok sellLate":1,"ok pool":1,"ok sell":2,"ok sellHome":2,"no forgive":3,"no rateCut":1,"ok note":1,"ok defer":3,"no sellLate":2,"ok rateCut":1}
PLAY seed 5: 12 months, active {"no cutLarge":3,"ok cutLarge":28}
PROBE p1-owned-saves.mts community
PLAY community: 60 months, 0 of them owing, active, 0 bad
PROBE u37-starts.mts 
PROBE u5-desks.mts ndfi 1 24
PLAY seed 1: 24 months, active {"ok files":20,"no files":4,"no runoff":32,"ok runoff":1}
PLAY ndfi seed 1: 2 borrowers caught up and paid what they missed
PROBE u6-costs.mts cdc 1 24
PLAY seed 1: 24 months, active {"ok take":3,"ok capitalize":5,"ok runoff":4,"no renew":2,"ok bounds":1,"ok advance":3,"ok method":1,"no capitalize":1}
PLAY cdc seed 1: 24 months at work, 0 without
PROBE u6-costs.mts processing 1 24
PLAY seed 1: 24 months, active {"no renew":2,"ok capitalize":6,"no distribute":4,"no restart":2,"ok method":3,"ok advance":2,"no capitalize":1}
PLAY processing seed 1: 24 months at work, 0 without
PROBE u4-companies.mts 0 1 mortgageOffice
PLAY companies part 1/1: 1130 tried, 258 taken and played, 0 bad [["a large sum in",20],["runoff",20],["staffing to a policy",38],["staffing to a department head",38],["staffing by hand",38],["a cent in",16],["a cent over it in",16],["commit",4],["a small advance",16],["an advance on half its cash",16],["a cent home",12],["all it may send home",12],["all its cash home",12]]
PROBE u4-companies.mts 0 1 investmentBank
PLAY companies part 1/1: 1130 tried, 248 taken and played, 0 bad [["a large sum in",20],["runoff",20],["staffing to a policy",40],["staffing to a department head",40],["staffing by hand",40],["a cent in",16],["a cent over it in",16],["commit",4],["a cent home",16],["all it may send home",16],["all its cash home",16],["restart",4]]
PROBE u4-group.mts 16 48 moving
PLAY seed 16: 48 months, active, 3 companies, 0 bad {"not opened advisory":1,"not opened investmentBank":1,"ok money alone":16,"no money":24,"settled":18,"ok money":2,"no money alone":18,"ok who decides":9,"weak compliance":2,"ok restart":3,"ok runoff":3,"no runoff":2}
PROBE u4-group.mts 28 48 moving
PLAY seed 28: 48 months, active, 5 companies, 0 bad {"ok money":7,"ok runoff":3,"no money alone":45,"settled":25,"ok money alone":18,"no money":30,"no restart":5,"weak compliance":3,"ok restart":3,"no runoff":3,"ok who decides":6}
PROBE f1-texas.mts 
PLAY before the order month 47 packet loads
PLAY with the opening signed month 47 packet loads
PLAY the month after month 48 packet loads
PROBE p1-late.mts 8
PLAY seed 8: 48 months, active {"ok share":2,"no sellHome":1,"ok rateCut":6,"ok homes":4,"ok pool":4,"ok notes":3,"ok restructure":3,"ok forgive":2,"ok letGo":3,"no sellLate":1,"ok sell":5,"ok sellLate":4,"ok defer":4,"ok cutLarge":1,"ok note":1}
PLAY seed 8: 12 months, active {"no cutLarge":3,"ok cutLarge":29}
PROBE u37-play-lines.mts 2 36
PLAY seed 2: 36 months, active {"ok runoff":14,"ok premium":9,"ok quiet":12}
PLAY seed 2: 64 contests tied, 3 banks closed, at most 1 growing and 0 winding down at once
PROBE u37-sales.mts 3 120
PLAY seed 3: 119 saves loaded, 12 whole banks sold, 1 closed otherwise {"standing to standing":3,"standing to none":2,"none to standing":7,"growing to standing":1,"growing to losing":6,"none to losing":4,"losing to losing":4,"standing to losing":1,"closing to closing":1,"none to closing":2,"none to none":4,"growing to none":1}
PROBE u5-desks.mts specialty 1 24
PLAY seed 1: 24 months, active {"ok files":20,"no files":4,"no runoff":32,"ok runoff":1}
PLAY specialty seed 1: 3 borrowers caught up and paid what they missed
PROBE u6-costs.mts cdcCompany 2 24
PLAY seed 2: 24 months, active {"no restart":3,"ok capitalize":5,"ok take":1,"ok advance":2,"ok runoff":2,"ok bounds":1,"ok method":1,"no distribute":1,"no renew":2}
PLAY cdcCompany seed 2: 24 months at work, 0 without
PROBE u6-promised.mts 2 36
PLAY seed 2: 36 months, active {"no two":6,"ok bounds":9,"no renew":8,"ok take":2,"no take":7,"ok target":11,"ok two":1,"no restart":2}
PLAY promised seed 2: 7 months kept back beside a purchase, 0 with a draw waiting, 750000 dollars paid out
PROBE u4-companies.mts 0 1 leasing
PLAY companies part 1/1: 1469 tried, 339 taken and played, 0 bad [["a large sum in",28],["runoff",28],["staffing to a policy",49],["staffing to a department head",49],["staffing by hand",49],["a cent in",28],["a cent over it in",24],["commit",4],["a small advance",16],["an advance on half its cash",16],["a cent home",12],["all it may send home",12],["all its cash home",12],["what it owes in",12]]
PROBE u4-companies.mts 0 1 cdcCompany
PLAY companies part 1/1: 1469 tried, 338 taken and played, 0 bad [["a large sum in",28],["runoff",28],["staffing to a policy",50],["staffing to a department head",50],["staffing by hand",50],["a cent in",28],["a cent over it in",24],["commit",4],["a small advance",12],["an advance on half its cash",12],["a cent home",12],["all it may send home",12],["all its cash home",12],["restart",4],["what it 
PROBE u4-group.mts 19 48
PLAY seed 19: 48 months, active, 5 companies, 0 bad {"ok money":7,"no money alone":64,"settled":40,"ok money alone":33,"no money":36,"ok who decides":7,"ok restart":3,"no restart":11,"weak compliance":2,"ok runoff":3,"no runoff":5}
PROBE u4-group.mts 31 48
PLAY seed 31: 48 months, active, 4 companies, 0 bad {"not opened investmentBank":1,"ok money alone":12,"no money":28,"settled":13,"no money alone":37,"ok money":1,"ok who decides":9,"ok runoff":3,"no restart":26,"ok restart":1,"weak compliance":4,"no runoff":1}
PROBE p1-late.mts 1
PLAY seed 1: 48 months, active {"ok pool":4,"ok shareHome":5,"ok restructure":3,"no sellLate":2,"ok notes":2,"no cutLarge":4,"ok note":1,"no note":2,"no rateCut":3,"no restructure":4,"ok letGo":1,"no defer":2,"ok secure":4,"ok homes":2,"ok share":1,"ok forgive":2,"ok sellHome":1}
PLAY seed 1: 12 months, active {"no cutLarge":6,"ok cutLarge":24}
PROBE p1-owned-saves.mts merchant
PLAY merchant: 60 months, 48 of them owing, active, 0 bad
PROBE u37-play-lines.mts 7 36
PLAY seed 7: 36 months, active {"ok quiet":11,"ok premium":7,"ok runoff":9}
PLAY seed 7: 66 contests tied, 2 banks closed, at most 1 growing and 0 winding down at once
PROBE u37-sales.mts 8 120
PLAY seed 8: 119 saves loaded, 14 whole banks sold, 1 closed otherwise {"none to standing":6,"none to none":4,"none to growing":3,"standing to growing":3,"growing to standing":2,"standing to none":1,"standing to standing":1,"growing to losing":2,"losing to losing":5,"growing to growing":4,"none to losing":3,"losing to growing":1,"closing to closing":2,"closing to standing":2,"growing to closing":1
PROBE u5-desks.mts banks 1 24
PLAY seed 1: 24 months, active {"ok files":20,"no files":4,"no runoff":32,"ok runoff":1}
PLAY banks seed 1: 22 borrowers caught up and paid what they missed
PROBE u6-costs.mts insurer 1 24
PLAY seed 1: 24 months, active {"no renew":2,"ok capitalize":6,"no distribute":4,"no restart":2,"ok method":3,"ok advance":2,"no capitalize":1}
PLAY insurer seed 1: 24 months at work, 0 without
PROBE u6-capital-steps.mts 
PLAY merchant {"period":31,"owed":9389846,"setAside":0,"tangible":"30.0124%","allIn":"30.0124%","leverage":"30.5106%","rwa":3817004466,"tier2":47712556,"own":76289351,"total":"67.8445%","category":"wellCapitalized","ledger":-1433860458}
PLAY leasing {"period":24,"owed":2923982,"setAside":169500,"tangible":"46.9168%","allIn":"46.9168%","leverage":"46.8392%","rwa":1868120188,"tier2":23351502,"own":36574807,"total":"134.6237%","category":"wellCapitalized","ledger":-798739274}
PLAY securitization {"period":29,"owed":0,"setAside":0,"tangible":"39.7230%","allIn":"39.7230%","leverage":"40.7384%","rwa":2160527070,"tier2":27006588,"own":44058589,"total":"111.9647%","category":"wellCapitalized","ledger":1462328430}
PLAY swaps {"period":29,"owed":0,"setAside":0,"tangible":"36.3818%","allIn":"36.3818%","leverage":"37.7247%","rwa":4498360692,"tier2":55397022,"own":55397022,"total":"55.0223%","category":"wellCapitalized","ledger":1326759130}
PLAY community {"period":30,"owed":0,"setAside":161955,"tangible":"38.4445%","allIn":"38.4445%","leverage":"38.4548%","rwa":2214150126,"tier2":27676877,"own":46654405,"total":"108.7533%","category":"wellCapitalized","ledger":988601515}
PLAY community, limit wide {"period":30,"owed":0,"setAside":161955,"tangible":"38.4410%","allIn":"38.4410%","leverage":"38.4513%","rwa":2215623149,"tier2":46831075,"own":46669120,"total":"109.5459%","category":"wellCapitalized","ledger":292532134}
PLAY bank alone {"period":12,"owed":0,"setAside":0,"tangible":"73.2551%","allIn":"73.2551%","leverage":"73.2551%","rwa":462715171,"tier2":5783940,"own":9369930,"total":"575.2405%","category":"wellCapitalized","ledger":1480258253}
PROBE u4-companies.mts 0 1 agency
PLAY companies part 1/1: 1469 tried, 369 taken and played, 0 bad [["a large sum in",28],["runoff",28],["staffing to a policy",51],["staffing to a department head",51],["staffing by hand",51],["a cent in",28],["a cent over it in",24],["commit",4],["a small advance",16],["an advance on half its cash",16],["a cent home",20],["all it may send home",20],["all its cash home",20],["what it owes in",12]]
PROBE u4-group.mts 12 48 moving
PLAY seed 12: 48 months, active, 5 companies, 0 bad {"ok money alone":27,"no money alone":63,"ok who decides":10,"no money":34,"settled":34,"weak compliance":6,"ok restart":8,"ok money":7,"no restart":22,"ok runoff":3,"no runoff":2}
PROBE u4-group.mts 24 48 moving
PLAY seed 24: 48 months, active, 5 companies, 0 bad {"ok money alone":22,"no money":38,"settled":24,"ok money":2,"no money alone":57,"ok who decides":5,"weak compliance":6,"no restart":10,"ok restart":12,"ok runoff":3,"no runoff":2}
PROBE f1-bench.mts agency
PLAY agency before the order month 41 packet loads
PLAY agency with the opening signed month 41 packet loads
PLAY agency the month after month 42 packet loads
PROBE p1-late.mts 6
PLAY seed 6: 48 months, active {"no sellHome":5,"ok homes":3,"no note":2,"no defer":2,"no shareHome":2,"ok note":4,"ok forgive":3,"no cutLarge":4,"ok defer":3,"ok sellLate":4,"ok notes":2,"no sellLate":1,"ok rateCut":1,"ok letGo":5,"ok pool":1,"ok secure":1,"ok restructure":3,"no forgive":1,"ok sell":2,"ok share":1}
PLAY seed 6: 12 months, active {"no cutLarge":2,"ok cutLarge":32}
PROBE p1-steps.mts 
PROBE u37-sales.mts 1 120
PLAY seed 1: 119 saves loaded, 15 whole banks sold, 1 closed otherwise {"standing to standing":3,"none to standing":4,"growing to standing":3,"growing to losing":5,"none to losing":5,"losing to losing":5,"standing to closing":1,"closing to closing":6,"none to closing":4,"growing to closing":1,"growing to none":1,"none to none":5,"closing to none":1,"losing to none":1}
PROBE u5-desks.mts ndfi 2 24
PLAY seed 2: 24 months, active {"no runoff":34,"ok files":16,"no files":6,"ok runoff":1}
PLAY ndfi seed 2: 0 borrowers caught up and paid what they missed
PROBE u6-costs.mts cdc 2 24
PLAY seed 2: 24 months, active {"no restart":3,"ok capitalize":5,"ok take":1,"ok advance":2,"ok runoff":2,"ok bounds":1,"ok method":1,"no distribute":1,"no renew":2}
PLAY cdc seed 2: 24 months at work, 0 without
PROBE u6-costs.mts processing 2 24
PLAY seed 2: 24 months, active {"ok runoff":5,"ok capitalize":2,"no renew":2,"ok advance":1,"no distribute":1,"ok method":1,"no advance":1,"no capitalize":4,"no restart":1}
PLAY processing seed 2: 16 months at work, 8 without
PROBE u4-companies.mts 0 1 servicingOffice
PLAY companies part 1/1: 1469 tried, 339 taken and played, 0 bad [["a large sum in",28],["runoff",28],["staffing to a policy",49],["staffing to a department head",49],["staffing by hand",49],["a cent in",28],["a cent over it in",24],["commit",4],["a small advance",16],["an advance on half its cash",16],["a cent home",12],["all it may send home",12],["all its cash home",12],["what it owes in",12]]
PROBE u4-companies.mts 0 1 insurer
PLAY companies part 1/1: 1130 tried, 256 taken and played, 0 bad [["runoff",20],["staffing to a policy",40],["staffing to a department head",40],["staffing by hand",40],["a cent in",16],["a large sum in",16],["a cent over it in",16],["commit",4],["a small advance",12],["a cent home",16],["all it may send home",16],["all its cash home",16],["restart",4]]
PROBE u4-group.mts 17 48
PLAY seed 17: 48 months, active, 5 companies, 0 bad {"ok money":8,"no money alone":43,"ok restart":3,"settled":27,"ok money alone":19,"no money":28,"ok who decides":7,"ok runoff":4,"weak compliance":1,"no runoff":4}
PROBE u4-group.mts 29 48
PLAY seed 29: 48 months, active, 4 companies, 0 bad {"not opened servicingOffice":1,"ok money":8,"no money alone":40,"ok who decides":7,"settled":29,"ok money alone":21,"no money":31,"weak compliance":3,"ok restart":4,"no restart":4,"ok runoff":1,"no runoff":1}
PROBE long-run.mts 3 240
PLAY month 12: assets $183.2M, parent’s cash $0.0M, customerSwaps building
PLAY month 24: assets $226.2M, parent’s cash $28.9M, settlement review, ria review, processing refused, muniDealerCompany review, customerSwaps effective*, equipment building
PLAY month 36: assets $274.8M, parent’s cash $26.7M, cdcCompany effective*, settlement effective*, insurer review, processing building, muniDealerCompany effective, customerSwaps effective*, equipment effective*
PLAY month 48: assets $290.3M, parent’s cash $36.6M, cdcCompany effective*, settlement effective*, ria expired, agency building, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 60: assets $375.6M, parent’s cash $33.6M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 72: assets $427.6M, parent’s cash $33.6M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 84: assets $461.6M, parent’s cash $32.0M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment suspended*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY forecast of month 84 beside the year played: assets $453.4M beside $453.0M, deposits $325.2M beside $324.5M, income $1.90M beside $2.66M
PLAY month 96: assets $453.0M, parent’s cash $31.9M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment suspended*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 108: assets $458.0M, parent’s cash $30.3M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 120: assets $552.7M, parent’s cash $21.4M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY at month 120: a month 1564 ms, the slowest of 24 2057 ms (budget 1500); a forecast of 24 months 334 ms (budget 150); the save 28.84 MB (budget 40)
PLAY month 132: assets $565.8M, parent’s cash $19.7M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 144: assets $583.8M, parent’s cash $18.0M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 156: assets $674.3M, parent’s cash $14.5M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance | formal
PLAY month 168: assets $909.5M, parent’s cash $37.7M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance | formal
PLAY month 180: assets $1157.4M, parent’s cash $26.2M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer effective*, processing suspended*, muniDealerCompany suspended*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: No appointed carrier | formal
PLAY month 192: assets $1488.1M, parent’s cash $44.0M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany suspended*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: No appointed carrier | FHC powers require capital, management and CRA clearance | formal
PLAY forecast of month 191 beside the year played: assets $2031.7M beside $2247.1M, deposits $1605.4M beside $1933.7M, income $28.27M beside $16.07M
PLAY month 204: assets $2309.3M, parent’s cash $33.9M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany suspended*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: No appointed carrier | FHC powers require capital, management and CRA clearance | formal
PLAY month 216: assets $2935.2M, parent’s cash $24.3M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: No appointed carrier | FHC powers require capital, management and CRA clearance
PLAY month 228: assets $3834.1M, parent’s cash $43.3M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: No appointed carrier | FHC powers require capital, management and CRA clearance
PLAY month 240: assets $4651.0M, parent’s cash $38.1M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: No appointed carrier | FHC powers require capital, management and CRA clearance
PLAY at month 240: a month 5065 ms, the slowest of 24 5950 ms (budget 1500); a forecast of 24 months 364 ms (budget 150); the save 37.36 MB (budget 40)
PLAY long-run seed 3: 240 of 240 months, active, 9 lines opened, 0 bad {"ok ceiling on loans to deposits":1,"ok holding company":1,"no holding company":1,"no launch agency":7,"ok launch customerSwaps":1,"no launch cdcCompany":4,"no launch insurer":6,"ok launch equipment":2,"no launch settlement":3,"no launch processing":4,"no financial holding company":38,"no launch ria":5,"no launch muniDealerCom
PROBE p1-late.mts 9
PLAY seed 9: 48 months, active {"no cutLarge":2,"no restructure":4,"ok notes":4,"ok letGo":5,"no forgive":1,"ok share":9,"no defer":1,"ok homes":3,"ok shareHome":1,"ok pool":1,"ok sellHome":3,"ok rateCut":1,"ok secure":2,"no rateCut":2,"ok defer":1,"ok sell":2,"ok forgive":2,"ok sellLate":1,"no sellLate":1,"no note":1}
PLAY seed 9: 12 months, active {"no cutLarge":17,"ok cutLarge":14}
PROBE u37-play-lines.mts 3 36
PLAY seed 3: 36 months, active {"ok quiet":17,"ok premium":4,"ok runoff":9}
PLAY seed 3: 68 contests tied, 1 banks closed, at most 1 growing and 1 winding down at once
PROBE u37-sales.mts 4 120
PLAY seed 4: 119 saves loaded, 14 whole banks sold, 1 closed otherwise {"none to none":8,"standing to none":3,"none to standing":7,"standing to standing":4,"growing to standing":1,"growing to losing":3,"none to losing":6,"losing to losing":4,"losing to closing":2,"closing to closing":1,"growing to closing":1,"losing to none":1,"growing to none":1}
PROBE u5-desks.mts specialty 2 24
PLAY seed 2: 24 months, active {"no runoff":34,"ok files":16,"no files":6,"ok runoff":1}
PLAY specialty seed 2: 2 borrowers caught up and paid what they missed
PROBE u6-costs.mts desk 1 24
PLAY seed 1: 24 months, active {"ok take":1,"ok runoff":7,"no renew":4,"ok method":2,"ok bounds":3,"no restart":2,"no take":1}
PLAY desk seed 1: 0 months at work, 24 without
PROBE u6-promised.mts 3 36
PLAY seed 3: 36 months, active {"ok two":2,"no two":6,"ok bounds":4,"no take":12,"no renew":5,"ok target":10,"no restart":5,"ok take":1}
PLAY promised seed 3: 6 months kept back beside a purchase, 0 with a draw waiting, 1687500 dollars paid out
PROBE u4-companies.mts 0 1 brokerDealer
PLAY companies part 1/1: 1130 tried, 263 taken and played, 0 bad [["a large sum in",20],["runoff",20],["staffing to a policy",41],["staffing to a department head",41],["staffing by hand",41],["a cent in",16],["a cent over it in",16],["commit",4],["a cent home",20],["all it may send home",20],["all its cash home",20],["restart",4]]
PROBE u4-companies.mts 0 1 settlement
PLAY companies part 1/1: 1469 tried, 341 taken and played, 0 bad [["a large sum in",24],["runoff",28],["staffing to a policy",51],["staffing to a department head",51],["staffing by hand",51],["a cent in",24],["a cent over it in",20],["commit",4],["a small advance",12],["an advance on half its cash",12],["a cent home",16],["all it may send home",16],["all its cash home",16],["restart",4],["what it 
PROBE u4-group.mts 20 48 moving
PLAY seed 20: 48 months, active, 5 companies, 0 bad {"ok money alone":22,"ok who decides":4,"no money alone":57,"no money":33,"settled":31,"ok money":9,"no restart":42,"weak compliance":3,"ok restart":1,"ok runoff":2,"no runoff":5}
PROBE u4-group.mts 32 48 moving
PLAY seed 32: 48 months, active, 4 companies, 0 bad {"not opened investmentBank":1,"ok runoff":3,"no money alone":42,"no money":34,"ok money alone":20,"ok who decides":5,"settled":23,"ok money":3,"weak compliance":2,"ok restart":4,"no runoff":3}
PROBE p1-late.mts 3
PLAY seed 3: 48 months, active {"no cutLarge":5,"no defer":5,"ok homes":2,"ok sell":3,"no rateCut":5,"no restructure":3,"ok notes":2,"ok sellHome":6,"ok pool":2,"ok shareHome":3,"no sellLate":2,"ok restructure":1,"no forgive":1,"ok share":2,"ok defer":1}
PLAY seed 3: 12 months, active {"no cutLarge":23,"ok cutLarge":8}
PROBE p1-owned-saves.mts securitization
PLAY securitization: 60 months, 42 of them owing, active, 0 bad
PROBE u37-saves.mts 6 eager
PROBE u5-desks.mts abl 2 24
PLAY seed 2: 24 months, active {"no runoff":34,"ok files":16,"no files":6,"ok runoff":1}
PLAY abl seed 2: 2 borrowers caught up and paid what they missed
PROBE u5-desks.mts banks 3 24
PLAY seed 3: 24 months, active {"ok files":19,"no runoff":29,"no files":9}
PLAY banks seed 3: 18 borrowers caught up and paid what they missed
PROBE u6-costs.mts title 1 24
PLAY seed 1: 24 months, active {"no renew":2,"ok capitalize":6,"no distribute":4,"no restart":2,"ok method":3,"ok advance":2,"no capitalize":1}
PLAY title seed 1: 24 months at work, 0 without
PROBE u4-companies.mts 0 1 merchantSub
PLAY companies part 1/1: 1469 tried, 369 taken and played, 0 bad [["a large sum in",28],["runoff",28],["staffing to a policy",51],["staffing to a department head",51],["staffing by hand",51],["a cent in",28],["a cent over it in",24],["commit",4],["a small advance",16],["an advance on half its cash",16],["a cent home",20],["all it may send home",20],["all its cash home",20],["what it owes in",12]]
PROBE u4-companies.mts 0 1 swapOffice
PLAY companies part 1/1: 1469 tried, 341 taken and played, 0 bad [["a large sum in",24],["runoff",28],["staffing to a policy",51],["staffing to a department head",51],["staffing by hand",51],["a cent in",24],["a cent over it in",20],["commit",4],["a small advance",12],["an advance on half its cash",12],["a cent home",16],["all it may send home",16],["all its cash home",16],["restart",4],["what it 
PROBE u4-group.mts 14 48
PLAY seed 14: 48 months, active, 5 companies, 0 bad {"ok money alone":19,"no money alone":60,"no money":33,"settled":27,"ok money":8,"ok who decides":6,"no restart":23,"ok restart":3,"ok runoff":4,"weak compliance":2,"no runoff":2}
PROBE u4-group.mts 26 48
PLAY seed 26: 48 months, active, 5 companies, 0 bad {"ok money alone":17,"no money alone":51,"no money":32,"settled":23,"ok money":6,"ok runoff":3,"ok who decides":8,"no restart":28,"no runoff":7,"weak compliance":1}
PROBE f1-bench.mts cdcCompany
PLAY cdcCompany before the order month 41 packet loads
PLAY cdcCompany with the opening signed month 41 packet loads
PLAY cdcCompany the month after month 42 packet loads
PROBE p1-late.mts 7
PLAY seed 7: 48 months, active {"no restructure":3,"ok pool":2,"no defer":2,"ok letGo":3,"ok homes":2,"no forgive":3,"no note":4,"ok note":2,"no sellLate":4,"no cutLarge":1,"ok shareHome":2,"no rateCut":2,"ok sell":2,"ok secure":1,"ok defer":1}
PLAY seed 7: 12 months, active {"no cutLarge":18,"ok cutLarge":15}
PROBE u37-play-lines.mts 1 36
PLAY seed 1: 36 months, active {"ok premium":7,"ok runoff":9,"ok quiet":13,"no runoff":1}
PLAY seed 1: 68 contests tied, 1 banks closed, at most 1 growing and 0 winding down at once
PROBE u37-sales.mts 2 120
PLAY seed 2: 119 saves loaded, 14 whole banks sold, 1 closed otherwise {"none to none":2,"standing to none":2,"none to standing":5,"growing to none":1,"growing to standing":2,"standing to standing":6,"none to growing":6,"standing to growing":1,"growing to losing":5,"losing to losing":1,"none to losing":4,"losing to growing":2,"growing to growing":1,"closing to closing":1,"none to closing":2,"stand
PROBE u5-desks.mts ndfi 3 24
PLAY seed 3: 24 months, active {"ok files":19,"no runoff":28,"no files":9,"ok runoff":1}
PLAY ndfi seed 3: 5 borrowers caught up and paid what they missed
PROBE u6-costs.mts cdcCompany 1 24
PLAY seed 1: 24 months, active {"ok take":3,"ok capitalize":5,"ok runoff":4,"no renew":2,"ok bounds":1,"ok advance":3,"ok method":1,"no capitalize":1}
PLAY cdcCompany seed 1: 24 months at work, 0 without
PROBE u6-promised.mts 1 36
PLAY seed 1: 36 months, active {"no renew":5,"no restart":6,"ok target":4,"ok take":8,"ok bounds":5,"no bounds":2,"no take":4,"ok two":4,"no two":5}
PLAY promised seed 1: 7 months kept back beside a purchase, 0 with a draw waiting, 187500 dollars paid out
PROBE u4-companies.mts 0 1 leasingCompany
PLAY companies part 1/1: 1469 tried, 339 taken and played, 0 bad [["a large sum in",28],["runoff",28],["staffing to a policy",49],["staffing to a department head",49],["staffing by hand",49],["a cent in",28],["a cent over it in",24],["commit",4],["a small advance",16],["an advance on half its cash",16],["a cent home",12],["all it may send home",12],["all its cash home",12],["what it owes in",12]]
PROBE u4-companies.mts 0 1 cdc
PLAY companies part 1/1: 1469 tried, 338 taken and played, 0 bad [["a large sum in",28],["runoff",28],["staffing to a policy",50],["staffing to a department head",50],["staffing by hand",50],["a cent in",28],["a cent over it in",24],["commit",4],["a small advance",12],["an advance on half its cash",12],["a cent home",12],["all it may send home",12],["all its cash home",12],["restart",4],["what it 
PROBE u4-group.mts 18 48
PLAY seed 18: 48 months, active, 5 companies, 0 bad {"ok money":5,"no money alone":46,"no runoff":8,"settled":24,"ok runoff":3,"weak compliance":2,"ok money alone":19,"no money":31,"ok who decides":8,"ok restart":2,"no restart":21}
PROBE u4-group.mts 30 48
PLAY seed 30: 48 months, active, 5 companies, 0 bad {"ok money alone":19,"no money alone":46,"no money":30,"settled":27,"ok money":8,"ok who decides":6,"ok runoff":3,"no restart":8,"weak compliance":1,"ok restart":1,"no runoff":1}
PROBE long-run.mts 1 240
PLAY month 12: assets $193.7M, parent’s cash $0.0M, equipment building
PLAY month 24: assets $233.2M, parent’s cash $24.5M, settlement review, ria review, processing building, muniDealerCompany review, customerSwaps building, equipment effective*
PLAY month 36: assets $293.4M, parent’s cash $42.3M, cdcCompany effective*, settlement effective*, ria effective, agency building, insurer review, processing effective, muniDealerCompany effective, customerSwaps effective*, equipment effective*
PLAY month 48: assets $301.7M, parent’s cash $30.3M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 60: assets $382.6M, parent’s cash $28.7M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 72: assets $484.9M, parent’s cash $47.3M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 84: assets $604.2M, parent’s cash $40.2M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY forecast of month 84 beside the year played: assets $860.7M beside $741.5M, deposits $638.4M beside $520.9M, income $15.24M beside $10.85M
PLAY month 96: assets $741.5M, parent’s cash $37.6M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY month 108: assets $949.0M, parent’s cash $29.7M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY month 120: assets $1246.1M, parent’s cash $49.4M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY at month 120: a month 1047 ms, the slowest of 24 1303 ms (budget 1500); a forecast of 24 months 281 ms (budget 150); the save 28.52 MB (budget 40)
PLAY month 132: assets $1491.4M, parent’s cash $45.2M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY month 144: assets $1988.6M, parent’s cash $36.1M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY month 156: assets $2188.5M, parent’s cash $55.3M, cdcCompany suspended*, settlement suspended*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: Resolve monitoring, cash and term findings before explicit restart. | ? | FHC powers require capital, management and CRA clearance
PLAY month 168: assets $2292.6M, parent’s cash $53.1M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 180: assets $2183.8M, parent’s cash $52.6M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 192: assets $2126.5M, parent’s cash $52.6M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY forecast of month 191 beside the year played: assets $2100.1M beside $2087.9M, deposits $1588.2M beside $1573.8M, income $45.77M beside $50.06M
PLAY month 204: assets $2095.8M, parent’s cash $52.5M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer runoff*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 216: assets $2058.2M, parent’s cash $52.4M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer runoff*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 228: assets $2031.2M, parent’s cash $52.3M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer runoff*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 240: assets $2015.5M, parent’s cash $52.2M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer runoff*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY at month 240: a month 1246 ms, the slowest of 24 1631 ms (budget 1500); a forecast of 24 months 242 ms (budget 150); the save 30.14 MB (budget 40)
PLAY long-run seed 1: 240 of 240 months, active, 9 lines opened, 0 bad {"ok ceiling on loans to deposits":1,"ok holding company":1,"no holding company":1,"no launch agency":6,"ok launch customerSwaps":2,"no launch cdcCompany":4,"no launch insurer":6,"ok launch equipment":1,"no launch settlement":3,"no launch processing":3,"no financial holding company":38,"no launch ria":3,"no launch muniDealerCom
PROBE p1-late.mts 10
PLAY seed 10: 48 months, active {"ok note":3,"ok restructure":4,"no forgive":1,"no sellLate":2,"ok share":4,"ok pool":1,"ok letGo":6,"ok sell":2,"ok rateCut":5,"no shareHome":3,"no sellHome":1,"ok sellLate":1,"ok secure":1,"no cutLarge":1,"ok cutLarge":1,"ok notes":2,"no rateCut":1,"ok defer":1}
PLAY seed 10: 12 months, active {"no cutLarge":6,"ok cutLarge":28}
PROBE u37-play-lines.mts 4 36
PLAY seed 4: 36 months, active {"ok quiet":12,"ok runoff":13,"ok premium":12}
PLAY seed 4: 66 contests tied, 2 banks closed, at most 1 growing and 1 winding down at once
PROBE u37-sales.mts 5 120
PLAY seed 5: 119 saves loaded, 15 whole banks sold, 1 closed otherwise {"growing to growing":4,"standing to standing":9,"none to none":6,"standing to growing":3,"standing to none":1,"none to standing":1,"losing to growing":2,"none to losing":2,"growing to losing":2,"losing to losing":4,"none to growing":1,"growing to standing":2,"none to closing":3,"closing to closing":2,"losing to closing":1,"clo
PROBE u5-desks.mts warehouse 1 24
PLAY seed 1: 24 months, active {"ok files":20,"no files":4,"no runoff":32,"ok runoff":1}
PLAY warehouse seed 1: 16 borrowers caught up and paid what they missed
PROBE u6-costs.mts desk 2 24
PLAY seed 2: 24 months, active {"no renew":3,"ok runoff":6,"ok method":4,"no take":2,"no restart":2,"no bounds":1}
PLAY desk seed 2: 0 months at work, 24 without
PROBE u6-promised.mts 4 36
PLAY seed 4: 36 months, active {"ok take":2,"no take":6,"no bounds":3,"ok two":1,"no renew":9,"no restart":7,"no two":6,"ok target":8,"ok bounds":6}
PLAY promised seed 4: 13 months kept back beside a purchase, 0 with a draw waiting, 2875000 dollars paid out
PROBE u4-companies.mts 0 1 ria
PLAY companies part 1/1: 1469 tried, 356 taken and played, 0 bad [["a large sum in",24],["runoff",28],["staffing to a policy",52],["staffing to a department head",52],["staffing by hand",52],["a cent in",24],["a cent over it in",20],["commit",4],["a small advance",12],["an advance on half its cash",12],["a cent home",20],["all it may send home",20],["all its cash home",20],["restart",4],["what it 
PROBE u4-companies.mts 0 1 title
PLAY companies part 1/1: 1469 tried, 341 taken and played, 0 bad [["a large sum in",24],["runoff",28],["staffing to a policy",51],["staffing to a department head",51],["staffing by hand",51],["a cent in",24],["a cent over it in",20],["commit",4],["a small advance",12],["an advance on half its cash",12],["a cent home",16],["all it may send home",16],["all its cash home",16],["restart",4],["what it 
PROBE u4-group.mts 21 48
PLAY seed 21: 48 months, active, 5 companies, 0 bad {"ok money alone":14,"no money":30,"no money alone":45,"settled":21,"ok runoff":5,"no restart":5,"ok money":7,"ok who decides":8,"weak compliance":3,"ok restart":1,"no runoff":1}
PROBE u4-group.mts 33 48
PLAY seed 33: 48 months, active, 5 companies, 0 bad {"ok money alone":12,"no money":30,"no money alone":45,"ok runoff":4,"settled":15,"ok money":3,"weak compliance":6,"no runoff":8,"ok restart":1,"ok who decides":5}
PROBE long-run.mts 2 240
PLAY month 12: assets $173.7M, parent’s cash $0.0M, customerSwaps building, equipment building
PLAY month 24: assets $217.5M, parent’s cash $28.9M, settlement review, ria review, processing building, muniDealerCompany review, customerSwaps effective*, equipment effective*
PLAY month 36: assets $252.5M, parent’s cash $17.7M, cdcCompany effective*, settlement effective*, ria effective, agency building, insurer review, processing effective, muniDealerCompany effective, customerSwaps effective*, equipment effective*
PLAY month 48: assets $311.5M, parent’s cash $25.7M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 60: assets $356.3M, parent’s cash $24.2M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 72: assets $417.3M, parent’s cash $13.8M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY month 84: assets $529.1M, parent’s cash $36.2M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY forecast of month 84 beside the year played: assets $665.0M beside $694.5M, deposits $481.2M beside $512.6M, income $9.49M beside $8.26M
PLAY month 96: assets $694.5M, parent’s cash $33.6M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment effective*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY month 108: assets $936.0M, parent’s cash $50.6M, cdcCompany effective*, settlement effective*, ria effective*, agency effective*, insurer effective*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY month 120: assets $1272.0M, parent’s cash $42.5M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY at month 120: a month 1476 ms, the slowest of 24 1778 ms (budget 1500); a forecast of 24 months 275 ms (budget 150); the save 30.54 MB (budget 40)
PLAY month 132: assets $1696.3M, parent’s cash $39.6M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY month 144: assets $2104.8M, parent’s cash $32.0M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 156: assets $2589.8M, parent’s cash $21.9M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY month 168: assets $3476.3M, parent’s cash $37.3M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany effective*, customerSwaps effective*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance
PLAY month 180: assets $4069.8M, parent’s cash $33.2M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 192: assets $4018.7M, parent’s cash $31.5M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY forecast of month 191 beside the year played: assets $3911.0M beside $4267.1M, deposits $3293.7M beside $3735.5M, income $29.28M beside $34.01M
PLAY month 204: assets $4208.6M, parent’s cash $18.4M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 216: assets $4210.2M, parent’s cash $33.6M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY month 228: assets $5241.4M, parent’s cash $23.2M, cdcCompany effective*, settlement effective*, ria effective*, agency suspended*, insurer suspended*, processing effective*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: FHC powers require capital, management and CRA clearance | formal
PLAY month 240: assets $5716.1M, parent’s cash $13.2M, cdcCompany suspended*, settlement suspended*, ria suspended*, agency suspended*, insurer suspended*, processing suspended*, muniDealerCompany suspended*, customerSwaps suspended*, equipment runoff*
PLAY   suspended for: formal | FHC powers require capital, management and CRA clearance
PLAY at month 240: a month 3954 ms, the slowest of 24 4237 ms (budget 1500); a forecast of 24 months 266 ms (budget 150); the save 38.57 MB (budget 40)
PLAY long-run seed 2: 240 of 240 months, active, 9 lines opened, 0 bad {"ok ceiling on loans to deposits":1,"ok holding company":1,"no holding company":1,"no launch agency":6,"ok launch customerSwaps":1,"no launch cdcCompany":4,"no launch insurer":6,"ok launch equipment":1,"no launch settlement":3,"no launch processing":3,"no financial holding company":38,"no launch ria":3,"no launch muniDealerCom
PROBE p1-late.mts 12
PLAY seed 12: 48 months, active {"ok homes":8,"ok note":2,"ok rateCut":1,"ok restructure":1,"no restructure":3,"no note":2,"no sellLate":2,"ok secure":3,"ok notes":6,"ok sell":5,"no cutLarge":1,"no rateCut":2,"ok pool":2,"ok share":4,"ok forgive":4,"no defer":3,"no sellHome":1,"no shareHome":2,"ok sellLate":1,"ok defer":1}
PLAY seed 12: 12 months, active {"no cutLarge":3,"ok cutLarge":30}
PROBE u37-play-lines.mts 6 36
PLAY seed 6: 36 months, active {"ok premium":13,"ok quiet":15,"ok runoff":9}
PLAY seed 6: 66 contests tied, 2 banks closed, at most 1 growing and 1 winding down at once
PROBE u37-sales.mts 7 120
PLAY seed 7: 119 saves loaded, 17 whole banks sold, 1 closed otherwise {"none to growing":4,"standing to none":1,"none to standing":7,"growing to growing":3,"standing to standing":5,"standing to growing":2,"losing to growing":4,"none to losing":4,"growing to losing":2,"losing to losing":8,"none to closing":1,"closing to closing":3,"closing to losing":1,"none to none":3,"growing to none":1,"losing 
PROBE u5-desks.mts warehouse 3 24
PLAY seed 3: 24 months, active {"ok files":19,"no runoff":28,"no files":9,"ok runoff":1}
PLAY warehouse seed 3: 21 borrowers caught up and paid what they missed
PROBE u6-costs.mts investmentBank 2 24
PLAY seed 2: 24 months, active {"ok runoff":5,"ok capitalize":6,"no renew":2,"no advance":2,"no distribute":1,"ok method":1,"no restart":1}
PLAY investmentBank seed 2: 24 months at work, 0 without
PROBE u6-promised.mts 6 36
PLAY seed 6: 36 months, active {"no renew":10,"no restart":5,"ok two":1,"no two":11,"ok target":4,"ok bounds":8,"ok take":2,"no bounds":1,"no take":2,"ok restart":1}
PLAY promised seed 6: 10 months kept back beside a purchase, 0 with a draw waiting, 1125000 dollars paid out
PROBE u4-companies.mts 0 1 limitedAgency
PLAY companies part 1/1: 1469 tried, 369 taken and played, 0 bad [["a large sum in",28],["runoff",28],["staffing to a policy",51],["staffing to a department head",51],["staffing by hand",51],["a cent in",28],["a cent over it in",24],["commit",4],["a small advance",16],["an advance on half its cash",16],["a cent home",20],["all it may send home",20],["all its cash home",20],["what it owes in",12]]
PROBE u4-group.mts 11 48
PLAY seed 11: 48 months, active, 5 companies, 0 bad {"ok money alone":22,"ok who decides":11,"no money":33,"no money alone":52,"settled":30,"ok runoff":4,"ok money":8,"weak compliance":1,"no restart":21,"ok restart":1,"no runoff":2}
PROBE u4-group.mts 23 48
PLAY seed 23: 48 months, active, 4 companies, 0 bad {"not opened securitizationOffice":1,"ok who decides":8,"ok restart":2,"ok money alone":14,"no money":27,"settled":19,"no money alone":37,"ok money":5,"ok runoff":4,"no runoff":3,"weak compliance":3}
PROBE u4-agency-report.mts 
PLAY agency-report: 3 months, 0 bad
359 errors caught
