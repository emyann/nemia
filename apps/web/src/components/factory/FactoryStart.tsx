/**
 * A run's start: the button at the head of a factory's Runs that opens it in the frame's side sheet (`BarPanel`), and what the bar then
 * shows — with no factory yet, the factories to start it in; then the repository the run starts on — the factory's one, or, where it
 * has several, the one its wiring gives the workflow picked (`startRepo`), said and never picked — the workflows the factory offers
 * there, each that cannot start saying why, and `StartRun` in the factory for the one picked, as the CLI's `start --factory` starts it.
 * `StartRun` is loaded when a workflow is first picked, so the button in the page's head (`RunsStart`) takes none of the form's code.
 */
import { lazy, Suspense, useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PlayIcon } from 'lucide-react';
import { Button, Select, SelectItem, Skeleton } from '@/components/ui/ds';
import { factoriesQuery, type Factory } from '@/lib/api/factories';
import { factoryWorkflowsQuery, type Place, type WorkflowRow } from '@/lib/api/workflows';
import { startPlace, startRepo, whyNotStarted } from '@/lib/factories';
import { workflowKey } from '@/lib/inbox';
import { useBar } from '@/lib/useBar';
import { BarPanel } from '../frame/BarPanel';
import { CutPress, RadioTile, RadioTileGroup, Reading, ReadingLines } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

const StartRun = lazy(() => import('../run/StartRun').then((m) => ({ default: m.StartRun })));

const code = (text: string) => <code className="font-mono text-body-small">{text}</code>;
const path = (text: string) => <code className="font-mono text-body-small break-all">{text}</code>;

/** The factory a run is started in from the Runs of `name`: that one when it starts runs, else none yet. */
function startIn(factories: readonly Factory[] | undefined, name: string) {
  const factory = factories?.find((f) => f.name === name);
  return factory && startPlace(factory) ? factory.name : null;
}

/**
 * The Start a run at the right of a factory's Runs head: the page's one filled press (`CutPress`). A press opens the bar on the start of a
 * run in the factory `name`, the one whose Runs the page is, or, where it starts none (the default factory), on the question which. In a
 * head under 30rem (a phone's) it is the play icon alone in the same button, so the row holds beside the menu button, her face and the
 * page's name; the press is named Start a run either way (`aria-label`), and the icon's tip is the browser's own title, since the kit's
 * tooltip stays open on the focus a closed sheet gives back and takes the next Escape from the sheet that is open.
 */
export function RunsStart({ name }: { name: string }) {
  const factories = useQuery(factoriesQuery);
  const { open, show } = useBar();
  const factory = startIn(factories.data, name);
  const expanded = open?.kind === 'start' && open.factory === factory;
  return (
    <CutPress data-runs-start="" aria-label="Start a run" aria-expanded={expanded} onPress={() => show({ kind: 'start', factory })}>
      <span title="Start a run" className="inline-flex @[30rem]/head:hidden">
        <PlayIcon aria-hidden="true" className="size-4.5" />
      </span>
      <span className="hidden @[30rem]/head:inline">Start a run</span>
    </CutPress>
  );
}

/**
 * The bar on the start of a run in the factory `factory`, which the address can name whatever factories there are: once they are read, a
 * factory the api lists by no such name, or the default one, starts no run from here and says so. With no factory yet, it asks which
 * (`FactoryChoice`).
 */
export function StartBar({ factory: name, workflow }: { factory: string | null; workflow?: string }) {
  if (name === null) return <AskFactory />;
  return <StartIn name={name} workflow={workflow} />;
}

/** The bar on the start of a run in the factory `name`. */
function StartIn({ name, workflow }: { name: string; workflow?: string }) {
  const factories = useQuery(factoriesQuery);
  const factory = factories.data?.find((f) => f.name === name);
  const place = factory ? startPlace(factory) : null;
  return (
    <BarPanel title={<>Start a run in {name}</>}>
      {factories.error ? (
        <ReadTrouble what="the factories" error={factories.error} />
      ) : !factories.data ? (
        <StartReading label="Reading factories…" />
      ) : place === null ? (
        <p data-unplaced className="text-body-medium text-yours">
          {factory ? 'The default factory starts runs from Workflows.' : `No factory named ${name}.`}
        </p>
      ) : 'why' in place ? (
        <p data-unplaced className="text-body-medium text-yours">
          {place.why}
        </p>
      ) : (
        <OnRepo place={place} workflow={workflow} />
      )}
    </BarPanel>
  );
}

/** The start's form while what it starts from is read: its fields, each a label over its box, named by `label`, the line it replaces. */
function StartReading({ label }: { label: string }) {
  return (
    <Reading label={label} className="flex flex-col gap-4">
      {[0, 1].map((at) => (
        <div key={at} className="flex flex-col gap-1.5">
          <Skeleton className="w-24 text-label-medium" />
          <Skeleton shape="rectangle" className="h-9" />
        </div>
      ))}
    </Reading>
  );
}

/** The bar on the start of a run in no factory yet: which factory, read once the factories are. */
function AskFactory() {
  const factories = useQuery(factoriesQuery);
  return (
    <BarPanel title="Start a run">
      {factories.error ? (
        <ReadTrouble what="the factories" error={factories.error} />
      ) : !factories.data ? (
        <StartReading label="Reading factories…" />
      ) : (
        <FactoryChoice factories={factories.data} />
      )}
    </BarPanel>
  );
}

/**
 * The factories a run can be started in, one a button, the default factory left out, since it starts none: one that cannot start
 * says why (`startPlace`) and cannot be pressed. A press opens the bar on the start in that factory, which the address then names; moving
 * through the list with the keyboard picks none.
 */
export function FactoryChoice({ factories }: { factories: readonly Factory[] }) {
  const { show } = useBar();
  const legend = useId();
  const places = factories.flatMap((factory) => {
    const place = startPlace(factory);
    return place ? [{ name: factory.name, why: 'why' in place ? place.why : null }] : [];
  });
  return (
    <fieldset aria-labelledby={legend} className="space-y-1.5">
      <legend id={legend} className="text-body-medium font-medium">
        Factory
      </legend>
      {!places.length ? (
        <p className="text-body-small text-on-surface-variant">No factories. Start from Workflows.</p>
      ) : (
        <ul className="divide-y divide-outline-variant border border-outline">
          {places.map(({ name, why }) => (
            <li key={name} data-start-factory={name} className="px-1 py-1">
              <Button
                variant="text"
                isDisabled={why !== null}
                aria-describedby={why ? `${legend}-${name}` : undefined}
                onPress={() => show({ kind: 'start', factory: name })}
                className="w-full justify-start"
              >
                {name}
              </Button>
              {why && (
                <span
                  id={`${legend}-${name}`}
                  data-why-not
                  className="block px-2 pb-1 text-body-small whitespace-pre-wrap break-words text-yours"
                >
                  {why}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

/**
 * The repository a run starts on in `place`'s factory, fixed when it has one; then its workflows there. Where it has several, the
 * workflow is picked first, by name among those the factory offers, and the repository is the one its wiring gives it (`startRepo`),
 * said and never picked, or why it gives none, naming the attach (`data-unwired`): the api places the run there whatever it is sent.
 */
function OnRepo({ place, workflow }: { place: { factory: string; repos: string[]; repo: string | null }; workflow?: string }) {
  const factory = useQuery(factoriesQuery).data?.find((f) => f.name === place.factory);
  if (place.repo !== null)
    return (
      <>
        <p data-repo className="text-body-medium">
          On {path(place.repo)}
        </p>
        <Workflows key={place.repo} place={{ factory: place.factory, repo: place.repo }} initial={workflow} />
      </>
    );
  return factory === undefined ? null : <Unfixed factory={factory} initial={workflow} />;
}

/** The start in `factory`: the workflow picked by name, then the repository its wiring gives it. */
function Unfixed({ factory, initial }: { factory: Factory; initial?: string }) {
  const [picked, setPicked] = useState<string | null>(initial?.slice(initial.indexOf(':') + 1) ?? null);
  const offered = factory.workflows ?? [];
  const on = picked === null ? null : startRepo(factory, picked);
  return (
    <>
      <div className="space-y-1.5">
        {offered.length === 0 ? (
          <>
            <p className="text-body-medium font-medium">Workflow</p>
            <p data-no-workflow className="text-body-small text-yours">
              No workflows. Attach one with {code(factory.commands.attach)}.
            </p>
          </>
        ) : (
          <Select
            label="Workflow"
            placeholder="Pick a workflow"
            value={picked}
            onChange={(key) => setPicked(key === null ? null : String(key))}
            data-pick-workflow
            className="@md/page:max-w-xs"
          >
            {offered.map((name) => (
              <SelectItem key={name} id={name} label={name} />
            ))}
          </Select>
        )}
      </div>
      {on !== null && 'why' in on && (
        <p data-unwired={on.refused} className="text-body-small break-words text-yours">
          {on.why}
        </p>
      )}
      {on !== null && picked !== null && 'repo' in on && (
        <>
          <p data-repo className="text-body-medium">
            On {path(on.repo)}, where the factory runs {code(picked)}
          </p>
          <Workflows key={`${picked}:${on.repo}`} place={{ factory: factory.name, repo: on.repo }} only={picked} />
        </>
      )}
    </>
  );
}

/** The row of `rows` whose start is open, where it can start; the row as it was last listed once the factory stops offering it. */
function useOpened(rows: readonly WorkflowRow[] | undefined, picked: string | null) {
  const [held, setHeld] = useState<WorkflowRow | null>(null);
  const listed = rows?.find((w) => workflowKey(w) === picked);
  if (listed !== undefined && listed !== held) setHeld(listed);
  if (listed !== undefined) return whyNotStarted(listed) === null ? listed : null;
  return held !== null && workflowKey(held) === picked ? held : null;
}

/**
 * The workflows `place`'s factory offers on its repository, read with its hires, one a radio tile: one that cannot start says why, in the
 * package's words (`whyNotStarted`), and cannot be picked. Then `StartRun` in the factory for the one picked. Where it offers none there,
 * the line that attaches one, as the api answers it on the factory (`commands.attach`). With `only`, the workflow of that name alone. The
 * form of one the factory stops offering stays, with what was typed: the start says why it cannot go, and what else can.
 */
function Workflows({ place, only, initial }: { place: Place; only?: string; initial?: string }) {
  const read = useQuery(factoryWorkflowsQuery(place));
  const workflows = { ...read, data: only === undefined ? read.data : read.data?.filter((w) => w.name === only) };
  const { data: factories } = useQuery(factoriesQuery);
  const attach = factories?.find((f) => f.name === place.factory)?.commands.attach;
  const [picked, setPicked] = useState<string | null>(initial ?? null);
  const legend = useId();
  const workflow = useOpened(workflows.data, picked);

  return (
    <>
      <fieldset aria-labelledby={legend} className="space-y-1.5">
        <legend id={legend} className="text-body-medium font-medium">
          Workflow
        </legend>
        {workflows.error ? (
          <ReadTrouble what={'the workflows'} error={workflows.error} className="text-body-small" />
        ) : !workflows.data ? (
          <Reading label="Reading workflows…">
            <ReadingLines widths={['w-40', 'w-48', 'w-36']} className="gap-1.5 text-body-medium" />
          </Reading>
        ) : !workflows.data.length ? (
          <p className="text-body-small text-on-surface-variant">
            No workflows on {path(place.repo)}. Attach one{attach ? <> with {code(attach)}</> : null}.
          </p>
        ) : (
          <RadioTileGroup aria-labelledby={legend} value={picked} onChange={setPicked} layout="column">
            {workflows.data.map((w) => (
              <WorkflowTile key={workflowKey(w)} workflow={w} />
            ))}
          </RadioTileGroup>
        )}
      </fieldset>
      {workflow && (
        <Suspense
          fallback={
            <Reading label="Reading form…">
              <ReadingLines widths={['w-1/3', 'w-full', 'w-1/4', 'w-full']} className="gap-3 text-body-medium" />
            </Reading>
          }
        >
          <StartRun workflow={workflow} repo={place.repo} place={place} />
        </Suspense>
      )}
    </>
  );
}

/**
 * One workflow the factory offers, a tile of the group: its name and whether it is yours, its description, and why it cannot start, the
 * tile then disabled.
 */
function WorkflowTile({ workflow }: { workflow: WorkflowRow }) {
  const key = workflowKey(workflow);
  const why = whyNotStarted(workflow);
  return (
    <RadioTile
      value={key}
      isDisabled={why !== null}
      data-workflow={key}
      title={
        <>
          {workflow.name}
          {workflow.from === 'user' && <span className="text-on-surface-variant"> (yours)</span>}
        </>
      }
      description={
        workflow.description || why ? (
          <>
            {workflow.description && <span className="block">{workflow.description}</span>}
            {why && (
              <span data-why-not className="block whitespace-pre-wrap break-words text-yours">
                {why}
              </span>
            )}
          </>
        ) : undefined
      }
    />
  );
}
