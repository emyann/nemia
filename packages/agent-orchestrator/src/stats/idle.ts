/**
 * What a factory's idle time is (`contracts/factory-activity.contract.ts`): the state of one factory at one instant and of all of them
 * together (`activityOf`, `overallActivityOf`), what the pass does to the row that holds how long a state has lasted (`spanMove`), the
 * facts each is judged on, read off the runs the pass holds and the views the runtime reported (`factsOf`), and the figures of a range of
 * UTC days off the rows (`figuresOf`, `idleViewOf`). Pure: `idle.verb.ts` reads and writes the rows.
 */
import type { EnginePhase, StatsActivity } from 'objects';
import type {
  Activity,
  ActivityFacts,
  ActivityOf,
  OpenSpan,
  OverallActivityOf,
  SpanMoveOf,
} from '../../contracts/factory-activity.contract.ts';
import type { HeldBack } from '../list/list.ts';
import { parkedOf, type WordView } from '../views/views-words.ts';
import { dayNamed, dayNumberOf, daysBefore } from './window.ts';

const DAY_MS = 86_400_000;

/** How long the daemon may go without looking before the time between counts as not measured: four of the passes its backstop makes. */
export const GAP_MS = 120_000;

/** How often a row that goes on says it was seen: less than `GAP_MS`, so a row looked at in time never lapses. */
const SEEN_EVERY_MS = 60_000;

/** The name the rows of all the factories together are under: no factory has it. */
export const TOGETHER = '';

/**
 * A factory's state from what the pass saw of it. Typed by its contract.
 * @param facts What the pass saw of the factory.
 */
export const activityOf: ActivityOf = (facts) => {
  if (facts.working || (facts.queued && !facts.paused)) return 'busy';
  if (!facts.open && !facts.queued && !facts.refused && !facts.asked) return 'empty';
  if (facts.paused || facts.refused) return 'held';
  return facts.asked ? 'person' : 'outside';
};

/**
 * The state of every factory together, from each one's. Typed by its contract.
 * @param factories Each factory's state; none is `empty`.
 */
export const overallActivityOf: OverallActivityOf = (factories) => {
  if (factories.includes('busy')) return 'busy';
  if (factories.includes('held')) return 'held';
  if (factories.includes('person')) return 'person';
  return factories.includes('outside') ? 'outside' : 'empty';
};

/**
 * What the pass does to a factory's rows. Typed by its contract.
 * @param span The factory's open row, or null where it has none.
 * @param now Its state now, or null where the factory is gone.
 * @param at The instant of the look.
 * @param gapMs How long the daemon may go without looking before the time between counts as not seen.
 * @public Exported for tsverify, which proves it by its contract.
 */
export const spanMove: SpanMoveOf = (span, now, at, gapMs) => {
  const lapsed = span !== null && at - span.seenMs > gapMs;
  if (span !== null && span.state === now && !lapsed) return { closeAt: null, openAt: null, idleSinceMs: span.idleSinceMs };
  const looked = span !== null && span.seenMs > at ? span.seenMs : at;
  const closeAt = span === null ? null : lapsed ? span.seenMs : looked;
  if (now === null) return { closeAt, openAt: null, idleSinceMs: null };
  if (now === 'busy') return { closeAt, openAt: looked, idleSinceMs: null };
  return { closeAt, openAt: looked, idleSinceMs: span === null || lapsed || span.idleSinceMs === null ? looked : span.idleSinceMs };
};

/**
 * Whether a task in each of the runtime's phases is at work: its session or its command is up, or on its way up or down. One held open that
 * waits for a word or a person is not, nor one settled, and one `pending` is read by its admission (`standsAs`).
 */
const AT_WORK: Readonly<Record<EnginePhase, boolean>> = {
  pending: false,
  starting: true,
  working: true,
  quiescent: true,
  'needs-human': false,
  'input-required': false,
  idle: false,
  restarting: true,
  'between-attempts': true,
  ending: true,
  stopping: true,
  succeeded: false,
  failed: false,
  stopped: false,
};

/** A task as the runtime's report shows it: its words, and where it stands with admission. */
export type SeenTask = WordView & { readonly admission?: 'queued' | 'admitted'; readonly waits?: HeldBack };

/**
 * How a task counts for its factory: `working`, `queued` for nothing but a slot, `refused` for memory or by the pause, or null where it is
 * none of them. A session the pause parked is `refused`, whatever its phase.
 * @param task The task as the runtime's report shows it.
 */
export const standsAs = (task: SeenTask) => {
  if (task.state.settled) return null;
  if (task.heldBack) return 'refused';
  if (task.admission === 'queued') return task.waits === undefined || task.waits.for === 'slot' ? 'queued' : 'refused';
  if (task.admission === 'admitted') return 'working';
  if (parkedOf(task) !== undefined) return 'refused';
  return AT_WORK[task.phase] ? 'working' : null;
};

/** An open run as its factory's state reads it: its tasks the runtime reports, and whether it asks something of a person. */
export type SeenRun = { readonly tasks: readonly SeenTask[]; readonly asks: boolean };

/**
 * What the pass saw of a factory (`ActivityFacts`).
 * @param runs Its open runs.
 * @param cardQueued Whether a card of it waits to start a run.
 * @param paused Whether the store is paused.
 */
export const factsOf = (runs: readonly SeenRun[], cardQueued: boolean, paused: boolean) => {
  const stands = new Set(runs.flatMap((run) => run.tasks.map(standsAs)));
  return {
    working: stands.has('working'),
    queued: stands.has('queued'),
    refused: stands.has('refused'),
    paused,
    asked: runs.some((run) => run.asks),
    open: runs.length > 0 || cardQueued,
  } satisfies ActivityFacts;
};

/** A row of `activity_spans`: one stretch of one state of a factory, open while `toMs` is null. */
export type SpanRow = OpenSpan & { readonly factory: string; readonly fromMs: number; readonly toMs: number | null };

/** What one look saw: each factory's state by name, `TOGETHER` among them, and whether a factory not named is gone or was not seen. */
export type Look = { readonly states: ReadonlyMap<string, Activity>; readonly gone: (factory: string) => boolean };

/**
 * What a look writes: the rows closed and where, those that never lasted, the rows opened, and the factories whose rows were seen again.
 */
export type SpanWrites = {
  readonly closed: readonly { readonly factory: string; readonly toMs: number }[];
  readonly dropped: readonly string[];
  readonly opened: readonly SpanRow[];
  readonly seen: readonly string[];
};

/**
 * What a look writes over the open rows (`spanMove` for each factory): a row that would end where it began is dropped, and the rows that
 * go on are said seen together, once the oldest of them was last seen `SEEN_EVERY_MS` ago. A factory the look could not see is left as it
 * is.
 * @param open The open rows.
 * @param look What the look saw.
 * @param at The instant of the look.
 */
export const spanWrites = (open: readonly SpanRow[], look: Look, at: number) => {
  const held = new Map(open.map((row) => [row.factory, row]));
  const moves = [...new Set([...held.keys(), ...look.states.keys()])].flatMap((factory) => {
    const row = held.get(factory) ?? null;
    const now = look.states.get(factory) ?? null;
    return now === null && !look.gone(factory) ? [] : [{ factory, row, now, ...spanMove(row, now, at, GAP_MS) }];
  });
  const ends = moves.flatMap(({ factory, row, closeAt }) =>
    row === null || closeAt === null ? [] : [{ factory, toMs: closeAt, lasted: closeAt > row.fromMs }],
  );
  const closed = ends.flatMap(({ factory, toMs, lasted }) => (lasted ? [{ factory, toMs }] : []));
  const dropped = ends.flatMap(({ factory, lasted }) => (lasted ? [] : [factory]));
  const opened = moves.flatMap(({ factory, now, openAt, idleSinceMs }) =>
    now === null || openAt === null ? [] : [{ factory, fromMs: openAt, toMs: null, seenMs: openAt, state: now, idleSinceMs }],
  );
  const on = moves.flatMap(({ row, closeAt }) => (row !== null && closeAt === null ? [row] : []));
  const seen = on.some((row) => at - row.seenMs >= SEEN_EVERY_MS) ? on.map((row) => row.factory) : [];
  return { closed, dropped, opened, seen } satisfies SpanWrites;
};

/** How long a factory was in each state. */
type Lasted = Readonly<Record<Activity, number>>;

/**
 * Nothing measured, over the words served (`StatsActivity`) as over the contract's own, so a word on one side alone fails the typecheck.
 */
const NEVER: Lasted = { busy: 0, held: 0, person: 0, outside: 0, empty: 0 } satisfies Record<StatsActivity, number>;

const together = (parts: readonly Lasted[]) =>
  parts.reduce<Lasted>(
    (sum, part) => ({
      busy: sum.busy + part.busy,
      held: sum.held + part.held,
      person: sum.person + part.person,
      outside: sum.outside + part.outside,
      empty: sum.empty + part.empty,
    }),
    NEVER,
  );

/**
 * How long each state of `rows` lasted on each UTC day, by day number: a row over midnight gives each day its part, and an open one lasts
 * to where it was last seen.
 * @param rows The rows of one factory.
 */
const lastedByDay = (rows: readonly SpanRow[]) => {
  const days = new Map<number, Lasted>();
  for (const row of rows) {
    const end = row.toMs ?? row.seenMs;
    for (let day = Math.floor(row.fromMs / DAY_MS); day * DAY_MS < end; day++) {
      const lasted = Math.min(end, (day + 1) * DAY_MS) - Math.max(row.fromMs, day * DAY_MS);
      const was = days.get(day) ?? NEVER;
      days.set(day, { ...was, [row.state]: was[row.state] + lasted });
    }
  }
  return days;
};

/** The figures of a stretch: the time measured, the time idle, its share of the time measured (null where none was), and each reason's. */
const figuresOf = (lasted: Lasted) => {
  const idleMs = lasted.empty + lasted.person + lasted.outside + lasted.held;
  const measuredMs = lasted.busy + idleMs;
  return {
    measuredMs,
    idleMs,
    share: measuredMs === 0 ? null : idleMs / measuredMs,
    emptyMs: lasted.empty,
    personMs: lasted.person,
    outsideMs: lasted.outside,
    heldMs: lasted.held,
  };
};

/** The state a factory's open row says now, and since when; null where it has none, or the daemon has not looked for `GAP_MS`. */
const nowOf = (rows: readonly SpanRow[], nowMs: number) => {
  const open = rows.find((row) => row.toMs === null);
  if (open === undefined || nowMs - open.seenMs > GAP_MS) return null;
  return { state: open.state, since: new Date(open.idleSinceMs ?? open.fromMs).toISOString() };
};

/**
 * The days a read of the idle time answers, off what was asked: up to today where no last day is given, and from the first day measured
 * where no first one is, with the window of as many days just before.
 * @param asked The first and the last day asked, where given.
 * @param firstMs The first instant any row holds, or null where there is no row.
 * @param nowMs The instant of the read.
 */
export const idleDays = (asked: { readonly from?: string; readonly to?: string }, firstMs: number | null, nowMs: number) => {
  const to = asked.to ?? dayNamed(Math.floor(nowMs / DAY_MS));
  const first = firstMs === null ? to : dayNamed(Math.floor(firstMs / DAY_MS));
  const from = asked.from ?? (first < to ? first : to);
  return { from, to, before: daysBefore(from, to) };
};

/**
 * The idle time over a range of UTC days (`view=idle`): of all the factories together, measured on its own and never summed, and of each
 * factory a row names, by name; each with its state now, its figures over the range and over the window before (null where nothing was
 * measured there), and a day at a time.
 * @param rows The rows that overlap the range or the window before, and every open one.
 * @param days The range and the window before it (`idleDays`).
 * @param nowMs The instant of the read.
 * @param factory The one factory to answer beside all together, or undefined for every one.
 */
export const idleViewOf = (rows: readonly SpanRow[], days: ReturnType<typeof idleDays>, nowMs: number, factory?: string) => {
  const by = new Map<string, SpanRow[]>();
  for (const row of rows) by.set(row.factory, [...(by.get(row.factory) ?? []), row]);
  const numbers = (from: string, to: string) =>
    Array.from({ length: dayNumberOf(to) - dayNumberOf(from) + 1 }, (_, n) => dayNumberOf(from) + n);
  const inRange = numbers(days.from, days.to);
  const inBefore = numbers(days.before.from, days.before.to);
  const of = (own: readonly SpanRow[]) => {
    const lasted = lastedByDay(own);
    const on = (day: number) => lasted.get(day) ?? NEVER;
    const before = figuresOf(together(inBefore.map(on)));
    return {
      now: nowOf(own, nowMs),
      range: figuresOf(together(inRange.map(on))),
      before: before.measuredMs === 0 ? null : before,
      days: inRange.map((day) => ({ day: dayNamed(day), ...figuresOf(on(day)) })),
    };
  };
  const names = [...by.keys()].filter((name) => name !== TOGETHER && (factory === undefined || name === factory)).sort();
  return {
    view: 'idle' as const,
    ...days,
    total: of(by.get(TOGETHER) ?? []),
    factories: names.map((name) => ({ factory: name, ...of(by.get(name) ?? []) })),
  };
};

/** What `view=idle` answers. */
export type IdleView = ReturnType<typeof idleViewOf>;
