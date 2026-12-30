/**
 * The commands `nemia decide` offers for what is left to decide of a run (`choicesOf`), an answer to each step that asks among them
 * (`answerChoices`). Pure.
 */
import type { StepSpec } from '../step/step.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { sendBackTo } from '../status/status.ts';
import type { Assessment, AssessRead } from '../tick/assess.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';
import { isOmitted } from '../omitted/omitted.ts';
import { ACT_WORDS, type Act, actServed, type DecideLabel, type ServedAct } from 'objects';
import type { Closeout } from '../closeout/index.ts';
import { answersOr, askedQuestions } from '../question/index.ts';
import { retryRefusal, stepRaise } from '../retry/index.ts';
import { runNamespace } from '../run-list/index.ts';
import type { Decision } from '../decide/decide.ts';

/**
 * A command `nemia decide` offers, and runs none of: answer a blocked step (`nemia retry --message`), refresh (`nemia refresh --base`) a
 * loop's work that conflicts with the base, the approval and a send-back for each step it names of a step waiting at its gate on you, and,
 * of a finished run, merge it, drop it, read it for one worked on its base branch, forget it for a folder run. What stops a step is no
 * command of these: its blocker says it with its remedies. `act` is the command as Nemia takes it, null for a `git` line, which is a
 * person's to type. `said` is null where the label is all it says; `step`, the step it acts on, null for a command on the whole run.
 */
export type DecideCommand = {
  label: DecideLabel;
  command: string;
  act: ServedAct | null;
  said: string | null;
  step: string | null;
};

/** What a command is said with beside its act: its label, the step it acts on, and its sentence. */
type Said = Pick<DecideCommand, 'label' | 'step' | 'said'>;

/** An act of `run` as a command, its line the act's own: none where the act may not be kept. */
const commandsOf = (run: Run, act: Act, said: Said) => {
  const served = actServed(ACT_WORDS, act, runNamespace(run.factory));
  return served === null ? [] : [{ ...said, command: served.line, act: served } satisfies DecideCommand];
};

/** The step an act of `run` is on, as its arguments. */
const on = (run: Run, step: string) => ({ runId: { value: run.id }, step: { value: step } }) satisfies Act['args'];

/** What an answer to a closeout gives: the answer of its one question, or its words where it asks none; null where it asks several. */
const answerArgs = (step: StepSpec, closeout: Closeout | undefined) => {
  const count = askedQuestions(step, closeout).flatMap((a) => a.questions).length;
  if (count > 1) return null;
  return (count === 1 ? { answer: { open: '1=letter' } } : { message: { open: 'answer' } }) satisfies Act['args'] as Act['args'];
};

/**
 * The answer to each step that signed off blocked and that the run does not go on without, where `nemia retry` takes one now
 * (`retryRefusal`): with `--budget` where the step's
 * tries cost its cap, and an `--answer` for each question its closeout asks. Pure.
 * @param read The one read of the run.
 * @param stepWords Each step's word, and how it ended on its own work.
 * @param needsRefused The refusal of a `nemia retry` a blocked step's `needs` names, said beside its answer, so a command the store
 *   refuses is not left standing as the way on.
 */
export function answerChoices(
  read: AssessRead,
  stepWords: Assessment['stepWords'],
  needsRefused: (step: string) => string | undefined = () => undefined,
) {
  const { steps, run, phaseOf, signedOff, asked, verdictOf, asks, spendOf, checkKillOf, tipOf } = read;
  return steps.flatMap<DecideCommand>((step) => {
    const stood = stepWords.get(step.name);
    if (stood === undefined || isOmitted(stood.status) || !stepMeaningOf(stood.own).asks) return [];
    const raise = stepRaise(step, run, steps, { phaseOf, closeoutOf: signedOff, askedCloseout: asked, verdictOf }, spendOf);
    const how = { mode: 'continue', message: 'answer', ...(raise === null ? {} : { budget: raise.above + 1 }) } as const;
    if (
      retryRefusal(steps, run, step.name, how, phaseOf, signedOff, asked, verdictOf, asks, () => false, spendOf, checkKillOf, tipOf) !==
      null
    )
      return [];
    const refused = needsRefused(step.name);
    const words = [...(raise === null ? [] : [`its cap raised above ${raise.said}`]), ...(refused === undefined ? [] : [refused])];
    const said: Said = { label: 'answer', step: step.name, said: words.length ? words.join('; ') : null };
    const closeout = signedOff(step.name);
    const args = answerArgs(step, closeout);
    const cap: Act['args'] = raise === null ? {} : { budget: { open: 'amount' } };
    if (args !== null) return commandsOf(run, { command: 'retry', args: { ...on(run, step.name), ...cap, ...args } }, said);
    const budget = raise === null ? '' : ' --budget <amount>';
    const command = `nemia retry ${run.id} ${step.name}${budget} ${answersOr(step, closeout, '')}`;
    return [{ ...said, command, act: null } satisfies DecideCommand];
  });
}

/** For each step waiting at its gate on you (`awaitingApproval`), its approval and a send-back for each step it names (`sendBackTo`). */
function gateChoices(steps: readonly StepSpec[], run: Run, waiting: readonly string[]) {
  return steps
    .filter((s) => waiting.includes(s.name))
    .flatMap((step) => {
      const words = `nemia approve ${run.id} ${step.name} --message "<words>"`;
      return [
        ...commandsOf(
          run,
          { command: 'approve', args: on(run, step.name) },
          {
            label: 'approve',
            said: `${step.name} waits at its gate — with words: ${words}`,
            step: step.name,
          },
        ),
        ...sendBackTo(step, run).flatMap((name) =>
          commandsOf(
            run,
            { command: 'retry', args: { ...on(run, name), message: { open: 'objection' } } },
            {
              label: 'send back',
              said: null,
              step: name,
            },
          ),
        ),
      ];
    }) satisfies DecideCommand[];
}

/**
 * The commands `nemia decide` offers on a run awaiting a person (`Decision`), none on any other: the answer to each blocked step, a
 * refresh of each loop whose work conflicts with the base, the approval and its send-backs for each step waiting at its gate on you, then
 * merge it and drop it for the branches, or read it for a run worked on its base branch, which has nothing to merge nor a branch to delete.
 * A folder run has none of those: forgetting it (`nemia delete runs`) is its one command, and nothing about git. A run worked on its base
 * branch itself (`merges`) is offered no merge it nor drop it: it has no branch of its own.
 * @param steps The workflow's steps.
 * @param run The run's record.
 * @param d The run's decision.
 * @param answers The answer to each step that signed off blocked (`answerChoices`).
 * @param merges The merge of the base each loop would take now (`mergeOffers`).
 */
export function choicesOf(
  steps: readonly StepSpec[],
  run: Run,
  d: Decision,
  answers: readonly DecideCommand[],
  merges: ReadonlyArray<{ readonly step: string; readonly act: Act; readonly said: string }>,
) {
  if (d.kind !== 'awaiting') return [] satisfies DecideCommand[];
  const once = [
    ...answers,
    ...merges.flatMap(({ step, act, said }) => commandsOf(run, act, { label: 'refresh', step, said })),
    ...gateChoices(steps, run, d.awaitingApproval),
  ];
  if (!isRepositoryRun(run))
    return [
      ...once,
      ...commandsOf(
        run,
        { command: 'delete', args: { resource: { value: `runs/${run.id}` } } },
        {
          label: 'forget it',
          said: 'forgets the run with its folders and files',
          step: null,
        },
      ),
    ] satisfies DecideCommand[];
  if (d.direct) {
    const said = `worked directly on ${run.branch}; nothing to merge; the base was ${run.baseRef}`;
    return [
      ...once,
      { label: 'read it', command: `git -C ${run.repo} diff ${run.baseRef}...${run.branch}`, act: null, said, step: null },
    ] satisfies DecideCommand[];
  }
  const first = d.branches[0];
  if (!first) return once satisfies DecideCommand[];
  return [
    ...once,
    { label: 'merge it', command: `git -C ${run.repo} merge --no-ff ${first}`, act: null, said: null, step: null },
    { label: 'drop it', command: `git -C ${run.repo} branch -D ${d.branches.join(' ')}`, act: null, said: null, step: null },
  ] satisfies DecideCommand[];
}
