/**
 * The daemon's sweep of session tokens (`tokenSweep`, the loop it forks; `tokenSweepOnce`, one pass): the record of a session token is
 * deleted once `tokenLife` says it has ended (its task settled, its run forgotten or called off), the same judgement a request asks
 * (`caller.verb.ts`), so no record is deleted that a session could still present. A token whose task is not filed yet, or not yet named
 * by its run's record, is kept. Woken when a run finishes and again after `TOKEN_SWEEP_EVERY`, the backstop for a try or a keeper
 * session that ended mid-run and for a run deleted by another process. A verb: each pass reads the store and the engine afresh and its
 * only memory is where the last page ended, which a restart loses at no cost but order; a record is deleted only where it is still the
 * one listed, so a restart halfway, or a second pass, deletes nothing twice.
 */
import { Duration, Effect, PubSub } from 'effect';
import { paced } from '../forget/prune/free.verb.ts';
import { RunId } from '../record/record.model.ts';
import type { Run } from '../record/record.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { EngineService, asked } from '../runtime-client.ts';
import { tokenLife, tokenRunOf, tokenTaskOf, type TokenRun, type TokenTask } from './token.ts';
import { TokenDoor, type TokenFiled } from './token.store.ts';

/** The most tokens one pass judges: a store with many is swept over as many passes as that takes. */
export const TOKENS_A_SWEEP = 200;

/** The sweep's backstop: a token whose session ended goes within this of its end, where no run's end woke the sweep. */
export const TOKEN_SWEEP_EVERY = '1 minute' satisfies Duration.Input;

/** What the sweeps of one daemon remember: the digest the last page ended at, null where the next starts from the first. */
export type TokenSweepMemory = { after: string | null };

/** What a daemon's sweep remembers when it starts: nothing. */
export const freshTokenSweepMemory = () => ({ after: null }) satisfies TokenSweepMemory as TokenSweepMemory;

/**
 * One pass: the next `limit` tokens after where the last pass ended, each judged by `tokenLife` against its run's record, read once
 * for all its tokens, and the engine's view of its task, asked once for every task the runs leave undecided; those that have ended are
 * deleted in one transaction. A token whose record does not decode, whose run's record does not read, or whose task's journal does not
 * read, is kept. Answers how many it judged and how many it deleted.
 * @param memory Where the last pass ended; moved on by this one.
 * @param limit The most tokens it judges.
 */
export const tokenSweepOnce = Effect.fn('tokenSweepOnce')(function* (memory: TokenSweepMemory, limit: number = TOKENS_A_SWEEP) {
  const door = yield* TokenDoor;
  const page = yield* door.tokens.page(memory.after, limit);
  memory.after = page.length < limit ? null : (page[page.length - 1]?.digest ?? null);
  const tokens = page.flatMap((p) => (p.record === null ? [] : [{ digest: p.digest, revision: p.revision, record: p.record }]));
  const runs = new Map<string, Run | undefined | 'unread'>();
  const runDoor = yield* RunDoor;
  for (const id of new Set(tokens.flatMap((t) => (t.record.run === null ? [] : [t.record.run])))) {
    let unread = false;
    const run = yield* runDoor.runs.find(RunId.read(id), () => {
      unread = true;
    });
    runs.set(id, unread ? 'unread' : run);
  }
  const runOf = (record: TokenFiled) => {
    const run = record.run === null ? undefined : runs.get(record.run);
    return run === 'unread' ? undefined : (tokenRunOf(record, run) satisfies TokenRun);
  };
  const judged = tokens.flatMap((t) => {
    const run = runOf(t.record);
    return run === undefined ? [] : [{ ...t, run }];
  });
  const asking = [
    ...new Set(judged.filter((t) => tokenLife(t.run, { filed: false, settled: false }) !== 'ended').map((t) => t.record.task)),
  ];
  const listed = asking.length > 0 ? yield* asked('list', (yield* EngineService).list(asking)) : { views: [], unreadable: [] };
  const views = new Map(listed.views.map((v) => [v.id, v]));
  const unreadable = new Set(listed.unreadable.map((u) => u.taskId));
  const lives = judged.flatMap((t) => {
    if (unreadable.has(t.record.task)) return [];
    const view = views.get(t.record.task);
    const task = (view === undefined ? { filed: false, settled: false } : tokenTaskOf(view.state)) satisfies TokenTask;
    return [{ digest: t.digest, revision: t.revision, life: tokenLife(t.run, task) }];
  });
  const removed = yield* door.tokens.remove(lives.filter((t) => t.life === 'ended'));
  if (removed > 0) yield* Effect.logInfo(`removed ${removed} session tokens whose sessions ended`);
  yield* Effect.annotateCurrentSpan({ judged: page.length, removed, pending: lives.filter((t) => t.life === 'pending').length });
  return { judged: page.length, removed };
});

/**
 * The sweep for as long as the daemon runs: a pass woken by a run's end (`finished`, a name published to it) and again after
 * `TOKEN_SWEEP_EVERY` (`paced`), and again after the floor while a whole batch removed something, so a backlog clears a batch at a time.
 * @param finished The hub the run controller publishes a finished run to; left out, the timer alone wakes it.
 */
export const tokenSweep = (finished?: PubSub.PubSub<string>) => {
  const memory = freshTokenSweepMemory();
  return paced(() => tokenSweepOnce(memory), {
    every: TOKEN_SWEEP_EVERY,
    again: (answered) => answered.judged === TOKENS_A_SWEEP && answered.removed > 0,
    words: 'The session tokens of ended sessions could not be removed this sweep',
    ...(finished === undefined ? {} : { wakes: { hub: finished, under: [''] } }),
  });
};
