import { Skeleton } from 'ui/ds';
import { Reading } from 'ui/parts';

/** What stands in for the graph while its code or the runs it names are on their way. */
export function RunsGraphLoading() {
  return (
    <Reading label="Loading the graph…" className="flex min-h-[26rem] flex-1 flex-col">
      <Skeleton shape="rectangle" className="flex-1" />
    </Reading>
  );
}
