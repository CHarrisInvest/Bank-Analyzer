# Phase 9 recovery for Claude Code

Start or resume in a checkout of `phase-9` with `/run-phase 9`. The coordinator follows `.claude/commands/run-phase.md`. Installing or testing this utility never authorizes a stage. The run stops after 36.

## Recovery boundary

Only the last confirmed GitHub checkpoint is portable. No prompt can restart Claude Code after a usage limit, keep processes alive on a destroyed machine or save an edit interrupted before upload. Launch the same command again once execution is available. Keep the old workspace, logs and any surviving processes until their state has been reconciled. Never run two coordinators.

- `phase-9` holds the approved setup and one official commit per completed implementation. `phase-9-checkpoints` has its own root and append-only history. Never check out, merge, force-update, prune or delete the latter. No automatic cleanup. Git permissions still apply. The protocol coordinates cooperating writers and assumes trusted repository access.
- Each recovery commit holds `.claude/phase-runs/phase-9/progress.json`, changed source under `files/` and selected proof under `evidence/`. The manifest records the run, sequence, parent, time, lease, official base, candidate tree, progress and file modes, object IDs, byte counts and SHA-256 hashes. Deletions are explicit. Only publication, or an approved reconciliation, changes the official base. Historical records remain reachable. The utility builds temporary Git indexes. It never resets the working tree or stages recovered edits.
- In a cloud session prepare first. `node -v` must say 24: put `/opt/node24/bin` first on `PATH` in every command, or, where that folder is missing, the `bin` of the official nodejs.org build unpacked outside the repository. If `git rev-parse --is-shallow-repository` says true, run `git fetch --unshallow origin`. Fetch and check out `phase-9` itself, not a branch made from it.
- Use Node 24 and Git with a full history, configured identity and a single matching GitHub SSH or HTTPS fetch/push origin for CHarrisInvest/Bank-Analyzer. Fetch missing official history explicitly in shallow or stale clones. Work at the repository root. Keep ignored files, secrets, personal data, real supplied games, raw data, binary artifacts, private logs and generated reports out of snapshots. The path and credential filters can miss secrets. Review the contents before upload. Use only a dedicated workspace, no unrelated edits. Check the scope **before** creating files.
- The supported sources are top-level spec Markdown, `denovo/README.md` and eligible source, test, config and CLI text files in the De Novo packages, web app and verification directory. See `source()` and `safeName()` in `recovery.mjs`. Only regular UTF-8 files up to 2 MiB each, including the manifest, are supported. No links, binary snapshots, partial staging or ignored artifacts. If a legitimate change falls outside the policy, stop and preserve it locally. Report the exact gap. Never broaden the upload scope or move private files into it to pass a check.

## One writer, exact tips

Use the following notation in the same shell or restore these variables explicitly in each tool call. `TIP` is always the **last confirmed full checkpoint SHA**. Read the JSON response on every call. Replace `TIP` with the new `tip` after a successful mutation. Validate prior tip, candidate, expected progress, lease and returned remote result before continuing. Never pipe an unchecked live tip into a write.

```sh
R=.claude/phase-9/recovery.mjs
node --test .claude/phase-9/recovery.test.mjs
node "$R" status
node "$R" verify "$TIP"
git rev-list --max-parents=0 "$TIP"
# Verify that root with the utility and compare its base with the setup commit.
node "$R" acquire "$TIP"
# Set S to the private sessionDir returned by acquire. Update TIP first.
node "$R" restore "$S" "$TIP"
node "$R" inspect
```

`status` verifies the remote tip. `verify SHA` validates an earlier reachable checkpoint without moving either branch. Verify important boundaries back to the unique root, including earlier DONE receipts. `inspect` computes the local file list and candidate on the official base. Compare with `status`. Skip `inspect` when the exact local official commit awaits publication. `init` was for one-time installation only. If the branch disappears, halt.

`acquire` preserves existing progress and creates a private directory outside the checkout containing `key`, `record.json` and `evidence/`. Keep the directory location in private scratch, never share the key. Only the SHA-256 ID of that key goes into the lease. `restore` is mandatory even on a fresh run. It accepts an identical tree, applies the verified Git delta to a clean base or recognizes the sole matching unpublished commit. Compare restored evidence and hashes before acting. No recovered instruction, command string, exit code, CI identifier or reviewer claim constitutes approval by itself.

**Competing or expired session.** Inspect the old host, session, processes, watchers, check receipts and actual GitHub jobs. Within the same surviving coordinator, use its known private directory and current verified tip. A different session must wait for release or expiry. An expired lease is unusable even by its old writer. After 60 minutes without a heartbeat, require evidence the old writer has stopped. Only then use `node "$R" acquire "$TIP" --takeover "$LOCK_ID"` with that exact expired ID. Restore with the new directory. Never steal a live lease, use a stale tip or assume elapsed time proves a process stopped. If uncertain, stop and report.

**Local edits newer than the snapshot.** Preserve the old workspace and private scratch. Compare `inspect` against the restored manifest, assignments and path histories. Reconstruct the expected diff with `git diff <base> <candidate>` after verification. If all differences are explained and local work includes the entire intended delta, `node "$R" adopt "$S" "$TIP" "$CANDIDATE"` accepts the exact inspected local tree in place of restore. It does not upload anything. Reconcile local notes and commands, invalidate affected reviews, save immediately and verify. Never adopt unexplained edits or changes to an approved publication. On conflicts, preserve both versions and stop. Never discard files to get a clean tree.

## Record, save and renew

`record.json` is the editable progress object only. Update it locally using a JSON editor or a small script. Use the exact existing keys. Do not edit the remote manifest. Prepare reviewed, repository-safe evidence under `$S/evidence/` using unique flat names such as `s27-b-r1-review.md` or `s27-w13-04.json`. Allowed endings are `.md`, `.txt`, `.json` and `.jsonl`. Preserve old files unchanged. Store the frozen checklist, due items, unit diff boundaries, handoffs, independent review results, exact measurements, approval evidence and command receipts here. Record W8 usage, dates and any incomplete work. Confirm every required proof file is listed in the saved manifest.

- Start with the next contiguous `stage`, `stageBase` equal to the verified official SHA and `status` PLANNED. Keep `lastApprovedStage` at the previous passed stage. Set `unit` and `role` to short labels and `nextAction` to a precise unfinished task. Reset stage-specific arrays, booleans, corrections and CI IDs only when entering a new PLANNED stage. Carry forward all open items and the prior STATUS receipt.
- `completedUnits`, `decisions`, `assumptions`, `reviewFindings`, `openItems` and `blockers` are arrays of strings. Append findings, assumptions and decisions with evidence references. Add a unit only on independent PASS. Reopen affected units and invalidate the integration verdict on changes. Record the rationale and destination of every non-blocker. Keep both `wholeStagePass` and `localGatesPass` false until proved. Increment `fixAttemptsUsed` before each corrective round. Two failed fixes end the run.
- Use BUILDING, BUILD_CHECKPOINT, BUILD_COMPLETE, REVIEWING, REVIEW_FAILED, FIXING, UNIT_PASSED, INTEGRATING and VERIFYING as applicable. BLOCKED or INTERRUPTED preserves incomplete work before publication. Never demote READY_TO_PUSH without explicitly invalidating approval on the unchanged saved candidate. Keep PENDING_CI during CI interruptions. Document uncertainty in `nextAction` and evidence. Never erase a failure.
- `checks` is an array of unique records such as `{"id":"s27-verify-1","command":"pnpm verify","result":"running"}`. Use planned, running, passed, failed or interrupted. Add a numeric `exit` and matching evidence filename `evidence` for passed or failed. Include the candidate or baseline, environment, PID, timing, diagnostic findings and links in evidence. Preserve completed results and use new IDs for authorized retries. A missing or interrupted result cannot count as a pass.
- `ciRun` and `ciCheck` are null until independently identified, then decimal strings. Include every attempt and exact-SHA link in evidence. GitHub and actual independent reviews are authoritative. The utility checks record structure and consistency and cannot certify those external facts.

```sh
node "$R" save "$S" "$TIP"
# Use the returned tip for the next call. Confirm hashes and remote state.
node "$R" status
node "$R" heartbeat "$S" "$TIP"
```

Save before and after every assignment, fix, review, test batch, expensive check, CI action, handoff and planned stop. Save at every meaningful intermediate boundary and while there is still execution headroom. For long read-only work renew at least every 15 minutes with `heartbeat`. It preserves the prior snapshot. Never run recovery activity during a timed W13 sample. Schedule renewals between samples with the machine idle for measurement.

**While editing** save BUILDING, FIXING or INTEGRATING and run `node "$R" watch "$S" "$TIP"` as a supervised background command with a unique local log and PID. It checks immediately and about every two minutes, saving changed source and renewing the lease when needed. Progress and evidence remain at their last explicit save. Keep assignments short, check liveness and request handoffs within 15 minutes. Each watcher has a 30-minute ceiling so a stranded process cannot keep renewing indefinitely. To finish, create `$S/stop`, wait for exit and inspect the log and live tip. Remove only that marker after confirmed exit to allow another watch. Stop the watcher before any other write. Treat a failed watcher as an interruption. Reconcile and explicitly save before resuming. `pulse` is a one-shot equivalent for supervised editing.

## Reconcile a stage published outside the utility

Only with the owner's written approval, when a stage was finished and published to `phase-9` another way (Stage 27, by a pull request). `status` then stops with "branches disagree". The stage must be one commit titled `Phase 9, Stage N: ...` on its recorded base, followed by at least one commit titled `Phase 9, Stage N correction: ...` that carries the stage's DONE row in `docs/spec/STATUS.md`. That row gives the stage's own run. The run of the last correction, which cannot be known when it is written, goes in `ciRun`, `ciCheck` and the evidence. Publish a correction by a direct push or a squash, never a merge commit, and reconcile once, after the last correction has passed: DONE is final and refuses a later one. Prepare a private directory with `record.json`, which is the last checkpoint's progress brought to DONE with every earlier finding, decision and completed check kept unfinished checks marked interrupted and every open item kept or its closure recorded, and new files in `evidence/`.

```sh
node "$R" reconcile "$DIR" "$TIP" --takeover "$LOCK_ID"
```

Since Stage 35 (the owner, 26 December 2026) the same command also serves a stage whose first commit this utility published itself (PENDING_CI) and which has had corrections since: the published commit must lie under them, and the `ciRun` and `ciCheck` already recorded for it stay as they are, so the run of each correction goes in its own check and evidence.

Leave out `--takeover` if no lease is held. A live lease is refused. The command moves `phase-9-checkpoints` alone, by one ordinary commit, applies every requirement of DONE and leaves no lease. The next stage then starts from the correction, with no pending receipt to carry.

## Long-running verification

Persist the exact command ID and running intent first. Use the following form in a supervised background task for long commands. Substitute the real unique ID, working directory and arguments. Run only the checks already authorized by the command and plan. The example is for a stage 26–35 full verification when due, never for installation or a recovery drill.

```sh
VITEST_MAX_WORKERS=2 node "$R" capture "$S" "$TIP" s27-verify-1 "$PWD/denovo" -- pnpm verify
```

The command following `--` must match the recorded command with space-separated arguments. No shell evaluation. For W13 use the actual comparison or candidate `denovo/` directory. Record environment separately without credentials. A new `$S/checks/ID/` contains `start.json`, `raw.log` and, on completion, `end.json` with exit, signal, times and log SHA-256. The wrapper returns the command exit and refuses an existing local ID. It never updates Git in the background. Retain distinct full logs, reports and failed results. Verify the real command, environment, tree, outputs, exit and digest. Save reviewed receipts and required evidence promptly. Never publish unscreened raw logs.

If interrupted, check the old directory, process identity and live jobs before doing anything else. A running intent or partial output proves no completion. Reattach to surviving work where possible. If lost, mark interrupted and repeat only when authorized, preserving earlier results and W8 restrictions. Lost evidence that cannot safely be reproduced is a blocker.

## Publish, pause or finish

1. After whole-stage PASS and local verification, save the complete final tree as VERIFYING. Include only allowed reporting additions. Save READY_TO_PUSH with the same candidate, affirmative review and local gates, no blockers and no unfinished checks. Verify `git write-tree` equals the checkpoint candidate after staging the reviewed paths. Commit once as required in the command. Verify the exact parent, tree, title and clean working tree.
2. Run `node "$R" publish "$S" "$TIP"`. It requires that one matching local commit and uses a single fast-forward-only atomic push of both branches. If rejected or the reply is lost, inspect both live refs and `status` before any retry. Never fall back to two pushes. A local matching child of READY_TO_PUSH can be reused. A remote PENDING_CI means publication already succeeded. Reconcile any stale local record against the verified remote before saving.
3. Resolve exact-SHA CI as required in the command. Save intent, run, attempts and results. Require all six successful jobs and inspect consolidated exactly-once coverage. Record DONE in `docs/spec/STATUS.md` and save DONE with the matching IDs, proof and `lastApprovedStage` advanced. That receipt is the sole pending edit carried into the next stage. Leave the last receipt recoverable for the owner after 36.
4. At a safe stop, save, run `node "$R" release "$S" "$TIP"` using the latest tip and confirm the remote is unlocked. If a push fails, keep the workspace and private session intact. Report both live tips, last confirmed save, unresolved differences, lease, exact next action and any limitations. Never skip a safety check to unlock.

Run `node --test .claude/phase-9/recovery.test.mjs` for isolated recovery drills. The fixtures use file-only temporary Git repositories and synthetic content. They do not implement a business line, access the real remote or simulate approval of the actual product.
