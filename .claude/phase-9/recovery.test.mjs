// Use a bare file-only origin for every test. No live repository writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const script = fileURLToPath(new URL('recovery.mjs',import.meta.url));
const cp = 'phase-9-checkpoints';
const source = 'denovo/packages/sim/src/test.ts';
const extra = 'denovo/packages/config/data/example.json';
const status = 'docs/spec/STATUS.md';
const notes = 'denovo/README.md';
const manifest = '.claude/phase-runs/phase-9/progress.json';
function put(file,data,mode) {
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,data,{mode});
}
const read = file => readFileSync(file,'utf8');
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'p9-test-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const origin = join(dir,'CHarrisInvest','Bank-Analyzer.git');
  const first = join(dir,'first');
  const env = { PATH:process.env.PATH, HOME:dir, TMPDIR:dir, GIT_CONFIG_NOSYSTEM:'1',
    GIT_CONFIG_GLOBAL:'/dev/null', GIT_ALLOW_PROTOCOL:'file',
    GIT_AUTHOR_NAME:'Test', GIT_AUTHOR_EMAIL:'test@example.org',
    GIT_COMMITTER_NAME:'Test', GIT_COMMITTER_EMAIL:'test@example.org' };
  const exec = (cwd,bin,args,err,input) => {
    const r = spawnSync(bin,args,{cwd,env,encoding:'utf8',input,timeout:30000});
    assert.ifError(r.error);
    if (err) {
      assert.notEqual(r.status,0,'Unexpected success ' + r.stdout);
      assert.match(r.stderr,err);
    } else assert.equal(r.status,0,bin + ' ' + args.join(' ') + '\n' + r.stderr);
    return r.stdout.trim();
  };
  const git = (cwd,...args) => exec(cwd,'git',args);
  const g = (...args) => git(first,...args);
  const args = (a,late) => [...(late ? ['--import','data:text/javascript,' +
    encodeURIComponent('Date.now = () => new Date().getTime()+3700000')] : []),script,...a];
  const cmd = (cwd,a,err,late) => {
    const out = exec(cwd,process.execPath,args(a,late),err);
    if (!err) return JSON.parse(out);
  };
  const run = (...args) => cmd(first,args);
  const reject = (err,...args) => cmd(first,args,err);
  const clone = name => {
    const d = join(dir,name);
    git(dir,'clone','--single-branch','--branch','phase-9',origin,d);
    return d;
  };
  const edit = (s,fields) => {
    const path = join(s,'record.json');
    put(path,JSON.stringify({...JSON.parse(read(path)),...fields}));
  };
  const file = path => join(first,path);
  git(dir,'init','--bare',origin);
  git(dir,'init','-b','phase-9',first);
  put(file(source),'original\n');
  put(file(notes),'notes\n');
  put(file(status),'start\n');
  put(file('.gitignore'),'.env\n*.log\n');
  g('add','.');
  g('commit','-m','baseline');
  g('remote','add','origin',origin);
  g('push','origin','HEAD:phase-9');
  const base = g('rev-parse','HEAD');
  const root = run('init').tip;
  const begin = () => {
    const a = run('acquire',root);
    const s = a.sessionDir;
    run('restore',s,a.tip);
    edit(s,{stage:26,stageBase:base,status:'PLANNED',unit:'fake',role:'coordinator',nextAction:'build fixture'});
    const plan = run('save',s,a.tip);
    edit(s,{status:'BUILDING',role:'builder'});
    const {tip} = run('save',s,plan.tip);
    return {s,tip};
  };
  return {origin,first,base,root,env,g,git,run,reject,cmd,edit,file,clone,begin};
}

test('unlocked empty root, branch guards, no competing acquisition or stale writer', t => {
  const {run,reject,g,root,base,origin} = fixture(t);
  assert.equal(run('verify',root).progress.status,'NOT_STARTED');
  assert.equal(run('status').lock,null);
  assert.equal(g('rev-list','--count',root),'1');
  assert.equal(g('ls-tree','-r','--name-only',root),manifest);
  reject(/absent checkpoint/,'init');
  const a = run('acquire',root);
  reject(/Stale tip/,'acquire',root);
  reject(/Lease held/,'acquire',a.tip,'--takeover',a.lock.id);
  reject(/ready|Restore/,'save',a.sessionDir,a.tip);
  run('restore',a.sessionDir,a.tip);
  const b = run('heartbeat',a.sessionDir,a.tip);
  reject(/Stale tip/,'release',a.sessionDir,a.tip);
  run('release',a.sessionDir,b.tip);
  assert.equal(run('status').base,base);
  g('switch','-c','other');
  reject(/phase-9 first/,'status');
  g('switch','phase-9');
  g('remote','set-url','--push','origin',origin + '-unexpected');
  reject(/one matching/,'status');
});

test('remote autosave restores edits, deletes, new files and evidence in a single-branch clone', t => {
  const {run,reject,g,cmd,edit,file,clone,begin,git,base} = fixture(t);
  const {s,tip} = begin();
  put(file('.env'),'excluded');
  put(file(source),'new text\n');
  rmSync(file(notes));
  put(file(extra),'{"a":1}\n');
  g('add','--',source);
  const index = g('write-tree');
  const auto = run('pulse',s,tip);
  assert.equal(g('write-tree'),index);
  assert.equal(run('pulse',s,auto.tip).event,'unchanged');
  assert.equal(run('status').files.length,3);
  assert.equal(run('status').base,base);
  const note = join(s,'evidence','proof.txt');
  put(note,'independent proof\n');
  const checks = [{id:'1',command:'test',result:'passed',exit:0,evidence:'proof.txt'}];
  edit(s,{status:'BUILD_CHECKPOINT',checks,nextAction:'review unit'});
  const saved = run('save',s,auto.tip);
  put(note,'changed');
  reject(/append-only/,'save',s,saved.tip);
  put(note,'independent proof\n');
  const free = run('release',s,saved.tip);
  const d = clone('clean');
  const a = cmd(d,['acquire',free.tip]);
  assert.equal(read(join(a.sessionDir,'evidence','proof.txt')),'independent proof\n');
  assert.deepEqual(JSON.parse(read(join(a.sessionDir,'record.json'))).checks,checks);
  const restore = ['restore',a.sessionDir,a.tip];
  put(join(d,source),'unrelated');
  cmd(d,restore,/Local changes differ/);
  assert.equal(read(join(d,source)),'unrelated');
  put(join(d,source),'original\n');
  put(join(d,'.git','info','exclude'),extra + '\n');
  put(join(d,extra),'ignored');
  cmd(d,restore,/ignored collision/);
  assert.equal(read(join(d,extra)),'ignored');
  rmSync(join(d,extra));
  put(join(d,'.git','info','exclude'),'');
  assert.equal(cmd(d,restore).candidate,saved.candidate);
  assert.equal(cmd(d,restore).candidate,saved.candidate);
  assert.equal(read(join(d,source)),'new text\n');
  assert.equal(read(join(d,extra)),'{"a":1}\n');
  assert.equal(existsSync(join(d,notes)),false);
  assert.equal(git(d,'diff','--cached'),'');
  assert.equal(cmd(d,['verify',auto.tip]).progress.status,'BUILDING');
  assert.equal(cmd(d,['status']).progress.nextAction,'review unit');
});

test('rejects unsafe paths, links, binary content, secrets, partial staging and unsaved release', t => {
  const {run,reject,file,begin,g} = fixture(t);
  const {s,tip} = begin();
  const save = (...a) => reject(...a,'pulse',s,tip);
  const blocked = file('other.txt');
  put(blocked,'unexpected');
  save(/Out-of-scope/);
  rmSync(blocked);
  symlinkSync(file(source),file('denovo/packages/sim/src/link.ts'));
  save(/Unsafe link/);
  rmSync(file('denovo/packages/sim/src/link.ts'));
  put(file(source),'abc\0def');
  save(/Binary/);
  put(file(source),'password = "very-secret-value"');
  save(/secret detected/);
  put(file(source),'valid change');
  reject(/Unsaved work/,'release',s,tip);
  g('add',source);
  put(file(source),'more work');
  save(/Partially staged/);
  assert.equal(run('status').tip,tip);
});


test('expired lease needs positive takeover, prior writer fenced, explicit local recovery', t => {
  const {run,cmd,reject,first,begin,file} = fixture(t);
  const {s,tip} = begin();
  put(file(source),'checkpoint\n');
  const saved = run('pulse',s,tip);
  put(file(source),'uncheckpointed work\n');
  cmd(first,['acquire',saved.tip],/Require expiry/,true);
  cmd(first,['pulse',s,saved.tip],/Expired/,true);
  const a = cmd(first,['acquire',saved.tip,'--takeover',saved.lock.id],null,true);
  reject(/does not hold/,'pulse',s,a.tip);
  reject(/Local changes/,'restore',a.sessionDir,a.tip);
  const local = run('inspect');
  reject(/Cannot adopt/,'adopt',a.sessionDir,a.tip,saved.candidate);
  run('adopt',a.sessionDir,a.tip,local.candidate);
  const r = run('save',a.sessionDir,a.tip);
  assert.equal(r.candidate,local.candidate);
  assert.equal(run('verify',saved.tip).candidate,saved.candidate);
  assert.equal(read(file(source)),'uncheckpointed work\n');
});

test('watch checkpoints partial work and stops without another save', async t => {
  const {run,first,env,begin,file} = fixture(t);
  const {s,tip} = begin();
  put(file(source),'partway');
  const watcher = spawn(process.execPath,[script,'watch',s,tip],{cwd:first,env,stdio:['ignore','pipe','inherit'],timeout:15000});
  const exited = once(watcher,'exit');
  const data = await Promise.race([once(watcher.stdout,'data'),exited]);
  put(join(s,'stop'),'');
  assert.equal((await exited)[0],0);
  const pulse = JSON.parse(data[0].toString());
  assert.equal(pulse.event,'autosave');
  const m = run('status');
  assert.equal(m.tip,pulse.tip);
  assert.equal(m.progress.status,'BUILDING');
  assert.equal(m.files[0].path,source);
});

test('stage order, correction budget, incomplete checks and unreviewed publication fail closed', t => {
  const {run,reject,begin,edit} = fixture(t);
  const {s,tip} = begin();
  edit(s,{stage:27,lastApprovedStage:26,status:'PLANNED'});
  reject(/only the next stage/,'save',s,tip);
  edit(s,{stage:26,lastApprovedStage:25,status:'FIXING',fixAttemptsUsed:1});
  const fix = run('save',s,tip);
  edit(s,{status:'BUILDING',fixAttemptsUsed:0});
  reject(/cannot reset/,'save',s,fix.tip);
  edit(s,{fixAttemptsUsed:2,status:'FIXING'});
  const last = run('save',s,fix.tip);
  edit(s,{fixAttemptsUsed:3});
  reject(/Invalid correction/,'save',s,last.tip);
  edit(s,{fixAttemptsUsed:2,status:'READY_TO_PUSH'});
  reject(/Missing review/,'save',s,last.tip);
  edit(s,{status:'VERIFYING',checks:[{id:'1',command:'sample',result:'passed',exit:0,evidence:'absent.md'}]});
  reject(/Missing check evidence/,'save',s,last.tip);
  edit(s,{checks:[{id:'1',command:'sample',result:'running',pid:123}]});
  const running = run('save',s,last.tip);
  edit(s,{checks:[]});
  reject(/Preserve prior/,'save',s,running.tip);
  assert.equal(run('status').progress.checks[0].pid,123);
});

test('atomic publication survives rejected push, pending CI survives clone, DONE receipt is recoverable', t => {
  const {run,reject,begin,edit,file,origin,git,g,base,clone,cmd} = fixture(t);
  const {s,tip} = begin();
  const proof = join(s,'evidence','result.md');
  put(proof,'sample result\n');
  put(file(source),'tested\n');
  edit(s,{status:'VERIFYING',completedUnits:['fake'],role:'coordinator',wholeStagePass:true,
    reviewFindings:['PASS fixture'],checks:[{id:'1',command:'sample',result:'passed',exit:0,evidence:'result.md'}]});
  const verified = run('save',s,tip);
  edit(s,{status:'READY_TO_PUSH',localGatesPass:true});
  put(file(source),'unchecked\n');
  reject(/identical final/,'save',s,verified.tip);
  put(file(source),'tested\n');
  const ready = run('save',s,verified.tip);
  reject(/one verified/,'publish',s,ready.tip);
  g('add',source);
  g('commit','-m','Phase 9, Stage 26: isolated fixture');
  const commit = g('rev-parse','HEAD');
  put(file(source),'unreviewed change\n');
  reject(/dirty commit/,'publish',s,ready.tip);
  put(file(source),'tested\n');
  const hook = join(origin,'hooks','update');
  put(hook,'#!/bin/sh\n[ "$1" != "refs/heads/phase-9-checkpoints" ]\n',0o755);
  reject(/push failed/,'publish',s,ready.tip);
  assert.equal(git(origin,'rev-parse','phase-9'),base);
  assert.equal(git(origin,'rev-parse',cp),ready.tip);
  rmSync(hook);
  assert.equal(run('restore',s,ready.tip).committed,true);
  const pushed = run('publish',s,ready.tip);
  assert.equal(pushed.status,'PENDING_CI');
  assert.equal(git(origin,'rev-parse','phase-9'),commit);
  reject(/Stale tip/,'publish',s,ready.tip);
  const free = run('release',s,pushed.tip);
  const d = clone('newsession');
  const a = cmd(d,['acquire',free.tip]);
  const dir = a.sessionDir;
  cmd(d,['restore',dir,a.tip]);
  assert.equal(cmd(d,['status']).progress.status,'PENDING_CI');
  edit(dir,{status:'DONE',lastApprovedStage:26});
  cmd(d,['save',dir,a.tip],/Missing CI receipt/);
  edit(dir,{ciRun:'123',ciCheck:'456'});
  cmd(d,['save',dir,a.tip],/Missing STATUS/);
  put(join(d,status),'start\nreceipt\n');
  const done = cmd(d,['save',dir,a.tip]);
  assert.equal(done.status,'DONE');
  const release = cmd(d,['release',dir,done.tip]);
  const next = clone('next');
  const n = cmd(next,['acquire',release.tip]);
  cmd(next,['restore',n.sessionDir,n.tip]);
  assert.equal(read(join(next,status)),'start\nreceipt\n');
  assert.equal(git(next,'rev-parse','HEAD'),commit);
  edit(n.sessionDir,{...run('verify',tip).progress,stageBase:commit,stage:27,lastApprovedStage:26,status:'PLANNED'});
  const plan = cmd(next,['save',n.sessionDir,n.tip]);
  assert.equal(plan.status,'PLANNED');
  assert.equal(cmd(next,['verify',done.tip]).progress.ciRun,'123');
  assert.equal(git(origin,'rev-list','--count','phase-9'),'2');
});

test('corrupt remote payload refused before restore', t => {
  const {run,first,begin,file,clone,git,cmd,origin} = fixture(t);
  const {s,tip} = begin();
  put(file(source),'authentic\n');
  const saved = run('pulse',s,tip);
  const d = clone('tamper');
  git(d,'fetch','origin',cp);
  git(d,'switch','--detach','FETCH_HEAD');
  const path = join(d,manifest);
  const m = JSON.parse(read(path));
  m.parent = saved.tip;
  m.sequence++;
  m.files[0].sha256 = '0'.repeat(64);
  put(path,JSON.stringify(m,null,2) + '\n');
  git(d,'add',manifest);
  git(d,'commit','-m','simulate corruption');
  git(d,'push',origin,'HEAD:refs/heads/' + cp);
  cmd(first,['status'],/checksum mismatch/);
  assert.equal(read(file(source)),'authentic\n');
});


test('captures both streams, exact exit and digest locally, rejects duplicate or different command', t => {
  const {run,reject,edit,first,begin} = fixture(t);
  const {s,tip} = begin();
  const commands = [
    [process.execPath, '-e','console.log("ok")'],
    [process.execPath, '-e','console.error("error"); process.exitCode=7'],
  ];
  const checks = commands.map((a,i) => ({id:'job-' + i,command:a.join(' '),result:'running'}));
  edit(s,{status:'VERIFYING',checks});
  const saved = run('save',s,tip);
  const args = ['capture',s,saved.tip,'job-0',first,'--'];
  reject(/matching running check/,...args,...commands[1]);
  const ok = run(...args,...commands[0]);
  assert.equal(ok.exit,0);
  assert.equal(ok.candidate,saved.candidate);
  assert.equal(read(join(s,'checks','job-0','raw.log')),'ok\n');
  reject(/EEXIST/,...args,...commands[0]);
  args[3] = 'job-1';
  reject(/^$/,...args,...commands[1]);
  const result = JSON.parse(read(join(s,'checks','job-1','end.json')));
  assert.equal(result.exit,7);
  assert.match(result.logSha256,/^[a-f0-9]{64}$/);
  assert.equal(read(join(s,'checks','job-1','raw.log')),'error\n');
  assert.equal(run('status').progress.checks[1].result,'running');
});

test('official branch drift halts a live writer', t => {
  const {reject,begin,git,clone} = fixture(t);
  const {s,tip} = begin();
  const other = clone('drift');
  put(join(other,source),'unexpected');
  git(other,'add',source);
  git(other,'commit','-m','external update');
  git(other,'push','origin','HEAD:phase-9');
  reject(/branches disagree/,'pulse',s,tip);
  reject(/branches disagree/,'status');
});


test('concurrent writers racing at push cannot both claim the same parent', async t => {
  const {run,first,clone,env,root} = fixture(t);
  const second = clone('second');
  // Both have already checked the remote before either pushes its new tip.
  const attempt = (cwd,other) => {
    put(join(cwd,'.git','hooks','pre-push'),
      '#!/bin/sh\ntouch "$HOME/ready-$ME"\n' +
      'for i in $(seq 1 200); do test -e "$HOME/ready-$OTHER" && exit 0; sleep 0.05; done\nexit 1\n',0o755);
    const p = spawn(process.execPath,[script,'acquire',root],{
      cwd,env:{...env,ME:cwd === first ? 'one' : 'two',OTHER:other},timeout:20000,
    });
    p.stdout.resume();
    p.stderr.resume();
    return once(p,'close');
  };
  const results = await Promise.all([attempt(first,'two'),attempt(second,'one')]);
  assert.deepEqual(results.map(r => r[0]).sort(),[0,1]);
  const state = run('status');
  assert.equal(state.sequence,1);
  assert.equal(state.parent,root);
  assert.equal(state.event,'acquire');
});

test('fresh checkout restores the approved tree after loss of an unpublished local commit', t => {
  const {run,begin,edit,file,clone,cmd,git,g,base,reject} = fixture(t);
  const {s,tip} = begin();
  put(file(extra),'{"tested":true}\n');
  put(join(s,'evidence','proof.json'),'{}\n');
  edit(s,{status:'VERIFYING',completedUnits:['fake'],wholeStagePass:true,
    reviewFindings:['PASS fixture'],checks:[{id:'1',command:'sample',result:'passed',exit:0,evidence:'proof.json'}]});
  const v = run('save',s,tip);
  edit(s,{status:'READY_TO_PUSH',localGatesPass:true});
  const ready = run('save',s,v.tip);
  g('add',extra);
  g('commit','-m','Phase 9, Stage 26: isolated fixture');
  const d = clone('lost-session');
  assert.equal(git(d,'rev-parse','HEAD'),base);
  const a = cmd(d,['acquire',ready.tip,'--takeover',ready.lock.id],null,true);
  cmd(d,['restore',a.sessionDir,a.tip]);
  assert.equal(cmd(d,['inspect']).candidate,ready.candidate);
  git(d,'add',extra);
  assert.equal(git(d,'write-tree'),ready.candidate);
  git(d,'commit','-m','Phase 9, Stage 26: isolated fixture');
  const result = cmd(d,['publish',a.sessionDir,a.tip]);
  assert.equal(result.status,'PENDING_CI');
  assert.equal(result.candidate,g('rev-parse','HEAD^{tree}'));
  reject(/Stale tip/,'publish',s,ready.tip);
});

test('reconciles an owner-approved stage published outside the utility, and nothing less', t => {
  const {run,reject,begin,edit,file,origin,git,g,base,clone,cmd,root} = fixture(t);
  const {s,tip} = begin();
  put(join(s,'evidence','before.md'),'kept\n');
  edit(s,{reviewFindings:['first finding'],checks:[{id:'1',command:'sample',result:'running'}]});
  const {tip:open,lock} = run('save',s,tip);
  const d = clone('outside');
  const commit = (title,path,text) => {
    put(join(d,path),text);
    git(d,'add',path);
    git(d,'commit','-m',title);
    git(d,'push','origin','HEAD:phase-9');
    return git(d,'rev-parse','HEAD');
  };
  const dir = join(origin,'..','record');
  put(join(dir,'evidence','after.md'),'receipt\n');
  const done = {...run('verify',open).progress,status:'DONE',lastApprovedStage:26,completedUnits:['fake'],
    wholeStagePass:true,localGatesPass:true,ciRun:'123',ciCheck:'456',reviewFindings:['first finding','PASS'],
    checks:[{id:'1',command:'sample',result:'interrupted'},{id:'2',command:'sample',result:'passed',exit:0,evidence:'after.md'}]};
  const attempt = (err,fields = {},late = true) => {
    put(join(dir,'record.json'),JSON.stringify({...done,...fields}));
    return cmd(d,['reconcile',dir,open,'--takeover',lock.id],err,late);
  };
  attempt(/Branches agree/);
  commit('Phase 9, Stage 26: outside',source,'outside\n');
  attempt(/Missing STATUS receipt/);
  commit('Phase 9, Stage 26 correction: no receipt',source,'corrected\n');
  attempt(/Missing committed STATUS receipt/);
  commit('Phase 9, Stage 26 correction: pending',status,'| 26 Fixture | DONE | PENDING |\n');
  attempt(/Missing committed STATUS receipt/);
  const official = commit('Phase 9, Stage 26 correction: outside',status,'| 26 Fixture | DONE | 6/6 |\n');
  attempt(/Lease held/,{},false);
  reject(/disagree/,'status');
  cmd(d,['reconcile',dir,root,'--takeover',lock.id],/Stale tip/,true);
  attempt(/Invalid stage sequence/,{lastApprovedStage:25});
  attempt(/Missing CI receipt/,{ciRun:null});
  attempt(/Missing review or gate/,{localGatesPass:false});
  attempt(/Missing review or gate/,{checks:[done.checks[1],{id:'1',command:'sample',result:'running'}]});
  attempt(/Preserve prior commands/,{checks:[done.checks[1]]});
  attempt(/without erasing history/,{reviewFindings:['PASS']});
  attempt(/Invalid reconciliation/,{status:'PENDING_CI',lastApprovedStage:25});
  put(join(d,source),'unsaved\n');
  attempt(/clean matching/);
  put(join(d,source),'corrected\n');
  assert.equal(git(origin,'rev-parse',cp),open);
  const result = attempt();
  assert.equal(result.status,'DONE');
  assert.equal(result.lock,null);
  assert.equal(git(origin,'rev-parse','phase-9'),official);
  const state = cmd(d,['status']);
  assert.equal(state.parent,open);
  assert.deepEqual(state.evidence.map(f => f.path),['after.md','before.md']);
  // The next stage starts from the correction, with no pending receipt.
  const n = cmd(d,['acquire',result.tip]);
  cmd(d,['restore',n.sessionDir,n.tip]);
  edit(n.sessionDir,{...run2(open),stageBase:official,stage:27,lastApprovedStage:26,status:'PLANNED'});
  assert.equal(cmd(d,['save',n.sessionDir,n.tip]).status,'PLANNED');
  assert.equal(git(origin,'rev-list','--count',base + '..phase-9'),'4');
  function run2(id) { return {...cmd(d,['verify',id]).progress,checks:[],reviewFindings:[]}; }
});

test('reconciles later corrections of a stage whose first commit it published itself, and nothing less', t => {
  const {run,reject,begin,edit,file,origin,git,g,base,clone,cmd} = fixture(t);
  const {s,tip} = begin();
  put(file(source),'built\n');
  put(join(s,'evidence','proof.json'),'{}\n');
  edit(s,{status:'VERIFYING',completedUnits:['fake'],wholeStagePass:true,
    reviewFindings:['PASS fixture'],checks:[{id:'1',command:'sample',result:'passed',exit:0,evidence:'proof.json'}]});
  const v = run('save',s,tip);
  edit(s,{status:'READY_TO_PUSH',localGatesPass:true});
  const ready = run('save',s,v.tip);
  g('add',source);
  g('commit','-m','Phase 9, Stage 26: isolated fixture');
  const published = run('publish',s,ready.tip);
  const first = g('rev-parse','HEAD');
  edit(s,{status:'PENDING_CI',ciRun:'123',ciCheck:'456'});
  const {tip:open,lock} = run('save',s,published.tip);
  const d = clone('outside');
  const dir = join(origin,'..','record');
  put(join(dir,'evidence','after.md'),'receipt\n');
  const old = run('verify',open).progress;
  const done = {...old,status:'DONE',lastApprovedStage:26,reviewFindings:[...old.reviewFindings,'PASS correction'],
    checks:[...old.checks,{id:'2',command:'sample',result:'passed',exit:0,evidence:'after.md'}]};
  const attempt = (err,fields = {},late = true,at = open) => {
    put(join(dir,'record.json'),JSON.stringify({...done,...fields}));
    return cmd(d,['reconcile',dir,at,...(at === open ? ['--takeover',lock.id] : [])],err,late);
  };
  attempt(/Branches agree/);
  const commit = (title,text) => {
    put(join(d,status),text);
    git(d,'add',status);
    git(d,'commit','-m',title);
    git(d,'push','origin','HEAD:phase-9');
    return git(d,'rev-parse','HEAD');
  };
  commit('Phase 9, Stage 26 correction: pending','| 26 Fixture | DONE | PENDING |\n');
  attempt(/Missing committed STATUS receipt/);
  const official = commit('Phase 9, Stage 26 correction: more','| 26 Fixture | DONE | 6/6 |\n');
  attempt(/Lease held/,{},false);
  // What the published commit has already earned stays as it is.
  attempt(/Preserve CI identifiers/,{ciRun:'789'});
  attempt(/Preserve prior commands/,{checks:[done.checks[1]]});
  attempt(/without erasing history/,{reviewFindings:['PASS correction']});
  attempt(/Invalid reconciliation/,{stageBase:official});
  attempt(/Invalid reconciliation/,{status:'PENDING_CI',lastApprovedStage:25});
  assert.equal(git(origin,'rev-parse',cp),open);
  const result = attempt();
  assert.equal(result.status,'DONE');
  assert.equal(result.lock,null);
  const state = cmd(d,['status']);
  assert.deepEqual([state.parent,state.progress.ciRun,state.progress.stageBase],[open,'123',base]);
  assert.equal(git(d,'rev-parse',official + '~2'),first);
  // DONE is final: a correction after it is refused.
  commit('Phase 9, Stage 26 correction: too late','| 26 Fixture | DONE | 6/6 again |\n');
  attempt(/Invalid reconciliation/,{},true,result.tip);
  assert.equal(git(origin,'rev-parse',cp),result.tip);
});

test('refuses to reconcile official commits that do not belong to the stage', t => {
  const {run,begin,origin,git,clone,cmd} = fixture(t);
  const {s,tip} = begin();
  const {lock} = run('heartbeat',s,tip);
  const open = git(origin,'rev-parse',cp);
  const d = clone('outside');
  const dir = join(origin,'..','record');
  put(join(dir,'evidence','after.md'),'receipt\n');
  put(join(dir,'record.json'),JSON.stringify({...run('verify',open).progress,status:'DONE',lastApprovedStage:26,
    completedUnits:['fake'],wholeStagePass:true,localGatesPass:true,ciRun:'123',ciCheck:'456',reviewFindings:['PASS'],
    checks:[{id:'1',command:'sample',result:'passed',exit:0,evidence:'after.md'}]}));
  for (const title of ['Phase 9, Stage 26: outside','unrelated change']) {
    put(join(d,status),title + '\n');
    git(d,'add',status);
    git(d,'commit','-m',title);
    git(d,'push','origin','HEAD:phase-9');
  }
  cmd(d,['reconcile',dir,open,'--takeover',lock.id],/Unexpected official commit: unrelated/,true);
  assert.equal(git(origin,'rev-parse',cp),open);
});
