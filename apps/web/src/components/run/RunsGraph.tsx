import { useQueries } from '@tanstack/react-query';
import { useState } from 'react';
import { runViewOf, type RunView, type UnjudgedRun } from '@/lib/api/judged';
import { troubleLine, troubleOf } from '@/lib/api/read';
import { readGone, runObjectQuery, stepTriesQuery } from '@/lib/api/run';
import { stepStamp } from '@/lib/lifecyclePath';
import { neededOf, partsListed, sceneOf, type GraphRun, type GraphScene, type PartListed, type UnreadRun } from '@/lib/runsGraph';
import { RunsGraphCanvas } from './RunsGraphCanvas';
import type { FoldParts } from './runsGraphDrawn';
import { RunsGraphLoading } from './RunsGraphLoading';

/** What a fold says where the closeout that should hold its parts has none this board reads. */
const NO_LIST = 'The closeout that names these parts holds no list of them.';

/** The lists of one fold as one, the numbers of each going on from the one before. */
const joined = (lists: ReadonlyArray<readonly PartListed[]>) =>
  lists.reduce<readonly PartListed[]>(
    (all, list) => [...all, ...list.map(({ title, after }) => ({ title, after: after.map((one) => one + all.length) }))],
    [],
  );

/** The parts of each fold of `asked`, by its id: read from the last closeout of the step that makes their list. */
function useParts(scene: GraphScene, asked: ReadonlySet<string>) {
  const folds = scene.folds.filter((fold) => asked.has(fold.id));
  const lists = folds.flatMap((fold) => {
    const steps = scene.runs.find((run) => run.id === fold.of)?.run?.steps ?? [];
    return fold.lists.map(({ maker, field }) => ({ fold, field, step: steps.find((step) => step.name === maker) }));
  });
  const made = lists.flatMap(({ fold, step }) => (step ? [{ run: fold.of, step }] : []));
  const reads = useQueries({ queries: made.map(({ run, step }) => stepTriesQuery(run, step.name, stepStamp(step))) });
  const partsOf = ({ field, step }: (typeof lists)[number]) => {
    const read = step && reads[made.findIndex((one) => one.step === step)];
    if (!read) return { trouble: NO_LIST } satisfies FoldParts;
    if (!read.data) return read.failureReason ? { trouble: troubleLine('the parts to come', read.failureReason) } : ('reading' as const);
    return partsListed(read.data.filter((one) => one.closeout !== null).at(-1)?.closeout?.output[field]) ?? { trouble: NO_LIST };
  };
  return Object.fromEntries(
    folds.map(({ id }) => {
      const own = lists.filter(({ fold }) => fold.id === id).map(partsOf);
      const read = own.filter((one) => Array.isArray(one)) as ReadonlyArray<readonly PartListed[]>;
      const other = own.find((one) => one !== 'reading' && !Array.isArray(one)) ?? own.find((one) => one === 'reading');
      return [id, other ?? joined(read)] as const;
    }),
  ) satisfies Record<string, FoldParts>;
}

/**
 * The runs in flight as a graph: the `open` runs of the page, and the runs they name that are not among them, each read by its name, one
 * that is gone left out and one that cannot be read drawn with why. Its tools are drawn in `tools`. The first draw waits for those reads;
 * a run named later joins once it has answered, and one whose read failed says so while it is tried again. Which parts to come are open is
 * held here, and their titles are read once they first are.
 */
export function RunsGraph({ open, asOf, tools }: { open: ReadonlyArray<GraphRun | UnjudgedRun>; asOf: Date; tools: Element | null }) {
  const needed = neededOf(open);
  const reads = useQueries({ queries: needed.map((id) => runObjectQuery(id)) });
  const [begun, setBegun] = useState(false);
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set());
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const unfold = (next: ReadonlySet<string>) => {
    setUnfolded(next);
    setAsked(new Set([...asked, ...next]));
  };
  const named = needed.flatMap<RunView | UnreadRun>((id, at) => {
    const { data, failureReason: error } = reads[at];
    if (data) return [runViewOf(data)];
    return error && !readGone(error) ? [{ id, unread: troubleOf(error).words } satisfies UnreadRun] : [];
  });
  const scene = sceneOf(open, named);
  const parts = useParts(scene, asked);
  const ready = begun || reads.every((read) => !read.isPending || read.failureCount > 0);
  if (ready && !begun) setBegun(true);
  if (!ready) return <RunsGraphLoading />;
  return <RunsGraphCanvas scene={scene} asOf={asOf} tools={tools} unfolded={unfolded} parts={parts} onUnfold={unfold} />;
}
