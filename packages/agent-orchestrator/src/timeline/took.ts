/**
 * What a run took: its time at work and the tokens its sessions used, off the engine's views of its tasks; and how long a person took to
 * approve a try at a gate (`gateWaitOf`), off its timeline.
 *
 * Pure, as `timeline.ts` is: a run and the views in, the figures and their words out. The api hands them to the board beside the run's
 * cost, and the board adds the time since a task still running started, which only it can count second by second.
 */
import type { ClockPart } from '../../contracts/run-clock.contract.ts';
import { checkTasksOf, runTasks, type Hold, type Run } from '../record/record.ts';
import type { EarlierTry } from '../retry/index.ts';
import { gateApproval, gateWait, holdOf } from '../wait-point/wait-point.ts';
import { runsSession } from '../harness/harness.ts';
import { sessionTasks } from '../status/status.ts';
import { count, type Consumed } from '../usage/usage.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';
import { isWaitNode } from '../wait-node/index.ts';
import { signedAndHeld, taskUsage, timeline, type AttemptClock, type TaskClock, type Timeline, type TimelineTry } from './timeline.ts';

/**
 * A run's time at work: how long any session or check of it was running, a check's wait on its condition while no hold stood included,
 * two at once counted once, and a wait at a gate, a hold, a slot or another run counted for nothing: its clock's sessions and checks
 * together. `ms` is the
 * union of the intervals its tasks ran in that ended — cut at `since` while one still runs; `since` the earliest start of those still
 * running, null when none is; `endedAt` the last end once none is, null while one is or while
 * nothing ran.
 */
export type AtWork = { ms: number; since: string | null; endedAt: string | null };

/** An interval a task ran in, in epoch milliseconds: `to` null while it still runs. */
export type Ran = { from: number; to: number | null };

/**
 * The intervals one task ran in, turn by turn as `timeline`'s `ranOf` counts them: a turn's first spawn to its last end, an attempt that
 * never started (`unstartable`) left out. The last turn of a task neither settled nor held open and signed (`signedAndHeld`) still runs
 * when it has no end; a turn that has none otherwise is left out, as one the record does not say the end of.
 * @param view The engine's view of the task.
 */
export function ranIn(view: TaskClock) {
  const turns = new Map<number, AttemptClock[]>();
  for (const a of view.state.attempts) {
    if (a.reason !== 'unstartable') turns.set(a.turn ?? 0, [...(turns.get(a.turn ?? 0) ?? []), a]);
  }
  const over = view.state.settled !== null || signedAndHeld(view);
  return [...turns.values()].flatMap<Ran>((turn, i, all) => {
    const from = turn.find((a) => a.spawnedAt)?.spawnedAt;
    if (!from) return [];
    const to = turn.at(-1)?.endedAt;
    if (to) return [{ from: Date.parse(from), to: Date.parse(to) }];
    return over || i < all.length - 1 ? [] : [{ from: Date.parse(from), to: null }];
  });
}

/**
 * The length of the union of intervals that all ended.
 * @param spans The intervals, each from and to in ms since the epoch.
 */
export function unionMs(spans: ReadonlyArray<{ from: number; to: number }>) {
  let ms = 0;
  let reach = -Infinity;
  for (const s of [...spans].sort((a, b) => a.from - b.from)) {
    if (s.to <= reach) continue;
    ms += s.to - Math.max(s.from, reach);
    reach = s.to;
  }
  return ms;
}

/**
 * How long one task ran, off the engine's view of it: the union of its turns that ended (`ranIn`), a turn still running left out.
 * @param view The engine's view of the task.
 */
export const ranMs = (view: TaskClock) => unionMs(ranIn(view).flatMap((s) => (s.to === null ? [] : [{ from: s.from, to: s.to }])));

/**
 * A run's time at work (`AtWork`), off the engine's views of its tasks: every step's, every check's, every earlier try's (`runTasks`).
 * `views` may hold other runs' tasks too, and a task it does not hold — one the engine has no record of — ran nothing. A join that passed
 * ran nothing, and is the end of a run it was the last act of. Pure.
 * @param run The run's steps, whose tries name its tasks.
 * @param views The engine's views of tasks, by task id.
 * @param waited The checks' waits on their conditions (`checkWaitsOf`), at work as a check that runs is; none for a task's time alone.
 */
export function atWork(run: Pick<Run, 'steps'>, views: ReadonlyMap<string, TaskClock>, waited: readonly Ran[] = []) {
  const ran = [...new Set(runTasks(run))].flatMap((id) => {
    const view = views.get(id);
    return view ? ranIn(view) : [];
  });
  const spans = [...ran, ...waited];
  const open = spans.flatMap((s) => (s.to === null ? [s.from] : []));
  const since = open.length ? Math.min(...open) : null;
  const ended = spans.flatMap((s) => (s.to === null ? [] : [{ from: s.from, to: since === null ? s.to : Math.min(s.to, since) }]));
  const joined = Object.values(run.steps).flatMap(({ join }) => (join?.passedAt === undefined ? [] : [Date.parse(join.passedAt)]));
  const last = ended.length ? Math.max(...spans.flatMap((s) => (s.to === null ? [] : [s.to])), ...joined) : null;
  return {
    ms: unionMs(ended.filter((s) => s.to > s.from)),
    since: since === null ? null : new Date(since).toISOString(),
    endedAt: since === null && last !== null ? new Date(last).toISOString() : null,
  };
}

/**
 * The tokens a run's sessions used, every try's, each session once (`sessionTasks`): its checks run on the shell and measure none.
 *
 * `total` is everything they used: `input` — which holds what they read from the cache, wrote to it and neither — and `output`. Each part
 * of the input is null unless every session that measured tokens measured it. `measured` counts the sessions that did; `unmeasured` those
 * that ran and measured none, which make the total the least it was. An attempt still running counts what it has used so far.
 *
 * `said` is the total for a card, `≥` where a session measured nothing; `split` its parts for a title, and how many measured nothing.
 */
export type RunTokens = {
  total: number;
  input: number;
  output: number;
  cacheRead: number | null;
  cacheWrite: number | null;
  uncached: number | null;
  measured: number;
  unmeasured: number;
  said: string;
  split: string;
};

/** A part of the input every measured session has, summed; null where one lacks it. */
function partOf(used: readonly Consumed[], key: 'cacheReadTokens' | 'cacheWriteTokens' | 'uncachedTokens') {
  let sum = 0;
  for (const u of used) {
    const n = u[key];
    if (n === undefined) return null;
    sum += n;
  }
  return sum;
}

/** A session's usage that measured both its input and its output tokens. */
type Measured = Consumed & { inputTokens: number; outputTokens: number };

/**
 * Whether a task's view shows a session that ran: an attempt that spawned, other than one that never could start, on a harness that runs
 * sessions (`runsSession`).
 */
const ran = (view: TaskClock | undefined) =>
  view !== undefined && runsSession(view.state.harness) && view.state.attempts.some((a) => a.reason !== 'unstartable' && a.spawnedAt);

/**
 * The tokens a run's sessions used (`RunTokens`), off the engine's views of their tasks (`taskUsage`); null where no session that ran
 * measured any, so nobody reads a 0 nobody counted. A session that never spawned used nothing, and a command node ran none: neither is in
 * either count. Pure.
 * @param run The run's steps, whose tries name its sessions' tasks.
 * @param views The engine's views of tasks, by task id.
 */
export function runTokens(run: Pick<Run, 'steps'>, views: ReadonlyMap<string, TaskClock>) {
  const sessions = [...new Set(Object.values(run.steps).flatMap((record) => sessionTasks(record)))].filter((id) => ran(views.get(id)));
  const usages = sessions.map((id) => taskUsage(views.get(id)));
  const used = usages.filter((u): u is Measured => u?.inputTokens !== undefined && u.outputTokens !== undefined);
  if (!used.length) return null;
  const input = used.reduce((n, u) => n + u.inputTokens, 0);
  const output = used.reduce((n, u) => n + u.outputTokens, 0);
  const cacheRead = partOf(used, 'cacheReadTokens');
  const cacheWrite = partOf(used, 'cacheWriteTokens');
  const uncached = partOf(used, 'uncachedTokens');
  const unmeasured = sessions.length - used.length;
  const parts =
    cacheRead !== null && cacheWrite !== null && uncached !== null
      ? [`${count(cacheRead)} read from the cache`, `${count(cacheWrite)} written to it`, `${count(uncached)} uncached`]
      : [`${count(input)} in`];
  const missing = unmeasured ? `; ${unmeasured} session${unmeasured === 1 ? '' : 's'} measured nothing` : '';
  return {
    total: input + output,
    input,
    output,
    cacheRead,
    cacheWrite,
    uncached,
    measured: used.length,
    unmeasured,
    said: `${unmeasured ? '≥' : ''}${count(input + output)} tokens`,
    split: `${[...parts, `${count(output)} out`].join(' · ')}${missing}`,
  };
}

/**
 * When a try ended: its check's end; where it has no check, its session's, or, for a try that answered an earlier try's session, the end
 * of the turn it ran (`TurnSpan`). Null while any of them is in flight, and for a recheck's try whose check was never filed.
 * @param t The try on the timeline.
 */
export const tryEndOf = (t: TimelineTry) => (t.check ? t.check.endedAt : (t.session?.endedAt ?? t.turn?.endedAt ?? null));

/** The ms from `from` to `to`, never negative; null with no `from`. */
const msBetween = (from: string | null, to: string) => (from ? Math.max(0, Date.parse(to) - Date.parse(from)) : null);

/**
 * How long a person took to approve try `t` of `step` in `run`, off the run's timeline `tl`: from the try's end (`tryEndOf`: for a try
 * that answered an earlier try's session, the end of that answer's turn) to the approval of that step and that try. For an
 * approval given before the try ended (a record written
 * when an ending could be approved before it was filed), from the latest end of the steps it waits on before the approval. Null with no
 * approval. The one rule of a gate's wait: `nemia stats`, the tick's metric (`gateWaits`) and the run's `gate` row
 * (`timelineRows`) all read it.
 * @param run The run's approvals.
 * @param tl The run's timeline (`timeline`).
 * @param step The step approved: its name and the steps it waits on.
 * @param t The try approved, on the timeline.
 */
export function gateWaitOf(run: Pick<Run, 'approvals'>, tl: Timeline, step: Pick<StepSpec, 'name' | 'after'>, t: TimelineTry) {
  const approval = gateApproval(run, gateWait(run, step.name, t.try));
  if (!approval) return null;
  const end = tryEndOf(t);
  if (end && end <= approval.at) return msBetween(end, approval.at);
  const before = step.after
    .flatMap((name) => (tl.steps[name] ?? []).map(tryEndOf))
    .filter((at): at is string => at !== null && at <= approval.at)
    .sort()
    .at(-1);
  return msBetween(before ?? null, approval.at);
}

/**
 * A check's wait on its condition (`condition:`), which runs nothing while it waits: a program or a person decides it, and only then is a
 * task filed for it. `from` is when it could first be decided — the latest end of the checks it comes after, or, where it comes after
 * none, the end of the try's session — never before a recheck was filed (`startOf`); `to` its task's filing, null while it still waits.
 * In epoch milliseconds.
 */
export type ConditionWait = { step: string; try: number; name: string; from: number; to: number | null };

/** The latest of `ats`, in epoch milliseconds, null where one is missing or there is none. */
const latestOf = (ats: ReadonlyArray<string | null | undefined>) => {
  const known = ats.filter((at): at is string => typeof at === 'string');
  return ats.length && known.length === ats.length ? Math.max(...known.map((at) => Date.parse(at))) : null;
};

/** The latest end of any check of a try, in epoch milliseconds; null where none ended. */
const checksEndOf = (t: TimelineTry | undefined) => {
  const ends = [t?.check, ...(t?.checks ?? []).map((c) => c.span)].flatMap((s) => (s?.endedAt ? [Date.parse(s.endedAt)] : []));
  return ends.length ? Math.max(...ends) : null;
};

/** When the recheck after a try was filed (`EarlierTry.recheckedAt`), in epoch milliseconds; null where none was, or no date is kept. */
const recheckOf = (behind: Pick<EarlierTry, 'recheckedAt'> | undefined) =>
  behind?.recheckedAt === undefined ? null : Date.parse(behind.recheckedAt);

/**
 * When a try's wait starts: at `ready`, never before the try was filed (`filed`). A recheck keeps the task of each check that passed, so
 * `ready` may be from the try behind: null where it is no later than that one's end (`ended`) and no date says when the try was filed.
 */
const startOf = (ready: number | null, filed: number | null, ended: number | null) => {
  if (ready === null) return null;
  if (filed !== null) return Math.max(ready, filed);
  return ended !== null && ready <= ended ? null : ready;
};

/** What says when a wait nothing decided stopped: the run's cancellation and its prune mark. */
type Stopped = Pick<Run, 'cancelledAt' | 'pruned'>;

/** One check of a try as a wait beside it reads it: its task, and when that ended, null while it has not. */
type EndedCheck = { readonly taskId: string; readonly endedAt: string | null };

/**
 * The wait of an undecided condition from `from`: open, or ended where the run was cancelled or a check beside it refused, after which no
 * check of the try is filed. None on a pruned run, which nobody dates the end of.
 */
const undecidedWait = (run: Stopped, from: number, beside: readonly EndedCheck[], passed: (taskId: string) => boolean) => {
  if (run.pruned && !run.cancelledAt) return [];
  const refused = beside.flatMap((c) => (c.endedAt && !passed(c.taskId) ? [Date.parse(c.endedAt)] : []));
  const stops = [...(run.cancelledAt ? [Date.parse(run.cancelledAt)] : []), ...refused];
  return [{ from, to: stops.length ? Math.max(from, Math.min(...stops)) : null }] satisfies Ran[];
};

/**
 * Every wait of a check on its condition (`ConditionWait`), off the run's timeline: a try whose condition was decided waited until its
 * task was filed; the try a step is on waits still where the checks it comes after all passed and none was filed for it, until the run is
 * cancelled or a check beside it refuses (`undecidedWait`). A try left behind with its condition undecided waited a time nobody dated, and
 * is left out. A wait node's are `nodeWaitsOf`'s: the timeline holds no try of one. Pure.
 * @param run The run's steps, whether the step's try has its checks on the record, when each recheck was filed, and when the run was
 *   cancelled or pruned.
 * @param tl The run's timeline (`timeline`).
 * @param steps The workflow the run is judged by, whose checks say which wait on a condition and after what.
 * @param passed Whether a check's task passed, which a wait still open needs; left out, only waits that ended are read.
 */
export function conditionWaitsOf(
  run: Pick<Run, 'steps'> & Stopped,
  tl: Timeline,
  steps: readonly StepSpec[],
  passed?: (taskId: string) => boolean,
) {
  const own = steps.filter((step) => !isWaitNode(step));
  return own.flatMap((step) => {
    const tries = tl.steps[step.name] ?? [];
    const laid = run.steps[step.name]?.check !== undefined;
    return stepChecks(step).flatMap((c) =>
      c.condition === undefined
        ? []
        : tries.flatMap((t, i) => {
            const spans = t.checks ?? [];
            const before = c.after.map((name) => spans.find((s) => s.name === name)?.span);
            const filed = recheckOf(run.steps[step.name]?.tries?.[i - 1]);
            const ready = c.after.length ? latestOf(before.map((s) => s?.endedAt)) : (latestOf([t.session?.endedAt]) ?? filed);
            const from = startOf(ready, filed, checksEndOf(tries[i - 1]));
            if (from === null) return [];
            const own = spans.find((s) => s.name === c.name)?.span;
            const decided = own ? latestOf([own.filedAt ?? own.spawnedAt ?? own.endedAt]) : null;
            const wait = (to: number | null) => [{ step: step.name, try: t.try, name: c.name, from, to }] satisfies ConditionWait[];
            if (own) return decided === null ? [] : wait(Math.max(from, decided));
            if (i !== tries.length - 1 || !laid || passed === undefined) return [];
            if (!before.every((s) => s !== undefined && passed(s.taskId))) return [];
            const beside = spans.map((s) => s.span);
            return undecidedWait(run, from, beside, passed).flatMap(({ to }) => wait(to));
          }),
    ) satisfies ConditionWait[];
  });
}

/** When a task ended, off its view: null where the engine has none of it, or it has not settled. */
const taskEndOf = (view: TaskClock | undefined) => (view?.state.settled ? (view.state.attempts.at(-1)?.endedAt ?? null) : null);

/** Whether a task passed, off the views. */
const passedIn = (views: ReadonlyMap<string, TaskClock>) => (taskId: string) => views.get(taskId)?.state.settled === 'succeeded';

/**
 * When the run could go past the step `name`, in epoch milliseconds: the latest of its tries' ends, their checks' among them, the approval
 * of its gate, and, for one that files no try, the end of a wait node's checks, a join's passing or a card's sending. Null where none is
 * dated.
 */
const stepEndOf = (run: Run, tl: Timeline, views: ReadonlyMap<string, TaskClock>, name: string) => {
  const record = run.steps[name];
  const tries = tl.steps[name] ?? [];
  const checks = record?.check && !record.taskId ? checkTasksOf(record.check).map(([, id]) => taskEndOf(views.get(id))) : [];
  const approval = gateApproval(run, gateWait(run, name, (record?.tries?.length ?? 0) + 1));
  const sent = record?.sent;
  const sends = sent === undefined ? [] : 'runs' in sent ? sent.runs.map((r) => r.at) : [sent.at];
  const ats = [...tries.map(tryEndOf), ...checks, ...sends, approval?.at ?? null, record?.join?.passedAt ?? null];
  const dated = [...ats.flatMap((at) => (at === null ? [] : [Date.parse(at)])), ...tries.flatMap((t) => checksEndOf(t) ?? [])];
  return dated.length ? Math.max(...dated) : null;
};

/** A wait node's wait on one condition: where a person decides it, their time and not the checks'. */
type NodeWait = Ran & { readonly person: boolean };

/** Whether a person wrote the condition `c` waits on for the try `n` of `step`: the record holds who wrote it (its `actor`). */
const personWrote = (run: Pick<Run, 'steps'>, step: string, c: { name: string; condition?: string }, n: number) => {
  const written = run.steps[step]?.conditions?.[c.condition ?? c.name];
  return written?.actor !== undefined && written.try === n;
};

/**
 * Whether a person asked for the recheck after a try, on a record that dates it: neither one the run's `retries:` filed, one that lifted a
 * pause, nor one a condition written again caused.
 */
const askedAgain = (t: EarlierTry) => t.recheckedAt !== undefined && t.cause === 'recheck' && !t.retried && !t.paused;

/** A person's waits before the rechecks they asked for: from the try behind's end (its checks' last, or its session's) to the filing. */
const recheckWaitsOf = (run: Pick<Run, 'steps'>, tl: Timeline) =>
  Object.entries(run.steps).flatMap(([name, record]) =>
    (record.tries ?? []).flatMap((behind, i) => {
      const t = tl.steps[name]?.[i];
      const to = recheckOf(behind);
      if (!t || to === null || !askedAgain(behind)) return [];
      const from = checksEndOf(t) ?? latestOf([tryEndOf(t)]);
      return from === null ? [] : [{ from, to: Math.max(from, to) }];
    }),
  ) satisfies Ran[];

/**
 * Every wait of a wait node on a condition, on each of its tries: from the latest end of the checks the condition comes after, or, where
 * it comes after none, from when the try's checks were laid (`laidAt`, or the recheck's filing; a first try's record without it, from the
 * end of the steps the node comes after, `stepEndOf`), to the filing of its own task, open while undecided (`undecidedWait`). A start
 * nobody dates gives no wait. A person's where they wrote the condition (`personWrote`), or where it is undecided on a
 * node that waits on a person now. Pure.
 */
const nodeWaitsOf = (
  run: Run,
  tl: Timeline,
  steps: readonly StepSpec[],
  views: ReadonlyMap<string, TaskClock>,
  waiting: readonly string[],
) =>
  steps.filter(isWaitNode).flatMap((step) => {
    const record = run.steps[step.name];
    if (!record?.check || record.taskId) return [];
    const behind = record.tries ?? [];
    const reached = step.after.flatMap((name) => stepEndOf(run, tl, views, name) ?? []);
    return [...behind, record].flatMap(({ check }, i) => {
      if (!check) return [];
      const tasks = new Map(checkTasksOf(check));
      const endOf = (name: string) => taskEndOf(views.get(tasks.get(name) ?? ''));
      const undated = i === 0 && reached.length ? Math.max(...reached) : null;
      const laid = check.laidAt === undefined ? (recheckOf(behind[i - 1]) ?? undated) : Date.parse(check.laidAt);
      const beside = [...tasks].map(([name, taskId]) => ({ taskId, endedAt: endOf(name) }));
      return stepChecks(step).flatMap((c) => {
        const from = c.after.length ? latestOf(c.after.map(endOf)) : laid;
        if (from === null) return [];
        const state = views.get(tasks.get(c.name) ?? '')?.state;
        const decided = state?.filedAt ?? state?.attempts[0]?.spawnedAt ?? endOf(c.name);
        const wrote = personWrote(run, step.name, c, i + 1);
        if (decided) return [{ from, to: Math.max(from, Date.parse(decided)), person: wrote }];
        if (!c.after.every((name) => passedIn(views)(tasks.get(name) ?? ''))) return [];
        const now = i === behind.length;
        const person = wrote || (now && waiting.includes(step.name));
        return undecidedWait(run, from, beside, passedIn(views)).flatMap((wait) => (now || wait.to !== null ? [{ ...wait, person }] : []));
      }) satisfies NodeWait[];
    });
  });

/** The part of the clock a hold's time is: a wait on the runs it names, else on its cards, else on the person who alone lifts it. */
const holdPart = ({ until, cards }: Pick<Hold, 'until' | 'cards'>) =>
  (until.length ? 'runsMs' : cards?.length ? 'cardsMs' : 'personMs') satisfies ClockPart;

/**
 * When the run was held, by what each hold waited on (`holdPart`): the holds lifted, and the one standing, open until it lifts, or until
 * the run's cancellation, past which nothing waits on it. One that says no moment it was put is dated by none. Pure.
 * @param run The run's holds, the one standing and those lifted, and when it was cancelled.
 */
export function holdWaitsOf(run: Pick<Run, 'hold' | 'lifted' | 'cancelledAt'>) {
  const standing = holdOf(run);
  const spanOf = (from: string, to: string | null) => ({ from: Date.parse(from), to: to === null ? null : Date.parse(to) }) satisfies Ran;
  const held = [
    ...(run.lifted ?? []).map((hold) => ({ part: holdPart(hold), span: spanOf(hold.from, hold.to) })),
    ...(standing ? [{ part: holdPart(standing), span: spanOf(standing.at, run.cancelledAt ?? null) }] : []),
  ].filter(({ span }) => Number.isFinite(span.from));
  const of = (part: ClockPart) => held.flatMap((hold) => (hold.part === part ? [hold.span] : []));
  return { person: of('personMs'), runs: of('runsMs'), cards: of('cardsMs') };
}

/**
 * `spans` with the time `holes` cover taken out, a span cut in two where one falls inside it. Pure.
 * @param spans The intervals to cut.
 * @param holes The intervals whose time is taken out, one with no end reaching past every other.
 */
export const outside = (spans: readonly Ran[], holes: readonly Ran[]) =>
  holes.reduce<readonly Ran[]>(
    (left, hole) =>
      left.flatMap((s) => {
        const [end, back] = [s.to ?? Infinity, hole.to ?? Infinity];
        if (back <= s.from || hole.from >= end) return [s];
        return [...(hole.from > s.from ? [{ from: s.from, to: hole.from }] : []), ...(back < end ? [{ from: back, to: s.to }] : [])];
      }),
    spans,
  );

/**
 * The waits of a run's checks on their conditions, a step's (`conditionWaitsOf`) and a wait node's alike: `checks`, the checks' own time,
 * which `atWork` and the clock both count, and `person`, those a person decides and those before a recheck they
 * asked for (`recheckWaitsOf`). `checks` leaves out the time the run was held (`holdWaitsOf`), when no check is filed whatever its
 * condition says. The timeline is read only where a step has a condition or such a recheck. Pure.
 * @param run The run whose waits are read.
 * @param views The engine's views of the run's tasks, by task id.
 * @param steps The workflow the run is judged by, whose checks say which wait on a condition.
 * @param waiting The steps that wait on a person now (`waitingOnYou`).
 */
export function checkWaitsOf(run: Run, views: ReadonlyMap<string, TaskClock>, steps: readonly StepSpec[], waiting: readonly string[]) {
  const conditioned = steps.some((step) => stepChecks(step).some((c) => c.condition !== undefined));
  if (!conditioned && !Object.values(run.steps).some((record) => record.tries?.some(askedAgain))) return { checks: [], person: [] };
  const tl = timeline(run, views, steps);
  const own = conditionWaitsOf(run, tl, steps, passedIn(views));
  const nodes = nodeWaitsOf(run, tl, steps, views, waiting);
  const byPerson = ({ step, name, try: n, to }: ConditionWait) => {
    const check = steps
      .filter((s) => s.name === step)
      .flatMap(stepChecks)
      .find((c) => c.name === name);
    return (check !== undefined && personWrote(run, step, check, n)) || (to === null && waiting.includes(step));
  };
  const spans = (waits: readonly Ran[]) => waits.map(({ from, to }) => ({ from, to }) satisfies Ran);
  const holds = holdWaitsOf(run);
  return {
    checks: outside(spans([...own.filter((w) => !byPerson(w)), ...nodes.filter((w) => !w.person)]), Object.values(holds).flat()),
    person: spans([...own.filter(byPerson), ...nodes.filter((w) => w.person), ...recheckWaitsOf(run, tl)]),
  };
}

/**
 * How long a try's checks were at work, together: the union of its check tasks' runs that ended and its waits on a condition that ended
 * (`conditionWaitsOf`), two at once counted once; null where none of them is measured.
 * @param t The try, on the timeline.
 * @param waits The run's waits on a condition (`conditionWaitsOf`); those of other tries are passed over.
 * @param step The try's step.
 */
export function checksMsOf(t: TimelineTry, waits: readonly ConditionWait[], step: string) {
  const ran = [t.check, ...(t.checks ?? []).map((c) => c.span)].flatMap((s) =>
    s?.at === 'ended' && s.spawnedAt && s.endedAt ? [{ from: Date.parse(s.spawnedAt), to: Date.parse(s.endedAt) }] : [],
  );
  const waited = waits.flatMap((w) => (w.step === step && w.try === t.try && w.to !== null ? [{ from: w.from, to: w.to }] : []));
  const spans = [...ran, ...waited];
  return spans.length ? unionMs(spans) : null;
}
