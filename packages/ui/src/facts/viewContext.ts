/**
 * What a part of a closeout's view is told (`ViewContext`): facts alone, how what it draws stands, whether this viewer may answer it, what
 * it reads, what they answered so far, what it can do, and what a surface lends it. It is never told where it is drawn nor how much room it
 * has: that it learns from its container. The state and what it reads are plain data, so a view can be drawn from them alone, read only
 * (`readContextOf`).
 */
import type { ComponentType, ReactNode } from 'react';
import type { RunStepStatus } from 'objects';
import type { ChangeAnswers } from '../../contracts/change-answers.contract.ts';
import type { Amounts } from './budgets.ts';
import type { Question, StepArtifact } from './closeoutParts.ts';
import type { FramedFile } from './filesShown.ts';
import type { Frozen } from './frozen.ts';
import type { AnsweredFile, FileAnswers, OwedFiles } from './gateOwed.ts';
import type { Opens } from './opens.ts';
import type { Draft } from './question-draft/questionDraft.ts';
import type { ViewAsks, ViewBudgets, ViewChanges } from './viewParts.ts';
import type { ViewState } from './viewStand.ts';

/** A person's approval of the try that stands, as the api serves it: its words, and its answers where it kept them. */
export type ViewApproval = Frozen<NonNullable<NonNullable<RunStepStatus['gate']>['approval']>>;

/** What a view reads: the closeout, what Nemia made of it, and what the viewer has answered so far. */
export type ViewData = {
  readonly run: string;
  readonly step: string;
  /** The try that stands, which a thing to do is ticked on. */
  readonly try: number;
  /** The closeout's output. */
  readonly output: Readonly<Record<string, unknown>>;
  /** The questions read of each field, a field with none left out. */
  readonly questions: Readonly<Record<string, readonly Frozen<Question>[]>>;
  /** The title its schema gives each field of questions, one given none left out. */
  readonly titles: Readonly<Record<string, string>>;
  /** The viewer's answers in progress to the questions. */
  readonly draft: Draft;
  /** What they typed for each budget. */
  readonly amounts: Amounts;
  /** What they said of the changes. */
  readonly changed: ChangeAnswers;
  /** What they said of the files the gate asks about. */
  readonly judged: FileAnswers;
  /** The approval given, null for none, and on a try another has replaced. */
  readonly given: ViewApproval | null;
  /** The gate's budgets, its changes and the step's asks: of the try that stands, so null on one another has replaced. */
  readonly budgets: ViewBudgets | null;
  readonly changes: ViewChanges | null;
  readonly asks: ViewAsks | null;
  /** The files the closeout named. */
  readonly files: readonly StepArtifact[];
  /** The files the gate asks a yes for, null where it asks about none. */
  readonly owed: OwedFiles | null;
  /** The files it asked about, each with the answer it got, none while it waits for one. */
  readonly answered: readonly AnsweredFile[];
};

/** Where the read of a text stands: still out, in with its source, or failed with what went wrong. */
export type FileRead =
  | { readonly state: 'out' }
  | { readonly state: 'in'; readonly source: string }
  | { readonly state: 'failed'; readonly trouble: string };

/** A tick of a thing to do, while it is on its way too: whether it is done, what changes it, and what refused the last press. */
export type ViewTick = { readonly done: boolean; readonly onTick: (done: boolean) => void; readonly error: Error | null };

/** What a surface lends a part: the components that need its router or its api, each null where it has none. */
export type ViewLends = {
  /** Links to a run or a card; the title is plain words without it. */
  readonly Linked: ComponentType<{ to: { kind: 'Run' | 'Card'; name: string }; children: ReactNode }> | null;
  /** Reads the text of the file shown, null for a file that is no text; a text is a link without it. */
  readonly FileText: ComponentType<{ file: FramedFile | undefined; children: (read: FileRead | null) => ReactNode }> | null;
  /** Ticks a thing to do; it is read only without it. */
  readonly Ticking: ComponentType<{
    run: string;
    step: string;
    try: number;
    ask: string;
    met: boolean;
    children: (tick: ViewTick) => ReactNode;
  }> | null;
};

/** What a part can do, each null where the surface holds nothing that does it. */
export type ViewDoes = {
  /** Writes the viewer's answers to the questions. */
  readonly answer: ((next: Draft) => void) | null;
  /** Writes the amounts they typed. */
  readonly amounts: ((next: Amounts) => void) | null;
  /** Writes what they said of the changes. */
  readonly changes: ((next: ChangeAnswers) => void) | null;
  /** Writes what they said of the files. */
  readonly files: ((next: FileAnswers) => void) | null;
  /** Opens the whole of a field; null where what is drawn has no other whole, and then nothing of it is cut. */
  readonly readAll: ((field: string) => void) | null;
  /** Where a file of the step, or one its gate asks about, opens wide, by its path; it opens at its own address without it. */
  readonly opens: ((of: 'step' | 'gate', path: string) => Opens) | null;
};

/** The context a part of a view is drawn from. */
export type ViewContext = {
  /** How what it draws stands. */
  readonly state: ViewState;
  /** What the viewer may do: answer what is open, where its gate is theirs to answer; and tick a thing to do, then and once approved. */
  readonly may: { readonly answer: boolean; readonly tick: boolean };
  readonly data: ViewData;
  readonly does: ViewDoes;
  readonly lends: ViewLends;
};

/**
 * A view's state as plain data, which passes through JSON: how it stands and what it reads, what it leaves out read as none, the run and
 * the step among it: a preview (`ViewPreview`) has neither.
 */
export type ViewPlain = {
  readonly state: ViewState;
  readonly data: Pick<ViewData, 'output'> & { readonly [K in keyof ViewData]?: ViewData[K] | undefined };
};

/**
 * The context of a view that is only read, from plain state: nothing is answered, nothing opens, and nothing is lent.
 * @param plain How the view stands, and what it reads.
 */
export const readContextOf = (plain: ViewPlain) =>
  ({
    state: plain.state,
    may: { answer: false, tick: false },
    data: {
      run: '',
      step: 'this step',
      try: 1,
      questions: {},
      titles: {},
      draft: {},
      amounts: {},
      changed: { declined: [], accepted: [] },
      judged: { drafts: [], writing: [] },
      given: null,
      budgets: null,
      changes: null,
      asks: null,
      files: [],
      owed: null,
      answered: [],
      ...(Object.fromEntries(Object.entries(plain.data).filter(([, value]) => value !== undefined)) as ViewPlain['data'] &
        Partial<ViewData>),
    } as ViewData,
    does: { answer: null, amounts: null, changes: null, files: null, readAll: null, opens: null },
    lends: { Linked: null, FileText: null, Ticking: null },
  }) satisfies ViewContext as ViewContext;
