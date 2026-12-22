/**
 * What a step asks of the person, as it stands now (`stepAsksServed`): the one reader behind the run object, `nemia decide`, the feed and
 * the runs list, so they cannot say an ask differently. A verb: it reads where each wait stands.
 */
import { Effect } from 'effect';
import type { StepAsk } from 'objects';
import { inFlight } from '../cap/cap.ts';
import type { Closeout } from '../closeout/index.ts';
import { gateChanges } from '../gate-changes/gate-changes.ts';
import { tryOf, type Run, type StepStatus } from '../record/record.ts';
import { runSpend, spendKnown } from '../status/status.ts';
import type { StepSpec } from '../step/step.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';
import { passParents, spendReader, taskPhasesRead, type Parents } from '../views/views.verb.ts';
import { holdOf, releasedOf } from '../wait-point/wait-point.ts';
import { waysOut } from '../wait/wait.ts';
import { waitsStood, type WaitStood } from './asks-read.verb.ts';
import { askStateOf, stepAsksOf, type DoAsk, type GateAsking, type StepAskSaid } from './step-asks.ts';

/** The first line of some words, null where there is none. */
const firstLine = (words: string | undefined) => {
  const [line = ''] = (words ?? '').trim().split('\n');
  return line.replace(/^#+\s*/, '') || null;
};

/** Whether the hold on the run is the one the approval of `step` put, and still names what `ask` waits on. */
const holdsFor = (run: Run, step: string, ask: StepAskSaid) => {
  const held = holdOf(run);
  if (ask.kind !== 'wait' || run.cancelledAt || held?.gate?.step !== step || held.gate.try !== tryOf(run, step)) return false;
  return (ask.on.kind === 'Run' ? held.until : (held.cards ?? [])).includes(ask.on.name);
};

/** What a thing to do reads as: met by who ticked it and when, for the try the step is on. */
function doServed(run: Run, step: string, ask: DoAsk & { field: string }) {
  const word = run.steps[step]?.conditions?.[ask.name];
  const state = askStateOf({ kind: 'do', status: word?.status ?? null });
  return {
    name: ask.name,
    field: ask.field,
    kind: 'do',
    words: ask.what,
    why: ask.why,
    state,
    metAt: state === 'met' ? (word?.transitionedAt ?? null) : null,
    metBy: state === 'met' ? (word?.actor ?? null) : null,
    on: null,
    holds: false,
    command: state === 'met' ? null : `nemia condition ${run.id} ${step} ${ask.name} --status True`,
  } satisfies StepAsk as StepAsk;
}

/** The step at work of the run a wait is on, and what the run has cost: read off its tasks. */
const atWorkOf = Effect.fnUntraced(function* (record: Run | undefined) {
  if (record === undefined) return { step: null, costUsd: null };
  const { views, phaseOf } = yield* taskPhasesRead(record);
  const spent = runSpend(record, spendReader(views));
  return { step: inFlight(record, phaseOf)[0]?.name ?? null, costUsd: spendKnown(spent) ? spent.usd : null };
});

/**
 * When a run that succeeded ended: the last end of its steps' tasks and of their checks, a condition's among them. Null for a pruned run,
 * whose tasks are gone, and where none is known.
 */
const succeededAt = Effect.fnUntraced(function* (record: Run) {
  if (record.pruned) return null;
  const { views } = yield* taskPhasesRead(record, { earlierTries: false });
  const ends = [...views.values()].flatMap(({ state }) => (state.settled ? (state.attempts.at(-1)?.endedAt ?? []) : []));
  return ends.sort().at(-1) ?? null;
});

/**
 * The command that meets a wait by hand: the first way out of a run that never succeeds, its release, or the start of a card not started.
 */
const waitCommand = ({ ask, met, parent }: WaitStood, run: string) => {
  const { standing } = parent;
  if (met || (standing.kind === 'yours' && standing.why === 'missing')) return null;
  if (run === '') return ask.on.kind === 'Card' ? `nemia start ${ask.on.name}` : null;
  return waysOut({ run, ...(standing.kind === 'yours' && standing.why === 'failed' ? { failed: true } : {}) })[0] ?? null;
};

/** Where a wait stands, in words. */
const stoodWords = ({ ask, met, parent }: WaitStood, run: string) => {
  const { standing } = parent;
  const work = ask.on.kind === 'Run' || run === '' ? 'it' : run;
  if (met) return standing.kind === 'released' && standing.by === 'hand' ? `${work} was released by a person` : `${work} succeeded`;
  if (standing.kind === 'yours')
    return standing.why === 'missing'
      ? 'the store no longer has it, so it is never met'
      : `${work} ${standing.why === 'failed' ? 'failed' : 'was cancelled'}, so it is not met without you`;
  if (run === '') return 'no run was started from it yet';
  return `${work} has not succeeded yet`;
};

/** The run a wait's work is at in one word, null where there is none to say. */
const statusAt = ({ standing }: WaitStood['parent'], at: string) => {
  if (!at) return null;
  if (standing.kind === 'waiting') return standing.on === 'unread' ? null : standing.on;
  if (standing.kind === 'yours') return standing.why === 'missing' ? null : standing.why;
  return standing.by === 'hand' ? null : 'succeeded';
};

/** Whether a person is asked for a wait to be met: its run asks one, or never succeeds without one. */
const needsYou = ({ met, parent }: WaitStood) => !met && (parent.standing.kind === 'yours' || parent.asks === true);

/** When a wait was met and by whom: a person's release, else the end of the run that succeeded, which nobody met by hand. */
const metOf = Effect.fnUntraced(function* ({ met, parent: { record } }: WaitStood) {
  if (!met || !record) return { metAt: null, metBy: null };
  const released = releasedOf(record);
  return released ? { metAt: released.at, metBy: released.actor ?? null } : { metAt: yield* succeededAt(record), metBy: null };
});

/** What a wait reads as, with where the work it is on stands; the step at work and the cost only where `detail` asks. */
const waitServed = Effect.fnUntraced(function* (run: Run, step: string, stood: WaitStood, field: string, detail: boolean) {
  const { ask, met, parent, card } = stood;
  const { record } = parent;
  const at = ask.on.kind === 'Run' ? ask.on.name : (parent.at ?? '');
  const work = detail && !met ? yield* atWorkOf(record) : { step: null, costUsd: null };
  return {
    name: ask.name,
    field,
    kind: 'wait',
    words: ask.on.kind === 'Run' ? `${ask.on.name} succeeds` : `the work of card ${ask.on.name} succeeds`,
    why: ask.why,
    state: met ? 'met' : 'open',
    ...(yield* metOf(stood)),
    on: {
      kind: ask.on.kind,
      name: ask.on.name,
      run: at || null,
      title: firstLine(card?.card?.body ?? record?.brief),
      status: statusAt(parent, at),
      ...work,
      needsYou: needsYou(stood),
      message: stoodWords(stood, at),
    },
    holds: !met && holdsFor(run, step, ask),
    command: waitCommand(stood, at),
  } satisfies StepAsk;
});

/**
 * Each thing the step asks of the person, in the order its closeout asked it, as it stands now: none where it asks nothing.
 * @param run The run the step is of.
 * @param step The step.
 * @param said The step's closeout, or undefined where it has none.
 * @param parents The runs already read, by id; every run read here is kept in it.
 * @param detail Whether the step at work and the cost of what a wait is on are read too, which a list and the feed leave out.
 */
export const stepAsksServed = Effect.fnUntraced(function* (
  run: Run,
  step: StepSpec,
  said: Closeout | undefined,
  parents: Parents = passParents(),
  detail = false,
) {
  const asks = stepAsksOf(step, said);
  const waits = yield* waitsStood(
    asks.flatMap((ask) => (ask.kind === 'wait' ? [ask] : [])),
    parents,
  );
  const served: StepAsk[] = [];
  for (const ask of asks) {
    const stood = waits.find((w) => w.ask === ask);
    if (ask.kind === 'do') served.push(doServed(run, step.name, ask));
    else if (stood !== undefined) served.push(yield* waitServed(run, step.name, stood, ask.field, detail));
  }
  return served;
});

/** What `gatesAsking` reads of a run: its steps, each step's closeout, and each step's word. */
type Reads = {
  readonly steps: readonly StepSpec[];
  readonly closeoutOf: (step: string) => Closeout | undefined;
  readonly wordOf: (step: string) => StepStatus | undefined;
};

/**
 * What each step at its gate asks besides a yes, with the counts its waiting line says: no entry for a step that asks nothing more, and
 * nothing read for a run with no step at a gate.
 * @param run The run.
 * @param r What was read of the run.
 * @param parents The runs already read, by id; every run read here is kept in it.
 */
export const gatesAsking = Effect.fnUntraced(function* (run: Run, r: Reads, parents: Parents = passParents()) {
  const asking = new Map<string, GateAsking>();
  for (const step of r.steps) {
    const word = r.wordOf(step.name);
    if (word === undefined || !stepMeaningOf(word).atGate) continue;
    const asks = yield* stepAsksServed(run, step, r.closeoutOf(step.name), parents);
    const toFile = (gateChanges(run, step, r.steps, r.closeoutOf) ?? []).filter((c) => !c.declined).length;
    const open = (kind: StepAsk['kind']) => asks.filter((a) => a.kind === kind && a.state === 'open').length;
    if (asks.length || toFile) asking.set(step.name, { asks, waits: open('wait'), toDo: open('do'), toFile });
  }
  return asking;
});
