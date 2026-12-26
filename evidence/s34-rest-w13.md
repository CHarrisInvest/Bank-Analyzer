4
6.18.44-fc-v5705
v24.24.0
Mem:           16087         994       12859          16        2567       15092
2026-12-26T03:14:36Z
root     15109  0.9  1.4 39649260 238020 ?     Rl   Dec25   4:57 /opt/claude-code/bin/claude --preload /home/claude/.claude/remote/spare.soc
root         1  0.3  0.0  68096 11240 ?        SLl  Dec25   1:54 /process_api --firecracker-init --addr 0.0.0.0:2024 --max-ws-buffer-size 32
root        15  0.0  0.0      0     0 ?        I    Dec25   0:16 [rcu_preempt]
root     31374  0.0  0.0   4476  3368 ?        S    02:14   0:00 /bin/bash /tmp/claude-0/s/672673455311/scratchpad/tools/hold.sh w34q s34-re
root     15101  0.0  0.2 1816072 45856 ?       Sl   Dec25   0:08 /usr/local/bin/environment-manager task-run --stdin --session cse_01LWh2jKf
Sat Dec 26 03:14:36 UTC 2026
base 1 load 1.15 0.51 0.44 exit 1 seconds 129 d9c860bce340ac664f034670a39d7e4304aae598a97bb4386d9
cand 1 load 2.55 1.27 0.74 exit 1 seconds 142 376496ac874adc98609731fbd546ce3f9950622dcf4f09ee9c5
base 2 load 1.97 1.55 0.93 exit 1 seconds 132 2677a8d95edfeb071129efe594a32cb7e55752bfcbf67900ad5
cand 2 load 1.47 1.49 1.00 exit 1 seconds 131 b595ae5fda606263ac159f1639ef57ecd837091af8f34cb55c0
base 3 load 1.56 1.54 1.08 exit 1 seconds 123 e4c8e69b23880ad1d2759ff1a53b675e94866d53ed945367ad9
cand 3 load 1.62 1.60 1.16 exit 1 seconds 130 734c8c716767ace8e7c35df1c6d20c5a53ff4d1adab4cbe22a5
Sat Dec 26 03:27:43 UTC 2026
base {'mean': [937.66, 954.54, 898.65], 'quarter': [1355.0, 1404.0, 1215.0], 'forecast': [209.0, 212.0, 205.0], 'preview': [223.0, 219.0, 208.0], 'bytes': [None, None, None]}
cand {'mean': [1033.21, 945.01, 938.9], 'quarter': [1823.0, 1354.0, 1370.0], 'forecast': [197.0, 187.0, 184.0], 'preview': [239.0, 218.0, 204.0], 'bytes': [None, None, None]}
mean: 937.66 -> 945.01 +0.78% 
quarter: 1355.0 -> 1370.0 +1.11% 
forecast: 209.0 -> 187.0 -10.53% 
preview: 219.0 -> 218.0 -0.46% 
timed game exit 0
$ pnpm --filter @denovo/sim run run --seed DE-NOVO --months 120 --industry --checkpoints --profit --budgets
$ tsx bin/run.ts --seed DE-NOVO --months 120 --industry --checkpoints --profit --budgets
Replay DE-NOVO 2026-06-30-ba8e91da0b 24 a6683bd91722f854
Replay DE-NOVO 2026-06-30-ba8e91da0b 120 51a5881f26086403
State hash 51a5881f26086403
Net income in the quarter to June 2029, the game's month 36: $0.06M.
Budgets (game.json), on the game as it ends, as at a stage: forecast and preview each the middle of 5 runs, held to 1.5 times its budget:
  Slowest quarter-end month                                     1358 ms   budget 3000 ms, held to 4500 ms at a stage
  Mean month, every bank and county market                       923 ms   budget 1500 ms, held to 2250 ms at a stage
  A forecast of 24 months                                        200 ms   budget 150 ms, held to 225 ms at a stage
  A preview of a change (two forecasts of 12 months)             231 ms   budget 300 ms, held to 450 ms at a stage
  The save after 120 months                                     27.3 MB   budget 40.0 MB
Sat Dec 26 03:29:50 UTC 2026

[exited with code 0]
