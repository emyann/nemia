/**
 * Filing a task and what comes after it from a person: admitting it, stopping it, answering it and closing it, each with
 * what it refuses. Each journals a fact and returns; the pass (`engine.ts`) acts on it.
 */
import { REFUSAL_REASONS, type RefusalReason } from '../../core/refusal-reasons.ts';
import { Effect, Predicate, Schema } from 'effect';
import type { NetworkWord } from '../../../contracts/backend.contract.ts';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { awaitsAdmission, fold, lifecycleOf, type Input, type State, type TaskResources } from '../domain.ts';
import { memoryBytesOf, memoryQuantityRefusal } from '../memory.ts';
import { Journal, type JournalError } from './journal.ts';
import { argsRefusalOf, configForTurn, turnArgsRefusalOf, type HarnessArgs } from '../../harness/args.ts';
import { Runner } from '../../harness/seam.ts';
import { labelsRefusalOf } from '../labels.ts';
import { unknownTask } from '../text.ts';
import type { RequestStop } from '../../../contracts/stop.contract.ts';
import { TaskId } from '../model.ts';
import { StopRefused, stopRefusalOf } from './stop-refusal.ts';
import { REFUSED_IN } from './verb-refusal.ts';
import { verbMove } from '../verbs.ts';

export { StopRefused, stopRefusalOf } from './stop-refusal.ts';

/** What `file` journals: a task as a person files it. */
export type Filing = {
  brief: string;
  /** The brief cut into parts that join into it, for a store that keeps each long part once. See `TaskSpec.briefParts`. */
  briefParts?: string[];
  cwd: string;
  harness?: string;
  config?: HarnessArgs;
  deadlineSeconds?: number;
  resumeFrom?: string;
  closeoutSchema?: object;
  id?: string;
  /** Wait for a person when an attempt ends, rather than settle: `answer` starts the next turn, `close` settles. */
  holdOpen?: true;
  /** Wait for `admit` before each turn starts, rather than start on the next pass. See the `filed` event. */
  queued?: boolean;
  /** Long-lived: the session stays open while idle, and only a stop ends it. See the `filed` event. */
  restartPolicy?: 'Always';
  /** Which waiting task a free slot goes to first, higher first: a whole number in int32. See the `filed` event. */
  priority?: number;
  /** The layer above's labels, said beside the task's id by its sessions' telemetry (`labelsRefusalOf`). See the `filed` event. */
  labels?: Record<string, string>;
  /** The trace context of the span that filed the task: set by the engine that exports, never by its caller. See the `filed` event. */
  traceparent?: string;
  /** What its process tree may use of the host, a container's `resources` (`resourcesRefusalOf`). See the `filed` event. */
  resources?: TaskResources;
  /** The network the session may reach, `'open'` (absent) or `'none'`; a backend that cannot wall refuses it. See the `filed` event. */
  network?: NetworkWord;
};

/** A task `file` would not journal, and why, in the sentence `refusalOf` gives. Nothing was written. */
export class FileRefused extends Schema.TaggedError<FileRefused>()('FileRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/**
 * The keys a task refuses, since the runtime makes one attempt per start: each is refused present, whatever its value,
 * since a key taken and then dropped is a promise nobody keeps. The words say where trying again goes. `ae`'s brief
 * refuses the same keys in the same words (`RETIRED_BRIEF_KEYS` and `retiredKeyRefusal`, in `cli/main.ts`).
 */
const RETIRED_KEYS: Record<'maxAttempts' | 'resume', string> = {
  maxAttempts: "the runtime makes one attempt per start, and trying again is the caller's",
  resume: 'the runtime makes one attempt per start, so there is no later attempt for a policy to continue or not',
};

/** What to do instead of a retired key: file the task again, a new task that continues its session or one that starts clean. */
const RETIRED_INSTEAD =
  'To run the task again, file it again: with `resumeFrom: <session id>` to continue its session, or without it to start clean.';

/**
 * Why a key a task no longer takes is refused, and what to do instead.
 * @param key The retired key the filing gave.
 */
export const retiredKeyRefusal = (key: keyof typeof RETIRED_KEYS) => `\`${key}\` is retired: ${RETIRED_KEYS[key]}. ${RETIRED_INSTEAD}`;

/**
 * Where a ceiling and its pools go: the engine's own options, given to `Engine.layer` by the program that hosts it. Shared by every
 * refusal of a ceiling given anywhere else — the pass's arguments, and `AE_MAX_CONCURRENT` (`cli/main.ts`).
 */
export const CEILING_INSTEAD =
  "A ceiling is the engine's: give `Engine.layer` a `maxConcurrent`, and a harness a `pool` to share one with another; with none, file tasks `queued: true` and `admit` each when it may start (`ae admit <id>`).";

/** The largest priority a task takes: a Pod's priority is an int32. */
const PRIORITY_MOST = 2 ** 31 - 1;

/** Why a task's `priority` cannot be carried, or `undefined`: anything but a whole number in int32. */
const priorityRefusalOf = (priority: unknown) =>
  priority === undefined ||
  (typeof priority === 'number' && Number.isInteger(priority) && priority >= -PRIORITY_MOST - 1 && priority <= PRIORITY_MOST)
    ? undefined
    : `\`priority: ${typeof priority === 'number' ? priority : JSON.stringify(priority)}\` is not a priority. Give a whole number from ${-PRIORITY_MOST - 1} to ${PRIORITY_MOST}, higher first, or leave it out for 0.`;

/** A value as a refusal shows it: a number as written, anything else as JSON. */
const shownValue = (v: unknown) => (typeof v === 'number' ? String(v) : JSON.stringify(v));

/**
 * Why a task's `resources.<part>` (`limits` or `requests`) cannot be held, or `undefined`: anything but an object of `memory` alone,
 * and a `memory` that is no quantity `memoryBytesOf` reads (`memoryQuantityRefusal`'s words). A request of `'0'` is held, as a
 * container's is: the task asks no room of the machine, and is admitted whatever is free. A limit of `'0'` is refused, since nothing runs
 * under it.
 */
const memoryPartRefusalOf = (part: 'limits' | 'requests', given: unknown) => {
  if (given === undefined) return undefined;
  const noun = part === 'limits' ? 'limit' : 'request';
  if (!Predicate.isObject(given))
    return `\`resources.${part}: ${shownValue(given)}\` is not a set of ${part}. Give \`{ memory: '8Gi' }\`, or leave it out.`;
  const unheld = Object.keys(given).find((k) => k !== 'memory');
  if (unheld !== undefined)
    return `\`resources.${part}.${unheld}\` is not a ${noun} the runtime holds: \`memory\` is its only one. Leave \`${unheld}\` out.`;
  const { memory } = given;
  if (memory === undefined) return undefined;
  if (typeof memory !== 'string')
    return `\`resources.${part}.memory: ${shownValue(memory)}\` is not a quantity: write it as a string, like \`'8Gi'\` or \`'512Mi'\`.`;
  if (part === 'requests' && memory === '0') return undefined;
  const words = memoryQuantityRefusal(memory);
  return words === undefined ? undefined : `\`resources.${part}.memory\`: ${words}`;
};

/**
 * Why a task's `resources` cannot be held, or `undefined`: anything but an object of `limits` and `requests`, either that is not an
 * object of `memory` alone, a `memory` that is no quantity `memoryBytesOf` reads (`memoryPartRefusalOf`), and a request above the
 * limit, which Kubernetes refuses too: a task promised more than it may use. A container's other limits (`cpu`) are refused rather
 * than dropped: a limit taken and never held is a promise nobody keeps.
 */
const resourcesRefusalOf = (resources: unknown) => {
  if (resources === undefined) return undefined;
  if (!Predicate.isObject(resources))
    return `\`resources: ${shownValue(resources)}\` is not a container's resources. Give \`{ limits: { memory: '8Gi' } }\`, or leave it out.`;
  const other = Object.keys(resources).find((k) => k !== 'limits' && k !== 'requests');
  if (other !== undefined)
    return `\`resources.${other}\` is not something the runtime holds: a task takes \`resources.limits\` and \`resources.requests\` alone. Leave \`${other}\` out.`;
  const refused = memoryPartRefusalOf('limits', resources.limits) ?? memoryPartRefusalOf('requests', resources.requests);
  if (refused !== undefined) return refused;
  const limit = (resources.limits as { memory?: string } | undefined)?.memory;
  const request = (resources.requests as { memory?: string } | undefined)?.memory;
  const limitBytes = limit === undefined ? undefined : memoryBytesOf(limit);
  const requestBytes = request === undefined ? undefined : memoryBytesOf(request);
  if (limitBytes !== undefined && requestBytes !== undefined && requestBytes > limitBytes)
    return `\`resources.requests.memory: ${request}\` is above \`resources.limits.memory: ${limit}\`: a task cannot be promised more than it may use. Lower the request to the limit or under it, or raise the limit.`;
  return undefined;
};

/**
 * Why a task cannot be filed, as a sentence that says what to write instead — or `undefined`: the half of it that is the
 * runtime's own, and no harness's. Asked in this order, the first that holds answering:
 *
 * 1. an empty `brief`, or an empty `cwd`;
 * 2. a `cwd` that is not absolute: it would resolve against whichever process ticks the task, which need not be the one
 *    filing it;
 * 3. a retired key (`RETIRED_KEYS`), present at any value: asked of the spec as handed in, untyped, since a caller built
 *    from JSON or against an older `TaskSpec` still sends them;
 * 4. a `deadlineSeconds` that is not seconds above 0, an empty `resumeFrom`, a `holdOpen` that is not `true`, a `queued`
 *    that is not a boolean, a `priority` that is not a whole number in int32, and `labels` it cannot carry (`labelsRefusalOf`);
 * 5. what a long-lived task cannot honour (`restartRefusalOf`);
 * 6. `resources` it cannot hold (`resourcesRefusalOf`);
 * 7. a `network` that is not `'open'` or `'none'`.
 *
 * Checked by `file` itself, so no caller journals what the loop cannot use. A journalled task is a promise the loop
 * keeps trying to honour, so a value it cannot use is cheapest refused before it is written: `deadlineSeconds: NaN`
 * journals as `null` and would stop its task on the first pass. The harness's arguments under `config` are the adapter's to
 * check (`argsRefusalOf` in `harness/args.ts`), and `file` asks those checks next, then the runner (`Runner.refuses`).
 * The `file` of an engine `Engine.layer` builds asks both, then each harness for its own words (`harnessRefusalOf` in
 * `service/harness-refusal.ts`), which the core never learns.
 * @param spec The task as it is to be filed.
 */
export const refusalOf = (spec: Filing) => {
  if (typeof spec.brief !== 'string' || !spec.brief.trim()) return '`brief` is empty. Say what the session should do.';
  if (typeof spec.cwd !== 'string' || !spec.cwd) return '`cwd` is empty. Give the directory the session should work in.';
  if (!path.isAbsolute(spec.cwd)) {
    return `\`cwd: ${spec.cwd}\` is not an absolute path, and the process that runs the task need not be the one filing it. Give the directory resolved — from here that is ${path.resolve(spec.cwd)}.`;
  }
  for (const key of Object.keys(RETIRED_KEYS) as (keyof typeof RETIRED_KEYS)[]) if (Object.hasOwn(spec, key)) return retiredKeyRefusal(key);
  if (spec.deadlineSeconds !== undefined && !(Number.isFinite(spec.deadlineSeconds) && spec.deadlineSeconds > 0)) {
    return `\`deadlineSeconds: ${spec.deadlineSeconds}\` is not a number of seconds. Give seconds above 0, or leave it out for no deadline.`;
  }
  if (spec.resumeFrom === '') return '`resumeFrom` is empty. Leave it out to start cold.';
  if (spec.holdOpen !== undefined && spec.holdOpen !== true) {
    return `\`holdOpen: ${JSON.stringify(spec.holdOpen)}\` is not a yes. Give true to have the task wait for an answer when an attempt ends, or leave it out to settle it then.`;
  }
  if (spec.queued !== undefined && typeof spec.queued !== 'boolean') {
    return `\`queued: ${JSON.stringify(spec.queued)}\` is not a yes or a no. Give true to have the task wait for \`admit\` before it starts, or leave it out to start it on the next pass.`;
  }
  return (
    priorityRefusalOf(spec.priority) ??
    labelsRefusalOf(spec.labels) ??
    partsRefusalOf(spec) ??
    restartRefusalOf(spec) ??
    hostRefusalOf(spec)
  );
};

/** Why what a task asks of its host cannot be held, or `undefined`: its `resources` (`resourcesRefusalOf`), its `network`. */
const hostRefusalOf = ({ resources, network }: Filing) => resourcesRefusalOf(resources) ?? networkRefusalOf(network);

/** Why a task's `network` cannot be held, or `undefined`: anything but `'open'` or `'none'`. */
const networkRefusalOf = (network: unknown) =>
  network === undefined || network === 'open' || network === 'none'
    ? undefined
    : `\`network: ${shownValue(network)}\` is not a network word. Give 'open' or 'none', or leave it out for open.`;

/** Why a task's `briefParts` cannot be its brief's, or `undefined`: anything but a list of texts, or texts that do not join into it. */
const partsRefusalOf = ({ brief, briefParts }: Filing) => {
  if (briefParts === undefined) return undefined;
  if (!Array.isArray(briefParts) || !briefParts.every((part) => typeof part === 'string')) {
    return `\`briefParts: ${JSON.stringify(briefParts)}\` is not a list of texts. Give the brief cut into parts, each a string, or leave it out.`;
  }
  if (briefParts.join('') !== brief) {
    return '`briefParts` do not join into `brief`: give parts that, put end to end, are the brief, or leave them out to keep the brief whole.';
  }
  return undefined;
};

/**
 * Why a task's `restartPolicy` cannot be honoured, or `undefined`: a value other than `'Always'`, and `'Always'` beside what
 * ends a session it keeps open until a stop — `holdOpen`, which settles a turn's end to wait for an answer; `deadlineSeconds`,
 * which stops it at a time; and `closeoutSchema`, whose statement ends an attempt.
 */
const restartRefusalOf = (spec: Filing) => {
  if (spec.restartPolicy === undefined) return undefined;
  if (spec.restartPolicy !== 'Always') {
    return `\`restartPolicy: ${JSON.stringify(spec.restartPolicy)}\` is not a restart policy the runtime takes. Give \`'Always'\` to keep the session open until it is stopped, or leave it out to run the task to its end.`;
  }
  if (spec.holdOpen !== undefined)
    return "`restartPolicy: 'Always'` keeps the session open between turns, and `holdOpen` settles a turn's end to wait for an answer. Leave `holdOpen` off, and `say` the session its next words.";
  if (spec.deadlineSeconds !== undefined)
    return "`restartPolicy: 'Always'` keeps the session open until it is stopped, and `deadlineSeconds` would stop it at a time. Leave `deadlineSeconds` off, and `stop` the task when it should end.";
  if (spec.closeoutSchema !== undefined)
    return "`restartPolicy: 'Always'` keeps the session open until it is stopped, and a closing statement (`closeoutSchema`) would end its attempt. Leave `closeoutSchema` off.";
  return undefined;
};

/**
 * File a task. The only write a person makes; everything after is the loop's.
 *
 * Refused with `FileRefused`, and nothing journalled, by `refusalOf`, then the shared harness checks (`argsRefusalOf`), then
 * the runner (`Runner.refuses`), each handed the spec whole and unopened. The shared checks are asked here as well as by
 * `Runner.layer`: `Runner.of` is exported, and a runner built without the layer would otherwise journal a `config` no
 * harness could use.
 *
 * A task filed with no `id` gets `t-`, the time in base 36 and eight random hex digits, so two tasks filed in the same
 * millisecond never share a journal file. `queued` is always written, `false` too: a `filed` entry with no key, as an older
 * runtime wrote it, reads as queued.
 */
export const file = Effect.fn('file')(function* (spec: Filing) {
  const runner = yield* Runner;
  const refused = refusalOf(spec) ?? argsRefusalOf(spec) ?? runner.refuses?.(spec);
  if (refused) return yield* Effect.fail(new FileRefused({ reason: 'BadArgument', message: refused }));
  const journal = yield* Journal;
  const id = spec.id ?? `t-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
  yield* journal
    .append(
      TaskId.read(id),
      {
        kind: 'filed',
        at: new Date().toISOString(),
        brief: spec.brief,
        cwd: spec.cwd,
        harness: spec.harness,
        config: spec.config,
        deadlineSeconds: spec.deadlineSeconds,
        resumeFrom: spec.resumeFrom,
        closeoutSchema: spec.closeoutSchema,
        holdOpen: spec.holdOpen,
        queued: spec.queued === true,
        ...(spec.priority !== undefined && spec.priority !== 0 ? { priority: spec.priority } : {}),
        ...(spec.restartPolicy === 'Always' ? { restartPolicy: 'Always' as const } : {}),
        ...(spec.labels !== undefined && Object.keys(spec.labels).length ? { labels: spec.labels } : {}),
        ...(spec.traceparent !== undefined ? { traceparent: spec.traceparent } : {}),
        ...(spec.network !== undefined ? { network: spec.network } : {}),
        ...(spec.resources?.limits?.memory !== undefined || spec.resources?.requests?.memory !== undefined
          ? { resources: spec.resources }
          : {}),
      },
      spec.briefParts,
    )
    .pipe(Effect.catchTag('JournalError', (error) => Effect.fail(filingRefused(error) ?? error)));
  return id;
});

/**
 * The Task door's refusal of a filing as the caller's (`FileRefused`, which `ae` exits 2 on): an id no file can be named by, or one
 * already filed. Any other failure of the journal is the store's, and stays a `JournalError`.
 */
const filingRefused = (error: JournalError) =>
  error.reason === 'MalformedId' || error.reason === 'FiledTwice'
    ? new FileRefused({ reason: error.reason, message: error.message })
    : undefined;

/** A refusal's words with its code, as the functions that tell several faults apart answer. */
export type Worded = { readonly reason: RefusalReason; readonly message: string };

/** A refusal's words with its code. */
const worded = (reason: RefusalReason, message: string) => ({ reason, message }) satisfies Worded;

/** The words of a refusal of what was handed as a `Worded`, or `undefined` where there is none. */
const badArgument = (message: string | undefined) => (message === undefined ? undefined : worded('BadArgument', message));

/** An `admit` the runtime would not journal, and why, in words that say what to do instead. Nothing was written. */
export class AdmitRefused extends Schema.TaggedError<AdmitRefused>()('AdmitRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/** Why `admit` would not take this task, or `undefined`: one it has no record of, or one that has settled. Off the record alone. */
const admitRefusalOf = (taskId: string, state: State | undefined) => {
  if (!state) return worded('UnknownTask', unknownTask(taskId));
  if (state.settled)
    return worded(
      'WrongState',
      `\`${taskId}\` has settled (${state.settled}): there is nothing left to start. File a task that continues its session (\`resumeFrom\`) to go on.`,
    );
  return undefined;
};

/**
 * The layer above's word that queued tasks may start: journals `admitted` for each whose current turn waits for
 * it (`awaitsAdmission`), and returns those ids. The next pass starts them, whatever the engine's ceiling. Reads each task's
 * record and nothing else — no harness is asked — so it is a message, and can cross a seam. Idempotent: a task already
 * admitted, not filed queued, or whose turn has started is left as it is. Refused, and nothing written for any of them,
 * when one is not in the store or has settled.
 */
export const admit = Effect.fn('admit')(function* (taskIds: readonly string[]) {
  const journal = yield* Journal;
  const states: State[] = [];
  for (const id of new Set(taskIds)) {
    const events = yield* journal.read(TaskId.read(id));
    const state = events.length ? fold(id, events) : undefined;
    const refused = admitRefusalOf(id, state);
    if (refused) return yield* Effect.fail(new AdmitRefused(refused));
    if (state) states.push(state);
  }
  const admitted: string[] = [];
  for (const state of states) {
    if (!awaitsAdmission(state)) continue;
    yield* journal.append(TaskId.read(state.taskId), { kind: 'admitted', at: new Date().toISOString() });
    admitted.push(state.taskId);
  }
  return admitted;
});

/**
 * A person's word that a task stop: journalled as `stop-requested`, whatever it is doing; the next pass stops its session
 * and settles it `stopped`. Refused with `StopRefused`, and nothing journalled, for what `stopRefusalOf` refuses.
 */
export const requestStop: RequestStop = Effect.fn('requestStop')(function* (taskId) {
  const journal = yield* Journal;
  const events = yield* journal.read(taskId);
  const refused = stopRefusalOf(taskId, events.length ? fold(taskId, events) : undefined);
  if (refused !== undefined) return yield* Effect.fail(new StopRefused({ reason: refused.reason, message: refused.message }));
  yield* journal.append(taskId, { kind: 'stop-requested', at: new Date().toISOString() });
});

/** An answer or a close a task held open would not journal, and why, in words that say what to do instead. Nothing was written. */
export class InputRefused extends Schema.TaggedError<InputRefused>()('InputRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/**
 * Why a task cannot take an answer or a close now — or `undefined`. Only a task the lifecycle takes the verb in (`verbMove`) does:
 * held open, its current turn ended, nothing running, nothing said since and no stop asked — and an answer only one whose ending
 * session its harness recorded, since the answer is told to that session. Otherwise the words say why not. Read off the record
 * alone, so it costs no registry call.
 */
const waitRefusalOf = (verb: 'answer' | 'close', taskId: string, state: State | undefined) => {
  if (!state) return worded('UnknownTask', unknownTask(taskId));
  const moved = verbMove(verb, lifecycleOf(state));
  if ('refused' in moved) {
    return worded(
      'WrongState',
      state.holdOpen
        ? REFUSED_IN[moved.refused.state](taskId, state, verb)
        : `\`${taskId}\` was not filed to be held open, so it settles when an attempt ends and waits for nothing. File it with \`holdOpen: true\` to ${verb} it.`,
    );
  }
  const last = state.attempts.at(-1);
  return verb === 'answer' && last !== undefined && !last.nativeId
    ? worded(
        'WrongState',
        `\`${taskId}\`'s attempt ${last.n} ended, but its harness recorded no session for it, so there is no conversation for an answer to continue. \`close\` it, and file a task whose brief says the words.`,
      )
    : undefined;
};

/**
 * Why `answer` would not journal these words — the words, what the turn gives its configuration, the task's state — or `undefined`.
 * @param taskId The task's id, named in the words of a refusal.
 * @param state The task's fold, or undefined where it has no journal.
 * @param text The words the next turn is to begin with, as the caller gave them.
 * @param config What the turn gives its configuration, as the caller gave it, or undefined where it gives none.
 * @param priority The turn's priority, as the caller gave it, or undefined where the turn goes at its filing's.
 */
export const answerRefusalOf = (taskId: string, state: State | undefined, text: unknown, config?: unknown, priority?: unknown) => {
  if (typeof text !== 'string' || !text.trim()) return badArgument('`text` is empty. Give the words the next turn should begin with.');
  return badArgument(turnArgsRefusalOf(config) ?? priorityRefusalOf(priority)) ?? waitRefusalOf('answer', taskId, state);
};

/**
 * Why `close` would not journal a close, or `undefined`.
 * Exported only for the tests that import it.
 * @param taskId The task's id, named in the words of a refusal.
 * @param state The task's fold, or undefined where it has no journal.
 */
export const closeRefusalOf = (taskId: string, state: State | undefined) => waitRefusalOf('close', taskId, state);

/**
 * A person's answer to a task held open that waits for one. Journalled as an `input`, and returned; the next pass
 * starts the task's next turn — an attempt that continues the session that ended, told `text` — with `config` laid
 * over the task's own when given (`TURN_ARGS`: its spend cap), and admitted at `priority` when given, else at the task's filing's.
 * The configuration is the harness's to keep, so the one the turn would start with is asked of it as a filing's is.
 */
export const answer = Effect.fn('answer')(function* (taskId: string, text: string, config?: HarnessArgs, priority?: number) {
  const journal = yield* Journal;
  const events = yield* journal.read(TaskId.read(taskId));
  const state = events.length ? fold(taskId, events) : undefined;
  const runner = yield* Runner;
  const refused =
    answerRefusalOf(taskId, state, text, config, priority) ??
    badArgument(config && state ? runner.refuses?.(filingOf(state, config)) : undefined);
  if (refused) return yield* Effect.fail(new InputRefused(refused));
  const input: Input = {
    at: new Date().toISOString(),
    text,
    ...(config ? { config } : {}),
    ...(priority !== undefined ? { priority } : {}),
  };
  yield* journal.append(TaskId.read(taskId), { kind: 'input', ...input });
  return input;
});

/** Settle a task held open that waits for an answer: `succeeded`, on the next pass. Journalled as `closed`. */
export const close = Effect.fn('close')(function* (taskId: string) {
  const journal = yield* Journal;
  const events = yield* journal.read(TaskId.read(taskId));
  const refused = closeRefusalOf(taskId, events.length ? fold(taskId, events) : undefined);
  if (refused) return yield* Effect.fail(new InputRefused(refused));
  yield* journal.append(TaskId.read(taskId), { kind: 'closed', at: new Date().toISOString() });
});

/**
 * The task as it was filed, with a turn's own configuration laid over its own: what a harness is asked of an answer's.
 * @param state The task's fold.
 * @param turn The turn's own configuration, or undefined where it gives none.
 */
export const filingOf = (state: State, turn?: HarnessArgs) => ({
  brief: state.brief,
  cwd: state.cwd,
  harness: state.harness,
  config: configForTurn(state.config, turn),
});
