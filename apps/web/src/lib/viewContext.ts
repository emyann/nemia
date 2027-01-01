/** The context of a step's view, built from the run and the step the board reads (`viewContextOf`), and that of a form's questions. */
import type { Amounts } from 'ui/facts/budgets';
import type { ChangeAnswers } from 'ui/facts/changeAnswers';
import { readContextOf, type ViewContext, type ViewDoes, type ViewPlain } from 'ui/facts/viewContext';
import { titlesGiven } from 'ui/facts/fieldTitle';
import type { FileAnswers, MayAnswer } from 'ui/facts/gateOwed';
import { gateOfStep } from './gate.ts';
import { answersShown } from './gateAnswered.ts';
import type { Draft } from 'ui/facts/question-draft/questionDraft';
import type { RunDetail, StepView } from './runView.ts';
import { namedFilesOf } from './stepPart.ts';
import { viewStandOf } from 'ui/facts/viewStand';

/** What the context reads of a run: its id, whether it was called off, which of its steps wait on a person, and its graph. */
export type ViewRun = Pick<RunDetail, 'id' | 'cancelledAt' | 'waitingOnYou' | 'graph'>;

/** What a person has answered of the gate of a step held around what draws it, beside its questions, and what writes each. */
export type GateAnswers = {
  /** The gated step's name: the answers are of its current try. */
  readonly step: string;
  /** Whether the api has taken an answer to the gate that the run, as it was last read, does not say yet. */
  readonly taken: boolean;
  readonly amounts: Amounts;
  readonly changed: ChangeAnswers;
  readonly judged: FileAnswers;
  readonly does: { readonly [K in 'amounts' | 'changes' | 'files']: NonNullable<ViewDoes[K]> };
};

/** The files a gate asks about and those it only shows, null where it lists none and says nothing of them. */
const owedOf = (files: NonNullable<StepView['gate']>['files']) =>
  files !== undefined && (files.items.length + (files.unasked?.length ?? 0) > 0 || files.message !== null) ? files : null;

/** What the parts read of a step: of its gate only while the try shown is the one that stands, and what the viewer answered so far. */
const dataOf = (run: ViewRun, step: StepView, old: boolean, { draft, held }: { draft: Draft; held: GateAnswers | null }) => {
  const gate = old ? null : step.gate;
  return {
    run: run.id,
    step: step.name,
    try: step.current?.try,
    output: step.closeout?.output ?? {},
    questions: Object.fromEntries((step.closeout?.questions ?? []).map((asked) => [asked.field, asked.questions])),
    titles: titlesGiven(
      (step.closeout?.questions ?? []).map((asked) => asked.field),
      step.closeout?.schema ?? {},
    ),
    draft,
    amounts: held?.amounts,
    changed: held?.changed,
    judged: held?.judged,
    given: gate?.approval,
    budgets: gate?.budgets,
    changes: gate?.changes,
    asks: old ? null : step.stepAsks,
    files: namedFilesOf(step),
    owed: owedOf(gate?.files),
    answered: answersShown(step),
  } satisfies ViewPlain['data'];
};

/**
 * The context of the closeout a step shows: open while its gate waits on a person, or while it signed off blocked and asks with no gate,
 * which nobody answers in a view.
 * @param of The run's facts; the step as the run's view has it, the try it shows and the one that stands; whether the viewer may answer
 *   its gate, the answers of the gate held, null where none is, their answers to its questions and what writes them; what opens the whole
 *   of a field, null where there is no other whole, and a file; and what the surface lends.
 */
export function viewContextOf(of: {
  run: ViewRun;
  step: StepView;
  holder: MayAnswer;
  gate: GateAnswers | null;
  draft: Draft;
  onDraft: (next: Draft) => void;
  readAll: ViewDoes['readAll'];
  opens: ViewDoes['opens'];
  lends: ViewContext['lends'];
}) {
  const { run, step } = of;
  const held = of.gate?.step === step.name ? of.gate : null;
  const gated = gateOfStep(run, step) !== null;
  const { state, answer, tick } = viewStandOf({
    given: step.closeout !== null || gated,
    shown: step.shown,
    stands: step.current?.try ?? null,
    waits: gated || (step.reason === 'AwaitingAnswer' && run.cancelledAt === null),
    holder: gated ? of.holder : 'no',
    taken: held?.taken ?? false,
    approved: step.gate?.approval != null,
  });
  const { data } = readContextOf({ state, data: dataOf(run, step, state === 'superseded', { draft: of.draft, held }) });
  const does = answer && held !== null ? held.does : { amounts: null, changes: null, files: null };
  return {
    state,
    may: { answer, tick },
    data,
    does: { ...does, answer: answer ? of.onDraft : null, readAll: of.readAll, opens: of.opens },
    lends: of.lends,
  } satisfies ViewContext as ViewContext;
}

/**
 * The context of questions a form asks and sends by a button of its own, outside any gate: open, the viewer's to answer, over the form's
 * own draft.
 * @param run The run's id.
 * @param step The step that asks.
 * @param draft The answers so far.
 * @param onDraft Writes them.
 */
export const formContextOf = (run: string, step: string, draft: Draft, onDraft: (next: Draft) => void) => {
  const read = readContextOf({ state: 'open', data: { run, step, output: {}, draft } });
  return { ...read, may: { answer: true, tick: false }, does: { ...read.does, answer: onDraft } } satisfies ViewContext;
};
