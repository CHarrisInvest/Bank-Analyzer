import fs from 'fs';
const d=process.argv[2];const j=JSON.parse(fs.readFileSync(d+'/institutions/seeds.json'));const b=fs.readFileSync(d+'/institutions/seeds.bin');
const H=b.readUInt32LE(4);const h=JSON.parse(b.subarray(8,8+H).toString());const n=h.count;const rd={u8:(p,i)=>b.readUInt8(p+i),f32:(p,i)=>b.readFloatLE(p+4*i),f64:(p,i)=>b.readDoubleLE(p+8*i),i32:(p,i)=>b.readInt32LE(p+4*i),u32:(p,i)=>b.readUInt32LE(p+4*i),u16:(p,i)=>b.readUInt16LE(p+2*i)};
const col={};for(const c of h.columns){const a=new Float64Array(n);for(let i=0;i<n;i++)a[i]=rd[c.type](c.offset,i);col[c.name]=a;}
const names=['incServiceCharges','incFiduciary','incBrokerageInsurance','incMortgageBanking','incTrading','incOtherNoninterest'];
const f=x=>(x/1e6).toFixed(1);const s=a=>a.reduce((x,y)=>x+y,0);
console.log('industry $M',names.map(k=>k.slice(3)+' '+f(s(col[k]))).join(' | '),'avg assets',f(s(col.incAverageAssets)),'quarters',[...new Set(col.incQuarters)].join());
for(const k of names)console.log(k,'banks >0',col[k].filter(x=>x>0).length,'<0',col[k].filter(x=>x<0).length);
console.log('fiduciary>0 & fidAssets>0',[...Array(n).keys()].filter(i=>col.incFiduciary[i]>0&&col.fiduciaryAssets[i]>0).length,'servicingAssets>0',col.servicingAssets.filter(x=>x>0).length,'mortgageBanking>0 and servicing>0',[...Array(n).keys()].filter(i=>col.incMortgageBanking[i]>0&&col.servicingAssets[i]>0).length);
const bk=JSON.parse(fs.readFileSync(d+'/institutions/banks.json')).banks;const five=[4152,2931,1025,2851,2544];
const dep=i=>col.depNoninterest[i]+col.depInterestChecking[i]+col.depMoneyMarket[i]+col.depSavings[i]+col.depTimeSmall[i]+col.depTimeLarge[i];
for(const i of five)console.log(i,'group',col.peerGroup[i],'avgAssets',f(col.incAverageAssets[i]),names.map(k=>k.slice(3)+' '+f(col[k][i])).join(' '),'| fidAssets',f(col.fiduciaryAssets[i]),'servicing',f(col.servicingAssets[i]),'hfs',f(col.loansHeldForSale[i]),'emp',col.employees[i],'dep',f(dep(i)),'accts',col.depAccounts[i],'exp',f(col.expSalaries[i]+col.expPremises[i]+col.expOtherNoninterest[i]),'NI',f(col.incNetIncome[i]),'div',f(col.divCommon[i]),'eq',f(col.commonStock[i]+col.retainedEarnings[i]),'payout',col.payoutRatio?.[i],'biz',col.businesses[i],'offices',bk[i].offices,'spec',bk[i].specGroup);
const fee=i=>names.reduce((x,k)=>x+col[k][i],0);const g3=[...Array(n).keys()].filter(i=>col.peerGroup[i]===3);const t=g3.reduce((x,i)=>x+fee(i),0);console.log('group3 n',g3.length,'fees',f(t),'five at opening',(five.reduce((x,i)=>x+fee(i),0)/t*100).toFixed(2)+'%');
const g3s=names.map(k=>k.slice(3)+' '+(g3.reduce((x,i)=>x+col[k][i],0)/t*100).toFixed(1)+'%');console.log('group3 mix',g3s.join(' '));
const bits=[0,0,0,0,0];for(let i=0;i<n;i++)for(let k=0;k<5;k++)if(col.businesses[i]>>k&1)bits[k]++;console.log('flags',j.businesses.flags.map((x,k)=>x+' '+bits[k]).join(' '));
const all=[...Array(n).keys()].filter(i=>col.incAverageAssets[i]>0);const y=all.map(i=>[i,fee(i)/col.incAverageAssets[i]]).sort((a,b)=>b[1]-a[1]);console.log('banks with fees over 5% of assets',y.filter(x=>x[1]>0.05).length,'over 3%',y.filter(x=>x[1]>0.03).length,'top',y.slice(0,8).map(x=>x[0]+':'+(x[1]*100).toFixed(1)+'%').join(' '));
