/**
 * The frame's side sheet for the runs waiting on you, which the Runs page opens under what waits on you: each run, across every
 * factory, that waits on a person as the api answers it (`bellRows`), oldest first, with its factory and what it waits for, a link to its
 * run's page at its gate, and under it why it is blocked (`WaitReason`). They are the whole machine's, not a page's, so the
 * bar has no Open (`barOpens`).
 */
import { useQuery } from '@tanstack/react-query';
import { openRunsQuery } from '@/lib/api/runs';
import { bellHash, bellRows, type BellRow } from '@/lib/bell';
import { RouteLink } from '../agent/AgentParts';
import { SentWord } from '../gate/SentAsk';
import { WaitReason } from './WaitReason';
import { FactoryTag } from '../factory/FactoryTag';
import { BarPanel } from '../frame/BarPanel';
import { Moving, MovingGroup, Reading, RollingCount, useArrivals, useEmptied } from '@/components/look';
import { Skeleton } from '@/components/ui/ds';
import { troubleOf } from '@/lib/api/read';
import { cn } from '@/lib/utils';
import { focusRing } from '@/components/ui/ds/utils';

/**
 * One run waiting on you: its title, its factory and what it waits for, a link to its run's page at its gate, or at its top for none, and
 * under the link what blocks it, whose fold is no part of it; its yellow edge at its left, drawn down where it newly `arrives`. Once its
 * answer is sent it says `sent` with the look's wait before it, and has no yellow, until the run picks it up.
 */
function WaitingRow({ row, arrives }: { row: BellRow; arrives: boolean }) {
  return (
    <Moving as="li" moved="row" data-wait-edge={row.sent ? undefined : ''} data-arrives={arrives ? '' : undefined}>
      <div className="border">
        <RouteLink
          to="/runs/$runId"
          params={{ runId: row.run }}
          search={{}}
          hash={bellHash(row)}
          data-waiting-run={row.run}
          className={cn('block space-y-1.5 p-3 hover:bg-surface-container-highest', focusRing())}
        >
          <span className="block truncate text-body-medium font-medium" title={row.title}>
            {row.title}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-small text-on-surface-variant">
            <FactoryTag name={row.factory} />{' '}
            {row.sent ? (
              <SentWord />
            ) : (
              <span data-waits-for data-wait-ring className="text-yours">
                {row.waitsFor.join(' · ')}
              </span>
            )}{' '}
            <span className="font-mono">{row.run}</span>
          </span>
        </RouteLink>
        {row.blocks.length > 0 && (
          <div className="px-3 pt-1 pb-3">
            <WaitReason blocks={row.blocks} />
          </div>
        )}
      </div>
    </Moving>
  );
}

/** How many runs wait on you, said in the bar's description, the count rolling as it changes. */
function CountWords({ count }: { count: number }) {
  return (
    <>
      <RollingCount value={count} /> {count === 1 ? 'run' : 'runs'}, across every factory
    </>
  );
}

/**
 * The runs waiting on you, read as the rail's count reads them (`openRunsQuery`): a row each, or a line saying nothing waits on you; a read
 * that failed says so, and one still on its way says that.
 */
export function WaitingBar() {
  const runs = useQuery(openRunsQuery());
  const rows = runs.data ? bellRows(runs.data.waiting) : null;
  const emptied = useEmptied(rows?.length ?? 0);
  const arrives = useArrivals(rows?.map((row) => row.run) ?? null);
  return (
    <BarPanel title="Waiting on you" description={rows ? <CountWords count={rows.length} /> : 'Across every factory'}>
      {rows ? (
        !emptied.drawn ? (
          <ul data-waiting className="space-y-2">
            <MovingGroup onExited={emptied.onExited}>
              {rows.map((row) => (
                <WaitingRow key={row.run} row={row} arrives={arrives(row.run)} />
              ))}
            </MovingGroup>
          </ul>
        ) : (
          <p data-waiting className="text-body-medium text-on-surface-variant">
            Nothing waits on you.
          </p>
        )
      ) : runs.error ? (
        <p className="text-body-medium">The runs could not be read: {troubleOf(runs.error).words}</p>
      ) : (
        <Reading label="Reading the runs…" className="flex flex-col gap-2">
          {[0, 1, 2].map((at) => (
            <Skeleton key={at} shape="rectangle" className="h-14" />
          ))}
        </Reading>
      )}
    </BarPanel>
  );
}
