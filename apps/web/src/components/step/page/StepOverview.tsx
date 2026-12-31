import { Hourglass } from 'lucide-react';
import { Body, Button } from 'ui/ds';
import type { ToldLayer } from 'objects';
import type { PagePlace, WorkflowStepPage } from '@/lib/api/workflows';
import { stepAnchor } from '@/lib/asks';
import { titleOf } from '@/lib/factory';
import { AgentLink } from '../../agent/AgentParts';
import { RouteLink, Note, Pane } from '@/components/look';
import { StepSettings } from '../../setting/StepSettings';
import { LayerRead } from './LayerRead';
import { agentOf } from './StepAgentTab';
import { cn } from '@/lib/utils';
import { focusRing } from 'ui/ds/utils';

const LINK = cn('underline decoration-outline underline-offset-2 hover:decoration-on-surface', focusRing());

/** What the board calls each of the five layers, and whose it is. */
const LAYERS = {
  instructions: ['Instructions', 'the agent'],
  custom: ['Custom instructions', 'you'],
  folder: ['Folder files', 'the session'],
  factory: ['Factory rules', 'the factory'],
  policy: ['Policy', 'the step'],
} as const satisfies Record<ToldLayer, readonly [string, string]>;

/** What a failure policy rule says in words, whole: `exit 78 fails` for the codes that fail the step, or `any exit but 78 fails`. */
const failsOn = (rule: WorkflowStepPage['checks']['failurePolicy'][number]) =>
  rule.action === 'FailStep' ? `${rule.operator === 'In' ? 'exit ' : 'any exit but '}${rule.codes.join(', ')} fails` : null;

/** The five layers a run is told, each numbered, with its owner, its size in words and a Read where it has words. */
function Told({ page }: { page: WorkflowStepPage }) {
  const textOf = (layer: ToldLayer) => (layer === 'policy' ? page.layers.policy : layer === 'folder' ? null : page.layers[layer]);
  return (
    <Pane title="Told" note="Higher number wins.">
      <ol className="divide-y divide-outline-variant border-y border-outline-variant">
        {page.layerWords.map(({ layer, words }, i) => {
          const [name, owner] = LAYERS[layer];
          const text = textOf(layer);
          return (
            <Body size="medium" component="li" key={layer} data-layer={layer} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="w-5 font-mono text-on-surface-variant">{i + 1}</span>
              <span className="min-w-0 flex-1 basis-40">
                <span className="font-medium">{name}</span>
                <Note> · {owner}</Note>
              </span>
              <Note mono className="tabular-nums">
                {words === null ? 'read by the session' : `${words} words`}
              </Note>
              {text ? (
                <LayerRead title={name} about={`${owner} · ${words ?? 0} words`} text={text} />
              ) : layer === 'factory' && page.factory ? (
                <Note>none that can be told</Note>
              ) : null}
            </Body>
          );
        })}
      </ol>
    </Pane>
  );
}

/** The step's checks as a chain, a condition marked, with its retries and the exit codes that fail it. */
function Checks({ checks }: { checks: WorkflowStepPage['checks'] }) {
  const { chain, retries, failurePolicy } = checks;
  const said = [retries === null ? null : `retries ${retries}`, ...failurePolicy.map(failsOn)].filter(Boolean);
  return (
    <Pane title="Checks" note={chain.length === 0 ? 'This step has no check.' : undefined}>
      {chain.length > 0 && (
        <>
          <Body size="medium" component="div" className="contents">
            <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono" data-checks>
              {chain.map((check, i) => (
                <li key={check.name} data-check={check.name} className="flex items-center gap-1.5">
                  {i > 0 && <span aria-hidden>→</span>}
                  <span className="inline-flex items-center gap-1 border border-outline-variant px-1.5 py-0.5">
                    {check.condition !== null && <Hourglass aria-label="waits on the condition" data-waits className="size-[1em]" />}
                    {check.name}
                  </span>
                </li>
              ))}
            </ol>
          </Body>
          <Body size="small" colorRole="on-surface-variant" data-checks-policy>
            {said.join(' · ') || 'no retries'}
          </Body>
        </>
      )}
    </Pane>
  );
}

/** The keys of Secrets the step and its checks are given, a line each by variable; nothing where none is. */
function Secrets({ page }: { page: WorkflowStepPage }) {
  const given = [
    ...page.secrets.map((one) => ({ ...one, check: null })),
    ...page.checks.chain.flatMap(({ name: check, secrets }) => secrets.map((one) => ({ ...one, check }))),
  ];
  if (given.length === 0) return null;
  return (
    <Pane title="Secrets">
      <ul className="divide-y divide-outline-variant border-y border-outline-variant" data-step-secrets>
        {given.map(({ as, name, key, check }) => (
          <Body
            size="medium"
            component="li"
            key={`${check ?? ''}/${as}`}
            data-step-secret={as}
            className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 py-2"
          >
            <span className="min-w-0 font-mono wrap-anywhere">{as}</span>
            <Note mono className="min-w-0 wrap-anywhere">
              {name}/{key}
            </Note>
            {check !== null && <Note className="min-w-0 wrap-anywhere">check {check}</Note>}
          </Body>
        ))}
      </ul>
    </Pane>
  );
}

/** The keys every harness takes, each with its value and where it comes from, the agent's value beside a step's override. */
function Keys({ settings }: { settings: WorkflowStepPage['settings'] }) {
  return (
    <Pane title="Keys" note="What every harness takes, and where each value comes from.">
      <Body size="medium" component="div" className="contents">
        <dl className="grid gap-x-6 gap-y-1 @3xl:grid-cols-[max-content_minmax(0,1fr)_max-content]">
          {settings.map((row) => (
            <div key={row.key} data-key={row.key} className="grid min-w-0 grid-cols-[minmax(0,1fr)] @3xl:col-span-3 @3xl:grid-cols-subgrid">
              <dt className="font-mono text-on-surface-variant">{row.key}</dt>
              <dd className="min-w-0 font-mono break-words">
                {row.value ?? '—'}
                {row.agentValue !== null && <span className="text-on-surface-variant"> · the agent says {row.agentValue}</span>}
              </dd>
              <Body size="small" component="dd" colorRole="on-surface-variant">
                {row.from}
              </Body>
            </div>
          ))}
        </dl>
      </Body>
    </Pane>
  );
}

/** The aside: the step's agent, its file with its line count (a press opens the File tab) and its newest runs as links. */
function Aside({ page, place, lines, onFile }: { page: WorkflowStepPage; place: PagePlace; lines: number; onFile: () => void }) {
  const agent = agentOf(page);
  return (
    <aside className="min-w-0 space-y-6">
      <Pane title="Agent">
        <Body size="medium">
          {agent === null ? 'No agent.' : <AgentLink from={page.from} name={agent} place={place} className="font-mono text-on-surface" />}
        </Body>
      </Pane>
      <Pane title="File">
        <Body size="medium" className="flex flex-wrap items-baseline gap-x-2">
          <Button variant="outlined" size="small" data-open-file onPress={onFile} className="font-mono">
            {page.step}.md
          </Button>
          <Note className="tabular-nums">{lines} lines</Note>
        </Body>
      </Pane>
      <Pane title="Runs">
        {page.recentRuns.length === 0 ? (
          <Body size="small" colorRole="on-surface-variant">
            No run holds this step yet.
          </Body>
        ) : (
          <ul className="space-y-1.5" data-recent-runs>
            {page.recentRuns.map((run) => (
              <Body size="medium" component="li" key={run.id} data-recent-run={run.id} className="min-w-0">
                <RouteLink to="/runs/$runId" params={{ runId: run.id }} hash={stepAnchor(page.step)} className={cn('block truncate', LINK)}>
                  {titleOf(run)}
                </RouteLink>
              </Body>
            ))}
          </ul>
        )}
      </Pane>
    </aside>
  );
}

/**
 * A step's Overview: the five layers it is told, each with its size and a Read; its checks as a chain with retries and the exit codes
 * that fail it; the keys of Secrets it and its checks are given, where any is; the keys every harness takes, each with where its value
 * comes from; the factory's settings it reads; and an
 * aside with its agent, its file and its newest runs, beside the rest where the page is wide and under it where it is not.
 * @param props.page The step's page.
 * @param props.place The factory and repository the page is read in.
 * @param props.lines The lines of the step's file, which the aside counts.
 * @param props.onFile What a press on the file's name does: opens the File tab.
 */
export function StepOverview({
  page,
  place,
  lines,
  onFile,
}: {
  page: WorkflowStepPage;
  place: PagePlace;
  lines: number;
  onFile: () => void;
}) {
  return (
    <div className="grid min-w-0 gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="min-w-0 space-y-6">
        <Told page={page} />
        <Checks checks={page.checks} />
        <Secrets page={page} />
        <Keys settings={page.settings} />
        <StepSettings factory={place.factory} step={{ workflow: page.workflow, step: page.step, agent: agentOf(page) }} />
      </div>
      <Aside page={page} place={place} lines={lines} onFile={onFile} />
    </div>
  );
}
