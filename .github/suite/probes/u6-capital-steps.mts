/** The bank's ratios with a company it owns, after a year of each of the five lines, and a bank with none: run on the tree before and after each fix. First argument: the tree's `denovo` folder; second, one line's name. */
const D=process.argv[2]!,B=D+'/packages/sim/bin/',only=process.argv[3];
const {ask,bench,sub,takes}=await import(B+'community.ts'),{bankConfig}=await import(D+'/packages/config/src/index.ts');
const sw=await import(B+'customer-derivatives.ts'),le=await import(B+'equipment.ts'),me=await import(B+'merchant.ts'),se=await import(B+'securitization.ts');
const b=bench(),wide=bench({...bankConfig,capital:{...bankConfig.capital,tier2AllowanceCapShareOfRwa:.2}});
const lends=(x:any)=>()=>{const s=x.working(sub,200000000);x.send(s,takes(...ask(s,[{amount:25000000,months:60}])));return s;};
const lines:any=[['merchant',()=>me.competing(false),me.play],['leasing',()=>le.openLease({line:'leasing',lease:le.lease,route:le.route}),le.play],['securitization',()=>se.openDesk({line:'securitizationOffice',arranger:se.arranger,route:se.route}),b.play],
['swaps',()=>sw.openDesk({line:'swapOffice',swap:sw.swap,route:sw.route}),sw.play],['community',lends(b),b.play],['community, limit wide',lends(wide),wide.play],['bank alone',()=>b.opening(),b.play]];
let bad=0;
for(const [n,open,go] of lines){if(only&&only!==n)continue;let s:any;
 try{s=open();for(let k=0;k<12;k++)go(s);}catch(x:any){console.log('BAD',n,x.message);bad++;continue;}
 const c=s.bank.capital,p=(v:number)=>(100*v).toFixed(4)+'%';
 console.log('PLAY',n,JSON.stringify({period:c.period,owed:c.companyDebts?.owed??0,setAside:c.companyDebts?.allowance??0,tangible:p(c.tangibleEquityRatio),allIn:p(c.tangibleEquityAllInRatio),leverage:p(c.leverageRatio),rwa:Math.round(c.riskWeightedAssets),tier2:c.tier2,own:s.bank.capitalBasis.allowance,total:p(c.totalRatio),category:c.category,ledger:s.bank.ledger.balances.reduce((h:number,v:number,i:number)=>(h*31+v*(i+1))%2147483647,7)}));}
process.exit(bad?1:0);
