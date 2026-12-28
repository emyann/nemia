/**
 * What a part of a closeout's view is told (`ViewContext`): facts alone, how what it draws stands, whether this viewer may answer it, what
 * it reads and what it can do. It is never told where it is drawn nor how much room it has: that it learns from its container.
 */
import type { RunStepStatus } from 'objects';
import type { Question, StepArtifact } from './closeoutParts.ts';
import type { Frozen } from './frozen.ts';
import type { Draft } from './question-draft/questionDraft.ts';
import type { ViewAsks, ViewBudgets, ViewChanges } from './viewParts.ts';
import type { ViewState } from './viewStand.ts';

/** A person's approval of the try that stands, as the api serves it: its words, and its answers where it kept them. */
export type ViewApproval = Frozen<NonNullable<NonNullable<RunStepStatus['gate']>['approval']>>;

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
  };
  readonly does: {
    /** Writes the viewer's answers; null where they may not answer. */
    readonly answer: ((next: Draft) => void) | null;
    /** Opens the whole of a field; null where what is drawn has no other whole, and then nothing of it is cut. */
    readonly readAll: ((field: string) => void) | null;
  };
};
