import type { ReactNode } from 'react';
import { AgentLink } from '../agent/AgentParts';
import { RankWord } from '../agent/RankWord';
import { Glyph } from 'ui/parts';
import { MarkOutline, TextLink, RouteLink } from '@/components/look';
import { Body, Label } from 'ui/ds';
import type { PagePlace, WorkflowListing } from '@/lib/api/workflows';
import { workflowLink } from '@/lib/factoryAddress';
import { budgetWord } from 'ui/facts/money';
import { routesTo } from '@/lib/routing';
import { stepTags } from '@/lib/stepTags';
import type { StepTag } from '../../../contracts/step-tags.contract';
import type { Start } from '@/lib/triggers';
import { NODE_WORDS } from '@/lib/words';
import { cn } from '@/lib/utils';
import { focusRing } from 'ui/ds/utils';

/** The columns of the steps table, one template for the head and every row so their edges line up; stacked below the page's room for it. */
const COLUMNS = '@3xl/page:grid @3xl/page:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_5rem] @3xl/page:items-baseline @3xl/page:gap-x-4';

const NAME = cn('font-mono font-semibold underline decoration-outline underline-offset-2 hover:decoration-on-surface', focusRing());

/**
 * The route words of a condition's `routes:` line, `{ build: to-build, end: end }`: what comes before each colon, in order, or
 * null where it has none.
 * @param line The line as the listing serves it.
 */
const routeWordsOf = (line: string | null | undefined) => {
  const words = [...(line ?? '').matchAll(/[{,]\s*([^\s:,{}[\]]+)\s*:/g)].map((match) => match[1] ?? '');
  return words.length > 0 ? words : null;
};

/**
 * A tag said as the workflow's files say it: that it waits for your approval, the routes a condition answers, the routes it runs only on,
 * the step it goes back to and its rounds, what it waits on, and the list it runs once for each item of.
 * @param tag One tag of `stepTags`.
 */
const tagWords = (tag: StepTag) => {
  if (tag.kind === 'gate') return 'waits for your approval';
  if (tag.kind === 'routes') return `routes: ${tag.routes.join(' · ')}`;
  if (tag.kind === 'only') return `only on ${tag.routes.join(' · ')}`;
  if (tag.kind === 'loop') return tag.rounds === null ? `back to ${tag.to}` : `back to ${tag.to}, up to ${tag.rounds} rounds`;
  if (tag.kind === 'waits') return `waits on ${tag.on.join(' · ')}`;
  return `once for each item of ${tag.of}`;
};

/**
 * A step's agent cell: the agent, linked, with its model and effort, under it where the page has columns and after it on one line where
 * it has none; a hand-off says it starts the workflow it names; nothing where the step has none, but a dash that keeps its column.
 */
function AgentCell({
  step,
  node,
  workflow,
  place,
}: {
  step: WorkflowListing['steps'][number];
  node: WorkflowListing['graph']['nodes'][number] | undefined;
  workflow: WorkflowListing;
  place: PagePlace;
}) {
  if (node?.kind === 'workflow' && node.workflow)
    return (
      <Body size="small" component="span" colorRole="on-surface-variant">
        starts{' '}
        <RouteLink
          {...workflowLink(place, workflow.from, node.workflow)}
          className={cn('font-mono text-on-surface underline underline-offset-2', focusRing())}
        >
          {node.workflow}
        </RouteLink>
      </Body>
    );
  const agent = step.hired ?? step.spec.agent;
  if (!agent) return null;
  const { model, effort, harness } = step.spec;
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 @3xl/page:flex-col @3xl/page:gap-x-0 @3xl/page:gap-y-0.5">
      <AgentLink from={workflow.from} name={agent} place={place} />
      {(model || effort) && (
        <Body size="small" component="span" colorRole="on-surface-variant" className="min-w-0 truncate">
          <span aria-hidden="true" className="@3xl/page:hidden">
            ·{' '}
          </span>
          {model}
          {model && effort && ' · '}
          {effort && <RankWord scale="effort" word={effort} harness={harness} model={model} />}
        </Body>
      )}
    </span>
  );
}

/** A dash that keeps an empty cell's column, only where the page has columns. */
const NONE = (
  <span aria-hidden="true" className="hidden @3xl/page:inline">
    —
  </span>
);

/** A step's agent and budget: one line where the page has no columns, their own columns where it has; nothing where it has neither. */
function StepLine({
  step,
  node,
  workflow,
  place,
}: {
  step: WorkflowListing['steps'][number];
  node: WorkflowListing['graph']['nodes'][number] | undefined;
  workflow: WorkflowListing;
  place: PagePlace;
}) {
  const hasAgent = Boolean(step.hired ?? step.spec.agent) || (node?.kind === 'workflow' && Boolean(node.workflow));
  const budget = step.spec.budget != null ? budgetWord(step.spec.budget) : null;
  const hasAny = hasAgent || budget !== null;
  return (
    <div
      data-line={hasAny ? '' : undefined}
      className={cn('flex min-w-0 flex-wrap items-baseline gap-x-1.5 pl-9 @3xl/page:contents', !hasAny && 'hidden')}
    >
      <div data-agent-cell className="min-w-0">
        {hasAgent ? <AgentCell step={step} node={node} workflow={workflow} place={place} /> : NONE}
      </div>
      <Body
        size="small"
        component="div"
        colorRole="on-surface-variant"
        data-budget-cell
        className={cn(budget === null && 'hidden @3xl/page:block')}
      >
        {budget === null ? (
          NONE
        ) : (
          <>
            <span aria-hidden="true" className="@3xl/page:hidden">
              {hasAgent ? '· ' : ''}
            </span>
            {budget}
            <span className="@3xl/page:hidden">{hasAgent ? '' : ' budget'}</span>
          </>
        )}
      </Body>
    </div>
  );
}

/** One step's row: its outline, name and tags, then its line (`StepLine`); the columns' first lines share one baseline. */
function StepRow({
  step,
  node,
  workflow,
  place,
}: {
  step: WorkflowListing['steps'][number];
  node: WorkflowListing['graph']['nodes'][number] | undefined;
  workflow: WorkflowListing;
  place: PagePlace;
}) {
  const kind = node?.kind ?? 'step';
  const tags = stepTags({
    gate: step.spec.gate == null ? null : true,
    routes: routeWordsOf(step.spec.routes),
    onlyOn: routesTo(workflow.graph, step.name),
    loop: step.spec.loop ?? null,
    rounds: step.spec.rounds ?? null,
    waitsFor: step.spec.waitsFor ?? null,
    forEach: node?.forEach ?? step.spec.forEach ?? null,
  });
  const word = node?.forEach !== undefined ? 'hands off, once each' : kind === 'condition' ? '' : NODE_WORDS[kind];
  return (
    <li data-step-row={step.name} className={cn('min-w-0 space-y-1 py-3 @3xl/page:space-y-0', COLUMNS)}>
      <div className="flex min-w-0 items-start gap-2">
        <MarkOutline kind={kind} gate={step.spec.gate != null} each={node?.forEach !== undefined} />
        <div data-step-cell className="flex min-w-0 flex-col gap-0.5 self-baseline">
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <RouteLink {...workflowLink(place, workflow.from, workflow.name, step.name)} className={NAME}>
              {step.name}
            </RouteLink>
            {word && (
              <Body size="small" component="span" colorRole="on-surface-variant">
                {word}
              </Body>
            )}
          </span>
          {tags.length > 0 && (
            <Body size="small" component="span" colorRole="on-surface-variant" className="flex flex-wrap gap-x-3">
              {tags.map((tag) => (
                <span key={tag.kind} data-tag={tag.kind}>
                  {tagWords(tag)}
                </span>
              ))}
            </Body>
          )}
        </div>
      </div>
      <StepLine step={step} node={node} workflow={workflow} place={place} />
    </li>
  );
}

/**
 * A workflow's steps, a line each in the order a run runs them, in columns that line up down the table: the step (its outline as the
 * graph draws it, its name linked to its page in `place`, its kind, and one line of tags worded from its keys and the routes that lead
 * to it), its agent with its model and effort, and its budget. Below the page's room for columns, each row
 * stacks: the step and its tags, then one line of what it has of agent, model, effort and budget.
 */
export function WorkflowSteps({ workflow, place = {} }: { workflow: WorkflowListing; place?: PagePlace }) {
  const kinds = new Map(workflow.graph.nodes.map((node) => [node.name, node]));
  return (
    <div data-steps-table className="min-w-0">
      <div aria-hidden="true" className={cn('hidden border-b border-outline-variant pb-2', COLUMNS)}>
        {['Step', 'Agent', 'Budget'].map((head) => (
          <Label key={head} size="medium" component="span" colorRole="on-surface-variant" className="uppercase">
            {head}
          </Label>
        ))}
      </div>
      <ol aria-label={`Steps of ${workflow.name}`} className="divide-y divide-outline-variant">
        {workflow.steps.map((step) => (
          <StepRow key={step.name} step={step} node={kinds.get(step.name)} workflow={workflow} place={place} />
        ))}
      </ol>
    </div>
  );
}

/** One section of the aside: a small heading and what it holds. */
function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-1">
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        {title}
      </Label>
      {children}
    </section>
  );
}

/** What a run of a workflow takes and what it hands back, as two parts of the aside; each is left out where it has nothing to say. */
function Handing({ takes, handsBack }: { takes: NonNullable<WorkflowListing['takes']>; handsBack: readonly string[] }) {
  return (
    <>
      {takes.length > 0 && (
        <Part title="Takes">
          <ul className="space-y-1">
            {takes.map((take) => (
              <li key={take.name} className="min-w-0">
                <span className="font-mono break-all">{take.name}</span>
                {take.optional && <span className="text-on-surface-variant"> (optional)</span>}
                {take.description !== '' && <span className="block break-words text-on-surface-variant">{take.description}</span>}
              </li>
            ))}
          </ul>
        </Part>
      )}
      {handsBack.length > 0 && (
        <Part title="Hands back">
          <ul className="space-y-0.5 font-mono break-all">
            {handsBack.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </Part>
      )}
    </>
  );
}

/**
 * The aside beside a workflow's steps: what starts it (Trigger, Schedule), its cost line (`costLine`, given where the factory sets
 * one), what it needs, what a run takes and what it hands back (both
 * stack and wrap, their names breaking, so they hold at a narrow column), its changes (the Proposals list filtered to it,
 * in a named factory's page, `factory`), its files and its folder. A part with nothing to say is left out.
 */
export function WorkflowAside({
  workflow,
  starts,
  factory,
  costLine,
}: {
  workflow: WorkflowListing;
  starts: readonly Start[];
  factory?: string;
  costLine?: ReactNode;
}) {
  const needs = workflow.needs ?? [];
  const takes = workflow.takes ?? [];
  const handsBack = workflow.handsBack ?? [];
  const files = workflow.files ?? [];
  const triggers = starts.filter((one) => one.kind === 'cards');
  const schedules = starts.filter((one) => one.kind === 'time');
  return (
    <aside aria-label="About this workflow" data-workflow-aside className="min-w-0">
      <Body size="small" component="div" className="space-y-4">
        {triggers.length > 0 && (
          <Part title="Trigger">
            {triggers.map((one) => (
              <p key={one.words} className="flex items-center gap-1.5">
                <Glyph name="trigger" size={14} className="text-on-surface-variant" />
                <span className="min-w-0 break-words">{one.words}</span>
              </p>
            ))}
          </Part>
        )}
        {schedules.length > 0 && (
          <Part title="Schedule">
            {schedules.map((one) => (
              <p key={one.words} className="flex items-center gap-1.5">
                <Glyph name="schedule" size={14} className="text-on-surface-variant" />
                <span className="min-w-0 break-words">{one.words}</span>
              </p>
            ))}
          </Part>
        )}
        {costLine !== undefined && <Part title="Cost line">{costLine}</Part>}
        {needs.length > 0 && (
          <Part title="Needs">
            <ul className="space-y-1">
              {needs.map((need) => (
                <li key={need.name}>
                  <span className="font-mono">{need.name}</span>
                  <span className="block text-on-surface-variant">{need.message}</span>
                </li>
              ))}
            </ul>
          </Part>
        )}
        <Handing takes={takes} handsBack={handsBack} />
        {factory !== undefined && (
          <Part title="Changes">
            <TextLink to="/factories/$factory/proposals" params={{ factory }} search={{ workflow: workflow.name }}>
              Proposals for {workflow.name}
            </TextLink>
          </Part>
        )}
        {files.length > 0 && (
          <Part title="Files">
            <ul className="space-y-0.5 font-mono break-all">
              {files.map((path) => (
                <li key={path}>{path}</li>
              ))}
            </ul>
          </Part>
        )}
        <Part title="Folder">
          <p data-folder className="font-mono break-all text-on-surface-variant">
            {workflow.dir}
          </p>
        </Part>
      </Body>
    </aside>
  );
}
