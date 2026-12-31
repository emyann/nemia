/**
 * What the runtime's views of a run's tasks say, read into the words the pure functions take: a step's closeout and whether it was asked
 * for one, what its sessions cost, what its check exited with and said, and what the checks of the steps it follows said, what was said
 * to it, what the runs it waits on concluded (`parentOf`), and what each step consumed. A task's phase and the engine's word for it are
 * `views-words.ts`'s. A verb: it reads the runtime through the client (`runtime-client.ts`), and the store's files beneath it, and
 * files nothing — the tick (`tick.verb.ts`), the verbs and the screens read through it. Each read of the engine is an Effect program
 * that requires the engine as a service (`EngineService`) — `taskPhasesRead`, `checkReportsRead`, `refusalRead`, `refusalWholeRead`,
 * `checksHandedRead`, `parentRead`, `parentsRead` — and fails with a refusal and dies of anything else.
 * What reads only views already read is plain.
 */
import { Cause, Deferred, Effect, Exit } from 'effect';
import { releasedOf } from '../wait-point/wait-point.ts';
import { EngineService, asked, denialText, type Engine, type TaskView } from '../runtime-client.ts';
import {
  attemptVerdict,
  CHECK_TAIL_LINES,
  keptOutput,
  lastLines,
  REFUSAL_FILE_BYTES,
  REFUSAL_LINES,
  reportedLines,
  type CheckHanded,
  type CheckRefusal,
  checksPhase,
  checkFailureAction,
  decidingCheckTask,
} from '../check/index.ts';
import { checkLine, stepChecks, type StepSpec } from '../step/step.ts';
import { deniedApart, type RefusedCalls } from '../keys/index.ts';
import type { UncheckedReason } from 'objects';
import { attemptIn, scriptCloseouts } from '../script/script.store.ts';
import {
  checkTasksOf,
  honoursAsks,
  runTasks,
  stepTasks,
  type Run,
  type StepRecord,
  type StepStatus,
  type TaskPhase,
} from '../record/record.ts';
import { breaksRun } from '../step-meaning/step-meaning.ts';
import { holdsTheRun } from '../phase/phase.ts';
import { isOmitted } from '../omitted/omitted.ts';
import { taskSpend, type SpendOf } from '../status/status.ts';
import { type Consumed } from '../usage/usage.ts';
import { waitedOn, waitStanding, type ParentRun } from '../wait/wait.ts';
import { assess, type Assessment, type AssessRead } from '../tick/assess.ts';
import { parseCloseout, type Closeout } from '../closeout/index.ts';
import { currentUsage } from '../timeline/index.ts';
import { stepsOrWhy } from '../steps/steps.verb.ts';
import { parentRecord } from '../steps/steps.verb.ts';
import { continuesFrom, retryRefusal } from '../retry/index.ts';
import { verbOf } from '../engine-verbs/engine-verbs.verb.ts';
import { blockedWord, currentTurn, killedMemoryOf, phaseOfView, unsignedEnd, wordOfView, type EnginePhase } from './views-words.ts';
import { outOfMemory } from '../out-of-memory/index.ts';
import type { CheckKillOf } from '../retry/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { ranOnWords, sessionRanOn } from '../release/index.ts';
import { RunId } from '../record/record.model.ts';
import { installsHolding } from '../workspace/index.ts';
import { saidByFactory } from '../say/say.ts';
import { keptAtRest, runEndingOf } from '../run-ending/run-ending.ts';

/**
 * How many answers a task held open has been given (`answer`): the turns after its first. Zero for any other task, and for one nobody read.
 * What tells a turn a pass started and died before writing down (`adoptTries`) from one the record already holds.
 * @param view The engine's view of the task; undefined for one nobody read.
 */
export const answersIn = (view: TaskView | undefined) => (view?.state.holdOpen ? (view.state.inputs?.length ?? 0) : 0);

/**
 * The engine a pass's `advance` reads, whose `view` of a task the runtime's pass reported is that report's (`TickReport.views`): a view
 * built off the pass's one observation, where `e.view` would observe the task's harness again, on every pass, for every step in
 * flight.
 *
 * A task the report does not carry is read with `e.view`, and that asks no harness in the common case. The report carries every task the
 * runtime's pass left unsettled, so what it lacks is a task settled — read off its record, and found by name where its record lacks its
 * session's id, never observed — or one never filed, which is read as `unknown`. Either is read once for the value's life, which is the
 * pass's, and kept: every later `view` of it, and `list` of it among others, answers what was read. `list` asks the engine for the tasks
 * it neither was reported nor has read, in one `list`, and answers every task it was handed in their first order, a task whose journal
 * does not read left out and named as the engine named it; a list of every task (no ids), or of anything else, is the engine's. A read
 * that failed is not kept.
 *
 * And a task a verb of this pass has changed since is read again: `file`, `admit`, `answer`, `stop`, `close` and `say` each drop the view
 * of the tasks they name, when the verb runs, so what `advance` reads after its own act is the engine's, never a report or a read from
 * before it. A verb this does not know drops every view, for the same reason, and so does any verb while a read is in flight: what that
 * read answers is not kept, and a `list` whose kept view such a verb dropped reads again, so no task it was handed is left out unnamed.
 * @param e The engine the pass reads through.
 * @param views The views the runtime's pass reported (`TickReport.views`).
 */
export function reportedEngine(e: Engine, views: readonly TaskView[]) {
  const kept = new Map<unknown, TaskView>(views.map((v) => [v.id, v]));
  let writes = 0;
  const keep = (read: readonly TaskView[], at: number) => {
    if (writes === at) for (const v of read) kept.set(v.id, v);
  };
  const view = (taskId: string) =>
    Effect.suspend(() => {
      const was = kept.get(taskId);
      if (was) return Effect.succeed(was);
      const at = writes;
      return e.view(taskId).pipe(Effect.tap((read) => Effect.sync(() => keep([read], at))));
    });
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  const list = (ids: readonly string[]): ReturnType<Engine['list']> =>
    Effect.suspend(() => {
      const wanted = [...new Set(ids)];
      const missing = wanted.filter((id) => !kept.has(id));
      const at = writes;
      const read: Effect.Effect<TaskList, Effect.Error<ReturnType<Engine['list']>>> = missing.length
        ? e.list(missing)
        : Effect.succeed({ views: [], unreadable: [] });
      return read.pipe(
        Effect.flatMap((got) => {
          const fresh = new Map<unknown, TaskView>(got.views.map((v) => [v.id, v]));
          keep(got.views, at);
          const answered: TaskView[] = [];
          for (const id of wanted) {
            const v = fresh.get(id) ?? (missing.includes(id) ? undefined : kept.get(id));
            if (v === undefined && !missing.includes(id)) return list(ids);
            if (v !== undefined) answered.push(v);
          }
          return Effect.succeed({ views: answered, unreadable: got.unreadable } satisfies TaskList);
        }),
      );
    });
  return droppingOnWrite(
    e,
    (taskId) => {
      writes++;
      kept.delete(taskId);
    },
    () => {
      writes++;
      kept.clear();
    },
    {
      view,
      list: ((...args: unknown[]) =>
        args.length === 1 && Array.isArray(args[0])
          ? list(args[0] as string[])
          : (e.list as (...a: unknown[]) => unknown)(...args)) as Engine['list'],
    },
    changesNone,
  );
}

/** What the engine's `list` answers: the views of the tasks it read, and each whose journal did not read. */
type TaskList = Effect.Success<ReturnType<Engine['list']>>;

/**
 * The engine a command reads — `nemia get runs`, `nemia decide` — whose `view` of a task is read once for the whole command: `nemia get
 * runs` views a run's tasks, and again each run another waits on, and `nemia decide` its current tries and then every try. A view is the
 * engine's word at the moment it was read, and a command is one moment; nothing is kept past the command. A verb that changes a task
 * drops what was read of it, as `reportedEngine` does, and a pass — a `tick` or an `up` — drops all of it, so a command that acts reads
 * the engine's word after its act. A view that failed is not kept: the next read asks the engine again. Two reads of one task at once
 * share the one read.
 * @param e The engine the command reads through.
 */
export function viewedOnce(e: Engine) {
  type Read = Deferred.Deferred<TaskView, Effect.Error<ReturnType<Engine['view']>>>;
  const read = new Map<unknown, Read>();
  return droppingOnWrite(
    e,
    (taskId) => read.delete(taskId),
    () => read.clear(),
    {
      view: (taskId) =>
        Effect.suspend(() => {
          const held = read.get(taskId);
          if (held) return Deferred.await(held);
          const pending: Read = Deferred.makeUnsafe();
          read.set(taskId, pending);
          return e.view(taskId).pipe(
            Effect.onExit((exit) => {
              if (Exit.isFailure(exit) && read.get(taskId) === pending) read.delete(taskId);
              return Deferred.done(pending, exit);
            }),
          );
        }),
    },
    (key) => verbOf(key)?.changes === 'none',
  );
}

/**
 * `e` with `own` in place of its verbs of the same name, and every other verb that changes a task dropping what a wrapper kept of it,
 * when the Effect runs: the tasks its row of `ENGINE_VERBS` names (`dropped`), else everything (`dropAll`). A verb `passes` is `e`'s own.
 */
function droppingOnWrite(
  e: Engine,
  dropped: (taskId: unknown) => void,
  dropAll: () => void,
  own: Partial<Engine>,
  passes: (verb: string) => boolean,
) {
  const wrapped: Record<string, unknown> = { ...e, ...own };
  for (const [verb, value] of Object.entries(e)) {
    if (verb in own || typeof value !== 'function' || passes(verb)) continue;
    wrapped[verb] = (...args: unknown[]) =>
      Effect.suspend(() => {
        const changes = verbOf(verb)?.changes;
        if (typeof changes === 'function') for (const taskId of changes(args)) dropped(taskId);
        else dropAll();
        return (value as (...a: unknown[]) => Effect.Effect<unknown, unknown>).apply(e, args);
      });
  }
  return wrapped as Engine;
}

/** Whether the engine's verb `key` changes no task a call's reads name: a read, or a pass of the runtime (`ENGINE_VERBS`). */
const changesNone = (key: string) => {
  const changes = verbOf(key)?.changes;
  return changes === 'none' || changes === 'pass';
};

/**
 * The engine's word on every task this run has filed, read once.
 *
 * One read per task per pass, shared by everything that then wants an answer: `advance` needs the
 * views themselves (for the session id a `resume:` step continues), and the pure functions need
 * only the phase.
 *
 * `earlierTries` reads each try a step has left behind as well. They are read for one thing — what the step's tries have cost together,
 * which the cap in force on it is held to (`stepSpend`, `overBudget`, `budgetUsdFor`) — and every reader of that is gated on there being a
 * cap (`budgetOf`), so with none in force they are read and never asked. A screen reads them all the same (`decide` prints what a run cost
 * and its timeline over every try), and so does anything that must answer for a try that is over. The tick does not: `advance` asks for
 * them only while a cap is in force, because each is a read off the task's journal — no harness asked, but a read per try per pass — and
 * a step answered without limit — the supervisor, which is answered for as long as a person keeps answering — would otherwise add one
 * journal read per answer to every pass, for ever, buying nothing.
 * The check of the try just behind each step's current one is read always, one view a step that never grows: whether a blocked step
 * may have it run again turns on its phase (`blockedRecheck`). So is each install that keeps a step from being filed
 * (`installsHolding`), which the step's row says the wait of.
 *
 * Reads the tasks one at a time, in the order of the run's steps. Never fails: a view's refusal it dies of in the runtime's words
 * (`asked`), and of anything else as it was thrown.
 */
export const taskPhasesRead = Effect.fn('taskPhases')(function* (run: Run, { earlierTries = true }: { earlierTries?: boolean } = {}) {
  const e = yield* EngineService;
  const views = new Map<string, TaskView>();
  const ofSteps = Object.values(run.steps).flatMap(({ taskId, check, tries }) => {
    const last = tries?.at(-1)?.check;
    const behind = last ? checkTasksOf(last).map(([, id]) => id) : [];
    const earlier = earlierTries ? (tries ?? []).map((t) => t.taskId) : [];
    const checks = check ? checkTasksOf(check).map(([, id]) => id) : [];
    return [taskId, ...checks, ...behind, ...earlier];
  });
  for (const id of [...ofSteps, ...installsHolding(run)]) if (id && !views.has(id)) views.set(id, yield* asked('view', e.view(id)));
  return {
    views,
    phaseOf: (taskId: string) => phaseOfView(views.get(taskId)),
  };
});

/** `views`, with the engine's view of every earlier try's task and check they do not hold (`e`, the call's `viewedOnce`). */
export const everyTryOf = Effect.fn('everyTryOf')(function* (e: Engine, run: Run, views: ReadonlyMap<string, TaskView>) {
  const everyTry = new Map(views);
  for (const record of Object.values(run.steps)) {
    for (const t of record.tries ?? []) {
      for (const taskId of [t.taskId, ...(t.check ? checkTasksOf(t.check).map(([, id]) => id) : [])]) {
        if (taskId && !everyTry.has(taskId)) everyTry.set(taskId, yield* asked('view', e.view(taskId)));
      }
    }
  }
  return everyTry;
});

/**
 * Whether a task was asked for a closeout: the schema the engine keeps on its record of the filing — and `unsigned` when its last
 * attempt ended without it (`unsignedEnd`), which the runtime reports and the orchestrator judges. What tells a step that ended
 * without one — `unsigned` — from a task that was never asked, and from one that failed. Exported, log-free, for a consumer that
 * words a step as `nemia get runs` does.
 * @param views The engine's views of tasks, already read, by task id.
 */
export const closeoutAsked = (views: ReadonlyMap<string, TaskView>) => (taskId: string) => {
  const state = views.get(taskId)?.state;
  if (!state?.closeoutSchema) return false;
  return unsignedEnd(state, currentTurn(state).at(-1)) ? 'unsigned' : true;
};

/**
 * Whether the harness marked a task's session blocked while its attempt runs — the engine's `needs-human` — off views already read. What
 * tells a step waiting on a person with nothing signed, as on a login refresh the harness lost, from one still working (`retryable`).
 * Exported, log-free, for a consumer that asks `retry` for such a step as `nemia retry` does.
 * @param views The engine's views of tasks, already read, by task id.
 */
export const harnessBlocked = (views: ReadonlyMap<string, TaskView>) => (taskId: string) => blockedWord(views.get(taskId)?.phase);

/**
 * What the harness says a task's blocked session waits for, in its own words (`TaskView.waitingFor`), off views already read — as a remote
 * A2A agent's Task says it. `undefined` for a task nobody is waiting on, and for a harness that says nothing: the
 * detached ones never do. Costs no observation of its own: the engine read it on the same pass it read the phase.
 *
 * Exported, log-free, for a consumer that words a step as `nemia get runs` does. The words themselves are `waitingWords` and
 * `harnessWaitLine` in list/list.ts, which is the only place this repository turns the harness's word into a sentence.
 * @param views The engine's views of tasks, already read, by task id.
 */
export const waitingOf = (views: ReadonlyMap<string, TaskView>) => (taskId: string) => views.get(taskId)?.waitingFor;

/**
 * Why the runtime holds a queued task back from its admission (`TaskView.waits`), off views already read: a slot of its pool, under its
 * ceiling, or the memory it asks and the room the machine has above its floor. `undefined` for a task the runtime holds for nothing, or
 * that is not queued, and for one not read: the runtime says it only while the task waits. Costs no observation of its own.
 *
 * Exported, log-free, for a consumer that words a step as `nemia get runs` does. The words themselves are `admissionWords` in list/list.ts.
 * @param views The engine's views of tasks, already read, by task id.
 */
export const admissionWaitOf = (views: ReadonlyMap<string, TaskView>) => (taskId: string) => views.get(taskId)?.waits;

/**
 * Why the runtime could not read a task's session alone, in its own words (`TaskView.unreadWhy`), off its view already read: what one
 * line of its output said that did not decode. Null for no view, and for a task whose session was read, settled or never started, and
 * on the first look that reads it: the runtime says it afresh on every look, and nothing here keeps it.
 * @param view The engine's view of the task; undefined for none.
 */
export const unreadOf = (view: TaskView | undefined) => view?.unreadWhy ?? null;

/**
 * A session's web link, as a person opens it from a browser or a phone: `url` where it is up, else null and `why` says what keeps it
 * down; `why` is null where `url` is set.
 */
export type Bridge = { url: string | null; why: string | null };

/**
 * Whether a task's session is reachable on the web, off views already read (`TaskView.bridge`): its link where the bridge is up, why not
 * where it was asked and is not, and null where the task was not filed bridged, or is not viewed. Costs no observation of its own.
 *
 * Exported, log-free, for a consumer that shows a person where to reach a session, as `nemia status` and a run's step detail do.
 * @param views The engine's views of tasks, already read, by task id.
 */
export const bridgeOf = (views: ReadonlyMap<string, TaskView>) => (taskId: string) => {
  const bridge = views.get(taskId)?.bridge;
  if (bridge === undefined) return null;
  return bridge.url === null ? { url: null, why: bridge.why } : { url: bridge.url, why: null };
};

/**
 * What a task's sessions were refused, off views already read: every call the harness refused on an attempt, a running one's so far, as
 * a permission rule names it (`denialText`: `Skill(look)`, `Bash(pytest)`), each text once, in the order first refused: the judged ones
 * (`denied`) apart from those nobody judged (`unchecked`, each with why it was first; `deniedApart`). Both empty for a task
 * whose attempts were denied nothing, and as well for one nobody read or whose harness could not say (the runtime's `Attempt.denials`
 * absent): `deniedCallsOf` in stats/discipline.ts tells the two apart, a measured none and no measure. Costs no observation of its own:
 * the denials are on the engine's journal.
 *
 * Every attempt of the task, not only its last: an attempt the engine started again within one filing is the same try, and what the first
 * was denied is still what the step could not do. A try is a task of its own (`checkTaskId`, `sessionTasks`), so the current try's task
 * says the current try's denials, and a try filed after them starts with none. A try that answers a task held open is a turn of that task
 * (`currentTurn`), and says the denials of its own attempts: what the turn it answered was denied was that try's.
 *
 * Exported, log-free, for a consumer that words a step as `nemia get runs` does. The words themselves are `deniedWords` in list/list.ts.
 * @param views The engine's views of tasks, already read, by task id.
 */
export const deniedOf = (views: ReadonlyMap<string, TaskView>) => (taskId: string) => {
  const state = views.get(taskId)?.state;
  const { denied, unchecked } = deniedApart((state ? currentTurn(state) : []).flatMap((a) => a.denials ?? []));
  const reasons = new Map<string, UncheckedReason>();
  for (const d of unchecked) {
    const call = denialText(d);
    if (d.unchecked !== undefined && !reasons.has(call)) reasons.set(call, d.unchecked);
  }
  return {
    denied: [...new Set(denied.map(denialText))],
    unchecked: [...reasons].map(([call, reason]) => ({ call, reason })),
  } satisfies RefusedCalls;
};

/**
 * What the session of a task at work runs on, in words (`ranOnWords`): `on v1.2.0, <harness> <version>`, off what its last attempt
 * recorded,
 * its image placed under `releases`, the store's real releases folder (`sessionRanOn`). Nothing for a task settled, one whose last
 * attempt has ended, or one whose attempt recorded neither. Exported, log-free, for a consumer that words a step as `nemia get runs` does.
 * @param views The engine's views of tasks, already read, by task id.
 * @param releases The store's real releases folder, which the image is placed under.
 */
export const ranOnOf = (views: ReadonlyMap<string, TaskView>, releases: string) => (taskId: string) => {
  const state = views.get(taskId)?.state;
  const last = state && state.settled === null ? state.attempts.at(-1) : undefined;
  if (!state || !last || last.ended !== null) return undefined;
  const { release, harness } = sessionRanOn(last, state.harness ?? DEFAULT_HARNESS, releases);
  return ranOnWords(release, harness) ?? undefined;
};

/**
 * What each task's sessions cost, off views already read (`taskSpend`): what holds a step to its `budget:`, and what `nemia get runs` and
 * `nemia decide` print beside it — and what they were denied (`deniedOf`), which stops a step that says `denials: fail`. Exported,
 * log-free, for a consumer that words a step as `nemia get runs` does. A task with no view read has no spend known.
 * @param views The engine's views of tasks, already read, by task id.
 */
export const spendReader = (views: ReadonlyMap<string, TaskView>) =>
  ((taskId) => {
    const spent = taskSpend(views.get(taskId));
    return spent && { ...spent, ...deniedOf(views)(taskId) };
  }) satisfies SpendOf;

/**
 * What each step's current check exited with, off the engine's record (`attemptVerdict`): the code its process gave, or `unfinished` when
 * it gave none — killed by a signal, stopped, or never started — or when the operator or its deadline cut it short, whatever code its
 * process died with; and `undefined` for a step with no check filed. What the tick tells a refusal from a check that did not finish by
 * (`refusedCheck`), and what `nemia get runs` words, without reading a stream: a run waiting on a person costs no more each pass.
 *
 * Exported for a consumer that words a check as `nemia get runs` does.
 * @param views The engine's views of tasks, already read, by task id.
 * @param run The run whose steps name their checks' tasks.
 * @param steps The workflow's steps, whose `checkFailurePolicy:` picks the deciding check of several (`decidingCheckTask`).
 */
export const exitVerdicts = (views: ReadonlyMap<string, TaskView>, run: Run, steps: readonly StepSpec[]) => (step: string) => {
  const taskId = decidingTaskOf(views, run, step, steps);
  return taskId ? attemptVerdict(views.get(taskId)?.state.attempts.at(-1)) : undefined;
};

/**
 * The task of a step's current checks whose end its verdict is read off (`decidingCheckTask`): its one check's, or of several, the first
 * whose refusal the step's `checkFailurePolicy:` hands a person, else the first that refused with an exit code; a command node's own
 * task, run on the command harness, whose exit is its verdict; undefined for a step with no check filed.
 */
const decidingTaskOf = (views: ReadonlyMap<string, TaskView>, run: Run, step: string, steps: readonly StepSpec[]) => {
  const check = run.steps[step]?.check;
  const own = run.steps[step]?.taskId;
  if (!check) return own && views.get(own)?.state.harness === 'command' ? own : undefined;
  const phaseOf = (id: string) => phaseOfView(views.get(id));
  const verdictOf = (id: string) => attemptVerdict(views.get(id)?.state.attempts.at(-1));
  const policy = steps.find((s) => s.name === step)?.checkFailurePolicy;
  return decidingCheckTask(
    check,
    phaseOf,
    (id) => typeof verdictOf(id) === 'number',
    (id) => checkFailureAction(policy, verdictOf(id)) === 'FailStep',
  );
};

/**
 * What the kernel's OOM killer did to each step's current check, and whose memory ran out (`outOfMemory` over `killedMemoryOf`), off the
 * check's view on every pass: undefined where it killed nothing of it, or the step has no check. Read by `retriesDue`, which runs a check
 * the machine killed again (`CheckKillOf`).
 * @param views The engine's views of tasks, already read, by task id.
 * @param run The run whose steps name their checks' tasks.
 * @param steps The workflow's steps, whose `checkFailurePolicy:` picks the deciding check of several (`decidingCheckTask`).
 */
export const checkKills = (views: ReadonlyMap<string, TaskView>, run: Run, steps: readonly StepSpec[]) =>
  ((step) => {
    const taskId = decidingTaskOf(views, run, step, steps);
    return taskId ? outOfMemory(killedMemoryOf(views.get(taskId)), undefined) : undefined;
  }) satisfies CheckKillOf;

/**
 * The harness's own id for the session a try after the task continues — what `--resume` takes: its last session's, or, where the harness
 * never named that one, the session it was started to continue (`continuesFrom`).
 * @param views The engine's views of tasks, already read, by task id.
 * @param taskId The task the next try continues.
 */
export const sessionIn = (views: ReadonlyMap<string, TaskView>, taskId: string) =>
  continuesFrom(views.get(taskId)?.state.attempts) satisfies string | undefined;

/** The word of a step on a run left unjudged, a task of which does not read (`unjudgedWord`). */
export const UNREADABLE = 'unreadable';

/** A step's word on a run left unjudged (`unjudgedWord`): `unreadable`, or the engine's word for its task. */
export type UnjudgedWord = typeof UNREADABLE | EnginePhase | 'unknown';

/**
 * A step's word on a run left unjudged because a task it reads does not (`unjudgedWords`): `unreadable` when any task the step has filed —
 * its own, its check's, an earlier try's or its check's (`stepTasks`) — is among `unreadable`; else `pending` with no task of its own
 * filed, and the engine's word for that task (`wordOfView`). What `nemia get runs` prints beside such a step, and the board's chip.
 * @param views The engine's views of tasks, already read, by task id.
 * @param unreadable The tasks that do not read, each by its id with why.
 */
export const unjudgedWord =
  (views: ReadonlyMap<string, TaskView>, unreadable: ReadonlyMap<string, string>) => (step: StepRecord | undefined) =>
    step && stepTasks(step).some((id) => unreadable.has(id)) ? UNREADABLE : !step?.taskId ? 'pending' : wordOfView(views.get(step.taskId));

/**
 * How many times a person said something to each step's current try (`nemia say`): to its session while it ran (`heard`), and before that
 * session began (`ahead`), kept for its brief; and how many times its factory told it its new rules (`rules`): the engine's `said` on the
 * try's task, off views already read. Exported, log-free, for a consumer that words a step as `nemia get runs` does.
 * @param views The engine's views of tasks, already read, by task id.
 * @param run The run whose steps name the tasks.
 */
export const saidCount = (views: ReadonlyMap<string, TaskView>, run: Run) => (stepName: string) => {
  const taskId = run.steps[stepName]?.taskId;
  const view = taskId ? views.get(taskId) : undefined;
  const said = saidIn(view);
  const heard = heardIn(view).length;
  const rules = said.filter(saidByFactory).length;
  return { heard, ahead: said.length - rules - heard, rules };
};

/**
 * What was said to a task (`nemia say`), to its sessions while they ran or kept before one began (`ahead`), off its view: none for a task
 * with no view, or a view with no `said`.
 * @param view The engine's view of the task; undefined for none.
 */
export const saidIn = (view: TaskView | undefined) => view?.state.said ?? [];

/**
 * What was said to a task's sessions while they ran, which a session may never have read: what a try or a round that continues the session
 * is given again. The words kept before it began (`ahead`) were in its brief, and are left out; and so is what its factory told it of its
 * rules (`saidByFactory`), which the next prompt holds.
 * @param view The engine's view of the task; undefined for none.
 */
export const heardIn = (view: TaskView | undefined) => saidIn(view).filter((s) => !s.ahead && !saidByFactory(s));

/**
 * Whether a task settled and no session of it ever began: no attempt was made, or its harness refused to start each (`unstartable`), or it
 * ended with no spawn and no session on the record, as one stopped between its start and its spawn does. The words kept for it were read
 * by nobody. False of a task with no view.
 * @param view The engine's view of the task; undefined for none.
 */
export const neverBegan = (view: TaskView | undefined) =>
  view !== undefined &&
  view.state.settled !== null &&
  view.state.attempts.every((a) => a.reason === 'unstartable' || (a.spawnedAt === null && a.nativeId === null));

/**
 * What a settled check said, for a person to read.
 *
 * `passed` is whether its task settled `succeeded`. `verdict` is what its latest attempt exited with, or `unfinished` (`attemptVerdict`):
 * the word the tick tells a refusal from a check that did not finish by (`exitVerdicts`, `refusedCheck`), and the one `nemia get runs`
 * and the api say. Then the last lines of each stream, kept apart so that a loud stderr does not push stdout's last lines off the screen.
 * And `killed`, where the kernel killed a process of the check at its memory limit (`CheckRefusal`).
 */
export type CheckReport = CheckRefusal & { passed: boolean };

/**
 * What each step's settled check said, by step name, for each step whose check's phase `want` takes (`refusalRead`), read one at a time
 * in the order of `steps`. Fails with a refusal a read rejected with; dies of anything else.
 */
export const checkReportsRead = Effect.fn('checkReports')(function* (
  run: Run,
  steps: readonly StepSpec[],
  phaseOf: (taskId: string) => TaskPhase,
  want: (phase: TaskPhase) => boolean,
) {
  const reports = new Map<string, CheckReport>();
  for (const step of steps) {
    const check = run.steps[step.name]?.check;
    const plan = stepChecks(step);
    const first = plan[0];
    if (!check || !first || !want(checksPhase(check, phaseOf))) continue;
    const tasks = checkTasksOf(check);
    const [name, taskId] = tasks.find(([, id]) => phaseOf(id) === 'failed') ??
      tasks.find(([, id]) => phaseOf(id) === 'stopped') ?? [first.name, check.taskId];
    const command = checkLine(plan.find((c) => c.name === name) ?? first);
    reports.set(step.name, { passed: checksPhase(check, phaseOf) === 'succeeded', ...(yield* refusalRead(command, taskId)) });
  }
  return reports;
});

/**
 * What a check said, off the engine: the verdict of its latest attempt (`attemptVerdict`), and the last lines of each stream the runtime
 * kept (`checkStreams`), `lines` of each: `nemia decide`'s screen unless asked for more, as a try is (`REFUSAL_LINES`). Fails with a
 * refusal a read rejected with; dies of anything else.
 * @public
 */
export const refusalRead = Effect.fn('refusalOf')(function* (command: string, taskId: string, lines = CHECK_TAIL_LINES) {
  const e = yield* EngineService;
  const { verdict, stdout, stderr, killed } = yield* checkStreams(e, taskId, TAIL_BYTES);
  const said = { command, verdict, stdout: lastLines(stdout, lines), stderr: lastLines(stderr, lines) };
  return (killed ? { ...said, killed } : said) satisfies CheckRefusal;
});

/**
 * What a check said, off the engine, for the try filed after it refused (`sendTry`): the refusal as `refusalRead` reads it with
 * `REFUSAL_LINES` of each stream, and each stream whole up to `REFUSAL_FILE_BYTES`, its end past it (`keptOutput`), for the try's files.
 * Reads four bytes past the bound, so a stream cut is told from one exactly at it. Fails with a refusal a read rejected with; dies of
 * anything else.
 * @param command The step's frozen `check:`.
 * @param taskId The check's task.
 */
export const refusalWholeRead = Effect.fn('refusalWhole')(function* (command: string, taskId: string) {
  const e = yield* EngineService;
  const { verdict, stdout, stderr, killed } = yield* checkStreams(e, taskId, REFUSAL_FILE_BYTES + 4, REFUSAL_FILE_BYTES + 4);
  const tail = (text: string) => lastLines(keptOutput(text, TAIL_BYTES).text, REFUSAL_LINES);
  const said = { command, verdict, stdout: tail(stdout), stderr: tail(stderr) };
  const whole = { stdout: keptOutput(stdout, REFUSAL_FILE_BYTES), stderr: keptOutput(stderr, REFUSAL_FILE_BYTES) };
  return { refusal: (killed ? { ...said, killed } : said) satisfies CheckRefusal, whole };
});

/**
 * What a checked step's check said, for the step filed after it (`checkHandedSection`): the verdict, the tails of its streams, and the
 * lines it marked (`reportedLines`) from its whole stdout (`checkStreams`). Where `output` gave no stdout — no attempt yet, or none kept
 * under its name — the marked lines come from the log, which keeps only the end, and are `partial`. A read that rejects, with anything, is
 * `unreadable`, with the rejection's message: the step is filed all the same, and told why. Dies of nothing a read throws.
 */
const checkHandedRead = Effect.fn('checkHanded')(function* (step: string, command: string, taskId: string) {
  const e = yield* EngineService;
  const read = yield* Effect.exit(checkStreams(e, taskId));
  if (Exit.isFailure(read)) return { step, command, unreadable: unreadWords(taskId, read.cause) } satisfies CheckHanded;
  const { verdict, stdout, stderr, kept } = read.value;
  const { lines, cut } = reportedLines(stdout);
  const said = { verdict, stdout: lastLines(stdout), stderr: lastLines(stderr), reported: lines, cut, partial: !kept };
  return { step, command, ...said } satisfies CheckHanded;
});

/** Why what a check's task printed cannot be given: the engine's words for the read that failed. */
const unreadWords = (taskId: string, cause: Cause.Cause<unknown>) => {
  const failed = Cause.squash(cause);
  return `the engine could not give what its task ${taskId} printed: ${failed instanceof Error ? failed.message : String(failed)}`;
};

/**
 * What a step is told its checked steps' checks said (`checkHandedRead`): for each step it waits on (`after:`) that has a `check:` whose
 * task is on the record, the check of its current try or round, read on the pass that files the step and never carried from another; of a
 * step with several checks, each that was filed, under its name.
 */
export const checksHandedRead = Effect.fn('checksHanded')(function* (run: Run, steps: readonly StepSpec[], step: StepSpec) {
  const out: CheckHanded[] = [];
  for (const name of step.after) {
    const parent = steps.find((s) => s.name === name);
    const check = run.steps[name]?.check;
    if (!parent || !check) continue;
    const plan = stepChecks(parent);
    const tasks = Object.fromEntries(checkTasksOf(check));
    for (const c of plan) {
      const taskId = tasks[c.name];
      if (!taskId || (plan.length > 1 && !(yield* asked('view', (yield* EngineService).view(taskId))).state.brief)) continue;
      const handed = yield* checkHandedRead(name, checkLine(c), taskId);
      out.push(plan.length > 1 ? { ...handed, check: c.name } : handed);
    }
  }
  return out;
});

/** How much of the end of a stream a check's tail is read from. */
const TAIL_BYTES = 64_000;

/**
 * A check's verdict and streams, off the engine: the verdict of its latest attempt (`attemptVerdict`), its stderr's last `stderrBytes`
 * (`TAIL_BYTES` unless asked for more), and its stdout — whole, or its last `stdoutBytes` — through `output`, which the runtime keeps whole
 * for a check. Where `output` gives no stdout (`kept` false: no attempt yet, or none kept under its name), stderr is what `output` gave or
 * empty, and stdout is the end of the log. Dies of what a read failed with, in the runtime's words (`asked`).
 */
const checkStreams = Effect.fnUntraced(function* (e: Engine, taskId: string, stdoutBytes?: number, stderrBytes = TAIL_BYTES) {
  const view = yield* asked('view', e.view(taskId));
  const [stdout, stderr] = yield* Effect.all(
    [asked('output', e.output(taskId, 'stdout', stdoutBytes)), asked('output', e.output(taskId, 'stderr', stderrBytes))],
    { concurrency: 'unbounded' },
  );
  const verdict = attemptVerdict(view.state.attempts.at(-1));
  const killed = outOfMemory(killedMemoryOf(view), undefined);
  if (stdout === undefined) return { verdict, stdout: yield* asked('logs', e.logs(taskId)), stderr: stderr ?? '', kept: false, killed };
  return { verdict, stdout, stderr: stderr ?? '', kept: true, killed };
});

/**
 * How a step signed off: its closing statement, as the engine recorded it on the attempt.
 *
 * The engine carries the payload and never reads it; this reads it. No git and no path — the step
 * made the statement to its harness, and it lives on the engine's record of the attempt that made
 * it, which is also what keeps a resumed step from being credited with its parent's. It is the current turn's (`currentTurn`): a task
 * held open and answered has none until its next turn signs.
 * @param views The engine's views of tasks, already read, by task id.
 * @param run The run whose steps name the tasks.
 * @param stepName The step asked about.
 */
export function closeoutOf(views: ReadonlyMap<string, TaskView>, run: Run, stepName: string) {
  const taskId = run.steps[stepName]?.taskId;
  return (taskId ? closeoutSaid(views, taskId) : undefined) satisfies Closeout | { error: string } | undefined;
}

/** The closing statement a task's current turn made (`currentTurn`), parsed; undefined where it made none. */
function closeoutSaid(views: ReadonlyMap<string, TaskView>, taskId: string) {
  return closeoutGiven(views, taskId)?.read satisfies Closeout | { error: string } | undefined;
}

/**
 * The closing statement a task's current turn made, as it came back (`said`) and as the run read it (`read`, `parseCloseout`): what the
 * feed's `closed out` line is logged with, an unreadable one's error beside what came back. Undefined where the turn made none.
 */
function closeoutGiven(views: ReadonlyMap<string, TaskView>, taskId: string) {
  const state = views.get(taskId)?.state;
  const said = state ? currentTurn(state).at(-1)?.closeout : undefined;
  return (said === undefined ? undefined : { said, read: parseCloseout(said) }) satisfies
    | { said: unknown; read: Closeout | { error: string } }
    | undefined;
}

/**
 * The closing statement the current turn of a step's task made, as it came back and as the run read it (`closeoutGiven`); undefined for a
 * step with no task, and for a turn that made none. What a pass words a step's `closed out` one-shot from (`closeoutsOf`).
 * @param views The engine's views of tasks, already read, by task id.
 * @param run The run whose steps name the tasks.
 * @param stepName The step asked about.
 */
export function closeoutTold(views: ReadonlyMap<string, TaskView>, run: Run, stepName: string) {
  const taskId = run.steps[stepName]?.taskId;
  return (taskId ? closeoutGiven(views, taskId) : undefined) satisfies { said: unknown; read: Closeout | { error: string } } | undefined;
}

/**
 * A task's closing statement (`closeoutSaid`), well-formed only: what `nemia stats` reads a try's tallies off.
 * @param views The engine's views of tasks, already read, by task id.
 * @param taskId The task asked about.
 */
export function taskCloseout(views: ReadonlyMap<string, TaskView>, taskId: string) {
  const c = closeoutSaid(views, taskId);
  return (c && !('error' in c) ? c : undefined) satisfies Closeout | undefined;
}

/**
 * Only the well-formed ones, for the pure functions that just want the outcome. Given the run's steps, a script condition's answer is
 * read as its closeout (`scriptCloseouts`, route.store.ts).
 * @param views The engine's views of tasks, already read, by task id.
 * @param run The run whose steps name the tasks.
 * @param steps The run's workflow, whose script conditions are read as closeouts; left out, none is.
 */
export const closeoutReader = (views: ReadonlyMap<string, TaskView>, run: Run, steps?: readonly StepSpec[]) => {
  const read = (stepName: string) => {
    const taskId = run.steps[stepName]?.taskId;
    return (taskId ? taskCloseout(views, taskId) : undefined) satisfies Closeout | undefined;
  };
  return (steps ? scriptCloseouts(steps, attemptIn(views), run, read) : read) satisfies (stepName: string) => Closeout | undefined;
};

/**
 * A run another waits on (`--after`, `nemia hold --until`, a card's `after:`), read by the pass that asks and carried nowhere — what
 * `runReady` and `waitsOf` are handed.
 *
 * Where a wait on it stands is the run's own status, as `nemia get runs` says it (`assess`), and whether a person released its waiters
 * (`Run.released`): `waitStanding` judges them. No git is read: a branch merged by hand releases nothing, and a succeeded run with no
 * result branch, or whose branch nobody merged, releases its waiters. A run the store does not have, a cancelled one and one whose
 * steps do not read (`unread`, its status unread) are answered from the record alone, without the engine. Whether it asks a
 * person itself (`asks`) is read off the same assessment: a step that holds it (`holdsTheRun`) with no try or round due.
 * Fails with a refusal a read of the store or the engine failed with; dies of anything else.
 * @param id The waited-on run's id, as given.
 */
export const parentRead = Effect.fnUntraced(function* (id: string) {
  return (yield* parentReadAtRest(id)).parent;
});

/**
 * A run another waits on as `parentRead` reads it, and whether that read may be kept across passes while the run's stamp holds
 * (`keptAtRest`): the run has ended, no task of it the read viewed is pending or running, and nothing of it is due to be filed.
 * @param id The waited-on run's id, as given.
 */
const parentReadAtRest = Effect.fn('parentOf')(function* (id: string) {
  const known = yield* parentRecord(id);
  const { record } = known;
  const released = record !== undefined && releasedOf(record) !== undefined;
  if (!record || record.cancelledAt) {
    const status = record ? 'cancelled' : null;
    const ending = status === null ? null : runEndingOf(status);
    return {
      parent: { ...known, standing: waitStanding({ known: Boolean(record), status, released }) } satisfies ParentRun,
      atRest: keptAtRest({ known: Boolean(record), unread: false, ending, inFlight: false, due: false }),
    };
  }
  const frozen = yield* stepsOrWhy(record);
  if ('unloaded' in frozen) {
    return {
      parent: { ...known, standing: waitStanding({ known: true, status: null, released }), unread: frozen.unloaded } satisfies ParentRun,
      atRest: false,
    };
  }
  const { steps } = frozen;
  const { views, phaseOf } = yield* taskPhasesRead(record);
  const { asks, rounds } = yield* (yield* RunDoor).asks.read(RunId.read(id));
  const read = {
    steps,
    run: record,
    phaseOf,
    signedOff: closeoutReader(views, record, steps),
    asked: closeoutAsked(views),
    verdictOf: exitVerdicts(views, record, steps),
    checkKillOf: checkKills(views, record, steps),
    sessionBlocked: harnessBlocked(views),
    spendOf: spendReader(views),
    asks,
    roundAsks: rounds,
    standings: [],
    checkout: undefined,
  };
  const assessed = assess(read);
  const due = new Set([...assessed.due.retry, ...assessed.due.round].map((d) => d.step));
  const asking = honoursAsks(record) && [...assessed.stepWords].some(([name, w]) => holdsTheRun(w.status) && !due.has(name));
  const standing = waitStanding({ known: true, status: assessed.status, released });
  const inFlight = runTasks(record).some((taskId) => {
    const phase = phaseOf(taskId);
    return phase === 'pending' || phase === 'running';
  });
  return {
    parent: {
      ...known,
      standing,
      ...(asking ? { asks: true } : {}),
      ...(standing.kind === 'yours' && standing.why === 'failed' ? triedOn(read, assessed.stepWords) : {}),
    } satisfies ParentRun,
    atRest: keptAtRest({ known: true, unread: false, ending: runEndingOf(assessed.status), inFlight, due: somethingDue(assessed) }),
  };
});

/** Whether a step's word, or how it ended on its own work under it, breaks its run (`breaksRun`). */
const broke = (word: { readonly status: StepStatus; readonly own: StepStatus } | undefined) =>
  word !== undefined && !isOmitted(word.status) && (breaksRun(word.status) || breaksRun(word.own));

/**
 * The first step that broke a failed run (`breaksRun`) and that `nemia retry` takes another try of with nothing said (`retryRefusal`):
 * none where none does. A step beside it that asks a question takes one too, and trying it again would mend nothing.
 */
const triedOn = (read: AssessRead, stepWords: Assessment['stepWords']) => {
  const { steps, run, phaseOf, signedOff, asked, verdictOf, asks, spendOf, checkKillOf, tipOf } = read;
  const how = { mode: 'continue' } as const;
  const step = steps.find(
    ({ name }) =>
      broke(stepWords.get(name)) &&
      retryRefusal(steps, run, name, how, phaseOf, signedOff, asked, verdictOf, asks, () => false, spendOf, checkKillOf, tipOf) === null,
  );
  return step === undefined ? {} : { tried: step.name };
};

/**
 * Whether an assessment has something the pass would file or hold for the pause: a step ready, a node to send, a check, a try or a round
 * (due or not yet), or a step waiting on the pause or on the machine's wall.
 * @param a What `assess` said of the run.
 */
const somethingDue = (a: Assessment) =>
  [
    a.ready,
    a.omit,
    a.send,
    a.check,
    a.retry,
    a.round,
    a.due.retry,
    a.due.round,
    a.waitingOnPause?.steps ?? [],
    a.dueOnNeeds?.steps ?? [],
  ].some((list) => list.length > 0);

/**
 * What a daemon keeps across passes of the runs it read at rest (`keptAtRest`), each by run id and the stamp it was read at: a run
 * another waits on, as `parentRead` read it (`parents`). `asked` is whether the step since the last sweep
 * asked for the entry (`atRestSwept`). A cache of what the store holds: it is read again whenever the stamp moves.
 */
export type AtRest = {
  parents: Map<string, { stamp: string; value: ParentRun; asked: boolean }>;
};

/** An `AtRest` that holds nothing. */
export const freshAtRest = () => ({ parents: new Map() }) satisfies AtRest;

/**
 * Drops each entry nobody asked for since the last sweep, and marks the rest as not asked: what is kept is bounded by what a step reads.
 * @param rest What is kept across passes.
 */
export const atRestSwept = (rest: AtRest) => {
  for (const [id, entry] of rest.parents) {
    if (entry.asked) entry.asked = false;
    else rest.parents.delete(id);
  }
};

/**
 * A run another waits on as `parents` holds it, else as the daemon kept it at rest while the run's stamp has not moved, else read
 * (`parentRead`) and kept in `parents` for whoever asks next, and across passes where it is at rest. The stamp is read before the read
 * it keys, so a write between the two misses on the next pass. With `WF_VERIFY_REST`, a kept answer is also read afresh and the pass
 * dies naming the run where they differ.
 * @param id The waited-on run's id, as given.
 * @param parents The pass's reads, and what the daemon kept across passes.
 */
export const keptParent = Effect.fn('keptParent')(function* (id: string, parents: Parents) {
  const was = parents.read.get(id);
  if (was) return was;
  const { rest } = parents;
  if (rest === undefined) {
    const now = yield* parentRead(id);
    parents.read.set(id, now);
    return now;
  }
  const rid = yield* Effect.try({ try: () => RunId.read(id), catch: () => undefined }).pipe(Effect.orElseSucceed(() => undefined));
  const stamp = rid === undefined ? undefined : yield* (yield* RunDoor).runs.stamp(rid);
  const kept = rest.parents.get(id);
  if (kept !== undefined && stamp !== undefined && kept.stamp === stamp) {
    kept.asked = true;
    if (!parents.verify) {
      parents.read.set(id, kept.value);
      return kept.value;
    }
  }
  const { parent, atRest } = yield* parentReadAtRest(id);
  if (kept !== undefined && stamp !== undefined && kept.stamp === stamp) {
    const same =
      JSON.stringify([kept.value.standing, kept.value.asks, kept.value.tried]) ===
      JSON.stringify([parent.standing, parent.asks, parent.tried]);
    if (!same)
      throw new Error(
        `The pass kept ${id} as a run read at rest, and read afresh it stands differently (WF_VERIFY_REST): a task of it moved with no write to its row, or \`keptAtRest\` trusts what it should not.`,
      );
  }
  if (atRest && stamp !== undefined) rest.parents.set(id, { stamp, value: parent, asked: true });
  else rest.parents.delete(id);
  parents.read.set(id, parent);
  return parent;
});

/**
 * Which of the runs `ids` the daemon holds a read of at rest whose stamp has not moved, so a listing of their tasks is not needed to read
 * them: none where nothing is kept across passes or the read is verified (`WF_VERIFY_REST`).
 * @param parents What the pass reads, and what the daemon kept across passes.
 * @param ids The runs waited on.
 */
export const keptAmong = Effect.fnUntraced(function* (parents: Parents | undefined, ids: Iterable<string>) {
  const kept = new Set<string>();
  const rest = parents?.rest;
  if (rest === undefined || parents?.verify === true) return kept;
  const door = (yield* RunDoor).runs;
  for (const id of ids) {
    const entry = rest.parents.get(id);
    if (entry === undefined) continue;
    const rid = yield* Effect.try({ try: () => RunId.read(id), catch: () => undefined }).pipe(Effect.orElseSucceed(() => undefined));
    if (rid !== undefined && (yield* door.stamp(rid)) === entry.stamp) kept.add(id);
  }
  return kept;
});

/**
 * The runs a pass reads as runs others wait on, each read once for the pass (`parentRead`) and kept by id: what the pass's `admit`,
 * `liftHold` and the cap's needs (`needOf`) all read through. Made by the pass and dropped with it, so a parent the pass succeeds is
 * read succeeded on the next — but for the daemon's, which holds a read of a run at rest across passes in `rest` (`AtRest`).
 */
export type Parents = { read: Map<string, ParentRun>; rest?: AtRest; verify?: boolean };

/**
 * The runs a pass reads as runs others wait on (`Parents`), none read yet.
 * @param rest What the daemon keeps across passes of the runs at rest; left out, nothing is kept past the pass.
 * @param verify Whether \`WF_VERIFY_REST\` is set, so an answer kept at rest is also read afresh and compared.
 */
export const passParents = (rest?: AtRest, verify = false) => ({ read: new Map(), ...(rest ? { rest, verify } : {}) }) satisfies Parents;

/**
 * The runs this run waits on, each read once (`parentRead`), one at a time — and none, without a look, for a run the gate does not apply
 * to (`gated`). And the runs a person holds it until (`Run.hold`), for as long as the hold stands. A run `read` holds is answered from it,
 * and every run read is kept there. Fails with a refusal a read failed with; dies of anything else.
 * Untraced: a list runs it once per run, and a span each would bury the list's trace under hundreds.
 * @param run The run whose waits are read.
 * @param parents The runs already read, by id; every run read here is kept in it.
 */
export const parentsRead = Effect.fnUntraced(function* (run: Run, parents: Parents = passParents()) {
  const mine = new Map<string, ParentRun>();
  for (const id of new Set(waitedOn(run))) mine.set(id, yield* keptParent(id, parents));
  return (id: string) => mine.get(id) ?? { standing: waitStanding({ known: false, status: null, released: false }) };
});

/**
 * What each step's current try consumed itself, summed over its own attempts (`currentUsage`): the try whose closeout
 * and check `nemia decide` prints beside it, and, where a recheck reached it, the try whose work it checked again. A settled attempt's
 * usage is on the engine's record, the one in flight on the view; an attempt that never started consumed nothing, and is left out.
 *
 * Off views already read, not a view of its own: each `e.view` is a harness observe, so `decide` reads
 * each task once and hands its views here.
 * @param views The engine's views of tasks, already read, by task id.
 * @param run The run whose steps name the tasks.
 */
export function consumption(views: ReadonlyMap<string, TaskView>, run: Run) {
  const used: Record<string, Consumed | undefined> = {};
  for (const [name, { taskId, tries = [] }] of Object.entries(run.steps)) {
    const v = taskId ? views.get(taskId) : undefined;
    if (!v) continue;
    used[name] = currentUsage([...tries, { taskId }], v);
  }
  return used;
}
