/**
 * Where a run's wall time went, in seven parts that add up to it (`RunClock`): sessions at work, checks running, a wait on a person, a
 * wait for a slot, a wait on other runs, a wait on a card, and the rest.
 *
 * Pure, as `took.ts` is: a run and the views of its tasks, each saying when it was filed, in, the parts out. Each instant of the wall
 * belongs to the first part that covers it, in that order, so two sessions side by side count once, and a session at work while another
 * step waits at its gate is a session at work. `TimelineTotal` sums durations instead, and a fan-out's sum is more than its wall.
 */
import type { ClockPart } from '../../contracts/run-clock.contract.ts';
import { gateApproval, gateWait, holdOf } from '../wait-point/wait-point.ts';
import { runTasks, type Hold, type Run } from '../record/record.ts';
import { hasGate, sessionTasks } from '../status/status.ts';
import type { StepSpec } from '../step/step.ts';
import { hasStarted } from '../wait/wait.ts';
import { finishedAtOf } from '../run-state/run-state.ts';
import { firstFiledAt, timeline, type TaskClock, type TaskSpan, type Timeline, type TimelineTry } from './timeline.ts';
import { atWork, checkWaitsOf, gateWaitOf, ranIn, tryEndOf, unionMs, type Ran } from './took.ts';

/**
 * A run's wall time and its parts, in ms: `wallMs` is created → `until`, and the seven others add up to it exactly. `sessionsMs` is the
 * time any session of it ran; `checksMs` the time a check ran, or waited on its condition (`checkWaitsOf`: a verdict a program
 * writes), and no session did; `personMs` the time it waited on a person and nothing ran — at a gate until its approval, on a blocked
 * sign-off until its answer, on a step that waits on a person still, on a condition of a wait node they decide, on a hold a person alone
 * lifts; `slotMs` the time a task, or the run itself, waited for a slot and none of the three before held; `runsMs` the time it waited on
 * the runs it was started after (`after`), or was held until other runs succeed, and none of the four before held; `cardsMs` the time it
 * was held until a card is done, on a hold that names no run, and none of the five before held; `restMs` what none of the six covers: the
 * passes between two steps, and a wait of the run itself on a person, which the record does not date. While a hold stands on a run or a
 * card nothing is asked of a person and the run takes no slot, so their waits leave its time out (`outside`).
 */
export type RunClock = {
  wallMs: number;
  sessionsMs: number;
  checksMs: number;
  personMs: number;
  slotMs: number;
  runsMs: number;
  cardsMs: number;
  restMs: number;
};

/** An interval that ended, in epoch milliseconds. */
type Span = { from: number; to: number };

/** `spans` cut to `wall`, one with no end running to the wall's; an interval the cut leaves empty is dropped. */
const clipped = (spans: readonly Ran[], wall: Span) =>
  spans.flatMap((s) => {
    const from = Math.max(s.from, wall.from);
    const to = Math.min(s.to ?? wall.to, wall.to);
    return to > from ? [{ from, to }] : [];
  });

/** The intervals the tasks `ids` ran in (`ranIn`), a task `views` does not hold running nothing. */
const ranOf = (ids: readonly string[], views: ReadonlyMap<string, TaskClock>) =>
  ids.flatMap((id) => {
    const view = views.get(id);
    return view ? ranIn(view) : [];
  }) satisfies Ran[];

/** The interval between two instants, `to` null for one still open; none where `from` is not known. */
const spanOf = (from: string | null | undefined, to: string | null) =>
  from ? [{ from: Date.parse(from), to: to === null ? null : Date.parse(to) }] : [];

/** The waits at a gate that an approval closed: each approved try of a gated step, for as long as `gateWaitOf` says. */
const gateWaits = (run: Run, tl: Timeline, steps: readonly StepSpec[]) =>
  steps
    .filter((step) => hasGate(step, run))
    .flatMap((step) =>
      (tl.steps[step.name] ?? []).flatMap((t) => {
        const approval = gateApproval(run, gateWait(run, step.name, t.try));
        const ms = gateWaitOf(run, tl, step, t);
        if (!approval || ms === null) return [];
        const to = Date.parse(approval.at);
        return [{ from: to - ms, to }];
      }),
    );

/**
 * The waits on a person's answer to a blocked sign-off: from the end of the turn that asked to the first spawn of the turn that
 * answered.
 */
const answerWaits = (tl: Timeline) =>
  Object.values(tl.steps)
    .flat()
    .flatMap((t) => (t.turn?.asked && t.turn.spawnedAt ? spanOf(t.turn.heldFrom, t.turn.spawnedAt) : []));

/** The latest end among `tries` that ended (`tryEndOf`), or null where none did. */
const lastEndOf = (tries: readonly TimelineTry[]) =>
  tries
    .map(tryEndOf)
    .filter((at): at is string => at !== null)
    .sort()
    .at(-1) ?? null;

/**
 * The waits still open on a person: each step of `waiting`, from the end of its last try, or, for one whose last try has no end — a step
 * held at its gate before it is filed — from the latest end of the steps it comes after; none where neither is known. A join, which has no
 * try, waits from when it last turned to a person (`JoinRecord.since`).
 */
const openWaits = (run: Run, tl: Timeline, steps: readonly StepSpec[], waiting: readonly string[]) =>
  waiting.flatMap((name) => {
    const join = run.steps[name]?.join;
    if (join !== undefined) return spanOf(join.since, null);
    const own = tl.steps[name]?.at(-1);
    const after = steps.find((s) => s.name === name)?.after ?? [];
    return spanOf((own && tryEndOf(own)) ?? lastEndOf(after.flatMap((before) => tl.steps[before] ?? [])), null);
  });

/** A task's wait for a slot: filed → its first spawn, and still open while it is queued or starting; none where its filing is not known. */
const taskSlot = (span: TaskSpan | null) => {
  if (!span) return [];
  if (span.at === 'queued' || span.at === 'starting') return spanOf(span.filedAt, null);
  return span.spawnedAt ? spanOf(span.filedAt, span.spawnedAt) : [];
};

/**
 * The waits for a slot: each task's (`taskSlot`), and the run's own for a run slot (`SlotWait`), open until its first task is filed, but
 * for the time `held` covers, when a hold kept the run from taking one.
 */
const slotWaits = (run: Run, tl: Timeline, held: readonly Ran[]) => {
  const tasks = Object.values(tl.steps)
    .flat()
    .flatMap((t) => [...taskSlot(t.session), ...taskSlot(t.check)]);
  if (!tl.slot) return tasks;
  if (!hasStarted(run)) return [...tasks, ...outside(spanOf(tl.slot.from, null), held)];
  return [...tasks, ...(tl.slot.filedAt ? outside(spanOf(tl.slot.from, tl.slot.filedAt), held) : [])];
};

/**
 * The wait on the runs a run was started after (`after`): from its creation until the cap held it for a slot, or, where it never did, its
 * first filing, and open until then; none where it has started and no view says when.
 */
const runsWaits = (run: Run, views: ReadonlyMap<string, TaskClock>) => {
  if (!run.after?.length) return [];
  const until = run.slotHeldAt ?? firstFiledAt(run, views);
  return until === null && hasStarted(run) ? [] : spanOf(run.createdAt, until);
};

/** The part of the clock a hold's time is: a wait on the runs it names, else on its cards, else on the person who alone lifts it. */
const holdPart = ({ until, cards }: Pick<Hold, 'until' | 'cards'>) =>
  (until.length ? 'runsMs' : cards?.length ? 'cardsMs' : 'personMs') satisfies ClockPart;

/**
 * When the run was held, by what each hold waited on (`holdPart`): the holds lifted, and the one standing, open until it lifts, or until
 * the run's cancellation, past which nothing waits on it. One that says no moment it was put is dated by none.
 */
const holdWaits = (run: Run) => {
  const standing = holdOf(run);
  const held = [
    ...(run.lifted ?? []).map((hold) => ({ part: holdPart(hold), spans: spanOf(hold.from, hold.to) })),
    ...(standing ? [{ part: holdPart(standing), spans: spanOf(standing.at, run.cancelledAt ?? null) }] : []),
  ];
  const of = (part: ClockPart) => held.flatMap((hold) => (hold.part === part ? hold.spans.filter((s) => Number.isFinite(s.from)) : []));
  return { person: of('personMs'), runs: of('runsMs'), cards: of('cardsMs') };
};

/** `spans` with the time `holes` cover taken out, a span cut in two where one falls inside it. */
const outside = (spans: readonly Ran[], holes: readonly Ran[]) =>
  holes.reduce<readonly Ran[]>(
    (left, hole) =>
      left.flatMap((s) => {
        const [end, back] = [s.to ?? Infinity, hole.to ?? Infinity];
        if (back <= s.from || hole.from >= end) return [s];
        return [...(hole.from > s.from ? [{ from: s.from, to: hole.from }] : []), ...(back < end ? [{ from: back, to: s.to }] : [])];
      }),
    spans,
  );

/** Whether an interval of `spans` is still open. */
const anyOpen = (spans: readonly Ran[]) => spans.some((s) => s.to === null);

/**
 * A run's clock (`RunClock`) from its creation to `until`, never before it, with the one part of it that grows at that instant: the first
 * of the sessions, the checks, the person's turn, the slot, the runs and the cards it waits on whose time is open, else the rest.
 *
 * @param run The run whose clock is read.
 * @param views The engine's view of every task of the run (`runTasks`), each saying when it was filed (`State.filedAt`); a task it does
 *   not hold ran nothing, and one whose view says no filing waited for no slot that is known.
 * @param steps The workflow the run is judged by: whose gates and whose `after` the waits on a person read.
 * @param waiting The steps that wait on a person now (`waitingOnYou`), each an open wait.
 * @param until The instant the clock is read at, in epoch milliseconds.
 */
export function clockReadingOf(
  run: Run,
  views: ReadonlyMap<string, TaskClock>,
  steps: readonly StepSpec[],
  waiting: readonly string[],
  until: number,
) {
  const from = Date.parse(run.createdAt);
  const wall = { from, to: Math.max(from, until) };
  const tl = timeline(run, views, steps);
  const sessionIds = new Set(Object.values(run.steps).flatMap((record) => sessionTasks(record)));
  const checkIds = [...new Set(runTasks(run))].filter((id) => !sessionIds.has(id));
  const sessionRan = ranOf([...sessionIds], views);
  const waited = checkWaitsOf(run, views, steps, waiting);
  const checkRan = [...ranOf(checkIds, views), ...waited.checks];
  const holds = holdWaits(run);
  const held = [...holds.runs, ...holds.cards];
  const personWaits = [...gateWaits(run, tl, steps), ...answerWaits(tl), ...openWaits(run, tl, steps, waiting), ...waited.person];
  const parts = [
    { part: 'sessionsMs', spans: sessionRan },
    { part: 'checksMs', spans: checkRan },
    { part: 'personMs', spans: [...outside(personWaits, held), ...holds.person] },
    { part: 'slotMs', spans: slotWaits(run, tl, held) },
    { part: 'runsMs', spans: [...runsWaits(run, views), ...holds.runs] },
    { part: 'cardsMs', spans: holds.cards },
  ] as const satisfies readonly { part: ClockPart; spans: readonly Ran[] }[];
  const wallMs = wall.to - wall.from;
  const clock: RunClock = { wallMs, sessionsMs: 0, checksMs: 0, personMs: 0, slotMs: 0, runsMs: 0, cardsMs: 0, restMs: 0 };
  let covered: Span[] = [];
  let reach = 0;
  for (const { part, spans } of parts) {
    covered = [...covered, ...clipped(spans, wall)];
    const reached = unionMs(covered);
    clock[part] = reached - reach;
    reach = reached;
  }
  clock.restMs = wallMs - reach;
  const growing: ClockPart = parts.find(({ spans }) => anyOpen(spans))?.part ?? 'restMs';
  return { clock, growing };
}

/**
 * A run's clock (`RunClock`) from its creation to `until`, never before it.
 *
 * @param run The run whose clock is read.
 * @param views The engine's view of every task of the run, as `clockReadingOf` takes them.
 * @param steps The workflow the run is judged by.
 * @param waiting The steps that wait on a person now (`waitingOnYou`), each an open wait.
 * @param until The instant the clock is read at, in epoch milliseconds.
 */
export const clockOf = (
  run: Run,
  views: ReadonlyMap<string, TaskClock>,
  steps: readonly StepSpec[],
  waiting: readonly string[],
  until: number,
) => clockReadingOf(run, views, steps, waiting, until).clock;

/**
 * The clock of a run that is over, read at the instant its work stopped (`finishedAtOf`), as a list frames a finished run: what the stats
 * keep of it.
 *
 * @param run The run, finished or cancelled, so none of its steps waits on a person.
 * @param views The engine's view of every task of the run, as `clockReadingOf` takes them.
 * @param steps The workflow the run is judged by.
 */
export function clockAtEndOf(run: Run, views: ReadonlyMap<string, TaskClock>, steps: readonly StepSpec[]) {
  const worked = atWork(run, views, checkWaitsOf(run, views, steps, []).checks);
  const ended = finishedAtOf({ atWork: worked, cancelledAt: run.cancelledAt ?? null, createdAt: run.createdAt });
  return clockOf(run, views, steps, [], Date.parse(ended));
}

/**
 * The time a run was at work, in ms, off its clock: its sessions and its checks, and none of its waits.
 *
 * @param clock The clock, or the part of one that holds the two.
 */
export const workedMs = (clock: Pick<RunClock, 'sessionsMs' | 'checksMs'>) => clock.sessionsMs + clock.checksMs;

/**
 * When a run's present wait on a person began, as an ISO instant: the earliest start among the waits open on one — each step of
 * `waiting`, dated as the open part of `personMs` dates it (`openWaits`), and `held`. Null where none is dated: nothing waits, or the
 * record dates none of what does.
 *
 * @param run The run asked of.
 * @param views The engine's view of every task of the run, as `clockOf` takes them.
 * @param steps The workflow the run is judged by.
 * @param waiting The steps that wait on a person now (`waitingOnYou`).
 * @param held When a hold that only a person lifts was placed, null for a run with none.
 */
export function waitingSinceOf(
  run: Run,
  views: ReadonlyMap<string, TaskClock>,
  steps: readonly StepSpec[],
  waiting: readonly string[],
  held: string | null,
) {
  const starts = [...openWaits(run, timeline(run, views, steps), steps, waiting), ...spanOf(held, null)].map((wait) => wait.from);
  return starts.length ? new Date(Math.min(...starts)).toISOString() : null;
}
