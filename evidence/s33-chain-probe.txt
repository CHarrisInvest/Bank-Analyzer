/** chain.mts DENOVO on|off COMMAND... : one of the chain's own commands on the shipped data, with storms as they ship or switched off by config. Prints its telling lines. */
import {spawnSync} from 'node:child_process';import {readFileSync,writeFileSync} from 'node:fs';import {resolve} from 'node:path';
const [root,mode,...cmd]=process.argv.slice(2) as [string,string,...string[]],file=resolve(root,'packages/config/data/macro/shocks.json');
if(mode==='off'){const t=readFileSync(file,'utf8'),n=t.replace(/"drawn":\s*true/,'"drawn": false');if(n===t)throw Error('no switch found');writeFileSync(file,n);}
const t0=Date.now(),x=spawnSync('pnpm',cmd,{cwd:root,encoding:'utf8',maxBuffer:1<<28}),out=(x.stdout??'')+(x.stderr??'');
const tell=/^(Replay|State hash|Default replay checkpoints|Net income in the quarter|PASS|FAIL|sim:run:|\s*miss|\s*MISS|.*ms a month|.*OVER|.*budget|.*Storm|.*storm|.*struck|.*no profit|.*The bank failed|.*averaging|.*quartiles)/i;
for(const l of out.split(/\r?\n/))if(tell.test(l)||/\d%?\*/.test(l))console.log('PLAY '+mode+' '+cmd.slice(0,4).join(' ').slice(0,60)+' | '+l.slice(0,300));
console.log('PLAY '+mode+' '+cmd.join(' ')+' | exit '+x.status+' in '+Math.round((Date.now()-t0)/1000)+' s');
if(x.status)console.log('PLAY tail | '+out.slice(-1500).replace(/\n/g,' // '));
process.exit(0);
