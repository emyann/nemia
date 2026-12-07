import { Clock, Zap } from 'lucide-react';
import { AgentLink, RouteLink } from '../agent/AgentParts';
import { MarkOutline, TextLink } from '@/components/look';
import { Body, Label } from '@/components/ui/ds';
import type { PagePlace, WorkflowListing } from '@/lib/api/workflows';
import { workflowLink } from '@/lib/factoryAddress';
import { budgetWord } from '@/lib/money';
import { stepTags } from '@/lib/stepTags';
import type { StepTag } from '../../../contracts/step-tags.contract';
import type { Start } from '@/lib/triggers';
import { NODE_WORDS } from '@/lib/words';
import { cn } from '@/lib/utils';
import { focusRing } from '@/components/ui/ds/utils';

/** The columns of the steps table, one template for the head and every row so their edges line up; stacked below the page's room for it. */
const COLUMNS = '@3xl/page:grid @3xl/page:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_5rem] @3xl/page:items-start @3xl/page:gap-x-4';

const NAME = cn('font-mono font-semibold underline decoration-outline underline-offset-2 hover:decoration-on-surface', focusRing());

/**
 * A tag said as the step's file says it: that it waits for your approval, the routes a condition answers, the routes it runs only on, the
 * step it goes back to and its rounds, what it waits on, and the list it runs once for each item of.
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

/** A step's agent cell: the agent, linked, with its model and effort; a hand-off says it starts the workflow it names; else a dash. */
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
  if (!agent)
    return (
      <Body size="small" component="span" colorRole="on-surface-variant">
        —
      </Body>
    );
  const how = [step.spec.model, step.spec.effort].filter(Boolean).join(' · ');
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <AgentLink from={workflow.from} name={agent} place={place} />
      {how && (
        <Body size="small" component="span" colorRole="on-surface-variant" className="truncate">
          {how}
        </Body>
      )}
    </span>
  );
}

/**
 * A workflow's steps, a line each in the order a run runs them, in columns that line up down the table: the step (its outline as the
 * graph draws it, its name linked to its page in `place`, its kind, and one line of tags worded from its keys), its agent with its model
 * and effort, and its budget. Below the page's room for columns, each row stacks: the step and its tags, the agent, the budget.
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
        {workflow.steps.map((step) => {
          const node = kinds.get(step.name);
          const kind = node?.kind ?? 'step';
          const tags = stepTags({
            gate: step.spec.gate ?? null,
            routes: step.spec.routes ?? null,
            when: step.spec.when ?? null,
            loop: step.spec.loop ?? null,
            rounds: step.spec.rounds ?? null,
            waitsFor: step.spec.waitsFor ?? null,
            forEach: node?.forEach ?? step.spec.forEach ?? null,
          });
          const word = node?.forEach !== undefined ? 'hands off, once each' : kind === 'condition' ? '' : NODE_WORDS[kind];
          return (
            <li key={step.name} data-step-row={step.name} className={cn('min-w-0 space-y-2 py-3 @3xl/page:space-y-0', COLUMNS)}>
              <div className="flex min-w-0 items-start gap-2">
                <MarkOutline kind={kind} gate={step.spec.gate === true} each={node?.forEach !== undefined} />
                <div data-step-cell className="flex min-w-0 flex-col gap-0.5">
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
              <div data-agent-cell className="min-w-0 pl-9 @3xl/page:pl-0">
                <AgentCell step={step} node={node} workflow={workflow} place={place} />
              </div>
              <Body size="small" component="div" colorRole="on-surface-variant" data-budget-cell className="pl-9 @3xl/page:pl-0">
                {step.spec.budget != null ? budgetWord(step.spec.budget) : '—'}
              </Body>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** One section of the aside: a small heading and what it holds. */
function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 space-y-1">
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        {title}
      </Label>
      {children}
    </section>
  );
}

/**
 * The aside beside a workflow's steps: what starts it (Trigger, Schedule), what it needs, its changes (the Proposals list filtered to it,
 * in a named factory's page, `factory`), its files and its folder. A part with nothing to say is left out.
 */
export function WorkflowAside({ workflow, starts, factory }: { workflow: WorkflowListing; starts: readonly Start[]; factory?: string }) {
  const needs = workflow.needs ?? [];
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
                <Zap size={14} aria-hidden="true" className="shrink-0 text-on-surface-variant" />
                <span className="min-w-0 break-words">{one.words}</span>
              </p>
            ))}
          </Part>
        )}
        {schedules.length > 0 && (
          <Part title="Schedule">
            {schedules.map((one) => (
              <p key={one.words} className="flex items-center gap-1.5">
                <Clock size={14} aria-hidden="true" className="shrink-0 text-on-surface-variant" />
                <span className="min-w-0 break-words">{one.words}</span>
              </p>
            ))}
          </Part>
        )}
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
