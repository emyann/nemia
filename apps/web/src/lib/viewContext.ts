/**
 * What a part of a closeout's view is told (`ViewContext`): facts alone, how what it draws stands, whether this viewer may answer it, what
 * it reads and what it can do. It is never told where it is drawn nor how much room it has: that it learns from its container.
 */
import type { MayAnswer } from '../../contracts/gate-owed.contract.ts';
import type { StepArtifact, Question } from './api/tries.ts';
import type { Frozen } from './frozen.ts';
import { gateOfStep } from './gate.ts';
import { conditionsShownOf, routeShownOf, type ConditionShown, type RouteShown } from './nodeFacts.ts';
import type { Draft } from './question-draft/questionDraft.ts';
import type { RunDetail, StepView } from './runView.ts';
import { stepFilesOf } from './stepPart.ts';
import type { ViewAsks, ViewBudgets, ViewChanges } from './viewParts.ts';
import { viewStandOf, type ViewState } from './viewStand.ts';

/** A person's approval of the try that stands, as the api serves it: its words, and its answers where it kept them. */
export type ViewApproval = NonNullable<NonNullable<StepView['gate']>['approval']>;

/** What the context reads of a run: its id, whether it was called off, which of its steps wait on a person, and its graph. */
export type ViewRun = Pick<RunDetail, 'id' | 'cancelledAt' | 'waitingOnYou' | 'graph'>;

/** The context a part of a view is drawn from. */
export type ViewContext = {
  /** How what it draws stands. */
  readonly state: ViewState;
  /** What the viewer may do: answer what is open, where its gate is theirs to answer; and tick a thing to do, then and once approved. */
  readonly may: { readonly answer: boolean; readonly tick: boolean };
  /** What it reads: the closeout's output, and what Nemia made of it. */
  readonly data: {
    readonly run: string;
    readonly step: string;
    readonly output: Readonly<Record<string, unknown>>;
    /** The questions read of a field, null where none was. */
    readonly questions: (field: string) => readonly Frozen<Question>[] | null;
    /** The viewer's answers in progress. */
    readonly draft: Draft;
    /** The approval given, null for none, and on a try another has replaced. */
    readonly given: ViewApproval | null;
    /** The gate's budgets, its changes and the step's asks: of the try that stands, so null on one another has replaced. */
    readonly budgets: ViewBudgets | null;
    readonly changes: ViewChanges | null;
    readonly asks: ViewAsks | null;
    /** The files the closeout named. */
    readonly files: readonly StepArtifact[];
    /** The route a condition answered, with what its routes may start: of the try that stands, null on another and on any other node. */
    readonly route: RouteShown | null;
    /** The conditions the try shown of a wait stands on, null on a node that waits on none. */
    readonly conditions: readonly ConditionShown[] | null;
  };
  readonly does: {
    /** Writes the viewer's answers; null where they may not answer. */
    readonly answer: ((next: Draft) => void) | null;
    /** Opens the whole of a field; null where what is drawn has no other whole, and then nothing of it is cut. */
    readonly readAll: ((field: string) => void) | null;
  };
};

/**
 * The context of the closeout a step shows: open while its gate waits on a person, or while it signed off blocked and asks with no gate,
 * which nobody answers in a view.
 * @param of The run's facts; the step as the run's view has it, the try it shows and the one that stands; whether the viewer may answer
 *   its gate, whether an answer of theirs is taken already, their answers in progress and what writes them; and what opens the whole of a field, null where there is no other whole.
 */
export function viewContextOf(of: {
  run: ViewRun;
  step: StepView;
  holder: MayAnswer;
  taken: boolean;
  draft: Draft;
  onDraft: (next: Draft) => void;
  readAll: ViewContext['does']['readAll'];
}) {
  const { run, step } = of;
  const gated = gateOfStep(run, step) !== null;
  const { state, answer, tick } = viewStandOf({
    given: step.closeout !== null,
    shown: step.shown,
    stands: step.current?.try ?? null,
    waits: gated || (step.reason === 'AwaitingAnswer' && run.cancelledAt === null),
    holder: gated ? of.holder : 'no',
    taken: of.taken,
    approved: step.gate?.approval != null,
  });
  const gate = state === 'superseded' ? null : step.gate;
  return {
    state,
    may: { answer, tick },
    data: {
      run: run.id,
      step: step.name,
      output: step.closeout?.output ?? {},
      questions: (field) => step.closeout?.questions.find((q) => q.field === field)?.questions ?? null,
      draft: of.draft,
      given: gate?.approval ?? null,
      budgets: gate?.budgets ?? null,
      changes: gate?.changes ?? null,
      asks: state === 'superseded' ? null : (step.stepAsks ?? null),
      files: stepFilesOf(step).named,
      route: routeShownOf(run, step),
      conditions: conditionsShownOf(step),
    },
    does: { answer: answer ? of.onDraft : null, readAll: of.readAll },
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
export const formContextOf = (run: string, step: string, draft: Draft, onDraft: (next: Draft) => void) =>
  ({
    state: 'open',
    may: { answer: true, tick: false },
    data: {
      run,
      step,
      output: {},
      questions: () => null,
      draft,
      given: null,
      budgets: null,
      changes: null,
      asks: null,
      files: [],
      route: null,
      conditions: null,
    },
    does: { answer: onDraft, readAll: null },
  }) satisfies ViewContext;
