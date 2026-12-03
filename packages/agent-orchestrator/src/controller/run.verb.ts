/**
 * The run controller: the daemon's main loop. It owns the Runs and the approved Proposals: each pass advances every run (`tickRun`) with
 * the proposals pass given to it (`withProposalsPass`), and writes each run's record, its status record (`/registry/runstatus/<id>`)
 * and a proposal's phase. Its pace is the daemon's interval (`nemia up [ms]`, `DEFAULT_EVERY_MS`).
 *
 * The lease before a pass and the daemon's write-down after it are the daemon's own, handed in, so `up` still owns the lease and the log.
 *
 * A verb: it reaches the runtime through the client, by `tickRun` (`tick/tick.verb.ts`); run by `up` (`daemon/up.verb.ts`).
 */
import { Effect, type Duration } from 'effect';
import { tickRun, type Pass } from '../tick/tick.verb.ts';
import { withProposalsPass } from '../apply/pass.verb.ts';

/**
 * The run controller, for as long as it runs: `beforePass`, a pass, `afterPass` on what it did, then `every` of sleep. It ends when
 * `beforePass` fails.
 * @param every How long it waits between two passes.
 * @param options What each pass is given (`TickOptions`: the repository, the quota, the disk and the readiness it reads).
 * @param beforePass Run before each pass; its failure ends the loop (the daemon's check that it still holds the store).
 * @param afterPass Run after each pass, given what the pass did (the daemon's write-down).
 */
export const runController = <E>(
  every: Duration.Input,
  options: Parameters<typeof tickRun>[0],
  beforePass: Effect.Effect<void, E>,
  afterPass: (pass: Pass) => Effect.Effect<void>,
) =>
  Effect.forever(
    Effect.gen(function* () {
      yield* beforePass;
      const pass = yield* withProposalsPass(tickRun(options));
      yield* afterPass(pass);
      yield* Effect.sleep(every);
    }),
  );
