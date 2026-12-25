/**
 * The frame's side sheet for a step of a workflow: what its node on the workflow's canvas says, in a bar beside it — what it runs on,
 * its keys, and the steps it waits on — read from the workflows listed in the place the page under it is read in, the address's `factory`
 * and `repo` (`listPlace`). Its page, which Open visits, has what it is told and its keys explained.
 */
import { usePagePlace } from '@/components/nav/useSeat';
import { useQuery } from '@tanstack/react-query';
import { factoriesQuery } from '@/lib/api/factories';
import { fromMatches, workflowsInQuery, type WorkflowRow } from '@/lib/api/workflows';
import { fromWord, listPlace, type ListPlace } from '@/lib/factories';
import { BarPanel } from '../frame/BarPanel';
import { runsOn, specLines, SpecValue } from './StepNode';
import { Reading, ReadingLines } from '@/components/look';
import { Skeleton } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * The bar for the step `step` of the workflow `workflow` read from `from`, titled by the step's name, saying whose workflow it is under the
 * title. In a named factory it shows the folder the api lists there, never another of the same name. While the factories or the workflows
 * are read it says so; a read that failed, a factory that lists nowhere, and a workflow or a step the api lists none by, are each said in
 * the bar, which stays open until a person closes it.
 */
export function SpecBar({ from, workflow, step }: { from: WorkflowRow['from']; workflow: string; step: string }) {
  const address = usePagePlace();
  const factories = useQuery(factoriesQuery);
  const where: ListPlace | null =
    listPlace(address, []).kind === 'every' ? { kind: 'every' } : factories.data ? listPlace(address, factories.data) : null;
  const listed = where?.kind === 'every' || where?.kind === 'in';
  const workflows = useQuery({ ...workflowsInQuery(where?.kind === 'in' ? where.place : null), enabled: listed });
  const listing = listed ? workflows.data?.find((w) => fromMatches(w.from, from) && w.name === workflow) : undefined;
  return (
    <BarPanel
      title={<span className="break-all">{step}</span>}
      description={
        <span className="break-all">
          a step of <span className="font-mono">{workflow}</span> · {fromWord(from, address.factory)}
        </span>
      }
    >
      <div data-spec-bar={`${from}/${workflow}/${step}`} className="space-y-5">
        {listing ? (
          <SpecBody listing={listing} step={step} />
        ) : where && !listed ? (
          <Nowhere where={where} />
        ) : (
          <Unread workflow={workflow} error={factories.error ?? workflows.error} read={listed && workflows.data !== undefined} />
        )}
      </div>
    </BarPanel>
  );
}

/** What the bar holds where the address's factory lists no workflows: why, or that it reads on one of its repositories, none named. */
function Nowhere({ where }: { where: ListPlace }) {
  return (
    <p data-unplaced className="text-body-medium text-yours">
      {where.kind === 'refused'
        ? where.why
        : where.kind === 'pick'
          ? `${where.factory} works on ${where.repos.length} repositories. Pick one.`
          : null}
    </p>
  );
}

/**
 * What the bar holds for a workflow not shown yet: why the read failed, `error`; that no workflow is named `workflow` once `read`; else
 * that it reads.
 */
function Unread({ workflow, error, read }: { workflow: string; error: Error | null; read: boolean }) {
  if (error) return <ReadTrouble what="the workflows" error={error} />;
  if (read) return <p className="text-body-medium text-yours">No workflow is named {workflow}.</p>;
  return (
    <Reading label="Reading the workflows…" className="flex flex-col gap-4">
      <Skeleton className="w-40 text-title-medium" />
      <ReadingLines widths={['w-full', 'w-5/6', 'w-3/4', 'w-1/2']} className="text-body-medium" />
    </Reading>
  );
}

/**
 * What the bar holds for the step `step` of `listing`: what it runs on (`runsOn`); its keys as its node lists them (`specLines`), each
 * written whole, the tools by name where the node counts them; and the steps it waits on, the source of each `after` edge into it in the
 * workflow's order, or that it waits on none. Where it has no such step, or the workflow does not read, it says so.
 */
export function SpecBody({ listing, step: name }: { listing: WorkflowRow; step: string }) {
  const step = listing.steps.find((s) => s.name === name);
  if (listing.error)
    return (
      <p className="text-body-medium text-failure">
        {listing.name} does not read as a workflow: {listing.error}
      </p>
    );
  if (!step)
    return (
      <p className="text-body-medium text-yours">
        {listing.name} has no step named {name}.
      </p>
    );
  const sources = new Set(
    listing.graph.edges.filter((e) => (e.kind === 'after' || e.kind === 'route') && e.to === name).map((e) => e.from),
  );
  const waits = listing.steps.map((s) => s.name).filter((s) => sources.has(s));
  return (
    <>
      <section aria-label="Runs on" className="space-y-1">
        <h3 className="text-label-medium text-on-surface-variant">Runs on</h3>
        <p className="font-mono" data-runs-on>
          {runsOn(step.spec)}
        </p>
      </section>
      <section aria-label="Keys" className="space-y-1">
        <h3 className="text-label-medium text-on-surface-variant">Keys</h3>
        <dl className="space-y-1">
          {specLines(step.spec).map(([label, value, whole = value]) => (
            <div key={label} className="flex min-w-0 gap-2">
              <dt className="w-16 shrink-0 text-on-surface-variant">{label}</dt>
              <dd className="min-w-0 font-mono break-words">
                <SpecValue label={label} value={whole} spec={step.spec} />
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-label="Waits on" className="space-y-1">
        <h3 className="text-label-medium text-on-surface-variant">Waits on</h3>
        <p data-waits-on>{waits.length ? <span className="font-mono">{waits.join(', ')}</span> : 'nothing: it starts first'}</p>
      </section>
    </>
  );
}
