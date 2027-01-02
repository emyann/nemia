/**
 * Trying again, as a person asks it and a record keeps it: how a person asks for a try (`nemia retry`), the tries a step's record keeps
 * behind the one it is on, a try due and how its record moves on once it is filed — and the words `nemia get runs` and `nemia decide` say
 * of them. Pure; what reads a step's standing to judge a try — `retryable` and `retriesDue` — is `retry.ts`'s, and `retryRefusal`
 * `retry-refusal.ts`'s.
 */
import { checkAlone, lackedOf, refusedAsksOf, tryOf, unhandedOf, type CloseoutAsked, type Run, type StepRecord } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { filesKept } from '../gate-files/gate-files.ts';
import type { FilesSentBack } from '../status/status.ts';
import type { Actor, Decided, RetryMode, TryCause } from 'objects';
import { isObjectOrArray } from 'effect/Predicate';

/**
 * How a person asks for another try of a step, with `nemia retry`.
 *
 *   continue the last try's session, continued and told what happened — what `retries:` files too
 *   fresh    a new session on the same branch; on another model, when the ask names one
 *   recheck  the step's check, run again on the work as it stands, and no session at all
 */
export type { RetryMode };

/**
 * Each mode's former spelling, by the mode it is now: a record, an ask file or a caller written before decision 7 says `nudge` for
 * `continue`. Read through `upgradeMode`, never written.
 */
export const FORMER_MODES = { nudge: 'continue' } as const satisfies Readonly<Record<string, RetryMode>>;

/**
 * A mode or a try's cause under the word it has now: a former spelling (`FORMER_MODES`) as its mode, anything else as it is. Pure.
 * @param value The mode or cause as it was read.
 */
const upgradeMode = (value: unknown) =>
  typeof value === 'string' && Object.hasOwn(FORMER_MODES, value) ? FORMER_MODES[value as keyof typeof FORMER_MODES] : value;

/**
 * The session a try continues, off the attempts of the task before it: the harness's own id for the last attempt's session — what
 * `--resume` takes. An attempt its harness never named — one whose spawn it refused (`unstartable`), one it lost, one that died before it
 * said its id — continues nothing of its own, but the session it was started to continue is still there, and where the work last stood:
 * the try continues that one rather than starting cold. For a later turn of a task held open, that is the session that signed the turn
 * before, which asked the question the turn answered. Undefined for a task with no attempt, and for one whose last attempt started cold and
 * left no id. Pure; typed by what it reads, so this file imports no runtime.
 * @param attempts The attempts of the task before the try, or undefined where there is no task.
 */
export const continuesFrom = (attempts: ReadonlyArray<{ nativeId: string | null; resumeFrom?: string }> | undefined) => {
  const last = attempts?.at(-1);
  if (!last) return undefined;
  return last.nativeId ?? last.resumeFrom;
};

/**
 * Why a try was moved behind the one that replaced it (`EarlierTry.cause`): the run's word, a person's mode, a round, a merge, a sending
 * back.
 */
export type { TryCause };

/**
 * An ask file's JSON with its mode in the word it has now (`upgradeMode`), before its schema reads it. Pure.
 * @param read An ask file's JSON, as parsed.
 */
export const upgradeAsk = (read: unknown) =>
  isObjectOrArray(read) && !Array.isArray(read) && Object.hasOwn(read, 'mode')
    ? { ...read, mode: upgradeMode(Reflect.get(read, 'mode')) }
    : read;

/**
 * Every `RetryMode`, as the record's schema reads an ask file's: `objects`' list word for word, held equal by `wordsHeld`
 * (`object/run.model.ts`).
 */
export const RETRY_MODES = ['continue', 'fresh', 'recheck'] as const satisfies readonly RetryMode[];

/**
 * Every `TryCause`, as the record's schema reads one: `objects`' list word for word (`packages/objects/src/words.ts`), held equal by
 * `wordsHeld` (`object/run.model.ts`).
 */
export const TRY_CAUSES = [
  'retries',
  'signoff',
  'continue',
  'fresh',
  'recheck',
  'round',
  'merge',
  'condition',
  'back',
] as const satisfies readonly TryCause[];

/**
 * A run record's tries under the name their cause has now: a try an older tick wrote with `then` holds it as `cause`, and no `then`, so
 * the record is written back with `cause` alone (`runRecord`, before its schema reads it). Pure: a new value, `raw` untouched; what is not
 * a try is left as it is, for the schema to refuse.
 * @param raw A run record's JSON, as parsed.
 */
export const upgradeTries = (raw: unknown) => {
  const steps: unknown = isObjectOrArray(raw) ? Reflect.get(raw, 'steps') : undefined;
  if (!isObjectOrArray(steps) || Array.isArray(steps)) return raw;
  const upgraded = Object.entries(steps).map(([name, step]) => {
    const tries: unknown = isObjectOrArray(step) ? Reflect.get(step, 'tries') : undefined;
    return [name, Array.isArray(tries) ? { ...(step as object), tries: tries.map(upgradeTry) } : step];
  });
  return { ...(raw as object), steps: Object.fromEntries(upgraded) };
};

/**
 * One try under `cause`, in the word it has now: its former `then` moved there, where it holds no `cause` of its own, and dropped; a
 * former mode (`upgradeMode`) said as the mode it is.
 */
const upgradeTry = (t: unknown) => {
  if (!isObjectOrArray(t)) return t;
  const { then, ...rest } = t as { then?: unknown; cause?: unknown };
  const cause = Object.hasOwn(rest, 'cause') ? rest.cause : then;
  if (!Object.hasOwn(t, 'then') && upgradeMode(cause) === cause) return t;
  return { ...rest, cause: upgradeMode(cause) };
};

/**
 * A try that is over, kept on the step's record behind the one that replaced it.
 *
 * `cause` is what replaced it (`TryCause`; a record written before it said `then`, read as `cause`, `upgradeTries`): `retries`, the
 * run re-filing the step itself after its check refused — continued on the workflow's word — or `signoff`, the run continuing a session
 * that ended without its closeout, once a round, before it waits on a person (`retriesDue`) — or the mode a person asked for, with the
 * model a `--model` named. A recheck replaces only the check, so the try after one has the same `taskId`, none for a wait node's, which
 * files no task. Or `round`: the step's loop went round again (`roundFiled`), and the try after it is the next round's. Or `merge`: the
 * loop was filed again on the round it is on, for its target to merge the base (`nemia refresh --base`), which no round counts
 * (`roundIn`). Or `condition`: a check's condition was written again after its verdict was recorded, so the checks were judged again
 * on the same task (`conditionRejudged`), which no `retries:` counts. Or `back`: a try a run sent back with its work, which only a record
 * written before the core stopped landing runs holds.
 */
export type EarlierTry = {
  taskId: string | null;
  check?: { taskId: string; tip?: string; laidAt?: string; tasks?: Readonly<Record<string, string>> };
  cause: TryCause;
  model?: string;
  /** The pause filed the try after this one (`nemia pause --now` stopped it, and the resume tried it again): `cause` stays its mode. */
  paused?: true;
  /**
   * The run's `retries:` filed the try after this one, a recheck: the machine ran out of memory and killed a process of its check, so the
   * check was run again (`retriesDue`). `cause` stays `recheck`, which replaces only the check; `retriesSpent` counts it.
   */
  retried?: true;
  /**
   * On a recheck, when the try after this one was filed: its waits on its conditions count from then, since a check that passed keeps its
   * task and its old end. Absent on a try replaced any other way, and on a record written before the field.
   */
  recheckedAt?: string;
  /** The cap a person raised the step's `budget:` to for the try after this one (`--budget`): in force from it on (`budgetOf`). */
  budget?: number;
  /**
   * On a try whose work was sent back, by a merge of the loop or by a person at the step's gate: who sent it back, what for, and, on a
   * merge, the commit it was at, each where the ask said it. Absent on a try recorded before a send-back was kept.
   */
  sentBack?: { actor?: Actor; message?: string; head?: string };
  /**
   * On a try whose task still waited for a person's word once the step had left it behind: when a pass read it so, and why nobody can
   * answer it. Written before the task is closed (`closeHeldOpen`), and on the last try of a task answered in the same session.
   */
  setAside?: { at: string; message: string };
};

/**
 * A person's `nemia retry`, as its ask file says it: the step, the try it asks for, how, and when — and `message`, what they said
 * with it (`--message`): the answer to the `needs` of a step that signed off blocked, or anything else they have to say to the
 * step. The try's brief carries it as `## Your answer` (`retrySection`). Absent on an ask without one. And `interrupted`, on the ask
 * `nemia pause --now` writes for each task it stops: that task's id, the step's session or its check, which the ask is due on only once
 * that very task settled `stopped` (`pauseAskVoid`). `actor`: who asked (objects' `Actor`), absent on an ask written in-process, by
 * `nemia pause --now`, or by code older than actors. `decided`: whose decision the answer was, as who asked says (objects' `Decided`).
 */
export type RetryAsk = {
  step: string;
  try: number;
  mode: RetryMode;
  model?: string;
  message?: string;
  budget?: number;
  /** The one refused check a recheck runs again (`--check`), every other check's task kept; absent, all that did not pass. */
  check?: string;
  interrupted?: string;
  /** On work sent back from a gate that lists files, with no loop before it: the files accepted there, kept as the ask is honoured. */
  files?: FilesSentBack;
  at: string;
  actor?: Actor;
  decided?: Decided;
};

/**
 * How a person asks for a try with `nemia retry`: one way, the model a `--model` names, what they said with it — `budget`, the cap
 * `--budget` raises a step over its budget, or ended at it, to — and `check`, the one refused check a recheck runs again (`--check`);
 * `decided`, whose decision their answer was, as they say.
 */
export type RetryHow = {
  mode: RetryMode;
  model?: string;
  message?: string;
  budget?: number;
  check?: string;
  files?: FilesSentBack;
  decided?: Decided;
};

/**
 * A try to file on this pass: of which step, its number, how, on whose word — `retries:`, a person's `ask`, `signoff`, the run's one
 * continuation a round of a session that ended without its closeout, or `pause`, the ask `nemia pause --now` wrote for the task it stopped
 * — or `condition`, a check's condition written again after its verdict (`rejudgedConditions`) — and, for a person's, what they said
 * with it.
 *
 * `stopFirst` on a person's try of a step whose task has not settled (`retriesDue`): the pass asks the engine to stop that session — once,
 * as the engine's `stopRequested` says — and files nothing. A later pass, once the task has settled, reads the try due as one of a stopped
 * step, and files it. `runsOn` beside it when the session, blocked when the try was asked for, is not blocked now: it has worked again
 * since.
 */
export type Retry = {
  step: string;
  try: number;
  mode: RetryMode;
  model?: string;
  message?: string;
  budget?: number;
  /** The try's `budget` raises a cap the step's tries had already cost, or been ended at (`Raise`): what its brief says. */
  pastCap?: true;
  /** The one refused check a person's recheck runs again (`--check`), every other check's task kept. */
  check?: string;
  /** The checks whose condition was written again (`by: 'condition'`): judged again on this try, though one of them passed. */
  again?: readonly string[];
  /** The files accepted at the step's gate as its work was sent back (`RetryAsk.files`), kept on its record. */
  files?: FilesSentBack;
  /** Who sent the work back from the step's gate, and why, kept on the try this one replaces (`EarlierTry.sentBack`). */
  sentBack?: EarlierTry['sentBack'];
  by: 'retries' | 'signoff' | 'ask' | 'pause' | 'condition';
  stopFirst?: true;
  runsOn?: true;
};

/**
 * Why a message cannot ride on this ask, in words that say what to do instead — or null. Pure, and asked before anything about the
 * run: an empty message, which would put an empty answer in the brief; and a message on `--recheck`, which files no session to read it.
 * A message on a step that did not sign off blocked is not refused: a person may have something to say to a step whose check refused.
 * @param how How the try is asked for, its message among it.
 * @param command The command a refusal names, `nemia retry <runId> <step>` where absent.
 */
export function messageRefusal(how: RetryHow, command = 'nemia retry <runId> <step>') {
  if (how.message === undefined) return null;
  if (how.mode === 'recheck') {
    return `--message carries your answer into the try's brief, and --recheck files no session to read it — it runs the check again, and nothing else. Recheck without a message (${command} --recheck), or give the answer to a session: ${command} --message "<answer>".`;
  }
  if (!how.message.trim())
    return `--message is empty, and an empty answer tells the step nothing. Say what the step needs to hear — ${command} --message "<answer>" — or leave --message out.`;
  return null;
}

/** Whether a try moved behind starts the step's count of tries afresh: a round, a merge, a gate sent back. */
const anew = (t: EarlierTry) => t.cause === 'round' || t.cause === 'merge' || t.cause === 'back';

/**
 * The tries `retries:` has filed for a step in the round it is on, a recheck it filed (`retried`) among them. A person's do not
 * count: `retries` is what the run may spend on its own word. Nor do an earlier round's: a round is new work for the step, and its
 * check may refuse it afresh — and so is a merge.
 * @param record The step's record, or undefined where the run has none of it.
 */
export const retriesSpent = (record: StepRecord | undefined) => {
  let spent = 0;
  for (const t of record?.tries ?? []) spent = anew(t) ? 0 : spent + (t.cause === 'retries' || t.retried ? 1 : 0);
  return spent;
};

/**
 * The sign-off asks the run has filed for a step in the round it is on: at most one (`retriesDue`). Counted as `retriesSpent` counts,
 * from the step's record — so a restart, a person's try in between, or a second tick never files another — and new at each round.
 * @param record The step's record, or undefined where the run has none of it.
 */
export const signoffsSpent = (record: StepRecord | undefined) => {
  let spent = 0;
  for (const t of record?.tries ?? []) spent = anew(t) ? 0 : spent + (t.cause === 'signoff' ? 1 : 0);
  return spent;
};

/**
 * Whether the run continues an `unsigned` step itself, once a round (`signoffsSpent`): its session ended without the closeout it was asked
 * for (`asked`, the engine's word), its closeout named a file the run did not have (`lackedOf`), or its envelope was `refused`
 * (`envelopeRefusals`). Not a closeout short of a declared field alone, which a reminder would not mend.
 * @param record The step's record.
 * @param asked What the engine says of the closeout the session was asked for.
 * @param refused Whether the closeout's envelope was refused, false where absent.
 */
export const signoffDue = (record: StepRecord, asked: CloseoutAsked, refused = false) =>
  (asked === 'unsigned' || lackedOf(record).length > 0 || refusedAsksOf(record).length > 0 || refused) && signoffsSpent(record) < 1;

/**
 * How a try was asked for, as a person types it: `--continue`, `--fresh`, `--model <m>`,
 * `--recheck`.
 * @param how The try's mode, and the model a `--model` named.
 */
export const modeWord = (how: { mode: RetryMode; model?: string }) => (how.model ? `--model ${how.model}` : `--${how.mode}`);

/** How a try filed because a condition was written again is said: the checks run again, and nothing else. */
const REJUDGED = 'checked again, its condition was written again';

/**
 * The note that says a try, and on whose word: `retries:`, a condition written again, an ask to sign off, or `nemia retry` and what it
 * was typed with.
 * @param r The try to file.
 * @param step The step's spec, whose `retries:` is said.
 */
export const tryWord = (r: Retry, step: StepSpec) =>
  `${r.step}: try ${r.try} — ${r.by === 'retries' ? `retries: ${step.retries}${r.mode === 'recheck' ? ', its check run again: the machine ran out of memory' : ''}` : r.by === 'signoff' ? 'an ask to sign off, once a round' : r.by === 'condition' ? REJUDGED : askedWord(r)}`;

/**
 * A try asked for, as `tryWord` says it: by `nemia pause --now`, which stopped its session or check, or by `nemia retry` as it was typed.
 */
const askedWord = (r: Retry) =>
  r.by === 'pause'
    ? `${r.mode === 'recheck' ? 'rechecked' : 'continued'} after nemia pause --now`
    : `nemia retry ${modeWord(r)}${r.budget !== undefined ? ` --budget ${r.budget}` : ''}${r.message !== undefined ? ', with your answer' : ''}`;

/** What the try `retry` replaces keeps of the ask that replaced it: the model and the budget it named, and who sent the work back. */
const askedOf = ({ model, budget, sentBack }: Retry) => ({
  ...(model ? { model } : {}),
  ...(budget !== undefined ? { budget } : {}),
  ...(sentBack === undefined ? {} : { sentBack }),
});

/** Why the try `retry` replaces is moved behind: a person's or a pause's by its mode, a recheck so but a condition's. */
const causeOf = ({ by, mode }: Retry) => (by !== 'condition' && (by === 'ask' || by === 'pause' || mode === 'recheck') ? mode : by);

/**
 * A step's record once a try is filed: the current try moved behind, with what replaced it, and the new one in
 * its place — the re-filed step's task, or for a recheck the same task, with its check still to file and what was read of its files
 * (`StepRecord.filesRead`) kept; and the files accepted at its gate, with the answer whole, where the try is work sent back from one that
 * lists files. Pure.
 * @param record The step's record, whose current try is moved behind.
 * @param retry The try filed.
 * @param taskId The new task's id; absent for a recheck, which keeps the same task.
 * @param recheckedAt When a recheck is filed; absent for any other try, whose session says when it was.
 */
export function nextTry(record: StepRecord, retry: Retry, taskId?: string, recheckedAt?: string) {
  const {
    check,
    tries = [],
    handedOff: _,
    handOffRefused: ____,
    filesRead,
    asksRead,
    rulesHeld,
    gateFiles: __,
    gateFilesUnread: ___,
    ...rest
  } = record;
  if (record.taskId === null && !record.check)
    throw new Error(`try ${retry.try} of ${retry.step} is filed over a record with no task: file a try of a step that has one`);
  const same = retry.mode === 'recheck';
  const next = same ? record.taskId : taskId;
  if (next === undefined)
    throw new Error(`try ${retry.try} of ${retry.step} is no recheck, and is filed with no task: pass the new task's id`);
  const over: EarlierTry = {
    taskId: record.taskId,
    ...(check ? { check } : {}),
    cause: causeOf(retry),
    ...(retry.by === 'pause' ? { paused: true as const } : {}),
    ...(retry.by === 'retries' && retry.mode === 'recheck' ? { retried: true as const } : {}),
    ...(recheckedAt === undefined ? {} : { recheckedAt }),
    ...askedOf(retry),
  };
  const filed: StepRecord = {
    ...rest,
    ...(same && filesRead ? { filesRead } : {}),
    ...(same && asksRead ? { asksRead } : {}),
    ...(rulesHeld?.taskId === next ? { rulesHeld } : {}),
    taskId: next,
    tries: [...tries, over],
  };
  return filesKept(filed, retry.files?.accepted ?? [], retry.files?.answer);
}

/**
 * The model a step's current try runs on: the one a `nemia retry --model` named for the new session it started, carried by every try that
 * continued that session since — a continue, a `retries:` try, a sign-off ask, a round — and the step's own where none did. A recheck is
 * the same try. What a continuation is filed with, since a model is part of the prompt the session cached: a continue after `--model
 * sonnet` on the step's `opus` would rebuild it. Only a fresh try — `--fresh`, or `--model` — starts a session on another.
 * @param step The step's spec, whose own model is read.
 * @param record The step's record, or undefined where the run has none of it.
 */
export function sessionModel(step: StepSpec, record: StepRecord | undefined) {
  for (const t of [...(record?.tries ?? [])].reverse()) {
    if (checkAlone(t.cause)) continue;
    if (t.cause === 'fresh') return t.model ?? step.model;
  }
  return step.model;
}

/**
 * How many of a step's tries answered the task it is on (`e.answer`), each a turn of that one task rather than a task of its own: the tries
 * behind it on the same task that were not a recheck, which replaces only the check. Zero for a step on a task of its own. Pure: counted
 * off the record, as the turns the runtime has journalled are counted off its view (`answersIn`), so a turn a pass gave and died before
 * writing down is found (`adoptTries`).
 * @param record The step's record, or undefined where the run has none of it.
 */
export const turnsOf = (record: StepRecord | undefined) =>
  (record?.tries ?? []).filter((t) => t.taskId === record?.taskId && !checkAlone(t.cause)).length;

/**
 * The asks a record already answers — each names a try its step has reached. The tick consumes these.
 * @param run The run's record.
 * @param asks The asks of the run, waiting.
 */
export const spentAsks = (run: Run, asks: readonly RetryAsk[]) => asks.filter((a) => a.try <= tryOf(run, a.step));

/**
 * Why the run continues a step to sign off, in words: its work the place refuses to hand off, a file its closeout named that the run does
 * not have, a wait it asks or a card it lists that is refused, or `ended`, its session over without its closeout.
 * @param record The step's record.
 * @param ended What is said where the closeout was not given.
 */
export const signoffWhy = (record: StepRecord | undefined, ended: string) =>
  unhandedOf(record)
    .map((why) => `its work is not handed off: ${why}`)
    .at(0) ??
  (lackedOf(record).length
    ? 'its closeout named a file the run does not have'
    : refusedAsksOf(record).length
      ? 'its closeout asks a wait, or lists a card, the run refuses'
      : ended);

/**
 * A try due now, as `nemia get runs` and `nemia decide` say it — and, for a step whose session the tick stops first, that it does:
 * `its blocked session` while its harness says so, and `its session` once it works again (`runsOn`).
 * @param step The step's spec.
 * @param run The run's record.
 * @param r The try due.
 */
export const dueNote = (step: StepSpec, run: Run, r: Retry) => {
  if (r.by === 'ask') return askedNote(r);
  if (r.by === 'signoff')
    return `try ${r.try} due — an ask to sign off, once a round: ${signoffWhy(run.steps[step.name], 'its session ended without its closeout')}`;
  if (r.by === 'pause') return pausedNote(r);
  if (r.by === 'condition') return `try ${r.try} due — ${REJUDGED}`;
  if (r.mode === 'recheck')
    return `try ${r.try} due — retries: ${step.retries ?? 0}, ${retriesSpent(run.steps[step.name])} spent: the machine ran out of memory and killed a process of its check, and the next tick runs it again`;
  return `try ${r.try} due — retries: ${step.retries ?? 0}, ${retriesSpent(run.steps[step.name])} spent`;
};

/** A try a person asked for, as `dueNote` says it: its mode, budget and answer, and whether its session is stopped first. */
const askedNote = (r: Retry) => {
  const budget = r.budget !== undefined ? `, --budget ${r.budget}` : '';
  const answer = r.message !== undefined ? ', with your answer' : '';
  const next = r.stopFirst ? `stopping its ${r.runsOn ? '' : 'blocked '}session, then the tick files it` : 'the next tick files it';
  return `try ${r.try} asked (${modeWord(r)}${budget}${answer}) — ${next}`;
};

/** A try `nemia pause --now` asked for, as `dueNote` says it once its task is stopped: the session continued, or the check run again. */
const pausedNote = (r: Retry) =>
  r.mode === 'recheck'
    ? `try ${r.try} due — its check was stopped by nemia pause --now, and the next tick runs it again`
    : `try ${r.try} due — its session was stopped by nemia pause --now, and the next tick continues it`;

/**
 * The ask a step's current try answers: a person's ask for exactly that try, with a message, honoured the way it asked — the try
 * before it replaced by that mode, on that model. Pure. Read off the ask files, waiting and consumed (`readAnswers` in record.store.ts),
 * because the record keeps no message: the run's json stays the tick's, and what a person said stays in their own file.
 * @param run The run's record.
 * @param step The step's name.
 * @param answers The run's ask files, waiting and consumed.
 */
export function answerOf(run: Run, step: string, answers: readonly RetryAsk[]) {
  const last = run.steps[step]?.tries?.at(-1);
  if (!last) return undefined;
  const n = tryOf(run, step);
  return answers.find(
    (a) => a.step === step && a.try === n && a.message !== undefined && a.mode === last.cause && a.model === last.model,
  ) satisfies RetryAsk | undefined;
}
