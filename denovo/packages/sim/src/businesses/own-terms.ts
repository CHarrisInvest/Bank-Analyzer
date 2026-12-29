/**
 * Terms of a business set beside one another, term by term (`who-decides.ts`): which of them an order names, and what the player's
 * own were. A term within a part of the whole (an insurer's `writing` and `invest`) is named with it: `writing.price`.
 */
export type Own=Readonly<Record<string,unknown>>;
type Whole=Record<string,unknown>;
const PARTS=['writing','invest'];
const at=(key:string)=>key.split('.') as [string,string?];
/** Every term by its name, but who decides. */
function flat(terms:object):Whole{
 const out:Whole={};
 for(const [key,value] of Object.entries(terms)){
  if(PARTS.includes(key)&&value)for(const [k,x] of Object.entries(value as object))out[key+'.'+k]=x;
  else if(key!=='mode'&&value!==undefined)out[key]=value;
 }
 return out;
}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
/** The names of the terms two wholes differ in. */
export function differ(a:object,b:object):string[]{
 const x=flat(a),y=flat(b);
 return [...new Set([...Object.keys(x),...Object.keys(y)])].filter(k=>!same(x[k],y[k]));
}
/** These terms of a whole, by name. */
export const pick=(terms:object,keys:readonly string[]):Own=>{const x=flat(terms);return Object.fromEntries(keys.filter(k=>x[k]!==undefined).map(k=>[k,x[k]]));};
/** A company's terms once `mode` decides: `stands` gives those no order names, and what an order names of its own stands as signed. */
export function decided<T extends {mode:string}>(mode:T['mode'],stands:(mode:T['mode'])=>T,terms?:T):T{
 return !terms?stands(mode):terms.mode===mode?{...terms}:{...carry(stands(mode),terms,differ(stands(terms.mode),terms)),mode};
}
/** Whether a close keeps other terms of the player's beside its own (`now`) than the close before it left there. An order of the month may have taken any of them. */
export function wrongOwn(own:Own|undefined,prior:{policy:{mode:string};own?:Own}|undefined,now:{mode:string},ordered:boolean):boolean{
 const left=now.mode!=='manual'||!prior?{}:prior.policy.mode==='manual'?prior.own??{}:pick(prior.policy,differ(prior.policy,now));
 return !!own&&!Object.keys(own).length||(ordered?Object.entries(own??{}).some(([k,x])=>!same(left[k],x)):!same(own??{},left));
}
/** The rest of some terms once those named are left out. */
export const rest=(own:Own|undefined,named:readonly string[]):Own=>Object.fromEntries(Object.entries(own??{}).filter(([k])=>!named.includes(k)));
/** A whole with these terms put in; one of a part it does not have is left out. */
export function laid<T extends object>(terms:T,own:Own|undefined):T{
 const out={...terms} as Whole;
 for(const [key,value] of Object.entries(own??{})){
  const [part,inner]=at(key);
  if(inner===undefined)out[part]=value;
  else if(out[part])out[part]={...(out[part] as object),[inner]:value};
 }
 return out as T;
}
const without=(x:Whole,key:string):Whole=>Object.fromEntries(Object.entries(x).filter(([k])=>k!==key));
/** A whole with the terms of these names as another has them, a part of its own with them, or gone where the other has none. */
export function carry<T extends object>(terms:T,from:T,keys:readonly string[]):T{
 const x=from as Whole;let out={...terms} as Whole;
 for(const key of keys){
  const [part,inner]=at(key),value=x[part];
  if(value===undefined)out=without(out,part);
  else if(inner===undefined||!out[part])out[part]=value;
  else{
   const own=out[part] as Whole,to=(value as Whole)[inner];
   out[part]=to===undefined?without(own,inner):{...own,[inner]:to};
  }
 }
 return out as T;
}
