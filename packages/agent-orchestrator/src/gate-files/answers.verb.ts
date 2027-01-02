/**
 * The answers at a gate that asks a yes for files: what they accept (`filesAnsweredAt`), and the no, which sends the work back to the step
 * that made it (`sentBackWith`) by the ask `nemia refresh --base --message` writes, or, where no loop stands before the gate, by a try of
 * the gated step itself. A no given as a retry of the gated step comes here too (`retryAtGate`). A verb: it reads and writes the run's
 * asks, reaching the runtime through the client (`runtime-client.ts`).
 */
import { Effect } from 'effect';
import type { FileAt, GateNo } from '../../contracts/gate-files.contract.ts';
import { type Actor, type Decided, declineTyped, type RunApprove } from 'objects';
import { actorOf, type ProposalCaller } from '../caller/index.ts';
import { answerJudged } from '../gate/answer.verb.ts';
import { approvedFixes, lateNoFixes, notWaitingFixes } from '../fixes/index.ts';
import { mergeMoves } from '../merge/merge.ts';
import { mergeRun } from '../merge/merge.verb.ts';
import { RunId } from '../record/record.model.ts';
import { isRepositoryRun, tryOf, type Run } from '../record/record.ts';
import { Conflict, Invalid } from '../refusal/refusal.ts';
import type { RetryHow } from '../retry/index.ts';
import { retryRun } from '../retry/retry.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { standingLive } from '../standing/standing.verb.ts';
import { ownStatus } from '../status/status.ts';
import type { StepSpec } from '../step/step.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { closeoutAsked, closeoutReader, spendReader, taskPhasesRead } from '../views/views.verb.ts';
import { approvalOf } from '../wait-point/wait-point.ts';
import {
  declinedWords,
  fileAnswersRefused,
  fileSaysOf,
  filesAnswered,
  filesAnswerOf,
  filesReadOf,
  gateNo,
  landingBranches,
  loopBefore,
  type FileDeclined,
} from './gate-files.ts';
import { gateStands, lateWords } from './gate-files.verb.ts';

/** One file's answer as a caller gives it: accepted or declined, at the content it saw where it says it, with words where it has them. */
export type FileSaid = NonNullable<(typeof RunApprove.Type)['files']>[number];

/**
 * A gate's work sent back: the run, the ask written — the step it goes to, its next try, when, the words, by whom and whose decision —
 * and its file.
 */
export type SentBack = {
  readonly run: Run;
  readonly to: { readonly step: string; readonly try: number };
  readonly at: string;
  readonly message: string;
  readonly actor?: Actor;
  readonly decided?: Decided;
  readonly file: string;
};

/** Why an answer of a file is refused, in words that show the line to type. */
const REFUSED = {
  Unlisted: (path: string) => `${path} is no file this gate lists`,
  Unasked: (path: string) =>
    `${path} is only shown as not accepted: the gate asks no yes for it, and it lands as it is unless you decline it with --decline-file`,
  Twice: (path: string) => `${path} is answered twice`,
  Moved: (path: string) => `${path} changed since it was read, so the answer is of a content the branch no longer has`,
  Wordless: (path: string) => `${path} is declined with no words, and the step that made it is told only what you say`,
  Unanswered: (path: string) => `${path} is not answered, and where one file is accepted by name each needs its answer`,
} as const;

/**
 * The answers given at a gate as typed (`--accept-file <path>`, `--decline-file <path>[=<words>]`) and as sent (`files`), a typed
 * decline cut at a path the gate asks about or shows.
 * @param run The run's record.
 * @param step The gated step.
 * @param given The paths accepted and declined as typed, and the answers as sent.
 */
export function filesSaid(
  run: Run,
  step: string,
  given: { readonly accept: readonly string[]; readonly decline: readonly string[]; readonly sent: readonly FileSaid[] },
) {
  const read = filesReadOf(run.steps[step]);
  const listed = [...(read?.owed ?? []), ...(read?.unasked ?? [])].map((f) => f.path);
  return [
    ...given.accept.map((path) => ({ path, answer: 'accept' as const })),
    ...given.decline.map((typed) => ({ ...declineTyped(typed, listed), answer: 'decline' as const })),
    ...given.sent,
  ] satisfies FileSaid[];
}

/** A refusal of a gate of files that cannot take an answer now, as a `Conflict` on the run. */
const notNow = (run: Run, step: string, message: string) =>
  new Conflict({ message, details: { kind: 'Run', name: run.id, causes: [{ reason: 'NotWaiting', field: `steps[${step}]` }] } });

/**
 * What was read of a gate's files for the try its step is on: those it asks about and those it shows; refused while none are read, or while
 * a send-back that moves the step waits.
 */
const listedNow = Effect.fnUntraced(function* (run: Run, steps: readonly StepSpec[], step: StepSpec) {
  const read = filesReadOf(run.steps[step.name]);
  if (read === undefined) {
    const why = run.steps[step.name]?.gateFilesUnread?.message ?? 'The files its branch changed are not read yet.';
    return yield* Effect.fail(
      notNow(
        run,
        step.name,
        `${step.name} takes no answer until its files are read. ${why} See them, then answer: nemia decide ${run.id}.`,
      ),
    );
  }
  const { rounds } = yield* (yield* RunDoor).asks.read(RunId.read(run.id));
  if (mergeMoves(steps, run, step, rounds))
    return yield* Effect.fail(
      notNow(
        run,
        step.name,
        `${step.name}'s work is already sent back, and the next tick files it. Wait for the rework: nemia get runs ${run.id}. To answer now instead, take the send-back back first: nemia approve ${run.id} ${step.name} --off.`,
      ),
    );
  return read;
});

/**
 * What the answers given at a gate come to: the files accepted and those declined, each at its content; undefined for a gate that asks
 * about no file. No file named is a yes to each. Refused where the files are not read, where a send-back waits, and for what
 * `fileAnswersRefused` refuses.
 * @param run The run's record.
 * @param steps The run's steps.
 * @param step The gated step, undefined where the run has none by the name asked.
 * @param said The answers.
 * @param message The words given for the whole, undefined where none were.
 */
export const filesAnsweredAt = Effect.fnUntraced(function* (
  run: Run,
  steps: readonly StepSpec[],
  step: StepSpec | undefined,
  said: readonly FileSaid[],
  message: string | undefined,
) {
  const invalid = (reason: 'FieldValueNotSupported' | 'FieldValueInvalid', words: string) =>
    new Invalid({ message: words, details: { kind: 'Run', name: run.id, causes: [{ reason, field: 'payload.files' }] } });
  if (step?.gateFiles === undefined) {
    if (said.length === 0) return undefined;
    const at = step?.name ?? '<step>';
    return yield* Effect.fail(
      invalid('FieldValueNotSupported', `the gate of ${at} asks about no file. Approve it whole: nemia approve ${run.id} ${at}.`),
    );
  }
  const { owed, unasked = [] } = yield* listedNow(run, steps, step);
  const words = message?.trim() ? message : undefined;
  const refused = fileAnswersRefused(
    owed,
    unasked,
    said.map((a) => ({
      path: a.path,
      answer: a.answer,
      worded: Boolean(a.message?.trim()) || words !== undefined,
      ...(a.content === undefined ? {} : { content: a.content }),
    })),
  );
  if (refused !== null)
    return yield* Effect.fail(
      invalid(
        'FieldValueInvalid',
        `${REFUSED[refused.reason](refused.path)}. Answer the files nemia decide ${run.id} lists: nemia approve ${run.id} ${step.name} --accept-file <path> --decline-file <path>="<what is wrong>", or approve them all with no file named.`,
      ),
    );
  const { accepted, declined } = filesAnswered(
    owed,
    unasked,
    said.map((a) => ({ path: a.path, answer: a.answer, worded: true })),
  );
  return {
    accepted,
    declined: declined.map((f) => {
      const own = said.find((a) => a.path === f.path)?.message;
      return { ...f, ...(own?.trim() ? { message: own } : {}) } satisfies FileDeclined;
    }),
  };
});

/**
 * Send a gate's work back: the ask of the loop before it, on the round it is on, with the files accepted beside it and the answer whole,
 * each file with what was said of it before the gate, kept once a pass files it; or, with no loop before it, a try of the gated step
 * itself. Written only while the run is at the stamp the gate was judged at, and refused as raced otherwise (`unlessRaced`): what follows
 * the gate may have been filed, and finished, since.
 * @param run The run's record.
 * @param steps The run's steps.
 * @param gate The gated step.
 * @param said The words for the whole, the files declined and those accepted.
 * @param caller Who answers, absent where the call came by no door that knows.
 * @param stamp The run's stamp, read before `run` was.
 * @param decided Whose decision it was, as who answers says; undefined where they do not.
 */
export const sentBackWith = Effect.fnUntraced(function* (
  run: Run,
  steps: readonly StepSpec[],
  gate: string,
  said: { readonly message: string | undefined; readonly declined: readonly FileDeclined[]; readonly accepted: readonly FileAt[] },
  caller: ProposalCaller | undefined,
  stamp: string | undefined,
  decided: Decided | undefined,
) {
  const message = declinedWords(gate, said.message, said.declined);
  const by = caller === undefined ? {} : { actor: actorOf(caller) };
  const whose = decided === undefined ? {} : { decided };
  const { views } = yield* taskPhasesRead(run);
  const says = fileSaysOf(steps, gate, closeoutReader(views, run, steps));
  const given = {
    says,
    try: tryOf(run, gate),
    at: new Date().toISOString(),
    ...by,
    ...whose,
    ...(said.message?.trim() ? { message: said.message } : {}),
  };
  const answer = said.declined.length ? filesAnswerOf(filesReadOf(run.steps[gate]), { ...given, declined: said.declined }) : undefined;
  const files = { gate, accepted: said.accepted, ...(answer === undefined ? {} : { answer }) };
  const looping = loopBefore(steps, gate);
  if (looping !== undefined) {
    const { ask, file } = yield* mergeRun(run.id, looping.name, { message, files, ...by, ...whose }, stamp);
    return { run, to: { step: ask.merge.target, try: ask.merge.try }, at: ask.at, message, ...by, ...whose, file } satisfies SentBack;
  }
  const { ask, file } = yield* retryRun(run.id, gate, { mode: 'continue', message, files, ...whose }, { caller, stamp });
  return { run, to: { step: ask.step, try: ask.try }, at: ask.at, message, ...by, ...whose, file } satisfies SentBack;
});

/**
 * Whether the files of a gate are on the run's base already, asked of its place now: a merge comes before the step that lands it is done.
 * Only a branch that holds the gate's files counts (`landingBranches`), never another result of the run. False for a folder run, and where
 * the place does not say.
 * @param run The run's record.
 * @param steps The run's steps.
 */
export const workMerged = Effect.fn('workMerged')(function* (run: Run, steps: readonly StepSpec[]) {
  const git = isRepositoryRun(run) ? yield* standingLive([run]) : undefined;
  return (step: StepSpec) => isRepositoryRun(run) && landingBranches(steps, run, step).some((branch) => git?.merged(run, branch) === true);
});

/** Whether a step's gate takes a no now, or why not (`gateNo`), off the run's tasks as they stand. */
const gateNow = Effect.fnUntraced(function* (run: Run, steps: readonly StepSpec[], step: StepSpec) {
  const { views, phaseOf } = yield* taskPhasesRead(run);
  const ownOf = (one: StepSpec) =>
    ownStatus(one, run, phaseOf, closeoutReader(views, run, steps), closeoutAsked(views), steps, spendReader(views));
  const merged = (yield* workMerged(run, steps))(step);
  return { no: gateNo(gateStands(run, steps, step, ownOf, merged)), merged };
});

/**
 * The steps whose gate held nothing and still takes a no to a file it shows, among those that show some.
 * @param run The run's record.
 * @param steps The run's steps.
 */
export const showingSteps = Effect.fn('showing-steps')(function* (run: Run, steps: readonly StepSpec[]) {
  const showing = steps.filter((step) => step.gateFiles !== undefined && filesReadOf(run.steps[step.name])?.unasked?.length);
  return yield* Effect.filter(showing, (step) => Effect.map(gateNow(run, steps, step), ({ no }) => no === 'takes'));
});

/** The refusal of a no the gate of `step` does not take, by what `gateNo` said; an approval that stands is the first thing said of it. */
const noRefused = (run: Run, step: StepSpec, why: Exclude<GateNo, 'takes'>, merged: boolean) => {
  const { id, factory } = run;
  const { name } = step;
  const approved = approvalOf(run, name) !== undefined;
  const late = why === 'gone-on' && !approved;
  const said = late ? `${lateWords(step, merged)}: none can be declined now` : `${name} does not wait at its gate, so nothing is sent back`;
  return new Conflict({
    message: why === 'approved' ? `${name} is approved, which accepts the files it lists: take that back, then decline` : said,
    details: {
      kind: 'Run',
      name: id,
      causes: [{ reason: late ? 'HandedOn' : 'NotWaiting', field: `steps[${name}]` }],
      remedies:
        why === 'approved' ? approvedFixes(id, name, factory) : late && merged ? lateNoFixes(factory) : notWaitingFixes(id, factory),
    },
  });
};

/**
 * Files declined at a gate, and those accepted beside them: no approval is written, and the work goes back to the step that made it
 * (`sentBackWith`). Refused where `gateNo` takes none (a step not done, one approved until that is taken back, a run that went on past
 * the gate), for what `filesAnsweredAt` refuses, and as raced where the run moves before the ask is written.
 * @param id The run's id.
 * @param name The gated step.
 * @param said The answers, one a no at least.
 * @param message The words given for the whole, undefined where none were.
 * @param caller Who answers, absent where the call came by no door that knows.
 * @param decided Whose decision it was, as who answers says; undefined where they do not.
 */
export const declineAtGate = Effect.fn('decline-files')(function* (
  id: string,
  name: string,
  said: readonly FileSaid[],
  message: string | undefined,
  caller: ProposalCaller | undefined,
  decided?: Decided,
) {
  const { runs } = yield* RunDoor;
  const stamp = yield* runs.stamp(RunId.read(id));
  const run = yield* runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const step = steps.find((s) => s.name === name);
  yield* answerJudged(run, step, caller);
  if (step === undefined || run.cancelledAt)
    return yield* Effect.fail(
      notNow(run, name, `${name} does not wait at its gate, so nothing is sent back. See where the run stands: nemia get runs ${id}.`),
    );
  const now = yield* gateNow(run, steps, step);
  if (now.no !== 'takes') return yield* Effect.fail(noRefused(run, step, now.no, now.merged));
  const answered = yield* filesAnsweredAt(run, steps, step, said, message);
  const answers = { message, declined: answered?.declined ?? [], accepted: answered?.accepted ?? [] };
  return yield* sentBackWith(run, steps, name, answers, caller, stamp, decided);
});

/**
 * `nemia retry` of a step at a gate that lists files, read as what it says there: a no, whole, to each file not accepted, with the words
 * given. Undefined where the step is at no such gate, and the retry is an ordinary one. Refused without words, and with a model, a budget
 * or a check to run again, which the work sent back takes none of, and as raced where the run moves before the ask is written.
 * @param id The run's id.
 * @param name The step retried.
 * @param how How it is retried.
 * @param caller Who asks, absent where the call came by no door that knows.
 */
export const retryAtGate = Effect.fnUntraced(function* (id: string, name: string, how: RetryHow, caller: ProposalCaller | undefined) {
  const { runs } = yield* RunDoor;
  if (!(yield* runs.exists(RunId.read(id)))) return undefined;
  const stamp = yield* runs.stamp(RunId.read(id));
  const run = yield* runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const step = steps.find((s) => s.name === name);
  if (step?.gateFiles === undefined || run.cancelledAt || !filesReadOf(run.steps[name])?.owed.length) return undefined;
  const { no: now } = yield* gateNow(run, steps, step);
  if (now !== 'takes' && now !== 'approved') return undefined;
  yield* answerJudged(run, step, caller);
  const other = how.mode === 'recheck' ? 'check' : how.model !== undefined ? 'model' : how.budget !== undefined ? 'budget' : undefined;
  if (other !== undefined || !how.message?.trim())
    return yield* Effect.fail(
      new Invalid({
        message: `${name} waits at a gate that lists files, so trying it again sends the work back to the step that made it, and takes your words alone: nemia approve ${id} ${name} --decline-file <path>="<what is wrong>", or, to decline every file not accepted, nemia retry ${id} ${name} --message "<what is wrong>".`,
        details: {
          kind: 'Run',
          name: id,
          causes: [
            other === undefined
              ? { reason: 'FieldValueRequired', field: 'payload.message' }
              : { reason: 'FieldValueNotSupported', field: `payload.${other}` },
          ],
        },
      }),
    );
  const accepted = approvalOf(run, name)?.files ?? [];
  const declined = (yield* listedNow(run, steps, step)).owed.filter(
    (f) => !accepted.some((a) => a.path === f.path && a.content === f.content),
  );
  return yield* sentBackWith(run, steps, name, { message: how.message, declined, accepted }, caller, stamp, how.decided);
});

/**
 * The ask a gate's no wrote for `step`, not filed yet: the merge of its loop, or the try of the gated step. Undefined where none waits.
 * @param run The run's record.
 * @param step The gated step, or the step the work went back to.
 */
export const sentBackAsk = Effect.fnUntraced(function* (run: Run, step: string) {
  const { asks, rounds } = yield* (yield* RunDoor).asks.read(RunId.read(run.id));
  const merge = rounds.find((a) => a.merge?.files !== undefined && (a.merge.files.gate === step || a.merge.target === step));
  if (merge?.merge !== undefined) return { of: 'base' as const, step: merge.step, to: { step: merge.merge.target, try: merge.merge.try } };
  const own = asks.find((a) => a.step === step && a.files !== undefined);
  return own === undefined ? undefined : { of: 'try' as const, step, to: { step, try: own.try } };
});
