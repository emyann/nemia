/**
 * The run controller: the daemon's main loop. It owns the Runs and the approved Proposals: each pass advances every run (`tickRun`) with
 * the proposals pass given to it (`withProposalsPass`), and writes each run's record, its status record (`/registry/runstatus/<id>`)
 * and a proposal's phase. Its backstop is the daemon's interval (`nemia up [ms]`, `DEFAULT_EVERY_MS`).
 *
 * It wakes on every key the store writes but its own status (`/registry/runstatus/`), which it alone writes: a run, a mark, a proposal, a
 * card, a level, a factory, a subscription. It passes again at once, after the floor, when the pass moved something (`passMoved`), so the
 * hand-off of a filed task — filed, admitted, started, a pass each (`tickRun`) — takes the floor between passes, not the backstop. Writes
 * from another process and the runtime's tasks settling reach it by the backstop alone.
 *
 * The lease before a pass and the daemon's write-down after it are the daemon's own, handed in, so `up` still owns the lease and the log.
 *
 * A verb: it reaches the runtime through the client, by `tickRun` (`tick/tick.verb.ts`); run by `up` (`daemon/up.verb.ts`).
 */
import { Effect, type Duration } from 'effect';
import type { PassMovedOf, PassMoves } from '../../contracts/pass-moved.contract.ts';
import { paced } from '../forget/prune/free.verb.ts';
import { AUDITEVENTS_PREFIX, RUNSTATUS_PREFIX } from '../runs/run-keys.ts';
import { tickRun, type Pass } from '../tick/tick.verb.ts';
import { withProposalsPass } from '../apply/pass.verb.ts';

/**
 * Whether the run controller passes again at once, after its floor: what `contracts/pass-moved.contract.ts` proves.
 * @public
 */
export const passMoved: PassMovedOf = ({ actions, admitted, filed, paused }) => actions > 0 || filed > 0 || (admitted > 0 && !paused);

/**
 * What a pass moved, as `passMoved` reads it: the runtime's actions and admitted tasks, the tasks the runs filed, and whether the store
 * was paused.
 * @param pass What the pass did and read.
 */
const movesOf = (pass: Pass) =>
  ({
    actions: pass.runtime?.actions ?? 0,
    admitted: pass.runtime?.admitted ?? 0,
    filed: pass.runs.reduce((n, r) => n + r.filed.length, 0),
    paused: pass.pause !== undefined,
  }) satisfies PassMoves;

/**
 * The run controller, for as long as it runs: `beforePass`, a pass, `afterPass` on what it did, then a wait for a write or `every`, and
 * no wait where the pass moved something. It ends when `beforePass` fails.
 * @param every The backstop: how long it waits for a write before it passes anyway.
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
  paced(
    () =>
      Effect.gen(function* () {
        yield* beforePass;
        const pass = yield* withProposalsPass(tickRun(options));
        yield* afterPass(pass);
        return pass;
      }),
    { every, wakes: { under: ['/registry/'], except: [RUNSTATUS_PREFIX, AUDITEVENTS_PREFIX] }, again: (pass) => passMoved(movesOf(pass)) },
  );
