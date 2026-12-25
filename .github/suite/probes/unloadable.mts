/** A company the bank owns, a large team, bills unpaid for months, then enough money: every month saved, loaded and compared. It must load. args: TREE TEAMS MONTHS-UNPAID [cdc|swapOffice] */
const [,,tree='/home/user/Bank-Analyzer/denovo',teams='20',wait='4',line='cdc']=process.argv,R=tree+'/packages/sim/',n=Number(teams);
const {bench,sub}=await import(R+'bin/community.ts');const {swap}=await import(R+'bin/customer-derivatives.ts');const {exposure}=await import(R+'src/businesses/powers.ts');
const b=bench(),e=b.engine,c=e.catalog,t:any=line==='cdc'?{...sub,route:{mode:'build',producers:n,platformCents:1e7,rampMonths:2}}:{line,swap,route:{mode:'build',producers:n,platformCents:1e6,rampMonths:2}};
let s:any;for(let k=0;;k++)try{s=b.clear(b.launch(t,b.opening(false,'OWNER-'+k)));break;}catch(x){if(k>9)throw x;}
const id=s.businesses.cases.at(-1).id,kid=()=>s.entityBooks.children[0],sum=(cl:string)=>[...kid().ledger.balances].reduce((v:number,x:any,i:number)=>v+(c.chart.leaves[i].class===cl?x:0),0),cash=()=>Number(kid().ledger.balances[c.chart.leafByCode.get('1120')!]);
let bad=0,under=0;const month=()=>{b.play(s);try{const x=e.load(e.save(s));if(e.hash(x)!==e.hash(s))throw Error('another game');s=x;}catch(x:any){bad++;console.log('month',s.meta.monthIndex-1,x.message);}
 if(s.bank.capital.items.find((x:any)=>x.id==='otherAssets').exposure<0)under++;};
b.sign(s,b.fund(s,'capitalize',(line==='cdc'?4e7:3e7)+(line==='cdc'?4e6:1e6)*n,id));month();b.sign(s,b.fund(s,'commit',exposure(t.route),id));month();
for(let i=0,owed=0;i<60&&owed<Number(wait);i++){month();if(!cash()&&sum('liability')<0)owed++;}
const took=e.submitDecisions(s,b.fund(s,'capitalize',Math.round(-1.6*sum('liability')),id)).ok;for(let i=0;i<14;i++)month();
console.log(line,'teams',n,'months unpaid',wait,'money taken',took,'| months other assets stood below nothing',under,'| months to',s.meta.monthIndex,'bad',bad);process.exit(bad?1:0);
