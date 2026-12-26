/**
 * The side section of a step's page: its session's figures and facts with the way to it, what its gate asks with the one press, or the
 * approval it was given, and the steps it is handed on to. It stands under the page's head where the page is narrow.
 */
import type { ReactNode } from 'react';
import { CutButton, CutFrame, LimitBar, TextLink } from '@/components/look';
import { Body, Label } from '@/components/ui/ds';
import { durationWords } from '@/lib/duration';
import { sessionLink, stepLink } from '@/lib/factoryAddress';
import { memoryOf, NEAR_SAID } from '@/lib/inUse';
import { ink } from '@/lib/meaning';
import { millionthsOf } from '@/lib/money';
import { memoryWord } from '@/lib/queued';
import { ranOnWords } from '@/lib/ranOn';
import { whenWords } from '@/lib/runWords';
import { atCurrentTry, shownTryOf, useChosenTries, type RunDetail, type StepView } from '@/lib/runView';
import { sessionStandIn } from '@/lib/sessionStand';
import { stepPartOf, type StepPartModel } from '@/lib/stepPart';
import { ranOf } from '@/lib/stepSide';
import { setTry } from '@/lib/tryAddress';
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

/** One figure: its name, its value, a few words of it, and its bar where it has a limit. */
function Tile({ name, value, note, bar, bad = false }: { name: string; value: string; note?: string; bar?: ReactNode; bad?: boolean }) {
  return (
    <CutFrame size={12} ground="bg-surface-container" className="min-w-0">
      <div data-tile={name.toLowerCase()} className="flex h-full min-w-0 flex-col gap-0.5 p-3">
        <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
          {name}
        </Label>
        <Body size="large" component="span" className={cn('font-mono break-words', bad && ink.failure)}>
          {value}
        </Body>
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
  if (spend.kind === 'words') return <Tile name={spend.label} value={spend.said} note={spend.note} />;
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
 * The facts of the try shown, each on its line: what it ran on, when, and which try of how many. What an earlier try was filed with is not
 * kept, so of its model only what its harness reported is said, and of its effort nothing.
 */
function Facts({ step, head, session, now }: { step: StepView; head: StepPartModel['head']; session: boolean; now: Date }) {
  const facts = head.facts === 'none' || !session ? [] : head.facts;
  const [own, effort] = ['Model', 'Effort'].map((key) => (earlier(step) ? undefined : facts.find((one) => one.key === key)));
  const ran = ranOf(step, now);
  const latest = shownTryOf(step)?.attempts.latest ?? null;
  const model = earlier(step) ? latest?.model : own?.value;
  const on = latest && (latest.release ?? latest.harness) !== null ? ranOnWords({ ...latest, model: null }) : null;
  return (
    <dl className="m-0 border-t border-outline-variant">
      {model && <Row name="Model">{model}</Row>}
      {effort && <Row name="Effort">{effort.on ? <RankWord {...effort.on} word={effort.value} /> : effort.value}</Row>}
      {ran !== null && (
        <Row name="Ran">
          {ran.end === null
            ? `since ${whenWords(new Date(ran.start), now)}`
            : `${whenWords(new Date(ran.start), now)} to ${whenWords(new Date(ran.end), now)}`}
        </Row>
      )}
      <TryRows step={step} />
      {on && <Row name="On">{on}</Row>}
    </dl>
  );
}

/** The figures and the facts of the try shown, and the way to its session where it runs one. */
function Figures({ run, step, head, now }: { run: RunDetail; step: StepView; head: StepPartModel['head']; now: Date }) {
  const tries = useChosenTries();
  const session = sessionStandIn(run, step) !== 'none';
  const ran = ranOf(step, now);
  const kind = run.graph.nodes.find((node) => node.name === step.name)?.kind ?? 'step';
  return (
    <Block name={session ? 'Session' : kind}>
      <div className="grid min-w-0 grid-cols-2 gap-2 @2xl/page:grid-cols-4 @4xl/page:grid-cols-2">
        {head.who !== 'none' && <Tile name="Agent" value={head.who.name} />}
        {ran !== null ? (
          <Tile name="Time" value={durationWords(ran.ms, 'minute')} />
        ) : (
          head.time !== 'none' && <Tile name={head.time.label} value={head.time.value} note={head.time.note} />
        )}
        {session && head.spend !== 'none' && <SpentTile step={step} spend={head.spend} />}
        {!earlier(step) && <MemoryTile step={step} />}
      </div>
      <Facts step={step} head={head} session={session} now={now} />
      {session && (
        <CutButton quiet beside className="mt-1 self-start" {...sessionLink(run.factory, run.id, step.name, tries)}>
          Open the session
        </CutButton>
      )}
    </Block>
  );
}

/** The gate waiting on a person, each thing it asks leading to its chip of the current try; else the approval it was given. */
function GateBlock({
  run,
  step,
  asked,
  at,
}: {
  run: RunDetail;
  step: StepView;
  asked: boolean;
  at: (field: string | null) => string | undefined;
}) {
  const tries = useChosenTries();
  const current = setTry({ ...(tries !== undefined && { try: tries }) }, step.name, null).try;
  const { approval, budgets, changes } = step.gate ?? {};
  if (asked)
    return (
      <Block name="Gate">
        <GateAside
          key={step.current?.try ?? 0}
          at={(field) => ({ ...stepLink(run.factory, run.id, step.name, current, at(field)), replace: true, resetScroll: false })}
          onFollow={toViewLine}
        />
      </Block>
    );
  if (!approval) return null;
  return (
    <Block name="Gate">
      <Approved run={run.id} step={step.name} approval={approval} asks={step.stepAsks} budgets={budgets} changes={changes} />
    </Block>
  );
}

/** The steps it is handed on to, each with its state and leading to its page. */
function Next({ run, step, gave, now }: { run: RunDetail; step: StepView; gave: StepPartModel['gave']; now: Date }) {
  const tries = useChosenTries();
  const consumers = gave === 'none' ? [] : gave.consumers;
  const next = [...new Set(consumers.length > 0 ? consumers : nextOf(run, step.name))].filter((name) =>
    run.steps.some((s) => s.name === name),
  );
  if (next.length === 0) return null;
  return (
    <Block name="Next">
      <ul className="flex flex-col gap-2">
        {next.map((name) => (
          <li key={name} data-next={name}>
            <CutFrame size={12} ground="bg-surface-container">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 p-3">
                <Body size="medium" component="span" className="min-w-0 font-mono break-words">
                  <TextLink {...stepLink(run.factory, run.id, name, tries)}>{name}</TextLink>
                </Body>
                <StateTag head={stepPartOf(run, name, now).head} />
              </div>
            </CutFrame>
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
 * @param props.at The chip of the current try a thing the gate asks is answered on: a field's, or, null, the gate's own view.
 * @param props.now The instant its times are said at.
 */
export function WholeAside({
  run,
  step,
  part,
  asked,
  at,
  now,
}: {
  run: RunDetail;
  step: StepView;
  part: StepPartModel;
  asked: boolean;
  at: (field: string | null) => string | undefined;
  now: Date;
}) {
  return (
    <aside aria-label="Beside it" data-step-aside className="flex min-w-0 flex-col gap-8">
      <Figures run={run} step={step} head={part.head} now={now} />
      <GateBlock run={run} step={step} asked={asked} at={at} />
      <Next run={run} step={step} gave={part.gave} now={now} />
    </aside>
  );
}
