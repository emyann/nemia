import { useRef, type ReactNode } from 'react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { FactoryTags } from '../factory/FactoryTag';
import { RemoveWorkflow } from './RemoveWorkflow';
import { WorkflowBuilder } from './WorkflowBuilder';
import { WorkflowAside, WorkflowSteps } from './WorkflowSteps';
import { WorkflowCostLine } from './WorkflowCostLine';
import { Body } from './WorkflowBody';
import { WorkflowFiles } from './WorkflowFiles';
import { FromBadge, NoBuilder, Unplaced } from './WorkflowParts';
import { CutPress, Glyph, GraphMark, MarkLegend, pressStep } from '@/components/look';
import { factoriesQuery, factoryTriggersQuery, type Factory } from '@/lib/api/factories';
import {
  fromMatches,
  workflowQuery,
  workflowsInQuery,
  builtinWorkflowsQuery,
  workflowsQuery,
  type PagePlace,
  type Place,
  type WorkflowListing,
} from '@/lib/api/workflows';
import { specStep, barOf } from '@/lib/bar';
import { workflowKey } from '@/lib/inbox';
import { gatesOf } from '@/lib/stepTags';
import { startsOf } from '@/lib/triggers';
import { useBar } from '@/lib/useBar';
import { useFrameSize } from '@/lib/useFrameSize';
import { listPlace, whyNotStarted, workflowFactories } from '@/lib/factories';
import { workflowLink, workflowsLink } from '@/lib/factoryAddress';
import { DEFAULT_NAMESPACE } from 'objects';
import type { FileAsked } from '../../../contracts/workflow-files.contract.ts';
import { Button, Tab, TabList, TabPanel, Tabs } from '@/components/ui/ds';
import { factoryLevel, Trail } from '../nav/Trail';

/**
 * One workflow, read in the address's place (`listPlace`): with no factory, the folder the list read with none names (`Everywhere`); in a
 * named factory, the folder the api lists in it, its own where it shadows the repository's (`InFactory`); and where the factory lists
 * nowhere, why (`Unplaced`), under where its page is (`WorkflowTrail`).
 */
export function WorkflowPage({ from, name, address, building, files = null }: Omit<Asked, 'files'> & { files?: FileAsked | null }) {
  const { data: factories } = useQuery(factoriesQuery);
  const where = listPlace(address, factories ?? []);
  if (where.kind === 'every')
    return <Everywhere from={from} name={name} address={address} building={building} files={files} factories={factories} />;
  if (where.kind === 'in')
    return (
      <InFactory
        from={from}
        name={name}
        address={address}
        place={where.place}
        building={building}
        files={files}
        factory={factories?.find((f) => f.name === where.place.factory)}
      />
    );
  return (
    <div className="space-y-3">
      <WorkflowTrail from={from} workflow={name} place={address} />
      <Unplaced
        where={where}
        back={
          <Link to="/workflows" search={{}} className="underline underline-offset-2">
            Show every factory&apos;s
          </Link>
        }
        onRepo={(repo, label) => (
          <Link {...workflowLink({ ...address, repo }, from, name)} className="font-mono underline underline-offset-2">
            {label}
          </Link>
        )}
      />
    </div>
  );
}

/**
 * What both readings of a workflow's page are given: the workflow the address names, its place, whether its builder is asked for, and the
 * file its Files tab shows (null while About is open).
 */
type Asked = { from: string; name: string; address: PagePlace; building: boolean; files: FileAsked | null };

/**
 * The workflow `name` read from `from` with no factory, tagged with the factories it is in; or that none is listed by that name. One
 * Nemia comes with (`builtin`) is read by its name, the list holding the person's alone.
 */
function Everywhere({ from, name, address, building, files, factories }: Asked & { factories: readonly Factory[] | undefined }) {
  const { data: all } = useSuspenseQuery(workflowsQuery);
  if (from === 'builtin')
    return <BuiltinEverywhere name={name} address={address} building={building} files={files} factories={factories} />;
  const listed = all.find((w) => fromMatches(w.from, from) && w.name === name);
  if (!listed) return <NotListed from={from} name={name} />;
  return <EverywhereWhole from={listed.from} name={name} address={address} building={building} files={files} factories={factories} />;
}

/** A workflow Nemia comes with, read by its name from the library's list of them; or that none is by that name. */
function BuiltinEverywhere({
  name,
  address,
  building,
  files,
  factories,
}: Omit<Asked, 'from'> & { factories: readonly Factory[] | undefined }) {
  const { data: builtin } = useSuspenseQuery(builtinWorkflowsQuery);
  if (!builtin.includes(name)) return <NotListed from="builtin" name={name} />;
  return <EverywhereWhole from="builtin" name={name} address={address} building={building} files={files} factories={factories} />;
}

/** The workflow `name` listed with no factory, read whole (`workflowQuery`): its body and each step's body and layers. */
function EverywhereWhole({ from, name, address, building, files, factories }: Asked & { factories: readonly Factory[] | undefined }) {
  const { data: workflow } = useSuspenseQuery(workflowQuery(from, name));
  const tags = workflowFactories(workflow, factories ?? []);
  return (
    <Workflow
      workflow={workflow}
      own={workflow}
      address={address}
      building={building}
      files={files}
      tags={tags}
      note={<StartsInFactory name={name} factories={tags} />}
      starts={[]}
    />
  );
}

/**
 * Why a workflow read with no factory has no start: the default factory reads no repository and the api refuses a start there, so a run
 * starts in a factory that attaches it, on the repository its wiring names; the factories that do, or that none does yet.
 */
function StartsInFactory({ name, factories }: { name: string; factories: readonly string[] }) {
  return (
    <p data-starts-in-factory className="text-body-medium whitespace-pre-wrap break-words text-on-surface-variant">
      {factories.length
        ? `A run of ${name} starts in a factory that attaches it: open it in ${factories.join(', ')}.`
        : `A run of ${name} starts in a factory that attaches it, and none does yet: attach it to one, then open it there.`}
    </p>
  );
}

/**
 * The workflow `name` read from `from` in `place`, as the api lists it there with the hires of `factory`, tagged with that factory alone:
 * its rows hire into its steps, and its start runs in the factory, on its repository, or says why it cannot (`whyNotStarted`). One of
 * yours is built and removed as the list read with no factory has it, since a builder drafts a folder as its files write it. One the
 * factory does not list says so (`NotOffered`).
 */
function InFactory({ from, name, address, place, building, files, factory }: Asked & { place: Place; factory: Factory | undefined }) {
  const { data: listed } = useSuspenseQuery(workflowsInQuery(place));
  const row = listed.find((w) => fromMatches(w.from, from) && w.name === name);
  if (!row) return <NotOffered from={from} name={name} place={place} address={address} attach={factory?.commands.attach} />;
  return <InFactoryWhole from={row.from} name={name} address={address} place={place} building={building} files={files} factory={factory} />;
}

/**
 * The workflow `name` the factory lists, read whole there (`workflowQuery`), and for one of yours read whole with no factory too, which
 * its builder drafts from. Where `factory` offers it, its aside holds the cost line (`WorkflowCostLine`), which the api keys by the
 * workflow's folder name.
 */
function InFactoryWhole({ from, name, address, place, building, files, factory }: Asked & { place: Place; factory: Factory | undefined }) {
  const { data: workflow } = useSuspenseQuery(workflowQuery(from, name, place));
  const { data: plain } = useQuery({ ...workflowQuery(from, name), enabled: from === 'user' });
  const { data: triggers } = useQuery(factoryTriggersQuery(place.factory));
  const why = whyNotStarted(workflow);
  return (
    <Workflow
      workflow={workflow}
      own={from === 'user' ? plain : undefined}
      address={address}
      building={building}
      files={files}
      tags={[place.factory]}
      factory={place.factory}
      costLine={
        factory?.workflows?.includes(name) ? (
          <WorkflowCostLine factory={factory.name} workflow={name} usd={factory.costLines[name] ?? null} />
        ) : undefined
      }
      starts={startsOf(name, triggers ?? [])}
      press={why === null ? <StartPress factory={place.factory} workflow={workflow} /> : undefined}
      note={
        why === null ? undefined : (
          <p data-why-not className="text-body-medium whitespace-pre-wrap break-words text-yours">
            {why}
          </p>
        )
      }
    />
  );
}

/**
 * The navigation that opens a workflow's builder on the page it is on: the builder asked for, and the side sheet closed where it shows a
 * step of this workflow.
 * @param workflow The workflow whose builder opens.
 */
const buildSearch = (workflow: Pick<WorkflowListing, 'from' | 'name'>) =>
  ({
    to: '.',
    search: (search: { bar?: string }) => ({
      ...search,
      build: true as const,
      bar: specStep(barOf(search.bar), workflow.from, workflow.name) === null ? search.bar : undefined,
    }),
  }) as const;

/**
 * The Start run of a workflow in the factory `factory`: the page's one filled press, which opens the frame's side sheet on the start of a
 * run there with this workflow already picked, the form Runs' Start a run opens.
 */
function StartPress({ factory, workflow }: { factory: string; workflow: WorkflowListing }) {
  const { open, show } = useBar();
  const key = workflowKey(workflow);
  return (
    <CutPress
      data-start-run=""
      aria-expanded={open?.kind === 'start' && open.factory === factory && open.workflow === key}
      onPress={() => show({ kind: 'start', factory, workflow: key })}
    >
      Start run
    </CutPress>
  );
}

/**
 * The page of `workflow`: its head (its name, `press` its Start run where it can start, Build and Remove… for one of yours), what it is
 * (its description, then its body folded to three lines), `note` where it cannot start or says where it starts; then, for one that reads,
 * its shape drawn whole by GraphMark at M, its steps in a table, and an aside of what starts it (`starts`), what it needs and where its
 * files are; for one that does not read, the loader's refusal in their place. `own` is the folder as the list read with no factory has
 * it, which the board writes: where it is one of yours that reads, it is built here, its builder in place of the body, the shape and the
 * steps while `building`, and removed, which leaves for the Workflows page; any other says why it has neither. `factory` is the named
 * factory it is read in, none with none. `costLine` is the cost line the aside holds, where the factory sets one.
 */
function Workflow({
  workflow,
  own,
  address,
  building,
  files,
  tags,
  factory,
  press,
  note,
  costLine,
  starts,
}: {
  workflow: WorkflowListing;
  own: WorkflowListing | undefined;
  address: PagePlace;
  building: boolean;
  files: FileAsked | null;
  tags: readonly string[];
  factory?: string;
  press?: ReactNode;
  note?: ReactNode;
  costLine?: ReactNode;
  starts: ReturnType<typeof startsOf>;
}) {
  const navigate = useNavigate();
  const buildable = own !== undefined && own.from === 'user' && !own.error;
  const open = building && buildable;

  return (
    <article aria-label={`Workflow ${workflow.name}`} className="space-y-6">
      <WorkflowTrail from={workflow.from} workflow={workflow.name} place={address} />
      <WorkflowHeader
        workflow={workflow}
        tags={tags}
        factory={factory}
        press={workflow.error ? undefined : press}
        onBuild={buildable && !open ? () => void navigate(buildSearch(workflow)) : undefined}
        onRemoved={() => navigate(workflowsLink(address))}
        removable={own !== undefined && own.from === 'user' && !open ? own : undefined}
      />
      {workflow.error ? (
        <>
          {!open && <Body text={workflow.body} />}
          {!open && note}
          <Refused error={workflow.error} />
        </>
      ) : open ? (
        <WorkflowBuilder
          workflow={own}
          onClose={() => void navigate({ to: '.', search: (search) => ({ ...search, build: undefined }), replace: true })}
        />
      ) : (
        <Tabbed workflow={workflow} starts={starts} address={address} factory={factory} files={files} note={note} costLine={costLine} />
      )}
    </article>
  );
}

/**
 * A workflow that reads, in two tabs kept in the address: About, today's page whole (its body, `note`, its shape, steps and aside), which
 * opens by default, and Files, the folder's files (`WorkflowFiles`) on the file `files` names.
 */
function Tabbed({
  workflow,
  starts,
  address,
  factory,
  files,
  note,
  costLine,
}: {
  workflow: WorkflowListing;
  starts: ReturnType<typeof startsOf>;
  address: PagePlace;
  factory: string | undefined;
  files: FileAsked | null;
  note: ReactNode;
  costLine: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <Tabs
      selectedKey={files === null ? 'about' : 'files'}
      onSelectionChange={(key) =>
        void navigate({
          to: '.',
          search: (search: Record<string, unknown>) => ({
            ...search,
            tab: key === 'files' ? ('files' as const) : undefined,
            file: undefined,
            agent: undefined,
            under: undefined,
          }),
          resetScroll: false,
        })
      }
    >
      <TabList aria-label="Workflow" isScrollable>
        <Tab id="about">About</Tab>
        <Tab id="files">Files</Tab>
      </TabList>
      <TabPanel id="about" className="space-y-6">
        <Body text={workflow.body} />
        {note}
        <Read workflow={workflow} starts={starts} address={address} factory={factory} costLine={costLine} />
      </TabPanel>
      <TabPanel id="files">
        <WorkflowFiles workflow={workflow} place={address} asked={files ?? {}} />
      </TabPanel>
    </Tabs>
  );
}

/** A workflow that reads: its shape, then its steps table with the aside beside it where the page has room, under it where it has not. */
function Read({
  workflow,
  starts,
  address,
  factory,
  costLine,
}: {
  workflow: WorkflowListing;
  starts: ReturnType<typeof startsOf>;
  address: PagePlace;
  factory: string | undefined;
  costLine: ReactNode;
}) {
  return (
    <>
      <Shape workflow={workflow} starts={starts} />
      <div className="grid min-w-0 gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_16rem]">
        <WorkflowSteps workflow={workflow} place={address} />
        <WorkflowAside
          workflow={workflow}
          starts={starts}
          factory={factory !== undefined && factory !== DEFAULT_NAMESPACE ? factory : undefined}
          costLine={costLine}
        />
      </div>
    </>
  );
}

/** The room the shape needs to be drawn at M, in pixels: on a page narrower than this it is drawn at S. */
const SHAPE_AT_M = 720;

/**
 * A workflow's shape, whole, at M (at S on a page narrower than `SHAPE_AT_M`) with each step's agent under its name at M and what
 * starts it at its left, in a box of its own that scrolls sideways, its edge fading, where the page is narrower than the shape. A press
 * on a step opens it in the side sheet.
 */
function Shape({ workflow, starts }: { workflow: WorkflowListing; starts: ReturnType<typeof startsOf> }) {
  const { open, toggle } = useBar();
  const room = useRef<HTMLElement>(null);
  const { width } = useFrameSize(room, true);
  const size = width > 0 && width < SHAPE_AT_M ? 's' : 'm';
  const named = new Map(
    workflow.steps.map((step) => {
      const agent = step.hired ?? step.spec.agent;
      return [step.name, { agent: agent ? [agent, step.spec.model].filter(Boolean).join(' · ') : null, said: '' }] as const;
    }),
  );
  return (
    <section ref={room} aria-label="Shape" className="min-w-0 space-y-2">
      <div className="flex items-center gap-1">
        <h2 className="text-label-medium text-on-surface-variant uppercase">Shape</h2>
        <MarkLegend />
      </div>
      <GraphMark
        size={size}
        workflow={{ graph: workflow.graph, gates: gatesOf(workflow.steps) }}
        starts={[...new Set(starts.map((one) => one.kind))]}
        named={named}
        wrap={pressStep(
          (step) => toggle({ kind: 'spec', from: workflow.from, workflow: workflow.name, step }),
          specStep(open, workflow.from, workflow.name),
        )}
      />
    </section>
  );
}

/**
 * The workflow's head: its glyph and name, where it is read from, in `factory` when it is read in a named
 * one, the factories in `tags`, each linked to its Runs; at the right its Start run, `press`, Build where `onBuild` is given, and
 * Remove for `removable`, the folder the board removes; then its description.
 */
function WorkflowHeader({
  workflow,
  tags,
  factory,
  press,
  onBuild,
  onRemoved,
  removable,
}: {
  workflow: WorkflowListing;
  tags: readonly string[];
  factory: string | undefined;
  press: ReactNode;
  onBuild: (() => void) | undefined;
  onRemoved: () => Promise<void>;
  removable: WorkflowListing | undefined;
}) {
  const { name, from, description } = workflow;
  return (
    <header className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Glyph name="workflows" className="size-5 shrink-0 text-on-surface-variant" />
        <h1 className="min-w-0 break-all font-mono text-body-large font-semibold">{name}</h1>
        <FromBadge from={from} factory={factory} />
        <FactoryTags names={tags} linked />
        {(press || onBuild || removable) && <span aria-hidden className="ml-auto" />}
        {press}
        {onBuild && (
          <Button variant="outlined" size="xsmall" onPress={onBuild}>
            Build
          </Button>
        )}
        {removable && <RemoveWorkflow workflow={removable} onRemoved={onRemoved} />}
      </div>
      {description && <p className="text-body-medium">{description}</p>}
      <NoBuilder workflow={workflow} factory={factory} />
    </header>
  );
}

/**
 * A workflow the factory of `place` does not list on its repository: said so, with the line that attaches one, `attach`, as the api
 * answers it on the factory, under where its page is (`WorkflowTrail`).
 */
function NotOffered({
  from,
  name,
  place,
  address,
  attach,
}: {
  from: string;
  name: string;
  place: Place;
  address: PagePlace;
  attach: string | undefined;
}) {
  return (
    <div className="space-y-3">
      <WorkflowTrail from={from} workflow={name} place={address} />
      <p data-not-offered={place.factory} className="text-body-medium text-on-surface-variant">
        {place.factory} does not offer {name} on <span className="font-mono text-body-small break-all">{place.repo}</span>, so nothing of it
        is read here and it hires no agent into its steps: attach the workflow to {place.factory} first
        {attach ? (
          <>
            {' '}
            with <code className="font-mono text-body-small">{attach}</code>
          </>
        ) : null}
        .
      </p>
    </div>
  );
}

/** Why the folder does not read as a workflow, in the loader's words: it cannot start. */
function Refused({ error }: { error: string }) {
  return (
    <div className="space-y-1 border border-failure bg-failure-container px-3 py-2">
      <p className="text-body-medium font-medium text-on-failure-container">Does not read as a workflow, so it cannot start:</p>
      <p className="font-mono text-body-small whitespace-pre-wrap break-words text-on-failure-container">{error}</p>
    </div>
  );
}

/** A workflow the api does not list, here or no longer: said so, under where its page is (`WorkflowTrail`). */
function NotListed({ from, name }: { from: string; name: string }) {
  return (
    <div className="space-y-3">
      <WorkflowTrail from={from} workflow={name} place={{}} />
      <p data-not-listed className="text-body-medium text-on-surface-variant">
        No workflow <span className="font-mono">{name}</span> is listed{' '}
        {from === 'user' ? 'among yours' : from === 'builtin' ? 'among those Nemia comes with' : "in this repository's"}: it may have been
        removed or renamed.
      </p>
    </div>
  );
}

/**
 * Where a workflow's page, or one of its steps', is, in `place`, the factory and the repository it is read in: its factory where it
 * names one, the Workflows list, the `workflow` read from `from`, and the `step` whose page this is, none on the workflow's own; with
 * `edit`, the step's page is a link and the trail ends at Edit.
 */
export function WorkflowTrail({
  from,
  workflow,
  place,
  step,
  edit = false,
}: {
  from: string;
  workflow: string;
  place: PagePlace;
  step?: string;
  edit?: boolean;
}) {
  return (
    <Trail
      levels={[
        ...factoryLevel(place.factory),
        { name: 'Workflows', to: workflowsLink(place) },
        step === undefined ? { name: workflow } : { name: workflow, to: workflowLink(place, from, workflow) },
        ...(step === undefined
          ? []
          : edit
            ? [{ name: step, to: workflowLink(place, from, workflow, step) }, { name: 'Edit' }]
            : [{ name: step }]),
      ]}
    />
  );
}
