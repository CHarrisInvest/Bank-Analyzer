--- /home/user/Bank-Analyzer/.claude/phase-9/recovery.mjs	2026-12-26 06:10:22.806061449 +0000
+++ .claude/phase-9/recovery.mjs	2026-12-27 05:23:08.961334575 +0000
@@ -332,7 +332,7 @@
         m.progress.stageBase === prev.base && tree(m.base) === prev.candidate &&
         same(parents(m.base),[prev.base]), 'Invalid publication');
     } else if (m.event === 'reconcile') {
-      check(prev.progress.stage !== null && !postPush(prev.progress.status) && m.progress.status === 'DONE' &&
+      check(prev.progress.stage !== null && prev.progress.status !== 'DONE' && run('merge-base',prev.base,m.base) === prev.base && m.progress.status === 'DONE' &&
         m.progress.stage === prev.progress.stage && m.progress.stageBase === prev.progress.stageBase &&
         m.lock === null && !m.files.length && tree(m.base) === m.candidate, 'Invalid reconciliation');
       history(prev.progress, m.progress);
--- /home/user/Bank-Analyzer/.claude/phase-9/recovery.test.mjs	2026-12-26 06:10:22.806061449 +0000
+++ .claude/phase-9/recovery.test.mjs	2026-12-27 05:23:18.181793818 +0000
@@ -468,6 +468,63 @@
   function run2(id) { return {...cmd(d,['verify',id]).progress,checks:[],reviewFindings:[]}; }
 });
 
+test('reconciles later corrections of a stage whose first commit it published itself, and nothing less', t => {
+  const {run,reject,begin,edit,file,origin,git,g,base,clone,cmd} = fixture(t);
+  const {s,tip} = begin();
+  put(file(source),'built\n');
+  put(join(s,'evidence','proof.json'),'{}\n');
+  edit(s,{status:'VERIFYING',completedUnits:['fake'],wholeStagePass:true,
+    reviewFindings:['PASS fixture'],checks:[{id:'1',command:'sample',result:'passed',exit:0,evidence:'proof.json'}]});
+  const v = run('save',s,tip);
+  edit(s,{status:'READY_TO_PUSH',localGatesPass:true});
+  const ready = run('save',s,v.tip);
+  g('add',source);
+  g('commit','-m','Phase 9, Stage 26: isolated fixture');
+  const published = run('publish',s,ready.tip);
+  const first = g('rev-parse','HEAD');
+  edit(s,{status:'PENDING_CI',ciRun:'123',ciCheck:'456'});
+  const {tip:open,lock} = run('save',s,published.tip);
+  const d = clone('outside');
+  const dir = join(origin,'..','record');
+  put(join(dir,'evidence','after.md'),'receipt\n');
+  const old = run('verify',open).progress;
+  const done = {...old,status:'DONE',lastApprovedStage:26,reviewFindings:[...old.reviewFindings,'PASS correction'],
+    checks:[...old.checks,{id:'2',command:'sample',result:'passed',exit:0,evidence:'after.md'}]};
+  const attempt = (err,fields = {},late = true,at = open) => {
+    put(join(dir,'record.json'),JSON.stringify({...done,...fields}));
+    return cmd(d,['reconcile',dir,at,...(at === open ? ['--takeover',lock.id] : [])],err,late);
+  };
+  attempt(/Branches agree/);
+  const commit = (title,text) => {
+    put(join(d,status),text);
+    git(d,'add',status);
+    git(d,'commit','-m',title);
+    git(d,'push','origin','HEAD:phase-9');
+    return git(d,'rev-parse','HEAD');
+  };
+  commit('Phase 9, Stage 26 correction: pending','| 26 Fixture | DONE | PENDING |\n');
+  attempt(/Missing committed STATUS receipt/);
+  const official = commit('Phase 9, Stage 26 correction: more','| 26 Fixture | DONE | 6/6 |\n');
+  attempt(/Lease held/,{},false);
+  // What the published commit has already earned stays as it is.
+  attempt(/Preserve CI identifiers/,{ciRun:'789'});
+  attempt(/Preserve prior commands/,{checks:[done.checks[1]]});
+  attempt(/without erasing history/,{reviewFindings:['PASS correction']});
+  attempt(/Invalid reconciliation/,{stageBase:official});
+  attempt(/Invalid reconciliation/,{status:'PENDING_CI',lastApprovedStage:25});
+  assert.equal(git(origin,'rev-parse',cp),open);
+  const result = attempt();
+  assert.equal(result.status,'DONE');
+  assert.equal(result.lock,null);
+  const state = cmd(d,['status']);
+  assert.deepEqual([state.parent,state.progress.ciRun,state.progress.stageBase],[open,'123',base]);
+  assert.equal(git(d,'rev-parse',official + '~2'),first);
+  // DONE is final: a correction after it is refused.
+  commit('Phase 9, Stage 26 correction: too late','| 26 Fixture | DONE | 6/6 again |\n');
+  attempt(/Invalid reconciliation/,{},true,result.tip);
+  assert.equal(git(origin,'rev-parse',cp),result.tip);
+});
+
 test('refuses to reconcile official commits that do not belong to the stage', t => {
   const {run,begin,origin,git,clone,cmd} = fixture(t);
   const {s,tip} = begin();
--- /home/user/Bank-Analyzer/.claude/phase-9/README.md	2026-12-26 06:10:22.805405477 +0000
+++ .claude/phase-9/README.md	2026-12-27 05:24:28.738292403 +0000
@@ -66,6 +66,8 @@
 node "$R" reconcile "$DIR" "$TIP" --takeover "$LOCK_ID"
 ```
 
+Since Stage 35 (the owner, 26 December 2026) the same command also serves a stage whose first commit this utility published itself (PENDING_CI) and which has had corrections since: the published commit must lie under them, and the `ciRun` and `ciCheck` already recorded for it stay as they are, so the run of each correction goes in its own check and evidence.
+
 Leave out `--takeover` if no lease is held. A live lease is refused. The command moves `phase-9-checkpoints` alone, by one ordinary commit, applies every requirement of DONE and leaves no lease. The next stage then starts from the correction, with no pending receipt to carry.
 
 ## Long-running verification
