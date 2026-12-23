# Continuing De Novo Phase 9 in Codex

Select **CHarrisInvest/Bank-Analyzer** and **phase-9** in a new Codex cloud session. Send this instruction from ChatGPT mobile to authorize the remaining run.

> Continue De Novo Phase 9 on phase-9 using docs/spec/CODEX_PHASE_9.md. Resume from the verified checkpoint. Use fresh isolated sub-agents for each builder, fixer and independent reviewer. Follow the approved unit order, verification and stop rules through Stage 36. Do not merge or deploy.

For a shorter run, specify the last authorized stage in the message. A status request, setup or a resumed chat alone authorizes no new work. The owner requested the Stage 26 merge separately. It grants no later merge. Leave `main`, the root site and `de-novo` alone.

## Coordinator startup

1. Read [STATUS](STATUS.md#phase-9-run-stages-2636), the [shared runner](../../.claude/commands/run-phase.md) and [recovery protocol](../../.claude/phase-9/README.md) in full on the verified phase branch. Treat the explicit instruction above as the equivalent of `/run-phase 9`. Codex does not run Claude's slash command or session hook. Keep the runner's authority, required reading, unit table, decision limits, verification and stop conditions. A narrower user limit always wins.
2. Check origin, full history, worktrees, tracked and untracked edits and live tips. Codex may start on `work` with only `main` fetched. From a clean checkout with the expected HTTPS origin, fetch explicitly. Preserve any other work before switching. Never reset a local branch. Compare any existing local `phase-9` with the live commit before use. If missing locally, create it from the **existing** remote tip only.

```sh
git status --short --branch --untracked-files=all
git worktree list
git remote -v
git ls-remote --heads origin refs/heads/de-novo refs/heads/phase-9 refs/heads/phase-9-checkpoints
git fetch origin phase-9:refs/remotes/origin/phase-9 phase-9-checkpoints:refs/remotes/origin/phase-9-checkpoints de-novo:refs/remotes/origin/de-novo
# Only when no local phase-9 exists and the fetched SHA matches the live branch
git switch -c phase-9 origin/phase-9
```

3. Check the runner installation against `8dc0fb9250cb43fe6f47203772804d2f68287b80` and `da1398c5356eace3a687fb0c27b8114978eab139`. Check Git identity, isolated agents, Node 24, pnpm 12.26.0, browser, installed data, GitHub push and Actions access. Use the cloud command approval flow if sandboxed Git, subprocesses or networking fail. Keep credentials and session keys private. On a fresh machine with a different pnpm, install the pinned package in private workspace scratch outside the repository and prepend its `node_modules/.bin` to PATH **in each shell and agent**. From `denovo/` run `pnpm install --frozen-lockfile`. The browser configuration detects /usr/bin/chromium. If absent, follow the project's browser setup. Never download raw data.
4. From the repository root run the following read-only checks. Wait for actual exit codes. Confirm the unique checkpoint root, matching base, parent chain, evidence and live lease before acquisition.

```sh
node --test .claude/phase-9/recovery.test.mjs
node .claude/phase-9/recovery.mjs status
node .claude/phase-9/recovery.mjs verify 1485d62617a684642b270019959956b44ba23316
```

Use the following cross-check immediately after a clean restore, before assigning work. Set `TIP` to the last confirmed full SHA returned by acquisition. This reads both tips again and fails on a different branch, parent or candidate, an expired lease or unsaved changes. Skip it only for the recovery protocol's matching unpublished commit path. It supplements the manual review of the manifest and evidence.

```sh
node --input-type=module - "$TIP" <<'JS'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
const run = (program, ...args) => execFileSync(program, args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trim()
const read = action => JSON.parse(run(process.execPath, '.claude/phase-9/recovery.mjs', action))
const local = read('inspect')
const remote = read('status')
assert.equal(run('git', 'branch', '--show-current'), 'phase-9')
assert.equal(run('git', 'rev-parse', 'HEAD'), remote.base)
assert.ok(remote.lock && !remote.expired)
assert.equal(remote.tip, process.argv[2])
for (const key of ['tip', 'base', 'candidate', 'files']) assert.deepEqual(local[key], remote[key])
console.log(remote.progress.stage, remote.progress.status, remote.candidate)
JS
```

The official stage commit deliberately says PENDING. Its DONE receipt travels in the next checkpoint's `files/docs/spec/STATUS.md` and is carried into the following stage commit. Check the exact official SHA and six Actions jobs before advancing. If a merge to `de-novo` also ran checks, the branch and event matter. Use the run that the **push to `phase-9`** started (since 23 December 2026; Stage 26's was a workflow_dispatch run). Never infer approval from a green push on another branch.

## Resume exactly once

- Follow the recovery protocol for acquire, restore and inspect. Never initialize, check out or merge the checkpoint branch. Only the coordinator can mutate it. Record the last confirmed full tip and the private session path outside Git. Never pass a private directory, key, or unscreened command log to agents or publish it. Give them read-only copies of the relevant checklist and evidence. Reconcile surviving work before takeover. Require expiry, the prior lock ID and evidence the previous writer stopped.
- Recover the last confirmed state before interpreting the table. In FIXING, continue the recorded round if interrupted. Reconcile autosaved code with earlier evidence even if the written next action predates the edits. A partial edit or a timed-out review gives no verdict. In VERIFYING, inspect the command receipt and actual process before repeating anything. Preserve W8 usage and all failed results. In READY_TO_PUSH check for the one matching local commit before committing. In PENDING_CI find the exact run and attempts before any dispatch or retry. In DONE verify the sole receipt and all preceding stages before planning the next authorized stage. Stop at the user limit or 36, whichever comes first.
- Use Codex fresh sub-agents with `fork_turns="none"`, one at a time. Pass scope, base, allowed files, paths to checked sources, checklist, due items, evidence, setup and focused commands explicitly. They share the working tree. Builders must stay in scope. Reviewers derive expectations first, write only to separate scratch and check the entire assigned diff, including untracked files. Check candidate hashes before and after each review. Reject any review of a changed tree. Stop if fresh agents are unavailable. Never self-approve.
- Before and after each bounded assignment or check, save the record and reviewed evidence and verify the returned tip. Supervise one bounded watcher during editing. Stop it and confirm exit plus live tip before other writes. Keep handoffs under 15 minutes, renew between read-only tasks, and checkpoint before context limits. On interrupted tools, check both GitHub refs, local processes, scratch and the last saved intent before any retry. No concurrent coordinators, blind retries or resets of the two-round budget.
- Use the runner's full verification commands and recovery `capture` for long checks. Keep each tool session ID and poll until completion. A yielded command is still running. Keep W13 samples isolated. Before timed runs, check for competing processes, CPU throttling and high host steal time (on Linux, `vmstat 2 5`). If the machine cannot support a reliable run, preserve the diagnostics and save a handoff before spending the single chain allowance. Never loosen deadlines or budgets. Never count an incomplete log, a missing end receipt or an agent's summary as a pass. Confirm actual discovery counts, ordered replay, measurements, warnings and CI coverage. If GitHub log redirects are blocked, use the GitHub connector's workflow job logs for the exact job ID. If evidence cannot be read, leave CI pending.
- At a stop, save the exact next action, verify it remotely and release the lease when safe. Report both branch tips, lock state, stage, unit, attempts, pending checks and evidence gaps. New cloud sessions can rely only on committed work and verified checkpoints. A new session must repeat startup.
