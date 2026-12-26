4
6.18.44-fc-v5705
v24.24.0
Mem:           16087         584       14031          16        1806       15502
2026-12-26T03:44:01Z
root     15109  0.9  1.3 39650796 224248 ?     Rl   Dec25   5:11 /opt/claude-code/bin/claude --preload /home/claude/.claude/remote/spare.soc
root         1  0.3  0.0  68096 11240 ?        SLl  Dec25   2:00 /process_api --firecracker-init --addr 0.0.0.0:2024 --max-ws-buffer-size 32
root        15  0.0  0.0      0     0 ?        I    Dec25   0:17 [rcu_preempt]
root      2115  0.0  0.0      0     0 ?        I    03:35   0:00 [kworker/u16:7-iou_exit]
root     15101  0.0  0.2 1816072 45792 ?       Sl   Dec25   0:08 /usr/local/bin/environment-manager task-run --stdin --session cse_01LWh2jKf
Sat Dec 26 03:44:01 UTC 2026
base 1 load 1.40 0.90 0.84 exit 1 seconds 118 8b0f031645ccfaabc2f184773559590d261ea500d593a751a70
cand 1 load 1.43 1.09 0.92 exit 1 seconds 125 a875f6bb2f87e3c745381ea4f77733b48a63477aac034c2c57d
base 2 load 1.57 1.27 1.02 exit 1 seconds 116 c6cb855a48f5832112cceed52aa40bf5ac1a4fcc7c0f4bc8fc5
cand 2 load 1.45 1.36 1.08 exit 1 seconds 121 7969d526a6cdd8924be42f4acf687ceea87543b7a3b70b7a6dc
base 3 load 1.56 1.43 1.14 exit 1 seconds 119 0aead7d9966dfb6d8b12f9d5f118365db1a74b2a3e0301f192e
cand 3 load 1.82 1.55 1.21 exit 1 seconds 124 8cd72815b2a830059f19aa5defb6b85ab21136d6d25508369d7
Sat Dec 26 03:56:04 UTC 2026
base {'mean': [856.16, 845.29, 862.74], 'quarter': [1223.0, 1150.0, 1223.0], 'forecast': [181.0, 184.0, 191.0], 'preview': [214.0, 198.0, 209.0], 'bytes': [None, None, None]}
cand {'mean': [902.13, 889.23, 899.66], 'quarter': [1329.0, 1309.0, 1412.0], 'forecast': [186.0, 183.0, 188.0], 'preview': [204.0, 207.0, 211.0], 'bytes': [None, None, None]}
mean: 856.16 -> 899.66 +5.08% 
quarter: 1223.0 -> 1329.0 +8.67% 
forecast: 184.0 -> 186.0 +1.09% 
preview: 209.0 -> 207.0 -0.96% 
timed game exit 0
$ pnpm --filter @denovo/sim run run --seed DE-NOVO --months 120 --industry --checkpoints --profit --budgets
$ tsx bin/run.ts --seed DE-NOVO --months 120 --industry --checkpoints --profit --budgets
Replay DE-NOVO 2026-06-30-ba8e91da0b 24 a6683bd91722f854
Replay DE-NOVO 2026-06-30-ba8e91da0b 120 51a5881f26086403
State hash 51a5881f26086403
Net income in the quarter to June 2029, the game's month 36: $0.06M.
Budgets (game.json), on the game as it ends, as at a stage: forecast and preview each the middle of 5 runs, held to 1.5 times its budget:
  Slowest quarter-end month                                     1343 ms   budget 3000 ms, held to 4500 ms at a stage
  Mean month, every bank and county market                       899 ms   budget 1500 ms, held to 2250 ms at a stage
  A forecast of 24 months                                        205 ms   budget 150 ms, held to 225 ms at a stage
  A preview of a change (two forecasts of 12 months)             229 ms   budget 300 ms, held to 450 ms at a stage
  The save after 120 months                                     27.3 MB   budget 40.0 MB
Sat Dec 26 03:58:08 UTC 2026

[exited with code 0]
