/** Storms written by hand, for a script that plays with none of its own: a month's storms are what `globalThis.STORMS[month]` says, and none otherwise. Nothing in the tree is changed. */
import {registerHooks} from 'node:module';
const stub='data:text/javascript,'+encodeURIComponent('export const stormsOf=(p,s,d,month,draws)=>draws?globalThis.STORMS?.[month]??[]:[];');
registerHooks({resolve:(name,context,next)=>/insurer-catastrophe(\.[jt]s)?$/.test(name)?{url:stub,shortCircuit:true,format:'module'}:next(name,context)});
