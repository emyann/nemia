import { useQueries } from '@tanstack/react-query';
import { useState } from 'react';
import { runViewOf, type RunView, type UnjudgedRun } from '@/lib/api/judged';
import { troubleOf } from '@/lib/api/read';
import { readGone, runObjectQuery } from '@/lib/api/run';
import { neededOf, sceneOf, type GraphRun, type UnreadRun } from '@/lib/runsGraph';
import { Skeleton } from 'ui/ds';
import { Reading } from 'ui/parts';
import { RunsGraphCanvas } from './RunsGraphCanvas';

/** What stands in for the graph while it or the runs it names are on their way. */
export function RunsGraphLoading() {
  return (
    <Reading label="Loading the graph…" className="flex min-h-[26rem] flex-1 flex-col">
      <Skeleton shape="rectangle" className="flex-1" />
    </Reading>
  );
}

/**
 * The runs in flight as a graph: the `open` runs of the page, and the runs they name that are not among them, each read by its name, one
 * that is gone left out and one that cannot be read drawn with why. Its tools are drawn in `tools`. The first draw waits for those reads;
 * a run named later joins once it has answered, and one whose read failed says so while it is tried again.
 */
export function RunsGraph({ open, asOf, tools }: { open: ReadonlyArray<GraphRun | UnjudgedRun>; asOf: Date; tools: Element | null }) {
  const needed = neededOf(open);
  const reads = useQueries({ queries: needed.map((id) => runObjectQuery(id)) });
  const [begun, setBegun] = useState(false);
  const ready = begun || reads.every((read) => !read.isPending || read.failureCount > 0);
  if (ready && !begun) setBegun(true);
  if (!ready) return <RunsGraphLoading />;
  const named = needed.flatMap((id, at): ReadonlyArray<RunView | UnreadRun> => {
    const { data, failureReason: error } = reads[at]!;
    if (data) return [runViewOf(data)];
    return error && !readGone(error) ? [{ id, unread: troubleOf(error).words } satisfies UnreadRun] : [];
  });
  return <RunsGraphCanvas scene={sceneOf(open, named)} asOf={asOf} tools={tools} />;
}
