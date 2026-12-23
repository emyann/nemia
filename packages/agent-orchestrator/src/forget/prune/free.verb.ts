/**
 * The daemon's retention of worktrees: a run that is finished — merged, or cancelled — has its worktrees removed with no person's act
 * (`freeOnce`, one sweep; `free`, the loop the daemon forks). It is `nemia prune <id> --yes` with no flag, asked of each finished run:
 * the same judgement (`judging`), sizing (`sized`) and removal (`freeing`), so what a person's prune keeps is kept and what it refuses
 * is refused. Each sweep first ends what a finished run's sessions left running (`endLeftBehind`), the backstop behind the runtime, and
 * leaves a worktree another process works in. A verb: it reads the runs a pass answered, this user's processes and the disk on
 * every sweep, and carries nothing a restart must not lose.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Clock, type Duration, Effect, Exit, PubSub } from 'effect';
import { setting } from '../../config/config.store.ts';
import { paced, whyOf } from '../../pace/paced.verb.ts';
import { dropEmpty, freedByRepo, judging, resolved, sized, type Judged, type Sized } from './prune.verb.ts';
import {
  freeable,
  freedLine,
  freeSaid,
  freeTurn,
  heldWords,
  pruneLines,
  untakenOf,
  untakenWords,
  type Answered,
  type Pruning,
} from './prune.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { endLeftBehind, LEFT_GRACE } from './left-behind.verb.ts';
import { RunDoor } from '../../runs/runs.store.ts';
import { RunId } from '../../record/record.model.ts';
import type { FreeJudged } from '../../../contracts/free-turn.contract.ts';
import type { DepsSeen } from '../../../contracts/deps-idle.contract.ts';
import { clearIdleDeps } from './deps.verb.ts';

/** The sweep's pace when it is given none. */
const FREE_EVERY: Duration.Input = '5 seconds';

/** The most runs one sweep judges, and so frees: a store with many finished runs is freed over as many sweeps as that takes. */
export const FREE_A_SWEEP = 4;

/**
 * How long a judgement of a run left stands, whatever its stamp says: the backstop for what no write of the store reports, a merge on
 * the base or a person cleaning a worktree. A run left is judged again at once when its stamp moves, and else after this.
 */
export const FREE_AGAIN = 10 * 60 * 1000;

/**
 * What the sweeps of one daemon remember: each candidate judged and not freed, with the stamp of its run and the time it was judged
 * (`left`), which a sweep reads to leave a judgement that still stands alone (`freeTurn`), and what was last said of each run left
 * (`said`), to say a thing once, and since when each resting run's dependencies have waited to be cleared (`resting`,
 * `deps.verb.ts`). Lost at a restart, every candidate is judged again and each standing refusal said once more.
 */
export type FreeMemory = { left: Map<string, FreeJudged>; said: Map<string, string>; resting: Map<string, DepsSeen> };

/** What a daemon's sweeps remember when it starts: nothing. */
export const freshFreeMemory = () => ({ left: new Map(), said: new Map(), resting: new Map() }) satisfies FreeMemory;

/** What one sweep did: each run it freed, as its prune answered, and each line it said of a run it left. */
type Freed = { readonly freed: readonly Pruning[]; readonly said: readonly string[] };

/** One candidate judged: ready, with what its removal frees; or left, with what is to be said of it, if anything. */
type Swept = { readonly id: string; readonly ready: Sized } | { readonly id: string; readonly words: string | null };

/** What is to be said of a run the judgement left: nothing of one with nothing listed, whose empty folder goes; else `freeSaid`. */
function leftWords(home: string, id: string, judged: Exclude<Judged, { ready: unknown }>) {
  if (judged.pruning.kind === 'nothing') {
    dropEmpty(resolved(path.join(home, 'worktrees', id)));
    return null;
  }
  return freeSaid(judged.facts, judged.pruning.refusal ?? pruneLines(judged.pruning).join(' '));
}

/** One candidate judged as `nemia prune <id>` judges it, and sized when it is ready; a judgement that failed is its words. */
const swept = Effect.fnUntraced(function* (id: string) {
  const home = yield* StoreRoot;
  const exit = yield* Effect.exit(
    Effect.gen(function* () {
      const judged = yield* judging(id);
      const done: Swept = 'ready' in judged ? { id, ready: yield* sized(judged.ready) } : { id, words: leftWords(home, id, judged) };
      return done;
    }),
  );
  const done: Swept = Exit.isSuccess(exit) ? exit.value : { id, words: whyOf(exit.cause) };
  return done;
});

/** A group of one repository's runs after its removal: what was done with each; one that failed leaves each as it was, in its words. */
function freedTogether({ group, exit }: { group: readonly Sized[]; exit: Exit.Exit<readonly Pruning[], unknown> }) {
  if (Exit.isSuccess(exit)) return exit.value satisfies readonly Pruning[];
  const why = whyOf(exit.cause);
  return group.map(
    (r) => ({ id: r.run.id, kind: 'refused', refusal: why, worktrees: [], left: [] }) satisfies Pruning,
  ) satisfies readonly Pruning[];
}

/** What is to be said of a run after its removal: nothing when every worktree went, else each line of what was left. */
const afterWords = (p: Pruning) => {
  if (p.kind !== 'pruned') return p.refusal ?? null;
  return p.left.length
    ? pruneLines({ ...p, worktrees: [] })
        .slice(1)
        .join(' ')
    : null;
};

/** The memory without what it holds of a run that is no candidate any more, nor left untaken: freed, or no longer finished. */
function forgotten(memory: FreeMemory, candidates: readonly string[]) {
  const standing = new Set(candidates);
  for (const id of memory.left.keys()) if (!standing.has(id)) memory.left.delete(id);
  for (const id of memory.said.keys()) if (!standing.has(id)) memory.said.delete(id);
}

/** Each run left said in a warning, unless its words are those last said of it; one with nothing to say is said afresh next time. */
const saidOnce = Effect.fnUntraced(function* (left: ReadonlyArray<{ id: string; words: string | null }>, memory: FreeMemory) {
  const said: string[] = [];
  for (const { id, words } of left) {
    if (words === null) memory.said.delete(id);
    else if (memory.said.get(id) !== words) {
      memory.said.set(id, words);
      const line = `${id}  not freed: ${words}`;
      said.push(line);
      yield* Effect.logWarning(line).pipe(Effect.annotateLogs({ run: id }));
    }
  }
  return said;
});

/**
 * One sweep over what the latest pass answered (`answers`), given what this daemon's sweeps remember (`memory`). First, whatever the
 * store keeps, each process of a run the pass found at rest, succeeded or cancelled, that its sessions left running is ended — SIGTERM,
 * then SIGKILL once the grace given (`LEFT_GRACE`) has passed — and said on the feed, a line a run (`endLeftBehind`): ending them frees
 * nothing. Then nothing more, where the store keeps its worktrees (`keepsWorktrees`). Else:
 *
 * - the candidates are the runs the pass found at rest, succeeded or cancelled (`freeable`), whose folder `worktrees/<id>` is on disk;
 *   no other run is asked anything, of its place or of the engine;
 * - a candidate whose worktree another process works in (a person's shell, another run's session) is left this sweep, and said once
 *   while the same processes hold it (`heldWords`): it is not judged, so nothing is removed under a process at work;
 * - the sweep takes `FREE_A_SWEEP` of them not judged yet, or, once every one was, the one whose judgement no longer stands: a run left
 *   keeps its judgement while its stamp (`runs.stamp()`) is the one it was judged at and `FREE_AGAIN` has not passed, and costs no
 *   judgement, no `inventory` and no walk (`freeTurn`);
 * - each is judged as `nemia prune <id>` judges it, with no flag (`judging`), and sized when ready (`sized`), side by side;
 * - those ready are removed by one `remove` a repository (`freedByRepo`), repositories side by side;
 * - each run freed is said (`freedLine`), and a run left is said once while its words stand (`freeSaid`): a held, off-branch or
 *   changed worktree, a place that did not answer, a worktree git would not remove;
 * - a finished run the pass did not find at rest for a reason only a person ends (`untaken`: held, or a record that froze no
 *   workflow), its folder on disk, is said once while its words stand (`untakenWords`), and nothing is asked of its place.
 *
 * Level-triggered: a run freed has no folder left and is no candidate; one that is not freed is judged again on a later sweep once
 * what it read moved or the backstop came, by what the store and the place say then.
 */
export const freeOnce = Effect.fn('freeOnce')(function* (
  answers: readonly Answered[],
  memory: FreeMemory,
  grace: Duration.Input = LEFT_GRACE,
) {
  const home = yield* StoreRoot;
  const keeps = yield* setting('keepWorktrees');
  const candidates = keeps ? [] : freeable(answers).filter((id) => fs.existsSync(path.join(home, 'worktrees', id)));
  const { ended, holds } = yield* endLeftBehind(answers, candidates, grace);
  yield* Effect.annotateCurrentSpan({ ended: [...ended.values()].flat().length });
  if (keeps) return { freed: [], said: [] } satisfies Freed;
  const heldLeft = candidates.flatMap((id) => {
    const ps = holds.get(id);
    return ps ? [{ id, words: heldWords(ps, path.join(home, 'worktrees', id)) }] : [];
  });
  const untakenLeft = answers.flatMap((a) => {
    const why = untakenOf(a);
    return why && fs.existsSync(path.join(home, 'worktrees', a.run.id)) ? [{ id: a.run.id, words: untakenWords(a.run, why) }] : [];
  });
  forgotten(memory, [...candidates, ...untakenLeft.map((u) => u.id)]);
  const door = (yield* RunDoor).runs;
  const stamps = new Map<string, string | undefined>();
  for (const id of candidates) stamps.set(id, yield* door.stamp(RunId.read(id)));
  const now = yield* Clock.currentTimeMillis;
  const turn = freeTurn(
    candidates.filter((id) => !holds.has(id)).map((id) => ({ id, stamp: stamps.get(id) ?? null, judged: memory.left.get(id) ?? null })),
    FREE_A_SWEEP,
    now,
    FREE_AGAIN,
  );
  const judged = yield* Effect.forEach(turn, swept, { concurrency: FREE_A_SWEEP });

  const ready = judged.flatMap((j) => ('ready' in j ? [j.ready] : []));
  const removed = (yield* freedByRepo(ready, FREE_A_SWEEP)).flatMap(freedTogether);

  const freed = removed.filter((p) => p.kind === 'pruned' && p.worktrees.length > 0);
  for (const id of turn) memory.left.set(id, { stamp: stamps.get(id) ?? null, at: now });
  for (const p of freed) memory.left.delete(p.id);
  const left = [
    ...untakenLeft,
    ...heldLeft,
    ...judged.flatMap((j) => ('words' in j ? [j] : [])),
    ...removed.map((p) => ({ id: p.id, words: afterWords(p) })),
  ];
  for (const p of freed) yield* Effect.logInfo(freedLine(p)).pipe(Effect.annotateLogs({ run: p.id }));
  const said = yield* saidOnce(left, memory);
  yield* Effect.annotateCurrentSpan({
    candidates: candidates.length,
    untaken: untakenLeft.length,
    held: heldLeft.length,
    judged: turn.length,
    freed: freed.length,
  });
  return { freed, said } satisfies Freed;
});

/**
 * The retention, for as long as the daemon runs: a sweep (`freeOnce`), then the clearing of resting runs' dependencies (`clearIdleDeps`,
 * which reaches besides the finished runs out of the working set, their rows closed or not), over what `answers` gives then — the runs the
 * working set holds, which a finished run stays among until its worktrees are freed — woken when a run reaches finished (`finished`, which
 * the run controller publishes to) and again after `FREE_EVERY` (`paced`), whichever comes first. Each run it freed is said to `settled`,
 * which the run controller reads to let the run leave the working set.
 * @param answers What the working set holds of each run, read again at each sweep.
 * @param finished Where the daemon says a run reached finished; none where the sweep runs on its timer alone.
 * @param settled Where the sweep says it freed a run's worktrees; none where nothing reads it.
 */
export const free = (answers: () => readonly Answered[], finished?: PubSub.PubSub<string>, settled?: PubSub.PubSub<string>) => {
  const memory = freshFreeMemory();
  return paced(
    () =>
      Effect.suspend(() => {
        const asked = answers();
        return freeOnce(asked, memory).pipe(
          Effect.tap(({ freed }) =>
            settled ? Effect.forEach(freed, (p) => PubSub.publish(settled, p.id), { discard: true }) : Effect.void,
          ),
          Effect.tap(() =>
            clearIdleDeps(asked, memory).pipe(
              Effect.catchCause((cause) =>
                Effect.logWarning(
                  `The dependencies of resting runs could not be cleared this sweep: ${whyOf(cause)}; the next sweep tries again, or set WF_KEEP_WORKTREES=1 to keep them`,
                ),
              ),
            ),
          ),
        );
      }),
    {
      every: FREE_EVERY,
      words: 'The worktrees of finished runs could not be freed this sweep',
      ...(finished ? { wakes: { hub: finished, under: [''] } } : {}),
    },
  );
};
