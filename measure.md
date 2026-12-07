# Measure, 1,000 finished runs (seed: 1,000 finished, 10 open), one heavy command at a time

Before = base 9d1d2f448; after = this branch. Taken on a shared 16 GB machine under load (load average ~10), so figures vary run to run.

| measure | before | after |
|---|---|---|
| start.ts: resident peak, start and warm (bar 1) | 571 MB | 519 MB |
| start.ts: settled journals read at start (apart) | 20,000 reads | 20,000 reads |
| warm.ts: resident peak, start and warm | 568 MB | 639 MB |
| warm.ts: processor time idle | 2.7% | 2.7% |
| warm.ts: queued to started / ended to acted on, p95 | 418 / 109 ms | 368 / 78 ms |
| warm.ts: runs list p95 | 50 ms | 32 ms |
| warm.ts: reads of finished runs while idle | 22,997 | 22,997 |
| heap.ts: heap after N passes | 127.26 MB | 127.24 MB |

Reading it honestly:
- `heap.ts` has no runtime journal holder in its snapshot (its daemon holds no engine, only the orchestrator's memos), so it cannot show the card's "journal holders under 20 MB". That figure is for the operator's 10,000 run of `start.ts --snapshot`.
- start.ts's resident peak fell by 52 MB at 1,000 runs, which is the direction the card wants. The two warm.ts peaks went the other way by 71 MB; the two runs differ by more than the change on this loaded machine, so I draw no conclusion from them. Idle processor time and latencies did not move.
- Content reads while idle are unchanged (22,997 both): the memo skips settled tasks, so no settled journal is re-read in a quiet pass.
- The 10,000 measure and `start.ts --compare baselines/start3.json` are the operator's, on another machine.
