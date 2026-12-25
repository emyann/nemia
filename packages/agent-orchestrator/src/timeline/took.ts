/**
 * What a run took: its time at work and the tokens its sessions used, off the engine's views of its tasks; and how long a person took to
 * approve a try at a gate (`gateWaitOf`), off its timeline.
 *
 * Pure, as `timeline.ts` is: a run and the views in, the figures and their words out. The api hands them to the board beside the run's
 * cost, and the board adds the time since a task still running started, which only it can count second by second.
 */
import { runTasks, type Run } from '../record/record.ts';
import { gateApproval, gateWait } from '../wait-point/wait-point.ts';
import { runsSession } from '../harness/harness.ts';
import { sessionTasks } from '../status/status.ts';
import { count, type Consumed } from '../usage/usage.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';
import { signedAndHeld, taskUsage, type AttemptClock, type TaskClock, type Timeline, type TimelineTry } from './timeline.ts';

/**
 * A run's time at work: how long any session or check of it was running, two at once counted once, and a wait at a gate, a hold, a slot
 * or another run counted for nothing. `ms` is the union of the intervals its tasks ran in that ended — cut at `since` while one still runs;
 * `since` the earliest start of those still running, null when none is; `endedAt` the last end once none is, null while one is or while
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
 */
export function atWork(run: Pick<Run, 'steps'>, views: ReadonlyMap<string, TaskClock>) {
  const spans = [...new Set(runTasks(run))].flatMap((id) => {
    const view = views.get(id);
    return view ? ranIn(view) : [];
  });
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
 * none, the end of the try's session — never before the try behind ended; `to` its task's filing, null while it still waits. In epoch
 * milliseconds.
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

/**
 * Every wait of a check on its condition (`ConditionWait`), off the run's timeline: a try whose condition was decided waited until its
 * task was filed; the try a step is on waits still where the checks it comes after all passed and none was filed for it. A try left
 * behind with its condition undecided waited a time nobody dated, and is left out. Pure.
 * @param run The run's steps: whether the step's try has its checks on the record.
 * @param tl The run's timeline (`timeline`).
 * @param steps The workflow the run is judged by, whose checks say which wait on a condition and after what.
 * @param passed Whether a check's task passed, which a wait still open needs; left out, only waits that ended are read.
 */
export function conditionWaitsOf(run: Pick<Run, 'steps'>, tl: Timeline, steps: readonly StepSpec[], passed?: (taskId: string) => boolean) {
  return steps.flatMap((step) => {
    const tries = tl.steps[step.name] ?? [];
    const laid = run.steps[step.name]?.check !== undefined;
    return stepChecks(step).flatMap((c) =>
      c.condition === undefined
        ? []
        : tries.flatMap((t, i) => {
            const spans = t.checks ?? [];
            const before = c.after.map((name) => spans.find((s) => s.name === name)?.span);
            const ready = c.after.length ? latestOf(before.map((s) => s?.endedAt)) : latestOf([t.session?.endedAt]);
            if (ready === null) return [];
            const from = Math.max(ready, checksEndOf(tries[i - 1]) ?? ready);
            const own = spans.find((s) => s.name === c.name)?.span;
            const decided = own ? latestOf([own.filedAt ?? own.spawnedAt ?? own.endedAt]) : null;
            const wait = (to: number | null) => [{ step: step.name, try: t.try, name: c.name, from, to }] satisfies ConditionWait[];
            if (own) return decided === null ? [] : wait(Math.max(from, decided));
            const open = i === tries.length - 1 && laid && passed !== undefined && before.every((s) => s !== undefined && passed(s.taskId));
            return open ? wait(null) : [];
          }),
    ) satisfies ConditionWait[];
  });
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
