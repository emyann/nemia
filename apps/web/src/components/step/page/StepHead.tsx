import { useRef } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Body } from 'ui/ds';
import { CutButton, GraphMark, MarkLegend, MarkOutline, pressStep } from '@/components/look';
import { RankWord } from '@/components/agent/RankWord';
import { NODE_KINDS } from 'objects';
import type { PagePlace, WorkflowListing, WorkflowStepPage } from '@/lib/api/workflows';
import { fromWord } from '@/lib/factories';
import { stepEditLink, workflowLink } from '@/lib/factoryAddress';
import { container } from 'ui/facts/meaning';
import { gatesOf } from '@/lib/stepTags';
import { useFrameSize } from '@/lib/useFrameSize';

/** The room the graph needs to be drawn at M, in pixels: on a page narrower than this it is drawn at S. */
const GRAPH_AT_M = 720;

/** One line of the flow: its word and what follows, or nothing where there is none. */
function Flow({ word, children }: { word: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-2" data-flow={word}>
      <dt className="text-on-surface-variant">{word}</dt>
      <dd className="min-w-0 font-mono break-words">{children}</dd>
    </div>
  );
}

/**
 * A step's head: its glyph and name and where it is read from; its agent, model and effort; the workflow's graph with this step marked,
 * a press on another step opening that step's page; and a line of what it takes, what follows it and what it signs off with.
 * @param props.page The step's page.
 * @param props.workflow The workflow's listing, for the graph, the step's keys and where it is read from: a factory's own tree is told
 * apart from its repository here alone, and the links to the step's file and to another step name it.
 * @param props.place The factory and repository the page is read in.
 */
export function StepHead({ page, workflow, place }: { page: WorkflowStepPage; workflow: WorkflowListing; place: PagePlace }) {
  const navigate = useNavigate();
  const { from } = workflow;
  const room = useRef<HTMLElement>(null);
  const { width } = useFrameSize(room, true);
  const step = workflow.steps.find((one) => one.name === page.step);
  const kind = NODE_KINDS.find((word) => word === workflow.graph.nodes.find((node) => node.name === page.step)?.kind) ?? 'step';
  const agent = page.hired ?? step?.spec.agent ?? null;
  const taking = (step?.spec.consumes ?? []).map((thing) => ({
    thing,
    from: workflow.steps.find((one) => one.spec.produces === thing)?.name ?? null,
  }));
  const then = [...new Set(workflow.graph.edges.filter((edge) => edge.kind !== 'loop' && edge.from === page.step).map((edge) => edge.to))];
  const signs = step?.output ? Object.keys(step.output.owners) : [];
  const named = new Map(
    workflow.steps.map((one) => {
      const who = one.hired ?? one.spec.agent;
      return [one.name, { agent: who ? [who, one.spec.model].filter(Boolean).join(' · ') : null, said: '' }] as const;
    }),
  );
  return (
    <header ref={room} className="min-w-0 space-y-3">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <CutButton {...stepEditLink(place, from, page.workflow, page.step)} className="order-last ml-auto">
            Edit
          </CutButton>
          <MarkOutline kind={kind} size={20} />
          <Body size="large" component="h1" className="font-mono font-semibold">
            {page.step}
          </Body>
          <Body
            size="small"
            component="span"
            data-from={from}
            className={`px-2 py-0.5 leading-none font-medium ${
              from === 'user' ? container.grey : 'bg-surface-container-highest text-on-surface-variant'
            }`}
          >
            {fromWord(from, place.factory)}
          </Body>
        </div>
        <Body size="small" colorRole="on-surface-variant" data-step-line>
          {[agent ?? 'no agent', step?.spec.model].filter(Boolean).join(' · ')}
          {step?.spec.effort && (
            <>
              {' · '}
              <RankWord scale="effort" word={step.spec.effort} harness={step.spec.harness} model={step.spec.model} />
            </>
          )}
        </Body>
      </div>
      <div className="space-y-2">
        <MarkLegend />
        <GraphMark
          size={width > 0 && width < GRAPH_AT_M ? 's' : 'm'}
          arrows
          workflow={{ graph: workflow.graph, gates: gatesOf(workflow.steps) }}
          starts={[]}
          named={named}
          wrap={pressStep((to) => {
            if (to !== page.step) void navigate(workflowLink(place, from, page.workflow, to));
          }, page.step)}
        />
      </div>
      <Body size="small" component="div" className="contents">
        <dl className="space-y-0.5">
          <Flow word="Takes">
            {taking.length ? taking.map((one) => (one.from ? `${one.thing} from ${one.from}` : one.thing)).join(', ') : 'nothing'}
          </Flow>
          <Flow word="Then">{then.length ? then.join(', ') : 'the end'}</Flow>
          <Flow word="Signs off">{signs.length ? signs.join(', ') : 'nothing'}</Flow>
        </dl>
      </Body>
    </header>
  );
}
