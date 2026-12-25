import json,sys
B='packages/sim/src/industry/businesses.ts';T=['packages/sim/test/industry-lines.test.ts']
L=[
("a family added and not replaced",B,"      if (family) rates[b * F + FAMILY_AT[family]] = rate;\n      else rest","      if (family) rates[b * F + FAMILY_AT[family]] = rate;\n      rest"),
("the residual counted in a family too",B,"      const rate = (carried * filed) / total;","      const rate = (carried * Math.abs(filed)) / total;"),
("trust without a filed balance",B,"filedVolume(b, k) === 0 ? 'noVolumeFiled' : null","filedVolume(b, k) === -1 ? 'noVolumeFiled' : null"),
("a bank without a year of filings",B,": !year ? 'noFullYear' :",": false ? 'noFullYear' :"),
("costs not taken out",B,"(state.costBase[b * parts + part] as number) * left","(state.costBase[b * parts + part] as number) * 1"),
("the cap on costs gone",B,"Math.min(config.costs.most * costs, wanted)","Math.min(costs, wanted)"),
("accounts on the month's end alone",B,"return income * ((before + now) / 2 / before);","return income * (now / before);"),
("accounts never move",B,"    book.income[at] = income * (now / before);","    book.income[at] = income;"),
("clients moving go nowhere",B,"+ standing * appealOf(state, b) * (each[place] as number) * (keep[place] as number);","+ 0 * standing;"),
("outside providers left out",B,"const outside = others * (1 - moves) + beside * (each[place] as number);","const outside = others;"),
("liking counts for nothing",B,"+ standing * appealOf(state, b)));","+ standing));"),
("clients choose by what each holds by now",B,"visit(book.standing, (place, b, standing) => (pulls","visit(book.stock, (place, b, standing) => (pulls"),
("the player's wins taken twice from the banks",B,"Math.max(won * arena.banks, won - outside)","Math.max(2 * won * arena.banks, won - outside)"),
("the player's wins taken from the banks alone",B,"book.outside[at] = Math.max(0, outside - (won - theirs));","book.outside[at] = Math.max(0, outside);"),
("the wealth desk left out",B,"(place === C ? contest.clients : 0)","0"),
("the player's home loans left out",B,"(1 - (contest.homeShare.get(markets?.pairCounty[p] as number) ?? 0))","1"),
("the player's home loans left out in the nation",B,"(nation[b] as number) * (1 - contest.homeShareNation)","(nation[b] as number)"),
("home lending without its pace",B,"for (let b = 0; b < n; b++) lent[b] = (lent[b] as number) * pace;",""),
("a buyer paid twice",B,"book.income[into] = own + income;","book.income[into] = own + 2 * income;"),
("a buyer without the people",B,"book.team[into] = (book.team[into] as number) + (book.team[from] as number) * part;",""),
("a failed bank keeps its lines",B,"for (const list of [book.stock, book.income, book.load, book.team, book.standing]) list[from] = 0;",""),
("trust sold with the deposits alone",B,"k === ACCOUNTS ? kept : whole ? 1 : 0","k === ACCOUNTS ? kept : 1"),
("the clients of a closed line vanish",B,"if (j >= 0 && part < 1 && owner) release(","if (j > 5 && part < 1 && owner) release("),
("the paid-out share forgotten",B,"      paid += (fees[k] as number) * (settings[k]?.payout as number) * (book.load[at] as number);",""),
("the first month moved",'packages/sim/src/industry/month.ts',"const own=lines!==null&&!opening;","const own=lines!==null;"),
("businesses in a replay",'packages/sim/src/industry/month.ts',"const lines = built ? businesses : null;","const lines = businesses;"),
("a given economy leaves the accounts behind",'packages/sim/src/industry/month.ts',"      if (!built) businesses?.follow(state, b);\n",""),
("a payoff keeps the lines",'packages/sim/src/industry/resolution.ts',"if (buyer < 0) parts.businesses?.assume(","if (buyer < -1) parts.businesses?.assume("),
("a save without its businesses",B,"if (!book) return expected ? wrong : null;","if (!book) return null;"),
("the player's own growth taken from others",'packages/sim/src/businesses/demand.ts',"row.stock - row.opening * Math.max(0, 1 + growth)","row.stock"),
]
R=sys.argv[1]; out=[]
for n,f,a,b in L:
    s=open(R+'/'+f).read(); c=s.count(a)
    if c!=1: print('occurs',c,n)
    out.append({"name":n,"file":f,"from":a,"to":b,"tests":T})
json.dump(out,open('errors.json','w'),indent=1,ensure_ascii=False)
