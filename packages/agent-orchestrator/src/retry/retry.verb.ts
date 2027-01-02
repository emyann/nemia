/**
 * `nemia retry`: ask for another try of a step, by writing the person's ask and nothing else, refused before anything is written. A
 * verb, reaching the runtime through the client (`runtime-client.ts`): an Effect program that requires the engine as a service
 * (`retryRun`, over `EngineService`), run by a caller with `runWith`.
 */
import { Effect } from 'effect';
import type { Actor } from 'objects';
import { actorOf, type ProposalCaller } from '../caller/index.ts';
import { answerJudged, gateRoleNamed } from '../gate/answer.verb.ts';
import { takeBackAsk } from '../take-back/take-back.verb.ts';
import { configRefusal, tried } from '../runtime-client.ts';
import { StoreRoot } from '../config/root.store.ts';
import { listedModels } from '../harness/models.store.ts';
import { tryOf, type Run } from '../record/record.ts';
import { DEFAULT_HARNESS, isRemoteHarness } from '../harness/harness.ts';
import { filedRefusal, lineOf } from '../keys/index.ts';
import { filedConfig, tryModel } from '../filed/filed.ts';
import { budgetOf, budgetUsdFor, stepSpend, type SpendOf } from '../status/status.ts';
import { filedAt, toldOf, type StepTold } from '../tick/told.verb.ts';
import type { StepSpec } from '../workflow.ts';
import { retryable, retryRefusal, type RetryAsk, type RetryHow, type RetryRefused } from './index.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { strayAsk } from '../say/say.verb.ts';
import {
  checkKills,
  closeoutAsked,
  closeoutReader,
  exitVerdicts,
  harnessBlocked,
  spendReader,
  taskPhasesRead,
} from '../views/views.verb.ts';
import { joinFixes } from '../fixes/index.ts';
import { Conflict, Invalid } from '../refusal/refusal.ts';
import { PlaceService } from '../place/place.store.ts';
import { broughtBack, unlessRaced } from '../setup/brought-back.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { headsNow } from '../standing/standing.verb.ts';

/**
 * The refusal of a retry, as a `Conflict` on the run: the decider's cause and field, and the retries that work in its place.
 * @param id The run.
 * @param refused What `retryRefusal` said.
 */
const retryRefused = (id: string, refused: RetryRefused) =>
  new Conflict({
    message: refused.message,
    details: {
      kind: 'Run',
      name: id,
      causes: [{ reason: refused.cause, ...(refused.field === undefined ? {} : { field: refused.field }) }],
      ...(refused.parts === undefined ? {} : { remedies: joinFixes(refused.parts) }),
    },
  });

/**
 * A person's ask, written: the run, the ask and its file — and `stopFirst`, when the tick stops the step's blocked session before it files
 * the try.
 */
export type Asked = { run: Run; ask: RetryAsk; file: string; stopFirst: boolean };

/**
 * The ask `nemia retry` writes for the next try of `stepName`: its way, model, words, cap and the one check a recheck runs again as asked,
 * now, who asked (`actor`), and whose decision it was where they say.
 */
const askOf = (run: Run, stepName: string, how: RetryHow, actor: Actor | undefined) => ({
  step: stepName,
  try: tryOf(run, stepName) + 1,
  mode: how.mode,
  ...(how.model ? { model: how.model } : {}),
  ...(how.message !== undefined ? { message: how.message } : {}),
  ...(how.budget !== undefined ? { budget: how.budget } : {}),
  ...(how.check !== undefined ? { check: how.check } : {}),
  ...(how.files !== undefined ? { files: how.files } : {}),
  at: new Date().toISOString(),
  ...(actor ? { actor } : {}),
  ...(how.decided === undefined ? {} : { decided: how.decided }),
});

/**
 * The refusal of a retry whose ask could not be written at `file`, read again once the look finds nothing to refuse: the file there that is
 * not an ask, named with why and how to clear it, else the ask someone else wrote first.
 * @param id The run.
 * @param stepName The step retried.
 * @param tryNo The try asked for.
 * @param file Where the ask was to go.
 * @param stray Why the file there is not an ask, or null where it is one.
 */
function askedAlready(id: string, stepName: string, tryNo: number, file: string, stray: string | null) {
  const strayWords = strayAsk(
    file,
    stray,
    `try ${tryNo} of ${stepName}`,
    `nemia retry ${id} ${stepName}`,
    `nemia retry ${id} ${stepName} --off`,
  );
  return new Conflict({
    message: strayWords ?? `try ${tryNo} of ${stepName} is already asked for. Wait for it: nemia get runs ${id}.`,
    details: {
      kind: 'Run',
      name: id,
      causes: [{ reason: strayWords === undefined ? 'Raced' : 'NotWaiting', field: `steps[${stepName}]` }],
    },
  });
}

/**
 * The refusal of a retry whose ask was not written: what the look refuses now, read again, else why the ask's name is taken
 * (`askedAlready`).
 * @param id The run.
 * @param ask The ask that was not written.
 * @param written What its write answered.
 * @param refusal The look, given the asks of the run.
 */
const notAsked = Effect.fnUntraced(function* (
  id: string,
  ask: RetryAsk,
  written: { readonly where: string; readonly stray: string | null },
  refusal: (asks: readonly RetryAsk[]) => RetryRefused | null | undefined,
) {
  const asksNow = (yield* (yield* RunDoor).asks.read(RunId.read(id))).asks;
  const again = yield* tried(() => refusal(asksNow));
  return yield* Effect.fail(again ? retryRefused(id, again) : askedAlready(id, ask.step, ask.try, written.where, written.stray));
});

/**
 * The task whose session a retry goes on in, told to the write of its ask, which refuses one whose transcript was let go; none for a
 * fresh try.
 */
const continuedBy = (run: Run, step: string, how: RetryHow) => {
  const task = run.steps[step]?.taskId;
  return how.mode === 'continue' && task ? { continues: task } : {};
};

/**
 * Ask for another try of a step — `nemia retry` — by writing the ask, and nothing else. The next tick honours it once.
 *
 * Refused before anything is written, with what to do instead (`retryRefusal`): a message that is empty or rides on `--recheck`, a step
 * that is not waiting on a person, a cancelled run, an ask for that try already there; then a try whose config its harness refuses
 * (`tryRefused`). An ask `nemia pause --now` wrote for that try refuses it even once void (`pauseAskVoid`): the tick alone sets it aside,
 * by its name, which a person's ask written there first would lose. Where a blocked step's branch stands is asked of its place now
 * (`headsNow`), once and only where a refusal reads it: a `--recheck` of it is taken only on the commit its failed check judged. Like a
 * cancellation, the ask is the person's own file, and
 * the verb never writes the run's json, which the tick owns. What the person said goes in the ask, `message`, and nowhere else: the tick
 * carries it into the try's brief. An ask written by someone else between the look and the write is refused as the look would have
 * refused it, a run pruned in that time is refused as raced (`unlessRaced`), and a file at the ask's name that no pass reads as one is
 * named (`strayAsk`).
 *
 * A try that sends the work back from a gate (`sendsBack`) is written only while the run stands as it was read, by its stamp: what follows
 * the gate, filed in that time, leaves nothing to send back, and the retry is refused as raced. `stamp` is the one a caller that judged the
 * gate itself read before the run (`sentBackWith`); left out, the verb's own.
 *
 * `stopBlocked` takes a step whose session its harness blocked, with nothing signed (`retryable`): the ask is written as any other, and
 * the tick stops that session before it files the try. `nemia retry` passes it, and so does the board's `POST …/retry`. Left out, such a
 * step is running and refused as one: a caller takes the harness's word on purpose, never by default. Who asks (`caller`, the caller
 * where it is known) is kept on the ask. Fails with a refusal, the verb's or one a read threw; dies of anything else (`tried`).
 */
export const retryRun = Effect.fn('retry')(function* (
  id: string,
  stepName: string,
  how: RetryHow,
  {
    stopBlocked = false,
    caller,
    stamp: judgedAt,
  }: { stopBlocked?: boolean; caller?: ProposalCaller | undefined; stamp?: string | undefined } = {},
) {
  const stamp = judgedAt ?? (yield* (yield* RunDoor).runs.stamp(RunId.read(id)));
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const { views, phaseOf } = yield* taskPhasesRead(run);
  const blocked = stopBlocked ? harnessBlocked(views) : () => false;
  const spendOf = spendReader(views);
  const place = yield* PlaceService;
  const lists = listedModels(yield* StoreRoot);
  let heads: { read: Readonly<Record<string, string>> | undefined } | undefined;
  const tipOf = (branch: string) => (heads ??= { read: headsNow(run, place) }).read?.[branch];
  const refusal = (asks: readonly RetryAsk[]) =>
    retryRefusal(
      steps,
      run,
      stepName,
      how,
      phaseOf,
      closeoutReader(views, run, steps),
      closeoutAsked(views),
      exitVerdicts(views, run, steps),
      asks,
      blocked,
      spendOf,
      checkKills(views, run, steps),
      tipOf,
      lists,
    );

  const refused = refusal((yield* (yield* RunDoor).asks.read(RunId.read(id))).asks);
  if (refused) return yield* Effect.fail(retryRefused(id, refused));
  const step = steps.find((s) => s.name === stepName);
  if (step === undefined) {
    const names = steps.map((s) => s.name).join(', ');
    return yield* Effect.fail(
      new Invalid({
        message: `run ${id} has no step ${stepName}: retry one of its steps (${names})`,
        details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueNotFound', field: `steps[${stepName}]` }] },
      }),
    );
  }
  const standing = retryable(step, run, phaseOf, closeoutReader(views, run, steps), closeoutAsked(views), steps, blocked, spendOf);
  if (standing.sendsBack) yield* answerJudged(run, step, caller);
  const home = yield* StoreRoot;
  const { own, servers } = yield* toldOf(run, step);
  const refusedConfig = yield* tried(() => tryRefused(run, steps, step, how, spendOf, home, own, servers));
  if (refusedConfig)
    return yield* Effect.fail(
      new Invalid({
        message: refusedConfig,
        details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: `steps[${stepName}]` }] },
      }),
    );
  const ask = askOf(run, stepName, how, caller && actorOf(caller));
  const mark = yield* broughtBack(run);
  const judged = standing.sendsBack ? { stamp } : {};
  const written = yield* unlessRaced(
    id,
    (yield* RunDoor).asks.write(RunId.read(id), { kind: 'retry', of: 'try', ask, ...judged, ...continuedBy(run, stepName, how), ...mark }),
  );
  const file = written.where;
  if (!written.written) {
    return yield* notAsked(id, ask, written, refusal);
  }
  return {
    run,
    ask,
    file,
    stopFirst: standing.via === 'session',
  } satisfies Asked;
});

/**
 * Take back the ask of another try — `nemia retry <run> <step> --off` — before a pass files it (`takeBackAsk`). Where the ask sends the
 * work back from a gate that names a role, taking it back is an answer of that gate too, and the caller must hold the role
 * (`answerJudged`). A step whose gate of files, or whose loop, the work was sent back from by `nemia retry` has a merge of its loop asked
 * instead of a try, and that is what is taken back.
 * @param id The run.
 * @param stepName The step whose ask is taken back, undefined where none was named.
 * @param caller Who takes it back, absent where the call came by no door that knows.
 */
export const takeBackTry = Effect.fnUntraced(function* (id: string, stepName: string | undefined, caller?: ProposalCaller) {
  const { runs } = yield* RunDoor;
  if (yield* runs.exists(RunId.read(id))) {
    const run = yield* runs.read(RunId.read(id));
    const { rounds } = yield* (yield* RunDoor).asks.read(RunId.read(id));
    const back = rounds.find((a) => a.merge?.files !== undefined && (a.merge.files.gate === stepName || a.merge.target === stepName));
    if (back !== undefined) return yield* takeBackAsk(id, 'base', back.step, caller);
    const steps = yield* stepsOf(run);
    const step = steps.find((s) => s.name === stepName);
    if (step !== undefined && gateRoleNamed(step) !== null) {
      const { views, phaseOf } = yield* taskPhasesRead(run);
      const { sendsBack } = retryable(
        step,
        run,
        phaseOf,
        closeoutReader(views, run, steps),
        closeoutAsked(views),
        steps,
        () => false,
        spendReader(views),
      );
      if (sendsBack) yield* answerJudged(run, step, caller);
    }
  }
  return yield* takeBackAsk(id, 'try', stepName, caller);
});

/**
 * The runtime's refusal of the config the try asked for would be filed with (`filedConfig`, as the tick files a try: on the model the
 * try runs on and with its cap), said as the step's after the line it comes from: the flag the retry typed where it chose the field
 * (`--model`, on a fresh try, and `--budget`), else the step's own (`filedRefusal`); `own` is the harness's own arguments the
 * tick tells the step with (`toldOf`), which the caller yields, and `servers` the MCP servers it is told with. What its workspace needs
 * besides itself is not asked: those mounts are the backend's alone, so no harness refuses one. A recheck files no session,
 * and a step on a remote
 * agent is configured by its operator: neither is asked.
 */
function tryRefused(
  run: Run,
  steps: readonly StepSpec[],
  step: StepSpec,
  how: RetryHow,
  spendOf: SpendOf,
  home: string,
  own: StepTold['own'],
  servers: StepTold['servers'],
) {
  if (how.mode === 'recheck' || isRemoteHarness(step.harness)) return undefined;
  const record = run.steps[step.name];
  const budgetUsd = budgetUsdFor(how.budget ?? budgetOf(step, run), stepSpend(run, step.name, spendOf));
  const config = filedConfig(step, steps, run, {
    model: tryModel(step, record, how),
    budgetUsd,
    ...filedAt(run, step.name, home, run.steps[step.name]?.workspace ?? run.workspace, servers, []),
    own,
  });
  const flags = { ...(how.mode === 'fresh' && how.model !== undefined && { model: how.model }), budget: how.budget };
  return filedRefusal((c) => configRefusal(step.harness ?? DEFAULT_HARNESS, c), step.name, config, lineOf(step, flags));
}
