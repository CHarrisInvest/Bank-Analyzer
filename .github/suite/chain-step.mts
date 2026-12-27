/** chain-step.mts ID, from denovo/: one step of `pnpm verify`, by the command and the judgment of tools/verify.ts itself. The timed budgets are left out here: they are measured on the coordinator's own machine. */
import {spawnSync} from 'node:child_process';import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';
const root=process.cwd(),id=process.argv[2] as string,src=readFileSync(resolve(root,'tools/verify.ts'),'utf8');
const {inspectRun,outcome}=await import(pathToFileURL(resolve(root,'tools/verification/pins.ts')).href);
const months=/months:\s*(\d+)/.exec(readFileSync(resolve(root,'tools/verification/pins.ts'),'utf8'))?.[1],seed=/seed:\s*'([^']+)'/.exec(readFileSync(resolve(root,'tools/verification/pins.ts'),'utf8'))?.[1];
const listed=new Map([...src.matchAll(/step\('([\w-]+)',\s*(?:'(?:[^'\\]|\\.)*'),\s*'(pnpm [^']+)'/g)].map(m=>[m[1],m[2]]));
const e2e=/^e2e([1-4])(?:of(4))?$/.exec(id),command=id==='repeat'?readFileSync(resolve(root,'../.github/suite/repeat.txt'),'utf8').trim():id==='run'?`pnpm sim:run --seed ${seed} --months ${months} --industry --checkpoints --profit`:e2e?`pnpm e2e --shard=${e2e[1]}/${e2e[2]??2} --reporter=list,json`:id==='browser-list'?'pnpm --filter @denovo/web exec playwright test --list --reporter=json':listed.get(id);
if(!command)throw Error('no such step in tools/verify.ts: '+id+' of '+[...listed.keys()].join(' '));
mkdirSync('.verify',{recursive:true});
const file=resolve(root,'.verify',id==='browser-list'?'browser-list.json':'browser-'+(e2e?.[1]??'x')+'.json'),t=Date.now();
const x=spawnSync(command,{cwd:root,shell:true,encoding:'utf8',maxBuffer:1<<29,env:e2e||id==='browser-list'?{...process.env,PLAYWRIGHT_JSON_OUTPUT_FILE:file}:process.env}),out=((x.stdout??'')+(x.stderr??'')).replace(/\u001b\[[0-9;]*m/g,'');
writeFileSync(resolve(root,'.verify','chain-'+id+'.log'),out);
const judged=outcome(x.status,out,command.startsWith('pnpm sim:calibrate ')),replay=id==='run'?inspectRun(out):undefined,ok=judged.ok&&(!replay||replay.ok);
for(const l of out.split(/\r?\n/))if(/^(PASS|FAIL):|^(State hash|Replay|Default replay|Net income in the quarter)| passed \(| failed$|^sim:run:/.test(l))console.log('CHAINLINE '+id+' '+l.trim().slice(0,400));
for(const d of judged.diagnostics)console.log('CHAINMARK '+id+' '+String(d).trim().slice(0,200));
if(replay)console.log('CHAINPINS '+JSON.stringify(replay.checks));
console.log(`CHAIN ${id} ${ok?'ok':'FAIL'} exit ${x.status} ${Math.round((Date.now()-t)/1000)} s, ${judged.diagnostics.length} marked: ${command}`);
if(!ok)console.log(out.slice(-14000));
process.exit(ok?0:1);
