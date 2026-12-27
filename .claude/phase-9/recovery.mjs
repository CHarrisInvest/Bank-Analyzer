#!/usr/bin/env node
// De Novo Phase 9 coordinator only. Node 24, Git CLI, no dependencies.
// The checkpoint branch is an independent chain of manifests and deltas.
// A Git object ID is an integrity check, not proof of reviewer approval.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import {
  closeSync, createReadStream, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync,
  readdirSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const official = 'refs/heads/phase-9';
const recovery = 'refs/heads/phase-9-checkpoints';
const manifest = '.claude/phase-runs/phase-9/progress.json';
const leaseMs = 60 * 60 * 1000;
const watchMs = 30 * 60 * 1000;
const maxBytes = 2 * 1024 * 1024;
const digest = data => createHash('sha256').update(data).digest('hex');
const json = obj => JSON.stringify(obj, null, 2) + '\n';
const print = obj => console.log(JSON.stringify(obj));
const now = () => new Date().toISOString();
const fail = msg => { throw Error(msg); };
function check(ok, msg) { if (!ok) fail(msg); }
function sha(id) {
  check(typeof id === 'string' && /^[0-9a-f]{40}$/.test(id), 'Expected a full commit SHA');
  return id;
}
function git(args, input, index) {
  const result = spawnSync('git', ['--no-replace-objects', ...args], {
    input, maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_LITERAL_PATHSPECS: '1',
      GIT_OPTIONAL_LOCKS: '0', ...(index ? { GIT_INDEX_FILE: index } : {}) },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) fail('git ' + args[0] + ' failed: ' + result.stderr.toString().trim());
  return result.stdout;
}
const run = (...args) => git(args).toString().trim();
const head = () => sha(run('rev-parse', 'HEAD'));
const tree = ref => sha(run('rev-parse', ref + '^{tree}'));
const parents = ref => run('show', '-s', '--format=%P', ref).split(' ').filter(Boolean);
const blob = data => sha(git(['hash-object', '-w', '--stdin'], data).toString().trim());
function tempIndex(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'p9-index-'));
  try { return fn(join(dir, 'index')); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
function startChecks() {
  for (const name of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_OBJECT_DIRECTORY','GIT_COMMON_DIR'])
    check(!process.env[name], 'Unset ' + name + ' before recovery');
  check(realpathSync(run('rev-parse', '--show-toplevel')) === realpathSync('.'), 'Run at repository root');
  check(run('symbolic-ref', 'HEAD') === official, 'Check out phase-9 first');
  const url = run('remote', 'get-url', '--all', 'origin');
  check(url && !url.includes('\n') && run('remote', 'get-url', '--push', '--all', 'origin') === url,
    'Require one matching fetch and push origin');
  const localTest = process.env.GIT_ALLOW_PROTOCOL === 'file' && url.startsWith('/') &&
    url.endsWith('/CHarrisInvest/Bank-Analyzer.git');
  check(localTest || /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)CHarrisInvest\/Bank-Analyzer(?:\.git)?\/?$/i.test(url),
    'Unexpected origin repository');
  check(!run('ls-files', '-u'), 'Resolve conflicts separately');
  for (const entry of ['MERGE_HEAD','CHERRY_PICK_HEAD','REVERT_HEAD','rebase-apply','rebase-merge'])
    check(!existsSync(run('rev-parse', '--git-path', entry)), 'Git operation in progress');
}
function refs() {
  const rows = run('ls-remote', '--heads', 'origin', official, recovery).split('\n');
  const ref = name => rows.find(s => s.endsWith('\t' + name))?.split('\t')[0];
  return { base: sha(ref(official)), tip: ref(recovery) ?? null };
}
function fetchTip(tip) {
  // Single-branch clones may not have a tracking ref. Never move the working branch.
  if (run('rev-parse', '--is-shallow-repository') === 'true' ||
      git(['cat-file', '--batch-check'], tip + '\n').toString().includes(' missing')) {
    git(['fetch', '--no-tags', '--no-write-fetch-head', '--refmap=', 'origin', recovery]);
  }
  check(run('cat-file', '-t', tip) === 'commit', 'Checkpoint tip is unavailable');
}
function safeName(name) {
  check(typeof name === 'string' && name.length <= 400 &&
    name.split('/').every(part => /^[a-zA-Z0-9_][a-zA-Z0-9_.() -]*$/.test(part) &&
      !/[ .]$/.test(part) && !/^(?:node_modules|dist|build|coverage|private|reports|raw|secrets?|credentials?|snapshots|logs?|cache|__snapshots__|out|tmp)$/i.test(part)),
    'Unsafe or generated path. Inspect locally');
  check(!/(?:^|[._/-])(?:passwords?|secrets?|credentials?|id_rsa|id_ed25519|private[-_]?key|auth[-_]?token|env)(?:[._/-]|$)/i.test(name),
    'Potential credential path. Inspect locally');
}
function source(name) {
  safeName(name);
  check(/^docs\/spec\/[A-Za-z0-9_-]+\.md$/.test(name) || name === 'denovo/README.md' ||
    /^denovo\/(?:packages\/(?:sim|ui|config|data-schema)\/(?:src|test|data|bin|bench|gallery)|apps\/web\/(?:src|test|e2e)|tools\/verification)\/.+\.(?:tsx?|css|json|md|html|svg)$/.test(name),
    'Out-of-scope file, checkpoint stopped: ' + name);
}
function textOnly(data) {
  check(data.length <= maxBytes && !data.includes(0), 'Binary or oversized file refused');
  const s = new TextDecoder('utf-8', { fatal: true }).decode(data);
  check(!/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_)[a-zA-Z0-9_]{20,}|AKIA[A-Z0-9]{16}|https?:\/\/[^\s/]+:[^\s/]+@|(?:password|api[_-]?key|access[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["'][^"'\n]{6,}|authorization:\s*(?:bearer|basic)\s+\S+/i.test(s),
    'Possible secret detected. Inspect locally and exclude it');
  return s;
}
function regular(path) {
  const stat = lstatSync(path);
  check(stat.isFile() && stat.nlink === 1 && stat.size <= maxBytes &&
    realpathSync(path) === resolve(path), 'Unsafe link, unusual file or size');
  const data = readFileSync(path);
  textOnly(data);
  return data;
}
function safeParents(name) {
  let at = '.';
  for (const part of name.split('/').slice(0, -1)) {
    at = join(at, part);
    const st = lstatSync(at, { throwIfNoEntry: false });
    check(!st || st.isDirectory(), 'Unsafe parent: ' + at);
  }
}
const nul = data => data.toString().split('\0').filter(Boolean);
const paths = (...args) => nul(git(args));
const verified = new Map();
function fileInfo(mode, id, path) {
  check(mode === '100644' || mode === '100755', 'Only regular files are allowed');
  if (!verified.has(sha(id))) {
    check(Number(run('cat-file', '-s', id)) <= maxBytes, 'Oversized blob');
    const data = git(['cat-file', 'blob', id]);
    textOnly(data);
    verified.set(id,{ bytes: data.length, sha256: digest(data) });
  }
  return { path, mode, blob: id, ...verified.get(id) };
}
function makeTree(entries, base) {
  return tempIndex(index => {
    git(['read-tree', ...(base ? [base] : ['--empty'])], undefined, index);
    const lines = entries.map(f => (f.deleted ? '0 ' + '0'.repeat(40) : f.mode + ' ' + f.blob) + '\t' + f.path + '\0');
    git(['update-index', '-z', '--index-info'], lines.join(''), index);
    return sha(git(['write-tree'], undefined, index).toString().trim());
  });
}
function changes(base, candidate) {
  const delta = paths('diff-tree', '--no-commit-id', '-z', '-r', '--raw', '--no-abbrev', '--no-renames', base, candidate);
  const list = [];
  for (let i = 0; i < delta.length; i += 2) {
    const [, mode, , id, action] = delta[i].split(' ');
    const name = delta[i + 1];
    source(name);
    check(['A','D','M'].includes(action), 'Unsupported change: ' + name);
    list.push(action === 'D' ? { path: name, deleted: true } : fileInfo(mode, id, name));
  }
  return list;
}
function snapshot(base) {
  check(head() === base, 'Local HEAD differs from official base');
  const staged = new Set(paths('diff','--cached','--name-only','--no-renames','-z','HEAD'));
  const unstaged = paths('diff','--name-only','--no-renames','-z');
  const untracked = paths('ls-files','-z','--others','--exclude-standard');
  check(![...unstaged,...untracked].some(name => staged.has(name)), 'Partially staged changes require manual reconciliation');
  const names = [...new Set([...unstaged, ...staged, ...untracked])];
  if (!names.length) return { candidate: tree(base), files: [] };
  for (const name of names) {
    source(name);
    safeParents(name);
    if (lstatSync(name, { throwIfNoEntry: false })) regular(name);
  }
  const candidate = tempIndex(index => {
    git(['read-tree',base], undefined, index);
    git(['add','-A','--pathspec-from-file=-','--pathspec-file-nul'], names.join('\0') + '\0', index);
    return sha(git(['write-tree'], undefined, index).toString().trim());
  });
  return { candidate, files: changes(base, candidate) };
}

const statuses = [
  'NOT_STARTED','PLANNED','BUILDING','BUILD_CHECKPOINT','BUILD_COMPLETE','REVIEWING',
  'REVIEW_FAILED','FIXING','UNIT_PASSED','INTEGRATING','VERIFYING','READY_TO_PUSH',
  'PENDING_CI','DONE','BLOCKED','INTERRUPTED',
];
const postPush = status => ['PENDING_CI','DONE'].includes(status);
const initial = () => ({
  stage: null, stageBase: null, lastApprovedStage: 25, status: 'NOT_STARTED',
  unit: null, role: null, completedUnits: [], fixAttemptsUsed: 0,
  checks: [], decisions: [], assumptions: [], reviewFindings: [], openItems: [], blockers: [],
  wholeStagePass: false, localGatesPass: false, ciRun: null, ciCheck: null,
  nextAction: 'Await explicit owner invocation of /run-phase 9',
});
const nonempty = s => typeof s === 'string' && s.trim().length > 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// A stage is one official commit. The owner may approve corrections to it, each
// its direct child, before the next stage starts. Returns the number of commits.
function stageCommits(base, start, stage) {
  let count = 0;
  for (let at = base; at !== start;) {
    const above = parents(at);
    check(above.length === 1 && ++count <= 10, 'Stage base mismatch');
    if (count > 1 || above[0] !== start) {
      const title = run('show','-s','--format=%s',at);
      check(title.startsWith('Phase 9, Stage ' + stage + (above[0] === start ? ': ' : ' correction: ')),
        'Unexpected official commit: ' + title);
    }
    at = above[0];
  }
  check(count, 'Stage base mismatch');
  return count;
}
function validateProgress(p, base) {
  check(p && same(Object.keys(p).sort(), Object.keys(initial()).sort()), 'Unexpected progress fields');
  check(statuses.includes(p.status) && nonempty(p.nextAction), 'Invalid status or next action');
  for (const k of ['unit','role']) check(p[k] === null || nonempty(p[k]), 'Invalid ' + k);
  for (const k of ['completedUnits','decisions','assumptions','reviewFindings','openItems','blockers'])
    check(Array.isArray(p[k]) && p[k].every(nonempty), 'Expected text list: ' + k);
  check(new Set(p.completedUnits).size === p.completedUnits.length, 'Duplicate completed unit');
  check(Array.isArray(p.checks) && p.checks.every(c => nonempty(c?.id) && nonempty(c.command) &&
    ['planned','running','passed','failed','interrupted'].includes(c.result) &&
    (['planned','running','interrupted'].includes(c.result) || (Number.isInteger(c.exit) &&
     (c.exit === 0) === (c.result === 'passed') && nonempty(c.evidence)))) &&
    new Set(p.checks.map(c => c.id)).size === p.checks.length, 'Invalid check record');
  check([0,1,2].includes(p.fixAttemptsUsed) && (p.status !== 'FIXING' || p.fixAttemptsUsed > 0),
    'Invalid correction count');
  check(typeof p.wholeStagePass === 'boolean' && typeof p.localGatesPass === 'boolean', 'Invalid gates');
  for (const k of ['ciRun','ciCheck'])
    check(p[k] === null || (typeof p[k] === 'string' && /^[1-9]\d+$/.test(p[k]) && postPush(p.status)),
      'Invalid CI identifier');
  if (p.status === 'NOT_STARTED') {
    check(same(p, initial()), 'Invalid initial progress');
    return;
  }
  check(Number.isInteger(p.stage) && p.stage >= 26 && p.stage <= 36 &&
    p.lastApprovedStage === p.stage - (p.status === 'DONE' ? 0 : 1), 'Invalid stage sequence');
  sha(p.stageBase);
  if (postPush(p.status)) stageCommits(base, p.stageBase, p.stage);
  else check(base === p.stageBase, 'Stage base mismatch');
  if (p.status === 'READY_TO_PUSH' || postPush(p.status)) {
    check(p.wholeStagePass && p.localGatesPass && p.reviewFindings.length && !p.blockers.length &&
      p.completedUnits.length && p.checks.some(c => c.result === 'passed') &&
      !p.checks.some(c => ['planned','running'].includes(c.result)), 'Missing review or gate evidence');
  }
  if (p.status === 'DONE') check(p.ciRun && p.ciCheck, 'Missing CI receipt');
}
function transition(old, p, base) {
  validateProgress(p, base);
  if (old.stage !== p.stage) {
    check(['NOT_STARTED','DONE'].includes(old.status) && p.status === 'PLANNED' &&
      p.stage === old.lastApprovedStage + 1 && p.stageBase === base && !p.completedUnits.length &&
      !p.fixAttemptsUsed && !p.wholeStagePass && !p.localGatesPass, 'Start only the next stage with PLANNED');
    return;
  }
  check(p.stageBase === old.stageBase && postPush(p.status) === postPush(old.status) &&
    (old.status !== 'DONE' || same(old,p)), 'Publication requires publish. DONE is final');
  history(old, p);
}
function history(old, p) {
  check(p.fixAttemptsUsed >= old.fixAttemptsUsed && p.fixAttemptsUsed <= old.fixAttemptsUsed + 1,
    'Correction count cannot reset or skip');
  for (const c of old.checks) {
    const next = p.checks.find(n => n.id === c.id);
    check(next?.command === c.command && (['planned','running'].includes(c.result) || same(next,c)),
      'Preserve prior commands and completed results');
  }
  for (const k of ['reviewFindings','decisions','assumptions'])
    check(same(old[k],p[k].slice(0, old[k].length)), 'Append to ' + k + ' without erasing history');
  for (const k of ['ciRun','ciCheck']) check(!old[k] || old[k] === p[k], 'Preserve CI identifiers');
}

function evidenceFiles(dir) {
  return readdirSync(dir).sort().map(path => {
    evidenceName(path);
    const data = regular(join(dir,path));
    return fileInfo('100644', blob(data), path);
  });
}
function evidenceName(path) {
  safeName(path);
  check(/^[\w-][\w.-]*\.(?:md|txt|json|jsonl)$/.test(path), 'Invalid evidence filename');
}
function checkpointTree(m) {
  const data = Buffer.from(json(m));
  textOnly(data);
  return makeTree([
    { path: manifest, mode: '100644', blob: blob(data) },
    ...m.files.filter(f => !f.deleted).map(f => ({...f, path: 'files/' + f.path})),
    ...m.evidence.map(f => ({...f, path: 'evidence/' + f.path})),
  ]);
}
function metadata(id) {
  const spec = sha(id) + ':' + manifest;
  check(Number(run('cat-file','-s',spec)) <= maxBytes, 'Oversized manifest');
  return JSON.parse(textOnly(git(['cat-file','blob',spec])));
}
// An approved correction carries the stage's DONE row in its own commit.
function committedReceipt(m) {
  const { stage, stageBase } = m.progress;
  if (stageCommits(m.base,stageBase,stage) === 1) return false;
  const row = ref => git(['show',ref + ':docs/spec/STATUS.md']).toString().split('\n')
    .find(line => line.startsWith('| ' + stage + ' ')) ?? '';
  check(/\| DONE\b/.test(row(m.base)) && !/\bPENDING\b/.test(row(m.base)), 'Missing committed STATUS receipt');
  return true;
}
function validate(m) {
  check(m.schema === 1 && m.phase === 9 && /^[0-9a-f-]{36}$/.test(m.runId) &&
    Number.isSafeInteger(m.sequence) && m.sequence >= 0 && nonempty(m.event) &&
    Number.isFinite(Date.parse(m.recordedAt)), 'Invalid checkpoint header');
  check(m.lock === null || (/^[a-f0-9]{64}$/.test(m.lock.id) &&
    Number.isFinite(Date.parse(m.lock.started)) && m.lock.heartbeat === m.recordedAt), 'Invalid lease');
  check(run('cat-file','-t',sha(m.base)) === 'commit', 'Missing official commit');
  validateProgress(m.progress,m.base);
  for (const f of m.files) {
    source(f.path);
    if (!f.deleted) check(same(f,fileInfo(f.mode,f.blob,f.path)), 'File checksum mismatch');
  }
  check(makeTree(m.files,m.base) === sha(m.candidate) &&
    same(m.files,changes(m.base,m.candidate)), 'Candidate mismatch');
  if (m.progress.status === 'NOT_STARTED') check(!m.files.length, 'Unexpected initial changes');
  if (postPush(m.progress.status))
    check(m.files.every(f => f.path === 'docs/spec/STATUS.md' && !f.deleted), 'Only the CI receipt may change');
  if (m.progress.status === 'DONE')
    check(committedReceipt(m) ? !m.files.length : m.files.length === 1, 'Missing STATUS receipt');
  check(new Set(m.evidence.map(f => f.path)).size === m.evidence.length, 'Duplicate evidence');
  for (const f of m.evidence) {
    evidenceName(f.path);
    check(same(f,fileInfo('100644',f.blob,f.path)), 'Evidence checksum mismatch');
  }
  for (const c of m.progress.checks) if (['passed','failed'].includes(c.result))
    check(m.evidence.some(f => f.path === c.evidence), 'Missing check evidence for ' + c.id);
}
function read(id) {
  const m = metadata(id);
  check(same(parents(id), m.parent ? [sha(m.parent)] : []), 'Checkpoint parent mismatch');
  if (m.parent) {
    const prev = metadata(m.parent);
    check(prev.sequence + 1 === m.sequence && m.runId === prev.runId, 'Broken checkpoint sequence');
    if (m.event === 'publish') {
      check(prev.progress.status === 'READY_TO_PUSH' && m.progress.status === 'PENDING_CI' &&
        m.progress.stageBase === prev.base && tree(m.base) === prev.candidate &&
        same(parents(m.base),[prev.base]), 'Invalid publication');
    } else if (m.event === 'reconcile') {
      check(prev.progress.stage !== null && prev.progress.status !== 'DONE' && run('merge-base',prev.base,m.base) === prev.base && m.progress.status === 'DONE' &&
        m.progress.stage === prev.progress.stage && m.progress.stageBase === prev.progress.stageBase &&
        m.lock === null && !m.files.length && tree(m.base) === m.candidate, 'Invalid reconciliation');
      history(prev.progress, m.progress);
    } else {
      check(m.base === prev.base, 'Unexpected base change');
      transition(prev.progress, m.progress,m.base);
    }
  } else check(m.sequence === 0 && m.event === 'init' && m.progress.status === 'NOT_STARTED', 'Invalid root');
  validate(m);
  check(checkpointTree(m) === tree(id), 'Checkpoint contents differ from manifest');
  return m;
}


// No forced ref updates. Two writers with the same tip produce sibling commits,
// so the remote can accept only one. Keep publication and PENDING_CI inseparable.
function append(ref, previous, event, changes) {
  const stamp = now();
  const m = { ...previous, ...changes, sequence: previous.sequence + 1, parent: ref.tip,
    event, nonce: randomUUID(), recordedAt: stamp };
  if (m.lock) m.lock = { ...m.lock, heartbeat: stamp };
  const id = sha(git(['commit-tree', checkpointTree(m), ...(ref.tip ? ['-p',ref.tip] : [])],
    'Phase 9 checkpoint ' + m.sequence + ' ' + event + '\n').toString().trim());
  read(id);
  check(same(ref,refs()), 'Remote changed before push. Inspect status');
  const publishing = event === 'publish';
  git(['push','--no-follow-tags','--atomic','origin', id + ':' + recovery,
    ...(publishing ? [m.base + ':' + official] : [])]);
  check(same(refs(),{ base: m.base, tip: id }), 'Push result uncertain. Inspect both refs');
  return { tip: id, base: m.base, sequence: m.sequence, event, lock: m.lock,
    candidate: m.candidate, status: m.progress.status };
}
const expired = lock => Date.now() - Date.parse(lock.heartbeat) >= leaseMs;
function loadCurrent(expected) {
  const ref = refs();
  check(ref.tip, 'Missing checkpoint branch. Do not silently reinitialize');
  if (expected !== undefined) check(sha(expected) === ref.tip,'Stale tip. Inspect status before continuing');
  fetchTip(ref.tip);
  const m = read(ref.tip);
  check(m.base === ref.base, 'Official and checkpoint branches disagree');
  return { ref, m };
}
function pendingCommit(m) {
  if (head() === m.base) return false;
  check(m.progress.status === 'READY_TO_PUSH' && same(parents(head()),[m.base]) &&
    tree(head()) === m.candidate && !run('status','--porcelain','-uall'), 'Unexpected local HEAD or dirty commit');
  return true;
}
function available(m,takeover) {
  if (m.lock) check(expired(m.lock) && m.lock.id === takeover, 'Lease held. Require expiry and explicit takeover ID');
  else check(takeover === undefined, 'No lease to take over');
}
// Record a stage the owner had finished and published outside this utility. Moves
// the checkpoint branch only. History is kept and every DONE requirement applies.
function reconcile(dir,tip,takeover) {
  const ref = refs();
  check(ref.tip && sha(tip) === ref.tip,'Stale tip. Inspect status before continuing');
  fetchTip(ref.tip);
  const m = read(ref.tip);
  check(m.base !== ref.base, 'Branches agree. Nothing to reconcile');
  available(m,takeover);
  check(head() === ref.base && !run('status','--porcelain','-uall'), 'Require clean matching official HEAD');
  const progress = JSON.parse(textOnly(regular(join(dir,'record.json'))));
  const added = evidenceFiles(join(dir,'evidence'));
  check(added.length, 'Require evidence for the reconciliation');
  const evidence = [...m.evidence,...added].sort((a,b) => a.path < b.path ? -1 : 1);
  return append(ref,m,'reconcile',{lock:null,base:ref.base,candidate:tree(ref.base),files:[],progress,evidence});
}
function acquire(ref,m,takeover) {
  available(m,takeover);
  pendingCommit(m);
  const dir = mkdtempSync(join(realpathSync(tmpdir()),'phase9-'));
  const key = randomUUID();
  const lock = { id: digest(key), started: now() };
  mkdirSync(join(dir,'evidence'));
  writeFileSync(join(dir,'key'), key, {mode: 0o600});
  writeFileSync(join(dir,'record.json'),json(m.progress));
  for (const f of m.evidence)
    writeFileSync(join(dir,'evidence',f.path),git(['cat-file','blob',f.blob]),{flag:'wx'});
  // A lost reply must still leave the owner a way to locate the local lease.
  console.error('Private session directory: ' + dir);
  return { ...append(ref,m,takeover ? 'takeover' : 'acquire',{lock}), sessionDir: dir };
}
function ownership(dir,m) {
  check(m.lock && m.lock.id === digest(regular(join(dir,'key'))), 'Session does not hold lease');
  check(!expired(m.lock), 'Expired lease. Inspect processes and reacquire explicitly');
}
function restored(dir,m) {
  check(regular(join(dir,'ready')).toString() === digest(m.lock.id + realpathSync('.')), 'Restore this session first');
}
function restore(dir,ref,m,adopt) {
  const committed = pendingCommit(m);
  if (!committed) {
    const current = snapshot(m.base);
    if (current.candidate !== m.candidate) {
      if (adopt) {
        check(current.files.length && current.candidate === sha(adopt) &&
          !postPush(m.progress.status) && !['READY_TO_PUSH','NOT_STARTED'].includes(m.progress.status),
          'Cannot adopt this local candidate');
      } else {
        check(!current.files.length,'Local changes differ. Inspect and preserve them before recovery');
        for (const f of m.files) {
          safeParents(f.path);
          const st = lstatSync(f.path,{throwIfNoEntry:false});
          if (st) {
            regular(f.path);
            check(run('ls-files','--',f.path), 'Untracked or ignored collision: ' + f.path);
          }
        }
        const patch = git(['diff','--binary','--no-ext-diff','--no-textconv','--no-renames',
          '--src-prefix=a/','--dst-prefix=b/', m.base, m.candidate]);
        git(['apply','--check','--whitespace=nowarn'],patch);
        git(['apply','--whitespace=nowarn'],patch);
        check(snapshot(m.base).candidate === m.candidate, 'Restore needs reconciliation. Do not discard work');
      }
    }
  }
  writeFileSync(join(dir,'ready'),digest(m.lock.id + realpathSync('.')));
  return { tip:ref.tip, committed, candidate: committed ? tree(head()) : snapshot(m.base).candidate,
    next: adopt ? 'Save reconciled work immediately' : m.progress.nextAction };
}
function save(dir,ref,m) {
  const progress = JSON.parse(textOnly(regular(join(dir,'record.json'))));
  transition(m.progress,progress,m.base);
  const evidence = evidenceFiles(join(dir,'evidence'));
  for (const f of m.evidence)
    check(evidence.some(e => same(f,e)), 'Evidence is append-only. Use a unique filename');
  const state = snapshot(m.base);
  if (progress.status === 'READY_TO_PUSH')
    check(state.files.length && !same(state.files.map(f => f.path),['docs/spec/STATUS.md']) &&
      m.progress.status === 'VERIFYING' && state.candidate === m.candidate,
      'Require VERIFYING checkpoint for identical final candidate');
  if (m.progress.status === 'READY_TO_PUSH')
    check(state.candidate === m.candidate, 'Invalidate approval on the saved candidate before further edits');
  return append(ref,m,'save',{progress,evidence,...state});
}
function pulse(ref,m) {
  check(['BUILDING','FIXING','INTEGRATING'].includes(m.progress.status), 'Autosave only during editing');
  const state = snapshot(m.base);
  if (state.candidate === m.candidate && Date.now() - Date.parse(m.recordedAt) < leaseMs / 4)
    return { tip:ref.tip, event:'unchanged' };
  return append(ref,m,'autosave',state);
}
function publish(dir,ref,m) {
  check(pendingCommit(m), 'Expected the one verified local stage commit');
  const base = head();
  check(run('log','-1','--format=%s',base).startsWith('Phase 9, Stage ' + m.progress.stage + ': '),
    'Wrong stage commit title');
  const progress = { ...m.progress, status:'PENDING_CI', role:'coordinator',
    nextAction:'Find the exact-SHA CI run that the push started. Verify all six jobs and consolidated coverage' };
  const result = append(ref,m,'publish',{base,candidate:tree(base),files:[],progress});
  writeFileSync(join(dir,'record.json'),json(progress));
  return result;
}

// No shell expansion or automatic retry. Keep raw command output local, even
// on failure. A start without a matching end receipt proves no result.
async function capture(dir,ref,m,[id,cwd,separator,...argv]) {
  check(separator === '--' && argv.length && /^[A-Za-z0-9_-]+$/.test(id),usage);
  const entry = m.progress.checks.find(c => c.id === id);
  check(entry?.result === 'running' && entry.command === argv.join(' '), 'Require matching running check');
  check(snapshot(m.base).candidate === m.candidate, 'Unsaved edits before check');
  const output = join(dir,'checks',id);
  mkdirSync(join(dir,'checks'),{recursive:true});
  mkdirSync(output);
  const log = join(output,'raw.log');
  const fd = openSync(log,'wx',0o600);
  const info = { id, argv, cwd:realpathSync(cwd), tip:ref.tip, candidate:m.candidate,
    started:now(), wrapperPid:process.pid };
  let child;
  try {
    child = spawn(argv[0],argv.slice(1),{cwd,stdio:['ignore',fd,fd]});
  } finally { closeSync(fd); }
  info.pid = child.pid;
  writeFileSync(join(output,'start.json'),json(info),{flag:'wx'});
  const [exit,signal] = await once(child,'close');
  const result = { ...info, finished:now(), exit, signal };
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(log)) hash.update(chunk);
  result.logSha256 = hash.digest('hex');
  writeFileSync(join(output,'end.json'),json(result),{flag:'wx'});
  print(result);
  process.exitCode = exit ?? 1;
}
const usage = 'From phase-9 repo root: node .claude/phase-9/recovery.mjs ' +
  'status | verify [SHA] | inspect | init | acquire TIP [--takeover LOCK_ID] | ' +
  'reconcile DIR TIP [--takeover LOCK_ID] | ' +
  'restore|save|watch|pulse|heartbeat|publish|release SESSION_DIR TIP | adopt SESSION_DIR TIP CANDIDATE | ' +
  'capture SESSION_DIR TIP ID CWD -- COMMAND [ARGS...]';
async function main([command,...args]) {
  if (!command || command === '--help') return print({usage});
  startChecks();
  if (command === 'init' && !args.length) {
    const ref = refs();
    check(!ref.tip && ref.base === head() && !run('status','--porcelain','-uall'),
      'Require absent checkpoint branch and clean matching official HEAD');
    return print(append(ref,{schema:1,phase:9,runId:randomUUID(),sequence:-1,lock:null,
      base:ref.base,candidate:tree(ref.base),files:[],evidence:[],progress:initial()},'init',{}));
  }
  if ((command === 'status' && !args.length) || (command === 'verify' && args.length <= 1)) {
    const {ref,m} = loadCurrent();
    const tip = args.length ? sha(args[0]) : ref.tip;
    if (tip !== ref.tip) run('merge-base','--is-ancestor',tip,ref.tip);
    const record = tip === ref.tip ? m : read(tip);
    return print({tip, ...record, expired: record.lock ? expired(record.lock) : false});
  }
  if (command === 'inspect' && !args.length) {
    const {ref,m} = loadCurrent();
    return print({...ref, ...snapshot(m.base)});
  }
  if (command === 'acquire' && (args.length === 1 || (args.length === 3 && args[1] === '--takeover'))) {
    const {ref,m} = loadCurrent(args[0]);
    return print(acquire(ref,m,args[2]));
  }
  if (command === 'reconcile' && (args.length === 2 || (args.length === 4 && args[2] === '--takeover')))
    return print(reconcile(args[0],args[1],args[3]));
  check(command === 'capture' ? args.length >= 6 : args.length === (command === 'adopt' ? 3 : 2),usage);
  const [dir,tip,adopt] = args;
  let {ref,m} = loadCurrent(tip);
  ownership(dir,m);
  if (command === 'restore' || command === 'adopt') return print(restore(dir,ref,m,adopt));
  if (command === 'heartbeat') {
    pendingCommit(m);
    return print(append(ref,m,'heartbeat',{}));
  }
  restored(dir,m);
  if (command === 'capture') return capture(dir,ref,m,args.slice(2));
  if (command === 'save') return print(save(dir,ref,m));
  if (command === 'release' || command === 'publish') {
    check(same(m.progress,JSON.parse(textOnly(regular(join(dir,'record.json'))))) &&
      same(m.evidence,evidenceFiles(join(dir,'evidence'))), 'Unsaved progress or evidence');
    if (command === 'publish') return print(publish(dir,ref,m));
    check(!pendingCommit(m) && snapshot(m.base).candidate === m.candidate, 'Unsaved work or pending publication');
    return print(append(ref,m,'release',{lock:null}));
  }
  if (command === 'pulse') return print(pulse(ref,m));
  check(command === 'watch',usage);
  const stopped = () => existsSync(join(dir,'stop'));
  check(!stopped(), 'Stop marker already exists');
  const until = Date.now() + watchMs;
  while (!stopped() && Date.now() < until) {
    startChecks();
    const result = pulse(ref,m);
    print(result);
    for (let i = 0; i < 120 && !stopped(); ++i) await sleep(1000);
    if (stopped()) break;
    ({ref,m} = loadCurrent(result.tip));
    ownership(dir,m);
    restored(dir,m);
  }
  check(stopped(),'Watch window ended. Checkpoint now and start a fresh bounded assignment');
}
main(process.argv.slice(2)).catch(error => {
  console.error('Phase 9 recovery stopped: ' + error.message);
  process.exitCode = 1;
});
