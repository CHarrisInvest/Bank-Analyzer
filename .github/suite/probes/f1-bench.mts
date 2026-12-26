// f1-bench.mts TREE [line]: an insurer at work in counties whose economy moves, no service desk; then another line's opening payment is signed. TREE is the `denovo` folder; run from packages/sim.
const R=process.argv[2]!+'/packages/sim/',line=process.argv[3]??'agency';
const {titleBench}=await import(R+'bin/title-company.ts'),{stormAssets,agency}=await import(R+'bin/insurer-market.ts'),cfg=await import(R+'../config/src/index.ts'),{terms:insurer}=await import(R+'bin/insurer.ts'),{exposure}=await import(R+'src/businesses/powers.ts');
const cm=await import(R+'bin/community.ts'),cap=await import(R+'bin/capital-markets.ts'),der=await import(R+'bin/customer-derivatives.ts');
const {engine,play,sign,act,launch,opening}=titleBench(cfg.bankConfig,true,stormAssets(.02,.01)) as any;
const s=opening(true,'GROUP-1171');s.technology.tiers[cfg.PLATFORMS.indexOf('digital')]=cfg.PLATFORM_TIERS.indexOf('standard');
const of=(id:number)=>s.businesses.cases.find((x:any)=>x.id===id),order=(id:number,action:string,amount:number)=>({entityOrders:[{id,month:s.meta.monthIndex,action,amount}]});
const LINES:any={agency:[agency,60000000],muniDealer:[cap.terms,0],cdcCompany:[cm.company,150000000],customerSwaps:[{line:'customerSwaps',swap:der.swap,route:der.route},0]};
const [terms,capital]=LINES[line];sign(s,launch(s,insurer));sign(s,launch(s,terms));
for(let k=0;k<30&&![1,2].every(id=>of(id).status==='effective');k++){play(s);for(const id of [1,2])if(of(id).status==='expired')sign(s,act(s,'renew',id));}
// The board may refuse a sum one month and take it the next.
const fund=(id:number,amount:number)=>{for(let k=0;k<12;k++){const ok=engine.submitDecisions(s,order(id,'capitalize',amount)).ok;play(s);if(ok)return;}throw Error('Never funded');};
fund(1,800000000);sign(s,order(1,'commit',exposure(of(1).terms.route)));play(s,3);if(capital)fund(2,capital);
let bad=0;const packet=(when:string)=>{engine.load(engine.save(s));try{engine.forecast(engine.loadForecast(engine.forecastPacket(s)),{months:2});console.log('PLAY',line,when,'month',s.meta.monthIndex,'packet loads');}catch(e:any){bad++;console.log('BAD',line,when,'month',s.meta.monthIndex,e.message);}};
packet('before the order');sign(s,order(2,'commit',exposure(of(2).terms.route)));packet('with the opening signed');play(s);packet('the month after');
process.exit(bad?1:0);
