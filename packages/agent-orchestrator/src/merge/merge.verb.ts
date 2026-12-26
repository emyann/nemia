/**
 * `nemia refresh --base`: send a loop's work back to merge its base branch, on the round it is on, as any caller its role allows may, a
 * person or a program, and after the steps past the loop were filed: they run again after the merge. It refuses before anything is written,
 * and writes the asker's own file — never the run's record, which the tick owns. A verb, reaching the runtime through the client
 * (`runtime-client.ts`): an Effect program that requires the engine as a service (`mergeRun`, over `EngineService`), run by a caller with
 * `runWith`, which the command table's `nemia refresh` calls given `--base`; what `nemia decide` offers (`mergeOffers`); and how the review
 * after a merge reads its own closeout (`closeoutsAfterMerge`).
 */
import { Effect } from 'effect';
import type { CauseCode } from 'objects';
import { asked, type Engine } from '../runtime-client.ts';
import { isRepositoryRun, type CloseoutAsked, type Run, type TaskPhase } from '../record/record.ts';
import { merged, standing, type RoundAsk, type SpendOf } from '../status/status.ts';
import { parseCloseout, type Closeout } from '../closeout/index.ts';
import { roundsDue } from '../round/round.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { PlaceService, trialMerges, type Place } from '../place/place.store.ts';
import { mergeWordOf } from '../branches/index.ts';
import { strayAsk } from '../say/say.verb.ts';
import { closeoutAsked, closeoutReader, exitVerdicts, spendReader, taskPhasesRead } from '../views/views.verb.ts';
import type { Verdict } from '../check/index.ts';
import { Conflict, NotFound } from '../refusal/refusal.ts';
import type { StepSpec } from '../step/step.ts';
import { mergeAsk, mergeOffer, stepWorking, type MergeAsk, type MergeSaid } from './merge.ts';
import type { Decision } from '../decide/decide.ts';
import { broughtBack, unlessRaced } from '../setup/brought-back.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';

/**
 * A merge refused, as a `Conflict` on the run: the decider's cause and the step it is about.
 * @param id The run.
 * @param said What `mergeAsk` refused with: its words, cause and field.
 */
const mergeRefused = (id: string, said: { refusal: string; cause: CauseCode; field?: string }) =>
  new Conflict({
    message: said.refusal,
    details: { kind: 'Run', name: id, causes: [{ reason: said.cause, ...(said.field === undefined ? {} : { field: said.field }) }] },
  });

type MergeAsked = { run: Run; ask: MergeAsk; file: string };

/**
 * What a merge decides on of a run's steps (`MergeReads`), off their tasks as `nemia get runs` reads them: the closeouts read with the
 * run's steps, and each check's verdict.
 * @param steps The workflow's steps.
 * @param run The run's record.
 * @param phaseOf The phase of a task, by its id.
 * @param closeoutOf How each step signed off.
 * @param asked What the engine asked each task to sign off with.
 * @param spendOf What each task's sessions cost.
 * @param verdictOf What each step's current check exited with.
 */
export function mergeReads(
  steps: readonly StepSpec[],
  run: Run,
  phaseOf: (taskId: string) => TaskPhase,
  closeoutOf: (step: string) => Closeout | undefined,
  asked: (taskId: string) => CloseoutAsked,
  spendOf: SpendOf,
  verdictOf: (step: string) => Verdict | undefined,
) {
  return {
    standingOf: (step: StepSpec) => standing(step, run, phaseOf, closeoutOf, asked, steps, spendOf, verdictOf),
    workingOf: (step: StepSpec) => stepWorking(run, step, phaseOf),
    goesRound: (looping: StepSpec) =>
      roundsDue(steps, run, phaseOf, closeoutOf, asked, [], spendOf, verdictOf).some((r) => r.step === looping.name),
  };
}

/**
 * A trial merge of a branch onto the run's base branch, by the place's trial merge (`trialMerges`), which touches no checkout, and the
 * commits the base branch and the branch itself were at as the place tried it: the branch's own read by a trial of it onto itself, in the
 * same ask.
 */
const trialOf = (run: Run, place: Place) => (branch: string) => {
  if (!isRepositoryRun(run)) return { trial: { error: 'no repository' }, base: null, head: null };
  const { at, trials } = trialMerges(
    run.repo,
    [
      { onto: run.branch, branch },
      { onto: branch, branch },
    ],
    place,
  );
  const [trial = { unknown: `the place answered no trial of ${branch}` }] = trials;
  return { trial: mergeWordOf(trial), base: at[run.branch] ?? null, head: at[branch] ?? null };
};

/**
 * The merges `nemia decide` offers on a run awaiting a person (`Decision`): one for each loop whose merge the verb would take now
 * (`mergeAsk`, which asks the place last, once nothing else refuses it), on the commit its trial read the base at, in the words of
 * `mergeOffer`. Work sent back from a step past the loop is that step's own remedy (`stepBlocker`, `checkBlocker`).
 * None on any other run.
 * @param place The run's place, which makes the trial merge.
 * @param steps The workflow's steps.
 * @param run The run's record.
 * @param d What the run waits on; only a run awaiting a person is offered a merge.
 * @param rounds The asks written on the run.
 * @param read How the run's tasks and steps are read: each task's phase, each step's closeout, what a closeout asks, the spend and each
 * step's verdict.
 */
export function mergeOffers(
  place: Place,
  steps: readonly StepSpec[],
  run: Run,
  d: Decision,
  rounds: readonly RoundAsk[],
  ...read: [
    phaseOf: (taskId: string) => TaskPhase,
    closeoutOf: (step: string) => Closeout | undefined,
    asked: (taskId: string) => CloseoutAsked,
    spendOf: SpendOf,
    verdictOf: (step: string) => Verdict | undefined,
  ]
) {
  if (d.kind !== 'awaiting' || !isRepositoryRun(run)) return [];
  const reads = mergeReads(steps, run, ...read);
  const at = new Date().toISOString();
  return steps
    .filter((s) => s.loop)
    .flatMap((looping) => {
      const answer = mergeAsk(steps, run, looping.name, reads, rounds, trialOf(run, place), at);
      return 'ask' in answer ? [mergeOffer(run, answer.ask)] : [];
    });
}

/**
 * Ask that a loop's target merge the run's base branch, on the round the loop is on — `nemia refresh --base` — by writing the ask, and
 * nothing else. The next tick honours it once, and moves the run's base to the commit merged.
 *
 * Refused before anything is written, with what to do instead (`mergeAsk`): among them a run whose result step closes no loop, pointed to
 * `nemia retry`, work whose trial merge onto the base is clean where the asker said nothing, and a base whose commit the trial
 * did not read. The trial is the place's (`trialMerges`), which touches no checkout. An ask written by someone else between the look and
 * the write is refused as the look would have refused it, and a file at the ask's name that does not read as one is named (`strayAsk`).
 * Fails with a refusal, the verb's or one a read threw (`NotFound` for no such run); dies of anything else (`tried`).
 * @param id The run.
 * @param stepName The looping step or its target; left out where the run has one loop.
 * @param said What the asker said the work is sent back for, and who asks; nothing where absent.
 * @param stamp The run's stamp a gate's no was judged at: the merge is refused as raced once the run has moved from it (`unlessRaced`).
 *   Left out, the merge is asked whatever the run filed since, as the steps past the loop run again after it.
 */
export const mergeRun = Effect.fn('merge')(function* (id: string, stepName?: string, said: MergeSaid = {}, stamp?: string) {
  if (!(yield* (yield* RunDoor).runs.exists(RunId.read(id))))
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: id },
        message: `no such run: ${id}. nemia refresh --base takes a run by its id, as nemia get runs lists it: nemia refresh <runId> [<step>] --base.`,
      }),
    );
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const { views, phaseOf } = yield* taskPhasesRead(run);
  const reads = mergeReads(
    steps,
    run,
    phaseOf,
    closeoutReader(views, run, steps),
    closeoutAsked(views),
    spendReader(views),
    exitVerdicts(views, run, steps),
  );
  const at = new Date().toISOString();
  const place = yield* PlaceService;
  const answer = (asks: readonly RoundAsk[]) => mergeAsk(steps, run, stepName, reads, asks, trialOf(run, place), at, said);

  const first = answer((yield* (yield* RunDoor).asks.read(RunId.read(id))).rounds);
  if ('refusal' in first) return yield* Effect.fail(mergeRefused(id, first));
  const { ask } = first;
  const mark = yield* broughtBack(run);
  const written = yield* unlessRaced(id, (yield* RunDoor).asks.write(RunId.read(id), { kind: 'refresh', of: 'base', ask, stamp, ...mark }));
  if (!written.written) {
    const now = answer((yield* (yield* RunDoor).asks.read(RunId.read(id))).rounds);
    if ('refusal' in now) return yield* Effect.fail(mergeRefused(id, now));
    const stray = strayAsk(
      written.where,
      written.stray,
      `a merge into ${ask.merge.target}'s work`,
      `nemia refresh ${id} ${ask.step} --base`,
      `nemia refresh ${id} ${ask.step} --base --off`,
    );
    return yield* Effect.fail(
      new Conflict({
        message: stray ?? `a merge into ${ask.merge.target}'s work is already asked. Wait for it: nemia get runs ${id}.`,
        details: {
          kind: 'Run',
          name: id,
          causes: [{ reason: stray === undefined ? 'Raced' : 'NotWaiting', field: `steps[${ask.step}]` }],
        },
      }),
    );
  }
  return { run, ask, file: written.where } satisfies MergeAsked;
});

/**
 * How a ready step's brief reads the closeouts: a looping step filed after its target merged the base (`merged`) reads its own off the try
 * the merge moved behind, as the engine kept it, and every other as it signed (`signedOff`).
 */
export const closeoutsAfterMerge = Effect.fnUntraced(function* (
  e: Engine,
  run: Run,
  step: StepSpec,
  signedOff: (step: string) => Closeout | undefined,
) {
  const before = step.loop && merged(run.steps[step.name]) ? run.steps[step.name]?.tries?.at(-1) : undefined;
  const said = before?.taskId ? (yield* asked('view', e.view(before.taskId))).state.attempts.at(-1)?.closeout : undefined;
  const own = said === undefined ? undefined : parseCloseout(said);
  return (name: string) => (own && name === step.name && !('error' in own) ? own : signedOff(name)) satisfies Closeout | undefined;
});
