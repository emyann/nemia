/**
 * A run that split a book in chapters and waits for them at its join, in the states the join's stories and tests draw: parts at work,
 * a part that only waits on a condition, a part that waits on the person, one that failed, one released, no part at all, and every part
 * done. Typed by `objects`, so a key the api adds or renames fails the typecheck here first.
 */
import { type Blocker, joinCountWords, type RunStepJoin } from 'objects';
import type { RunView } from '../../src/lib/api/judged.ts';
import { served } from './served.ts';

type Part = RunStepJoin['parts'][number];

const AT = '2026-11-15T17:30:00.000Z';

/** The part `chapter-<n>`, whose run is `chapter-<n>-r<n>`, standing as `over` says: still to start by default. */
const part = (n: number, over: Partial<Part> = {}) =>
  ({
    part: `chapter-${n}`,
    run: `chapter-${n}-r${n}`,
    standing: 'waiting',
    state: 'inFlight',
    needs: null,
    needsYou: false,
    on: null,
    ...over,
  }) as Part;

const done = (n: number) => part(n, { standing: 'succeeded', state: 'finished' });
const works = (n: number) => part(n, { on: 'work' });
const waitsOnACondition = (n: number) => part(n, { on: 'condition' });
const asks = (n: number) => part(n, { state: 'waiting', needsYou: true });

/** The run that waits at the join, which a stopped part's fixes may cancel. */
const WAITS = 'r-1';

/** Why the join asks about the part whose run `run` failed, and its fixes, as the api serves them. */
const stopped = (run: string, name: string) => {
  const of = { runId: { value: run } };
  return {
    reason: 'RunFailed',
    message: `${run}, started for part ${name}, failed, and a failed run does not succeed on its own.`,
    remedies: [
      { name: 'Try the failed run again', acts: [served({ command: 'retry', args: { ...of, step: { value: 'write' } } })] },
      { name: 'Go on without it', acts: [served({ command: 'release', args: of })] },
      {
        name: 'Cancel this run; its other parts keep running',
        acts: [served({ command: 'cancel', args: { runId: { value: WAITS } } })],
      },
    ],
    pressable: true,
  } satisfies Blocker;
};

const failed = (n: number) =>
  part(n, {
    standing: 'failed',
    state: 'finished',
    needsYou: true,
    blocker: stopped(`chapter-${n}-r${n}`, `chapter-${n}`),
  });
const released = (n: number) => part(n, { standing: 'released', state: 'finished' });

/** The join of `parts`, counted from them as the api counts it; passed at `passedAt` where it is. */
const joinOf = (parts: readonly Part[], passedAt: string | null = null) => {
  const counts = {
    done: parts.filter((one) => one.standing === 'succeeded').length,
    released: parts.filter((one) => one.standing === 'released').length,
    of: parts.length,
  };
  const needing = parts
    .filter((one) => one.needsYou)
    .map((one) => (one.standing === 'failed' ? `part ${one.part} failed (${one.run})` : `part ${one.part} waits on you itself (${one.run})`));
  return { split: 'split', ...counts, words: [joinCountWords(counts), ...needing].join('; '), parts: [...parts], passedAt } satisfies RunStepJoin;
};

/** The join in each state a story draws. */
export const JOINS = {
  waiting: joinOf([done(1), done(2), done(3), works(4), part(5)]),
  condition: joinOf([done(1), done(2), works(3), waitsOnACondition(4), part(5)]),
  oneMore: joinOf([done(1), done(2), done(3), done(4), works(5)]),
  asks: joinOf([done(1), done(2), done(3), asks(4), works(5)]),
  failed: joinOf([done(1), done(2), done(3), failed(4), works(5)]),
  released: joinOf([done(1), done(2), done(3), done(4), released(5)], AT),
  noPart: joinOf([], AT),
  done: joinOf([1, 2, 3, 4, 5].map(done), AT),
  many: joinOf(Array.from({ length: 15 }, (_, i) => (i < 12 ? done(i + 1) : works(i + 1)))),
};

/** The state of a join a story draws. */
export type JoinState = keyof typeof JOINS;

/** The graph of that run: a plan, the split that starts a run for each chapter, the join, and an edit of them all. */
export const JOIN_GRAPH = {
  roots: ['plan'],
  nodes: [
    { name: 'plan', kind: 'step' },
    { name: 'split', kind: 'workflow', workflow: 'chapter', forEach: 'plan.chapters' },
    { name: 'join', kind: 'join' },
    { name: 'edit', kind: 'step' },
  ],
  edges: [
    { from: 'plan', to: 'split', kind: 'after' },
    { from: 'split', to: 'join', kind: 'after' },
    { from: 'join', to: 'edit', kind: 'after' },
  ],
} satisfies RunView['graph'];

/** The codes a join stands at: waiting on its parts, asking about one that stopped, or passed. */
export const joinCodes = (join: RunStepJoin) => {
  if (join.passedAt !== null) return { phase: 'succeeded', reason: 'Succeeded', on: null } as const;
  return join.parts.some((one) => one.standing === 'failed')
    ? ({ phase: 'waiting', reason: 'AwaitingPart', on: null } as const)
    : ({ phase: 'pending', reason: 'Waiting', on: 'parts' } as const);
};

/** The join its run waits at (`RunStatus.joining`), null once it has passed. */
export const joiningOf = (join: RunStepJoin) => {
  if (join.passedAt !== null) return null;
  const { done: ended, released: let_go, of, words, parts } = join;
  return {
    step: 'join',
    done: ended,
    released: let_go,
    of,
    words,
    stopped: parts.filter((one) => one.standing === 'failed').map((one) => one.run),
    asking: parts.filter((one) => one.state === 'waiting').map((one) => one.run),
  };
};

/** What the split of a run whose join is `join` sent: a run for each part. */
export const sentOf = (join: RunStepJoin) => ({ runs: join.parts.map((one) => ({ part: one.part, run: one.run, at: AT })) });
