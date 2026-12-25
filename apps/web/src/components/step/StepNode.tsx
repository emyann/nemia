import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { GraphNode } from '../../lib/api/graph.ts';
import type { WorkflowStepSpec } from '../../lib/api/library.ts';
import type { StepView } from '../../lib/runView';
import { LOOP_SOURCE, LOOP_TARGET } from '../../lib/canvas';
import { contextText } from '../../lib/builder';
import type { Routed } from '../../lib/routing';
import type { Frozen } from '../../lib/frozen';
import { RankWord, type Ranked } from '../agent/RankWord';
import { TextLink } from '../look';
import { CARD_ACT_WORDS, cardActsText } from '../../lib/cardActs';
import { Body, Label } from '@/components/ui/ds';
import { cn } from '@/lib/utils';
import { focusRing } from '@/components/ui/ds/utils';

/** A step's place in the order, `step 02`. */
const stepLabel = (index: number) => `step ${String(index + 1).padStart(2, '0')}`;

/** What cuts a spec line's value to its lines. */
const CLAMP = { 2: 'line-clamp-2', 3: 'line-clamp-3' } as const;

/** The scale each ranked line of a spec is on, by its label. */
const RANKED: Readonly<Record<string, Ranked['scale']>> = { effort: 'effort', mode: 'fence', sandbox: 'fence' };

/**
 * A spec line's value: an effort, a mode or a sandbox with its level before it (`RankWord`), any other as it is.
 * @param props.label The line's label, as `specLines` names it.
 * @param props.value What it says.
 * @param props.spec The step's spec, whose harness and model say the scale.
 */
export function SpecValue({ label, value, spec }: { label: string; value: string; spec: WorkflowStepSpec }) {
  const scale = RANKED[label];
  return scale ? <RankWord scale={scale} word={value} harness={spec.harness} model={spec.model} /> : <>{value}</>;
}

/**
 * A step's spec, a fact a line, under its node: each line's label, quiet, and its value in mono, cut to `clamp` lines with the whole on
 * its tooltip.
 */
function SpecLines({ lines, spec, clamp }: { lines: ReturnType<typeof specLines>; spec: WorkflowStepSpec; clamp: 2 | 3 }) {
  return (
    <Body size="small" component="div" className="contents">
      <dl className="space-y-0.5 border-t border-outline-variant px-3 py-1.5">
        {lines.map(([label, value, title = value]) => (
          <div key={label} className="flex min-w-0 gap-1.5">
            <dt className="shrink-0 text-on-surface-variant">{label}</dt>
            <dd className={`min-w-0 font-mono break-words text-on-surface ${CLAMP[clamp]}`} title={title}>
              <SpecValue label={label} value={value} spec={spec} />
            </dd>
          </div>
        ))}
      </dl>
    </Body>
  );
}

/**
 * Who does a step and what on, as its node says it: its agent first where it has one, then the harness and the model, or that it takes the
 * default.
 *
 * @param spec the step's agent, harness and model, each none where the step sets none
 */
export const runsOn = (spec: { agent?: string | null; harness: string | null; model: string | null }) =>
  `${spec.agent ? `${spec.agent} · ` : ''}${spec.harness ?? 'default harness'} · ${spec.model ?? 'default model'}`;

/**
 * A step of a workflow no run has started: `index` is its place in the workflow's order, `spec` what its frontmatter sets. `build` while
 * the builder has it (`WorkflowBuilder`): whether it has changes not saved, whether the last save was refused for it, and whether it is the
 * one its form shows.
 */
type SpecNodeData = {
  name: string;
  index: number;
  spec: WorkflowStepSpec;
  build?: { unsaved: boolean; refused: boolean; selected: boolean };
  /** Its node in the graph where it is no plain step, and a condition's routes (`routesOf`). */
  node?: Frozen<GraphNode> | null;
  routes?: string[];
};
export type SpecFlowNode = Node<SpecNodeData, 'spec'>;

/** The most tools a node writes out. Past it the node counts them, and the names are the line's title: a list of four runs long. */
const TOOLS_WRITTEN_OUT = 3;

/** What a step that sets no effort, or no tools, runs with: its harness's, as the run page's spec rows say it. */
const HARNESS_OWN = "harness's own";

/**
 * What a step is set to do beyond what it runs on, as its node lists it: its check, its effort, its context window, its tools, its
 * permission mode and its loop. The check, the window, the mode and the loop only when the step sets them; the effort and the tools always,
 * `harness's own` where it sets none — what a session runs with is the thing a person reads a workflow for, and a step that says nothing
 * gets the most. The rest of its keys are on the step's file. A line's `title`, when it has one, is what its value stands for — the tools'
 * names, where the value counts them — and is the value itself otherwise.
 *
 * @param spec the workflow step's spec
 */
export function specLines(spec: WorkflowStepSpec) {
  const lines: Array<[string, string, string?]> = [];
  if (spec.check) lines.push(['check', spec.check]);
  lines.push(['effort', spec.effort ?? HARNESS_OWN]);
  if (spec.context !== null && spec.context !== undefined) lines.push(['context', contextText(spec.context)]);
  if (!spec.tools) lines.push(['tools', HARNESS_OWN]);
  else if (!spec.tools.length) lines.push(['tools', 'none']);
  else {
    const names = spec.tools.join(', ');
    lines.push(spec.tools.length > TOOLS_WRITTEN_OUT ? ['tools', String(spec.tools.length), names] : ['tools', names]);
  }
  if (spec.permissionMode) lines.push(['mode', spec.permissionMode]);
  if (spec.sandbox) lines.push(['sandbox', spec.sandbox]);
  if (spec.loop) lines.push(['loop', `${spec.loop} · ${spec.rounds} ${spec.rounds === 1 ? 'round' : 'rounds'}`]);
  return lines;
}

/**
 * The step node in its spec mode, for a workflow before any run of it: the frame, the head and the handles a run's step has, in
 * the order `StepNode` has them, so an edge meets a step here where it meets it on a run; and where a run's step has its status and
 * its attempt, what the step is set to do (`specLines`), each value wrapped to three lines, since a check is a command a person reads
 * whole, then whole on hover. No status and no attempt: nothing has happened to it. Ringed on keyboard focus. While the builder has it,
 * it is a `BuildingNode`.
 */
export function SpecNode({
  data: { name, index, spec, build, node = null, routes = [] },
  sourcePosition = Position.Right,
  targetPosition = Position.Left,
}: NodeProps<SpecFlowNode>) {
  const lines = specLines(spec);
  if (build)
    return (
      <BuildingNode
        name={name}
        index={index}
        lines={lines}
        spec={spec}
        build={build}
        sourcePosition={sourcePosition}
        targetPosition={targetPosition}
      />
    );

  return (
    <div
      data-spec
      data-node-kind={node?.kind}
      className={cn(
        'w-56 cursor-pointer overflow-hidden border border-outline bg-surface-container-low text-on-surface shadow-sm',
        focusRing({ className: 'hover:border-on-surface-variant in-focus-visible:outline-solid' }),
      )}
    >
      <Handle type="target" position={targetPosition} isConnectable={false} className="opacity-0" />

      <div className="px-3 pt-2 pb-2">
        <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
          {node ? `${node.kind} · ${stepLabel(index)}` : stepLabel(index)}
        </Label>
        <Body size="medium" className="mt-0.5 truncate font-semibold" title={name}>
          {name}
        </Body>
        <Body size="small" colorRole="on-surface-variant" className="mt-0.5 truncate font-mono">
          {nodeLine(node, spec)}
        </Body>
      </div>

      {node?.kind === 'condition' && <RouteBand node={node} routes={routes} taken={null} routed={null} sent={null} />}

      {lines.length > 0 && node?.kind !== 'workflow' && node?.kind !== 'card' && <SpecLines lines={lines} spec={spec} clamp={3} />}

      <Handle type="source" position={sourcePosition} isConnectable={false} className="opacity-0" />
      <Handle id={LOOP_SOURCE} type="source" position={Position.Bottom} isConnectable={false} className="opacity-0" />
      <Handle id={LOOP_TARGET} type="target" position={Position.Bottom} isConnectable={false} className="opacity-0" />
    </div>
  );
}

/** A handle a person drags from or to while building: a dot on the node's edge, in the colour of the edge it draws. */
const HANDLE = '!size-3 !border-2 !border-surface-container-low';

/**
 * The spec node while the builder has it: the same head and lines, with handles a person draws edges with. Drag from the right-hand dot to
 * a step's left-hand dot and that step waits on this one (`after:`); drag from the grey dot underneath to another step and this one runs
 * that step again (`loop:`). The dot a loop comes into sits beside it, and takes no drag of its own. A step not saved says so under its
 * name, and a step the last save was refused for is drawn as a failure.
 */
function BuildingNode({
  name,
  index,
  lines,
  spec,
  build,
  sourcePosition,
  targetPosition,
}: {
  name: string;
  index: number;
  lines: ReturnType<typeof specLines>;
  spec: WorkflowStepSpec;
  build: NonNullable<SpecNodeData['build']>;
  sourcePosition: Position;
  targetPosition: Position;
}) {
  return (
    <div
      data-spec
      data-building
      data-unsaved-step={build.unsaved || undefined}
      data-refused-step={build.refused || undefined}
      className={[
        'w-56 cursor-pointer bg-surface-container-low text-on-surface shadow-sm',
        build.refused ? 'border-2 border-failure' : 'border border-outline',
        build.selected ? 'outline-2 outline-offset-2 outline-on-surface' : '',
      ].join(' ')}
    >
      <Handle
        type="target"
        position={targetPosition}
        isConnectableStart={false}
        title={`Drop to make ${name} wait on it`}
        className={`${HANDLE} !bg-outline`}
      />

      <div className="px-3 pt-2 pb-2">
        <div className="flex items-center justify-between gap-2">
          <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
            {stepLabel(index)}
          </Label>
          {build.unsaved && (
            <Label size="small" component="span" className="bg-yours-container px-1.5 text-on-yours-container">
              unsaved
            </Label>
          )}
        </div>
        <Body size="medium" className="mt-0.5 truncate font-semibold" title={name}>
          {name}
        </Body>
        <Body size="small" colorRole="on-surface-variant" className="mt-0.5 truncate font-mono">
          {runsOn(spec)}
        </Body>
      </div>

      {lines.length > 0 && <SpecLines lines={lines} spec={spec} clamp={2} />}

      <Handle type="source" position={sourcePosition} title={`Drag to a step that waits on ${name}`} className={`${HANDLE} !bg-outline`} />
      <Handle
        id={LOOP_SOURCE}
        type="source"
        position={Position.Bottom}
        title={`Drag to a step ${name} waits on: loop`}
        style={{ left: '70%' }}
        className={`${HANDLE} !bg-rest`}
      />
      <Handle
        id={LOOP_TARGET}
        type="target"
        position={Position.Bottom}
        isConnectableStart={false}
        title={`Where a loop back to ${name} comes in`}
        style={{ left: '30%' }}
        className={`${HANDLE} !bg-sage`}
      />
    </div>
  );
}

/** What a card node does, in the canvas's plain words: it applies changes, or sends the run's own card back. */
const cardNodeDoes = (node: Frozen<GraphNode>) => (node.forEach === undefined ? 'sends its card back' : 'applies changes');

/**
 * What a node that is no plain step runs on, in its node's second line: the workflow a workflow node starts a run of, what a card node
 * does to cards (`cardNodeDoes`); a condition with an agent (a judge) runs on it as a step does, and one with none answers its route
 * with no session.
 */
function nodeLine(
  node: Frozen<GraphNode> | null | undefined,
  spec: { agent?: string | null; harness: string | null; model: string | null } | null,
) {
  if (node?.kind === 'workflow') return `starts a run of ${node.workflow ?? 'a workflow'}`;
  if (node?.kind === 'card') return `${cardNodeDoes(node)}, no session`;
  if (node?.kind === 'condition' && !spec?.agent) return 'answers its route, no session';
  if (node?.kind === 'command') return spec?.agent ? `runs a command as ${spec.agent}, no session` : 'runs a command, no session';
  if (node?.kind === 'wait') return 'waits on its conditions, no session';
  return spec ? runsOn(spec) : 'no spec';
}

/** What a workflow node sent, under its head: the runs it started for its parts counted, the run it started, or the card it filed. */
function SentBand({ sent }: { sent: StepView['sent'] | null }) {
  return sent && 'runs' in sent ? (
    <Body
      size="small"
      data-sent={sent.runs.map((r) => r.run).join(' ')}
      title={`The runs this node started: ${sent.runs.map((r) => `${r.part} (${r.run})`).join(', ')}`}
      className="truncate border-t border-outline-variant px-3 py-1"
    >
      <span className="text-on-surface-variant">started </span>
      {sent.runs.length} {sent.runs.length === 1 ? 'run' : 'runs'}
    </Body>
  ) : sent && 'cards' in sent ? (
    <Body
      size="small"
      data-sent={sent.cards.map((c) => c.card).join(' ')}
      title={`What this node did: ${sent.cards.map((c) => `${c.card} (${CARD_ACT_WORDS[c.act].words})`).join(', ')}`}
      className="truncate border-t border-outline-variant px-3 py-1"
    >
      <span className="text-on-surface-variant">cards </span>
      {cardActsText(sent.cards)}
    </Body>
  ) : sent && 'run' in sent ? (
    <Body size="small" data-sent={sent.run} className="truncate border-t border-outline-variant px-3 py-1">
      <span className="text-on-surface-variant">started </span>
      <TextLink to="/runs/$runId" params={{ runId: sent.run }} title={`The run ${sent.run}, which this node started`}>
        {sent.run}
      </TextLink>
    </Body>
  ) : sent ? (
    <Body size="small" data-sent={sent.card} className="truncate border-t border-outline-variant px-3 py-1">
      <span className="text-on-surface-variant">sent </span>
      <TextLink to="/inbox/$name" params={{ name: sent.card }} title={`The card ${sent.card}`}>
        {sent.card}
      </TextLink>
    </Body>
  ) : null;
}

/**
 * What a condition, a workflow node or a card node says of its routing, under its head: a condition its routes, the one it took in bold
 * and marked `data-taken`, the one a gate proposes said so, and each it ends on followed by `(ends)`; a workflow or card node the card it
 * sent, a link to the card's page, which names the run it started.
 */
function RouteBand({
  node,
  routes = [],
  taken = null,
  routed = null,
  sent = null,
}: {
  node: Frozen<GraphNode>;
  routes?: readonly string[];
  taken?: string | null;
  routed?: Routed | null;
  sent?: StepView['sent'] | null;
}) {
  if (node.kind === 'workflow' || node.kind === 'card') return <SentBand sent={sent} />;
  const proposes = routed?.kind === 'proposes' ? routed.route : null;
  return (
    <Body
      size="small"
      colorRole="on-surface-variant"
      data-routes
      title={taken ? `It took the route ${taken}.` : proposes ? `It proposes the route ${proposes}.` : 'No route taken yet.'}
      className="truncate border-t border-outline-variant px-3 py-1 font-mono"
    >
      {routes.map((route, i) => (
        <span key={route}>
          {i > 0 && ' · '}
          <span
            data-route={route}
            data-taken={route === taken || undefined}
            className={route === taken ? 'font-semibold text-on-surface' : undefined}
          >
            {route === taken ? `→ ${route}` : route}
            {node.ends?.includes(route) && ' (ends)'}
          </span>
        </span>
      ))}
      {proposes && <span data-proposes={proposes}>{` · proposes ${proposes}`}</span>}
    </Body>
  );
}
