/**
 * What the store says of a step's waits: where each stands (`waitsStood`), what a run or a card waits on besides its own record
 * (`askEdges`), and, once a task, whether a wait a step signed off with, or a card it lists, is refused (`readAsks`). A verb: it reads
 * the runs, the inbox and the factory.
 */
import { Effect } from 'effect';
import { cardsStood, type CardStood } from '../inbox/waited.verb.ts';
import type { Run, StepRecord, TaskPhase } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { hasGate } from '../status/status.ts';
import type { StepSpec } from '../step/step.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { cardsRefused } from '../card-node/listed-cards.store.ts';
import { changeFields } from '../changes/index.ts';
import { closeoutReader, keptParent, passParents, taskPhasesRead, type Parents } from '../views/views.verb.ts';
import { approvalOf } from '../wait-point/wait-point.ts';
import { cardKey, routeTo, runEdges, waitStanding, type ParentRun, type WaitEdge } from '../wait/wait.ts';
import type { Closeout } from '../closeout/index.ts';
import { askFields, askStateOf, stepAsksOf, waitAskRefused, type WaitAsk } from './step-asks.ts';

/** A wait of a step and where it stands: whether it is met, and the run it waits on, or the one its card's work stands at. */
export type WaitStood = { ask: WaitAsk; met: boolean; parent: ParentRun; card?: CardStood };

/** The run id `name` reads as, undefined where it is no run's. */
const runIdOf = (name: string) =>
  Effect.try({ try: () => RunId.read(name), catch: () => undefined }).pipe(Effect.orElseSucceed(() => undefined));

/** The run a wait names as the store has it, a name that is no run's id read as a run that is not there. */
const runStood = Effect.fnUntraced(function* (name: string, parents: Parents) {
  if ((yield* runIdOf(name)) !== undefined) return yield* keptParent(name, parents);
  return { standing: waitStanding({ known: false, status: null, released: false }) } satisfies ParentRun;
});

/**
 * Each wait with where it stands now, in the order asked.
 * @param waits The waits of a step.
 * @param parents The runs already read, by id; every run read here is kept in it.
 */
export const waitsStood = Effect.fnUntraced(function* (waits: readonly WaitAsk[], parents: Parents = passParents()) {
  const cards = yield* cardsStood(
    waits.flatMap((w) => (w.on.kind === 'Card' ? [w.on.name] : [])),
    parents,
  );
  const stood: WaitStood[] = [];
  for (const ask of waits) {
    const card = ask.on.kind === 'Card' ? cards.get(ask.on.name) : undefined;
    if (card !== undefined) {
      const met = askStateOf({ kind: 'wait', on: 'Card', release: card.release }) === 'met';
      stood.push({ ask, met, parent: card.parent, card });
      continue;
    }
    const parent = yield* runStood(ask.on.name, parents);
    stood.push({ ask, met: askStateOf({ kind: 'wait', on: 'Run', standing: parent.standing }) === 'met', parent });
  }
  return stood;
});

/** The steps of a run whose workflow cannot be read. */
const NO_STEPS: StepSpec[] = [];

/** The waits of the steps of `run` whose gate no approval has let through, each with its step: read off their closeouts. */
const waitsAtGates = Effect.fnUntraced(function* (run: Run) {
  if (run.cancelledAt || run.pruned) return [];
  const steps = yield* stepsOf(run).pipe(Effect.orElseSucceed(() => NO_STEPS));
  const gated = steps.filter((s) => askFields(s).length > 0 && hasGate(s, run) && run.steps[s.name]?.taskId && !approvalOf(run, s.name));
  if (!gated.length) return [];
  const { views } = yield* taskPhasesRead(run, { earlierTries: false });
  const said = closeoutReader(views, run, steps);
  return gated.flatMap((s) => stepAsksOf(s, said(s.name)).flatMap((ask) => (ask.kind === 'wait' ? [{ step: s.name, ask }] : [])));
});

/** What one run waits on: its own record's waits, and what the steps at its gates ask to wait on. */
const edgesOfRun = Effect.fnUntraced(function* (id: string) {
  const rid = yield* runIdOf(id);
  const run = rid === undefined ? undefined : yield* (yield* RunDoor).runs.find(rid);
  if (run === undefined) return [];
  const asked = (yield* waitsAtGates(run)).map(({ step, ask }) => {
    const target = ask.on.kind === 'Run' ? ask.on.name : cardKey(ask.on.name);
    return [
      target,
      `${id}'s step ${step} asks to wait on ${ask.on.kind === 'Run' ? ask.on.name : `card ${ask.on.name}`}`,
    ] satisfies WaitEdge;
  });
  return [...runEdges([run])(id), ...asked];
});

/** What a card waits on: the runs of its work not yet released and the cards it was passed on to, or, not started, its `after:`. */
const edgesOfCard = (name: string, stood: CardStood | undefined, onward: string | undefined) => {
  if (stood === undefined || stood.release.kind === 'released') return [];
  return [
    ...stood.open.map((at) => [at, `card ${name}'s work is ${at}`] satisfies WaitEdge),
    ...(onward === undefined || onward === name
      ? []
      : [[cardKey(onward), `card ${name} went on as card ${onward}`] satisfies WaitEdge as WaitEdge]),
    ...(stood.runs.length ? [] : (stood.card?.after ?? []).map((a) => [cardKey(a), `card ${name} waits on card ${a}`] satisfies WaitEdge)),
  ];
};

/** What opens a card's key (`cardKey`), read back to its name. */
const CARD_KEY = cardKey('');

/**
 * What every run and card reached from `starts` waits on, by key, read once: each run's `--after`, its hold and the waits asked at its
 * gates, and each card's work. What `routeTo` walks.
 * @param starts The runs and cards the walk starts at, by key (a run's id, or `cardKey`).
 * @param parents The runs already read, by id; every run read here is kept in it.
 */
export const askEdges = Effect.fnUntraced(function* (starts: readonly string[], parents: Parents = passParents()) {
  const edges = new Map<string, readonly WaitEdge[]>();
  const queue = [...starts];
  for (const key of queue) {
    if (edges.has(key)) continue;
    if (key.startsWith(CARD_KEY)) {
      const name = key.slice(CARD_KEY.length);
      const stood = (yield* cardsStood([name], parents)).get(name);
      edges.set(key, edgesOfCard(name, stood, stood?.release.kind === 'waiting' ? stood.release.card : undefined));
    } else edges.set(key, yield* edgesOfRun(key));
    queue.push(...(edges.get(key) ?? []).map(([next]) => next));
  }
  return (key: string) => edges.get(key) ?? [];
});

/** What a refused wait says, naming the fix; `route` is the way back, for a circle. */
const refusedWords = ({ ask }: WaitStood, reason: NonNullable<ReturnType<typeof waitAskRefused>>, route: readonly string[]) => {
  const target = `${ask.on.kind === 'Run' ? 'run' : 'card'} ${ask.on.name}`;
  const listed = ask.on.kind === 'Run' ? 'nemia get runs' : 'nemia get cards';
  const said = `the ask ${JSON.stringify(ask.name)} waits on ${target}`;
  switch (reason) {
    case 'Unknown':
      return `${said}, which the store does not have: name one ${listed} lists, or take the ask out, and sign off again.`;
    case 'Itself':
      return `${said}, which is this run's own work, so it would never be met: name other work, or take the ask out, and sign off again.`;
    case 'Cancelled':
      return `${said}, which was cancelled, so it would never be met: name the work that replaces it, or take the ask out, and sign off again.`;
    case 'Circle':
      return `${said}, which already waits on this run (${route.join('; ')}), so neither would go on: take the ask out, and sign off again.`;
  }
};

/** Why the store refuses a wait `run` asks, in words that name the fix, or null. */
const waitRefusal = Effect.fnUntraced(function* (run: Run, stood: WaitStood, parents: Parents) {
  const { ask, parent, card } = stood;
  const { standing } = parent;
  const key = ask.on.kind === 'Run' ? ask.on.name : cardKey(ask.on.name);
  const own = ask.on.kind === 'Run' ? ask.on.name === run.id : ask.on.name === run.from?.inbox || Boolean(card?.runs.includes(run.id));
  const route = own ? undefined : routeTo(key, run.id, yield* askEdges([key], parents));
  const reason = waitAskRefused({
    known: !(standing.kind === 'yours' && standing.why === 'missing'),
    own,
    cancelled: standing.kind === 'yours' && standing.why === 'cancelled',
    waitsBack: route !== undefined,
  });
  return reason === null ? null : refusedWords(stood, reason, route ?? []);
});

/**
 * Why the store refuses each of a step's waits it refuses, by the ask's name, in words that name the fix.
 * @param run The run the step is of.
 * @param waits The step's waits, each with where it stands.
 * @param parents The runs already read, by id; every run read here is kept in it.
 */
export const waitsRefused = Effect.fnUntraced(function* (run: Run, waits: readonly WaitStood[], parents: Parents = passParents()) {
  const refused: Record<string, string> = {};
  for (const stood of waits) {
    const why = yield* waitRefusal(run, stood, parents);
    if (why !== null) refused[stood.ask.name] = why;
  }
  return refused;
});

/**
 * Whether a pass is still to judge by the store what a step's current task signed off with: its record does not say it was
 * (`StepRecord.asksRead`), and it was not signed under a tick that judged none, as `filesDue` says it.
 * @param run The run the step is of.
 * @param record The step's record, or undefined where it has none.
 */
export const asksUnread = (run: Run, record: StepRecord | undefined) => {
  const taskId = record?.taskId;
  if (!taskId || !run.settlesCounted) return false;
  return !run.settlesCounted.includes(taskId) && record.asksRead?.taskId !== taskId;
};

/**
 * The steps whose asks and listed cards a pass judges by the store now, each task once (`asksUnread`): one whose task reads `succeeded` and
 * that may declare asks or changes.
 */
const asksDue = (steps: readonly StepSpec[], run: Run, phaseOf: (taskId: string) => TaskPhase) => {
  if (run.pruned || run.cancelledAt) return [];
  return steps.filter((step) => {
    const record = run.steps[step.name];
    if (!record?.taskId || record.check || !asksUnread(run, record)) return false;
    return askFields(step).length + changeFields(step).length > 0 && phaseOf(record.taskId) === 'succeeded';
  });
};

/** What `readAsks` reads of a run: its steps, each task's phase and each step's closeout. */
type Reads = {
  readonly steps: readonly StepSpec[];
  readonly phaseOf: (taskId: string) => TaskPhase;
  readonly signedOff: (step: string) => Closeout | undefined;
};

/**
 * Judge by the store the waits and the listed cards (`cardsRefused`) of each step due it, once a task, and keep on the step's record that
 * its task was judged and why each one refused is (`StepRecord.asksRead`), which unsigns the step where there is one, as a file it named
 * that is not there does. Answers how many steps it judged, each a write the record is owed, and a note for each whose closeout is not
 * accepted.
 * @param run The run, whose step records it marks.
 * @param r What the pass read of the run.
 * @param parents The runs already read, by id; every run read here is kept in it.
 */
export const readAsks = Effect.fnUntraced(function* (run: Run, r: Reads, parents: Parents) {
  const due = asksDue(r.steps, run, r.phaseOf);
  const notes: string[] = [];
  for (const step of due) {
    const record = run.steps[step.name];
    if (!record?.taskId) continue;
    const said = r.signedOff(step.name);
    const waits = stepAsksOf(step, said).flatMap((ask) => (ask.kind === 'wait' ? [ask] : []));
    const refused = {
      ...(yield* waitsRefused(run, yield* waitsStood(waits, parents), parents)),
      ...(yield* cardsRefused(run, step, said)),
    };
    run.steps[step.name] = { ...record, asksRead: { taskId: record.taskId, refused } };
    const names = Object.keys(refused);
    if (names.length) notes.push(`${step.name}: its closeout gives ${names.join(', ')}, which the run refuses — not accepted`);
  }
  return { read: due.length, notes };
});
