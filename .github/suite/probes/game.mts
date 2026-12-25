/** game.mts DENOVO COMMIT NAME COMMAND... : one of the chain's own commands on another commit of this repository, in a copy of its own. Prints its telling lines. */
import {spawnSync} from 'node:child_process';import {existsSync} from 'node:fs';import {resolve} from 'node:path';
const [root,sha,name,...cmd]=process.argv.slice(2) as [string,string,string,...string[]],top=resolve(root,'..'),at=resolve(top,'..','tree-'+sha.slice(0,8));
const run=(c:string,a:string[],cwd:string)=>{const x=spawnSync(c,a,{cwd,encoding:'utf8',maxBuffer:1<<29});if(x.status)throw Error(c+' '+a.join(' ')+': '+x.stderr);return x;};
if(!existsSync(at)){run('git',['fetch','--depth=1','origin',sha],top);run('git',['worktree','add','--detach',at,sha],top);run('pnpm',['install','--frozen-lockfile'],resolve(at,'denovo'));}
const t0=Date.now(),args=cmd.map(a=>a.replace('@HERE',import.meta.dirname).replace('@TREE',resolve(at,'denovo'))),x=spawnSync('pnpm',args,{cwd:resolve(at,'denovo'),encoding:'utf8',maxBuffer:1<<29}),out=(x.stdout??'')+(x.stderr??'');
const tell=/^(Replay|State hash|Default replay checkpoints|Net income in the quarter|PASS|FAIL|sim:run:|\s*miss|\s*MISS|.*ms a month|.*no profit|.*The bank failed|.*averaging|Alerts|.*construction|.*BAD)/i;
for(const l of out.split(/\r?\n/))if(tell.test(l))for(let i=0;i<l.length;i+=380)console.log('PLAY '+name+' '+cmd.slice(0,3).join(' ')+(i?' ...':' | ')+l.slice(i,i+380));
console.log('PLAY '+name+' '+cmd.join(' ')+' | exit '+x.status+' in '+Math.round((Date.now()-t0)/1000)+' s');
if(x.status)console.log('PLAY '+name+' tail | '+out.slice(-1200).replace(/\n/g,' // '));
process.exit(0);
