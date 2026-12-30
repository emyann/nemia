/**
 * The side section of a step's page: its session's figures and facts with the way to it, or, for a node that runs none, its kind and when
 * it ran or waited; what its gate asks with the one press, or the approval it was given and the way to the files answered; and what comes
 * next. It stands under the page's head where the page is narrow.
 */
import type { ReactNode } from 'react';
import type { NodeKind } from 'objects';
import { CutButton, CutFrame, LimitBar, TextLink, ToChip, type ChipWay } from '@/components/look';
import { Body, Label } from 'ui/ds';
import { PAGE_VIEWS } from '@/lib/chipAddress';
import { durationWords } from '@/lib/duration';
import { sessionLink, stepLink } from '@/lib/factoryAddress';
import { answersShown } from '@/lib/gateAnswered';
import { tryCostText } from '@/lib/cost';
import { memoryOf, NEAR_SAID } from '@/lib/inUse';
import { ink } from 'ui/facts/meaning';
import { millionthsOf } from 'ui/facts/money';
import { memoryWord } from '@/lib/queued';
import { ranOnWords } from '@/lib/ranOn';
import { nodeClockIn, routeShownOf } from '@/lib/nodeFacts';
import { whenWords } from '@/lib/runWords';
import { atCurrentTry, shownTryOf, useChosenTries, type RunDetail, type StepView } from '@/lib/runView';
import { sessionStandIn } from '@/lib/sessionStand';
import { sentenceOf } from '@/lib/stepNews';
import { stepPartOf, type StepPartModel } from '@/lib/stepPart';
import { ranOf } from '@/lib/stepSide';
import { cn } from '@/lib/utils';
import { RankWord } from '../../agent/RankWord';
import { Approved, nextOf } from '../../gate/Gate';
import { GateAside } from '../../gate/GateAside';
import { StateTag } from '../part/PartHead';
import { toViewLine } from './ViewLine';

/** Whether the page shows a try before the step's current one, whose memory, effort and filed model the store does not keep apart. */
const earlier = (step: StepView) => atCurrentTry(step) !== step;

/** A part of the section, under its name. */
function Block({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section aria-label={name} data-aside={name.toLowerCase()} className="flex min-w-0 flex-col gap-3">
      <Label size="large" component="h2" colorRole="on-surface-variant" className="uppercase">
        {name}
      </Label>
      {children}
    </section>
  );
}

/** One figure: its name, its value, words in place of one drawn small, a few words of it, and its bar where it has a limit. */
function Tile({
  name,
  value,
  words = false,
  note,
  bar,
  bad = false,
}: {
  name: string;
  value: string;
  words?: boolean;
  note?: string;
  bar?: ReactNode;
  bad?: boolean;
}) {
  return (
    <CutFrame size={12} ground="bg-surface-container" className="min-w-0">
      <div data-tile={name.toLowerCase()} className="flex h-full min-w-0 flex-col gap-0.5 p-3">
        <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
          {name}
        </Label>
        {words ? (
          <Body size="small" component="span" className="break-words">
            {sentenceOf(value)}
          </Body>
        ) : (
          <Body size="large" component="span" className={cn('font-mono break-words', bad && ink.failure)}>
            {value}
          </Body>
        )}
        {note && (
          <Body size="small" component="span" colorRole="on-surface-variant" className="break-words">
            {note}
          </Body>
        )}
        {bar}
      </div>
    </CutFrame>
  );
}

/** What the step spent, on its bar against its cap where both are measured. */
function SpentTile({ step, spend }: { step: StepView; spend: Exclude<StepPartModel['head']['spend'], 'none'> }) {
  if (spend.kind === 'words')
    return (
      <Tile
        name={spend.label}
        value={spend.said}
        words={spend.said !== step.spent?.said && spend.said !== step.budget?.said}
        note={spend.note}
      />
    );
  return (
    <Tile
      name={spend.label}
      value={step.spent?.said ?? spend.said}
      note={step.budget ? `of ${step.budget.said}` : ''}
      bad={spend.value > spend.max}
      bar={
        spend.max > 0 && (
          <LimitBar value={millionthsOf(spend.value)} limit={millionthsOf(spend.max)} label={spend.label} said={spend.said} />
        )
      }
    />
  );
}

/** What its session holds, or its peak once it ended, on its bar against its limit; nothing where nothing was measured. */
function MemoryTile({ step }: { step: StepView }) {
  const memory = memoryOf(step);
  if (memory === null) return null;
  const { value, limit, live, near } = memory;
  const of = limit === null ? null : `of ${memoryWord(limit)}`;
  const note = [live ? null : 'peak', of].filter((word) => word !== null).join(', ');
  return (
    <Tile
      name="Memory"
      value={memoryWord(value)}
      note={near ? `${note}. ${NEAR_SAID}` : note}
      bad={near}
      bar={
        limit !== null && (
          <LimitBar value={value} limit={Math.round(limit)} label="Memory" said={`${memoryWord(value)} ${of}`} near={near} />
        )
      }
    />
  );
}

/** What each kind of node is called, over a node that runs no session. */
const KINDS: Record<NodeKind, string> = {
  step: 'Step',
  condition: 'Route',
  workflow: 'Hand-off',
  card: 'Card',
  command: 'Command',
  wait: 'Wait',
  join: 'Join',
};

/** When something ran or waited: `start` null where it is not known, `end` null while it goes on or where it is not known. */
type Span = { readonly start: string | number | null; readonly end: string | number | null };

/** A span in words: one instant, from when to when, since when, or until when; null where neither is known. */
const spanWords = ({ start, end }: Span, now: Date) => {
  const [from, to] = [start, end].map((at) => (at === null ? null : whenWords(new Date(at), now)));
  if (from == null) return to == null ? null : `until ${to}`;
  if (to == null) return `since ${from}`;
  return start === end ? from : `${from} to ${to}`;
};

/** How long a route or a wait took: a route is decided at once; null where its start is not known. */
const nodeTook = (kind: NodeKind, { start, end }: Span, now: Date) => {
  if (start === null) return null;
  if (kind === 'condition') return 'instant';
  return durationWords(new Date(end ?? now).getTime() - new Date(start).getTime(), 'minute');
};

/**
 * What the section says of a node that decides or waits with no session of its own: its kind and when it did, none while nothing is known;
 * null for any other step, whose session or task has a clock.
 */
const nodeOf = (run: RunDetail, step: StepView, kind: NodeKind) =>
  kind === 'condition' || kind === 'wait' ? { kind, span: nodeClockIn(run, step) ?? { start: null, end: null } } : null;

/** A fact on a line of its own. */
function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-x-3 border-b border-outline-variant py-2">
      <Body size="small" component="dt" colorRole="on-surface-variant">
        {name}
      </Body>
      <Body size="small" component="dd" data-fact={name} className="m-0 break-words">
        {children}
      </Body>
    </div>
  );
}

/** Which try is shown of how many, and which round where the step went round. */
function TryRows({ step }: { step: StepView }) {
  const shown = shownTryOf(step);
  if (shown === undefined) return null;
  const rounds = new Set(step.tries.map((t) => t.round)).size;
  return (
    <>
      {rounds > 1 && (
        <Row name="Round">
          {shown.round} of {rounds}
        </Row>
      )}
      {rounds < step.tries.length || rounds === 1 ? (
        <Row name="Try">
          {shown.try} of {step.tries.length}
        </Row>
      ) : null}
    </>
  );
}

/**
 * What the try shown cost itself, or whose session it is in where it ran nothing of its own: on a step of several tries alone, whose
 * figure above is every try's, and not while the try is still at work, when nothing has priced it. A session's span is every turn's, so
 * a try a later one followed in its session has ended, whatever the session does since.
 */
function CostRow({ step }: { step: StepView }) {
  const shown = step.tries.length > 1 ? step.timeline.find((t) => t.try === step.shown) : undefined;
  const cost = shown && tryCostText(shown);
  if (!shown || !cost) return null;
  const followed = step.timeline.some((t) => t.try > shown.try && t.sessionOf === (shown.sessionOf ?? shown.try));
  const priced = followed || (shown.session === null ? shown.turn?.endedAt !== null : shown.session.at === 'ended');
  return !shown.used || priced ? <Row name="Cost">{cost}</Row> : null;
}

/** When the try shown ran, or a wait waited: nothing where neither its start nor its end is known. */
function RanRow({ step, node, now }: { step: StepView; node: ReturnType<typeof nodeOf>; now: Date }) {
  const span = node === null ? ranOf(step, now) : node.span;
  const words = span && spanWords(span, now);
  return words && <Row name={node?.kind === 'wait' ? 'Waited' : 'Ran'}>{words}</Row>;
}

/**
 * The facts of the try shown, each on its line: what it ran on, when, which try of how many and what that try cost. What an earlier try was
 * filed with is not kept, so of its model only what its harness reported is said, and of its effort nothing. A route or a wait with no
 * session spends nothing.
 */
function Facts({
  step,
  head,
  session,
  node,
  now,
}: {
  step: StepView;
  head: StepPartModel['head'];
  session: boolean;
  node: ReturnType<typeof nodeOf>;
  now: Date;
}) {
  const facts = head.facts === 'none' || !session ? [] : head.facts;
  const [own, effort] = ['Model', 'Effort'].map((key) => (earlier(step) ? undefined : facts.find((one) => one.key === key)));
  const latest = shownTryOf(step)?.attempts.latest ?? null;
  const model = earlier(step) ? latest?.model : own?.value;
  const on = latest && (latest.release ?? latest.harness) !== null ? ranOnWords({ ...latest, model: null }) : null;
  return (
    <dl className="m-0 border-t border-outline-variant">
      {model && <Row name="Model">{model}</Row>}
      {effort && <Row name="Effort">{effort.on ? <RankWord {...effort.on} word={effort.value} /> : effort.value}</Row>}
      <RanRow step={step} node={node} now={now} />
      <TryRows step={step} />
      <CostRow step={step} />
      {node !== null && <Row name="Spent">Nothing</Row>}
      {on && <Row name="On">{on}</Row>}
    </dl>
  );
}

/** How long the step took, or, for a node with no session, how long it decided or waited, nothing where that is not known. */
function TimeTile({ step, head, node, now }: { step: StepView; head: StepPartModel['head']; node: ReturnType<typeof nodeOf>; now: Date }) {
  const ran = ranOf(step, now);
  const took = node === null ? ran && durationWords(ran.ms, 'minute') : nodeTook(node.kind, node.span, now);
  if (took !== null) return <Tile name="Time" value={took} />;
  if (node !== null || head.time === 'none') return null;
  return <Tile name={head.time.label} value={head.time.value} words={head.kind === 'come'} note={head.time.note} />;
}

/** The figures and the facts of the try shown, under what it is, a session or a node, and the way to its session once one is filed. */
function Figures({ run, step, head, now }: { run: RunDetail; step: StepView; head: StepPartModel['head']; now: Date }) {
  const tries = useChosenTries();
  const stand = sessionStandIn(run, step);
  const session = stand !== 'none';
  const kind = run.graph.nodes.find((one) => one.name === step.name)?.kind ?? 'step';
  const node = session ? null : nodeOf(run, step, kind);
  return (
    <Block name={session ? 'Session' : 'Node'}>
      <div className="grid min-w-0 grid-cols-2 gap-2 @2xl/page:grid-cols-4 @max-2xl/page:[&>:last-child:nth-child(odd)]:col-span-2 @4xl/page:grid-cols-2 @4xl/page:[&>:last-child:nth-child(odd)]:col-span-2">
        {head.who !== 'none' && <Tile name="Agent" value={head.who.name} />}
        {!session && <Tile name="Kind" value={KINDS[kind]} />}
        <TimeTile step={step} head={head} node={node} now={now} />
        {session && head.spend !== 'none' && <SpentTile step={step} spend={head.spend} />}
        {!earlier(step) && <MemoryTile step={step} />}
      </div>
      <Facts step={step} head={head} session={session} node={node} now={now} />
      {session && stand !== 'unfiled' && (
        <CutButton quiet beside className="mt-1 self-start" {...sessionLink(run.factory, run.id, step.name, tries)}>
          Open the session
        </CutButton>
      )}
    </Block>
  );
}

/**
 * The gate waiting on a person, each thing it asks leading to its chip of the current try; else the approval it was given. And the way to
 * the files answered at the try shown, where there are some.
 */
function GateBlock({
  run,
  step,
  asked,
  chipOf,
  way,
}: {
  run: RunDetail;
  step: StepView;
  asked: boolean;
  chipOf: (field: string | null) => string | undefined;
  way: ChipWay;
}) {
  const { approval, budgets, changes } = step.gate ?? {};
  const answered = answersShown(step).length > 0 && (
    <Body size="medium" component="p">
      <ToChip way={way} chip={PAGE_VIEWS.gate} onFollow={toViewLine}>
        {asked ? 'Answered files' : 'Changed files'}
      </ToChip>
    </Body>
  );
  if (asked)
    return (
      <Block name="Gate">
        <GateAside key={step.current?.try ?? 0} chipOf={chipOf} way={way} onFollow={toViewLine} />
        {answered}
      </Block>
    );
  if (!approval && !answered) return null;
  return (
    <Block name="Gate">
      {approval && <Approved run={run.id} step={step.name} approval={approval} asks={step.stepAsks} budgets={budgets} changes={changes} />}
      {answered}
    </Block>
  );
}

/** A row of what comes next, in a cut frame. */
const NextRow = ({ children }: { children: ReactNode }) => (
  <CutFrame size={12} ground="bg-surface-container">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 p-3">{children}</div>
  </CutFrame>
);

/**
 * What comes next: the steps it is handed on to, each with its state and leading to its page; that its route ended the run; or that it is
 * the last. Nothing for a step that runs a session and hands on to none.
 */
function Next({ run, step, gave, now }: { run: RunDetail; step: StepView; gave: StepPartModel['gave']; now: Date }) {
  const tries = useChosenTries();
  const consumers = gave === 'none' ? [] : gave.consumers;
  const next = [...new Set(consumers.length > 0 ? consumers : nextOf(run, step.name))].filter((name) =>
    run.steps.some((s) => s.name === name),
  );
  const ends = routeShownOf(run, step)?.rows.some((row) => row.step === null && row.result === 'taken') ?? false;
  const alone = next.length === 0;
  const last = ends ? 'Ends the run' : alone ? 'Last step' : null;
  if (alone && sessionStandIn(run, step) !== 'none') return null;
  return (
    <Block name="Next">
      <ul className="flex flex-col gap-2">
        {last !== null && (
          <li data-next-end>
            <NextRow>
              <Body size="medium" component="span">
                {last}
              </Body>
            </NextRow>
          </li>
        )}
        {next.map((name) => (
          <li key={name} data-next={name}>
            <NextRow>
              <Body size="medium" component="span" className="min-w-0 font-mono break-words">
                <TextLink {...stepLink(run.factory, run.id, name, tries)}>{name}</TextLink>
              </Body>
              <StateTag head={stepPartOf(run, name, now).head} />
            </NextRow>
          </li>
        ))}
      </ul>
    </Block>
  );
}

/**
 * The side section.
 * @param props.run The run.
 * @param props.step The step.
 * @param props.part Its part.
 * @param props.asked Whether its gate waits on a person now.
 * @param props.chipOf The chip of the current try a thing the gate asks is answered on: a field's, or, null, the gate's own view.
 * @param props.way The way to the step's views.
 * @param props.now The instant its times are said at.
 */
export function WholeAside({
  run,
  step,
  part,
  asked,
  chipOf,
  way,
  now,
}: {
  run: RunDetail;
  step: StepView;
  part: StepPartModel;
  asked: boolean;
  chipOf: (field: string | null) => string | undefined;
  way: ChipWay;
  now: Date;
}) {
  return (
    <aside aria-label="Beside it" data-step-aside className="flex min-w-0 flex-col gap-8">
      <Figures run={run} step={step} head={part.head} now={now} />
      <GateBlock run={run} step={step} asked={asked} chipOf={chipOf} way={way} />
      <Next run={run} step={step} gave={part.gave} now={now} />
    </aside>
  );
}
