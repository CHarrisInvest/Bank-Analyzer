import fc from 'fast-check';
import {describe,expect,it} from 'vitest';
import {bankConfig,regionalModelConfig} from '@denovo/config';
import {createEngine} from '../src/index';
import {derivedRng} from '../src/core/rng';
import {eventsOf,layerOf,lossOf,missOf,nearOf,oftenOver,perilsFrom,strikesOf,worstOf,type Event,type Near,type Peril} from '../src/businesses/insurer-storms';
import {need,stormAssets} from '../bin/insurer-market';
import {regionalFixture} from './regional-fixture';

const engine=createEngine(bankConfig,{checkInvariants:true,assets:stormAssets(.4,.005)}),{regional}=engine,row:Near=k=>[k-1,k+1].filter(n=>n>=0&&n<3),alone:Near=()=>[];
const year=(near:Near,counties=[0,1,2])=>strikesOf(bankConfig,regional,counties,near);
const rateOf=(xs:ReturnType<typeof year>,county:number)=>xs.reduce((n,x)=>n+(x.hits.some(h=>h.county===county)?x.rate:0),0);

describe('what strikes a state (D1)',()=>{
 it('names each kind of hazard the data has, and reads the neighbors off the map',()=>{
  expect(Object.keys(bankConfig.insurer.catastrophe.reach).sort()).toEqual(Object.keys(regionalModelConfig.hazards.tailShape).sort());
  const near=nearOf({assets:stormAssets().markets} as never);
  expect([0,1,2].map(k=>[...near(k)])).toEqual([[1],[0,2],[1]]);
  expect(nearOf(null)(0)).toEqual([]);
 });
 it('strikes neighbors together and leaves every county its own odds: by hand, for three counties in a row',()=>{
  // Two events in five years in each. The first has two centers that may reach it, so half of its nine tenths come from each; the middle one three.
  const xs=year(row),sets=Object.fromEntries(xs.map(x=>[x.hits.map(h=>h.county).sort().join(''),0]));
  for(const x of xs)sets[x.hits.map(h=>h.county).sort().join('')]!+=x.rate;
  // Around county 0: 0 at .18, 1 at .12. Around 1: 0 and 2 at .18, 1 at .12. Around 2: as around 0.
  expect(sets['01']).toBeCloseTo(.12,12);expect(sets['12']).toBeCloseTo(.12,12);expect(sets['012']).toBeCloseTo(.12,12);expect(sets['02']).toBeCloseTo(.06,12);
  expect(sets['0']).toBeCloseTo(.4-.12-.12-.06,12);expect(sets['1']).toBeCloseTo(.4-.36,12);
  for(const k of [0,1,2])expect(rateOf(xs,k)).toBeCloseTo(.4,12);
  expect(year(alone).map(x=>[x.hits.length,x.rate])).toEqual([[1,.4],[1,.4],[1,.4]]);
  // A map that reaches over the border: a storm around county 2 strikes county 1, whether or not anybody is covered in 2.
  expect(rateOf(year(row,[0,1]),1)).toBeCloseTo(.4,12);
  expect(strikesOf(bankConfig,null,[0,1,2],row)).toEqual([]);
 });
 it('keeps each county’s events and their average whatever the map and however unlike the counties',()=>{
  const some=fc.tuple(fc.array(fc.double({min:.01,max:3,noNaN:true}),{minLength:8,maxLength:8}),fc.array(fc.double({min:.0001,max:.02,noNaN:true}),{minLength:8,maxLength:8}),fc.array(fc.tuple(fc.integer({min:0,max:7}),fc.integer({min:0,max:7})),{maxLength:14}),fc.integer({min:1,max:12}));
  fc.assert(fc.property(some,([frequency,lossRate,edges,month])=>{
   const model=need(createRegional(frequency,lossRate)),near:Near=k=>[...new Set(edges.flatMap(([a,b])=>a===b?[]:a===k?[b]:b===k?[a]:[]))],counties=[0,1,2,3,4,5,6,7],hail=need(model.hazards.find(h=>h.id==='hail'));
   for(const at of [undefined,month]){
    const xs=strikesOf(bankConfig,model,counties,near,at).filter(x=>x.hazard==='hail'),season=at===undefined?1:need(hail.seasons[0]).months[at-1] as number;
    for(const k of counties)expect(rateOf(xs,k)).toBeCloseTo(Number(hail.damagingPerYear[k])*season,10);
    for(const x of xs)expect(x.rate).toBeGreaterThan(0);
    const property=counties.map(k=>1000*(k+1)),mean=(n:Near)=>layerOf(perilsFrom(bankConfig,strikesOf(bankConfig,model,counties,n,at),counties,property),0,Infinity);
    expect(mean(near)/mean(alone)).toBeCloseTo(1,9);
   }
  }),{numRuns:40});
 });
 it('comes in its season, and the twelve months make the year',()=>{
  const months=Array.from({length:12},(_,m)=>strikesOf(bankConfig,regional,[0,1,2],row,m+1));
  expect(months.map(xs=>xs.length>0)).toEqual([0,0,0,0,0,1,1,1,1,1,1,0].map(Boolean));
  expect(months.reduce((n,xs)=>n+rateOf(xs,1),0)).toBeCloseTo(.4,12);
 });
});
/** The fixture's eight counties with another hail in each. */
const createRegional=(frequency:number[],lossRate:number[])=>createEngine(bankConfig,{checkInvariants:false,assets:{...stormAssets(),markets:undefined,industry:undefined,regional:regionalFixture({columns:{hailFrequency:frequency,hailLossRate:lossRate}})} as never}).regional;

const one=(rate:number,least:number,most:number,shape=1.5):Peril=>({hazard:'x',county:0,rate,least,most,shape}),both=(rate:number,a:[number,number],b:[number,number],shape=1.5):Peril=>({...one(rate,...a,shape),more:[{county:1,least:b[0],most:b[1]}]});
describe('what it costs, and the storm of a hundred years (D1, A4)',()=>{
 it('adds up two counties struck at once, by slices of the tail',()=>{
  // The same sum by two hundred thousand slices of the draw, each county's loss capped at all it has.
  const x=both(2,[100,1000],[40,4000]),loss=(v:number)=>{const t=Math.pow(1-v,-1/1.5);return Math.min(1000,100*t)+Math.min(4000,40*t);},slices=200000;
  for(const [from,to] of [[0,1e9],[0,100],[120,900],[1500,4000],[4900,6000]] as const){
   let sum=0;for(let i=0;i<slices;i++)sum+=Math.max(0,Math.min(loss((i+.5)/slices),to)-from);
   expect(Math.abs(layerOf([x],from,to)-2*sum/slices)).toBeLessThan(2e-3*Math.max(1,2*sum/slices)+.02);
  }
  for(const at of [0,140,141,800,2000,4999,5000]){let n=0;for(let i=0;i<slices;i++)n+=Number(loss((i+.5)/slices)>at);expect(oftenOver([x],at)).toBeCloseTo(2*n/slices,3);}
  // Alone it is the sum of the two whichever way they come; a layer of each is not.
  expect(layerOf([x],0,Infinity)).toBeCloseTo(layerOf([one(2,100,1000),one(2,40,4000)],0,Infinity),9);
  expect(layerOf([x],500,Infinity)).toBeGreaterThan(layerOf([one(2,100,1000),one(2,40,4000)],500,Infinity));
 });
 it('finds the storm of a hundred years, and one that strikes two counties makes it worse than two that strike one each',()=>{
  // Over 100 half the time a year at a tail of 1.5: once in a hundred years it is 100 × (.5 ÷ .0100503) to the power of two thirds.
  const often=-Math.log(.99);
  expect(worstOf([one(.5,100,1e6)],.01)).toBeCloseTo(100*Math.pow(.5/often,1/1.5),4);
  expect(worstOf([one(.5,100,1000)],.01)).toBeCloseTo(1000,5);
  expect(worstOf([one(.01,100,1e6)],.01)).toBe(0);expect(worstOf([],.01)).toBe(0);
  const apart=worstOf([one(.5,100,1e6),one(.5,100,1e6)],.01),together=worstOf([both(.5,[100,1e6],[100,1e6])],.01);
  expect(apart).toBeCloseTo(100*Math.pow(1/often,1/1.5),4);expect(together).toBeCloseTo(200*Math.pow(.5/often,1/1.5),4);
  expect(together/apart).toBeCloseTo(Math.pow(2,1/3),6);
 });
 it('draws events that cost what the law says on average, with fewer and worse years than the same storms one county at a time',()=>{
  // Two counties with the same premium: forty thousand years of each kind.
  const property=[1e6,1e6,0],years=(near:Near)=>{const xs=year(near),rng=derivedRng(7n,'disasters',near===row?1:2,0),out:number[]=[];
   for(let y=0;y<40000;y++)out.push(eventsOf(xs,rng).reduce((n,e)=>n+lossOf(bankConfig,e,k=>property[k] as number),0));return out.sort((a,b)=>a-b);};
  // What the same two counties lose in a year, worked out elsewhere on a grid of half a tenth of a percent by the recursion for a sum of a Poisson number of losses:
  // the average, the share of years without a storm, and the years that come once in twenty and once in a hundred.
  for(const [near,mean,calm,twenty,hundred] of [[row,.01461,.5712,.0545,.1725],[alone,.01461,.4493,.051,.158]] as const){
   const out=years(near),all=84e6,at=(q:number)=>Number(out[Math.floor(q*out.length)])/all;
   expect(Math.abs(out.reduce((n,x)=>n+x,0)/out.length/all/mean-1)).toBeLessThan(.05);
   expect(Math.abs(out.filter(x=>!x).length/out.length-calm)).toBeLessThan(.01);
   expect(Math.abs(at(.95)/twenty-1)).toBeLessThan(.05);expect(Math.abs(at(.99)/hundred-1)).toBeLessThan(.08);
  }
 });
 it('costs the share destroyed of the buildings behind each premium, as far as they are insured, and nothing where nobody is covered',()=>{
  const event:Event={hazard:'hurricane',damage:[[0,.02],[1,.1],[2,1]]};
  // $10,000 of property premium stands for $1,400,000 of buildings: 2% of it at 60% is $16,800. $5,000 at 10%: $42,000.
  expect(lossOf(bankConfig,event,k=>[1000000,500000][k]??0)).toBe(1680000+4200000);
  expect(lossOf(bankConfig,event,()=>0)).toBe(0);
  // The first estimate misses by a quarter either way, and is right on average: e to the power of a quarter less a thirty-second.
  expect(missOf(bankConfig,1)).toBeCloseTo(1.2445201,6);expect(missOf(bankConfig,-1)).toBeCloseTo(.7548396,6);
 });
 it('draws the same storms again from the same seed, and none beyond the share there is',()=>{
  const xs=year(row),draw=()=>eventsOf(xs,derivedRng(3n,'disasters',0,7)),all=Array.from({length:3000},(_,m)=>eventsOf(xs,derivedRng(3n,'disasters',0,m)));
  expect(draw()).toEqual(draw());
  expect(all.flat().every(e=>e.damage.every(([,x])=>x>=.005&&x<=1))).toBe(true);
  // Every event reaches a county, and where it strikes two alike it destroys as much of both.
  expect(all.flat().filter(e=>e.damage.length>1).every(e=>e.damage.every(d=>d[1]===e.damage[0]?.[1]))).toBe(true);
  expect(eventsOf([],derivedRng(3n,'disasters',0,1))).toEqual([]);
 });
});
