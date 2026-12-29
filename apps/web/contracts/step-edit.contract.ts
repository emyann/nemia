/**
 * What the board decides while a person edits a step's file (apps/web, src/lib/stepEdit.ts): what Save offers (`saveOffer`), and where
 * each problem Nemia's check answered is drawn (`problemsPlaced`).
 *
 * The board checks nothing itself: every problem is a cause of the api's dry run of the write (`PUT /api/workflows/<name>?dryRun=All`),
 * and a stale version is the api's 409. `saveOffer` holds the one rule the board adds on top: Save is offered only for the text the
 * last check answered clean, never for text typed since, nor while a problem or a conflict stands.
 *
 * `problemsPlaced` puts each problem on a line of the file being edited where it is about that file and that line is in it; every other
 * one, a problem of another step, or of no line, is listed above the file's problems, at the head of the check's list, with no line to
 * go to. None is dropped and none is made up.
 *
 * `editPress` says what the page's press does with a clean text: yours is saved, a factory's own is saved as a proposal the caller
 * approves at once, or proposed where the api's read says someone else approves it, and a builtin or the repository's is never written.
 */
import { assume, type Implementation, spec } from '@emyann/tsverify';
import type { CauseCode, DefinitionOrigin } from 'objects';
import { byLine } from '../src/lib/byLine.ts';

/** What the last check said of a text: the text it was asked about, how many problems it answered, and whether it was a conflict. */
export type Checked = {
  readonly text: string;
  readonly problems: number;
  readonly conflict: boolean;
};

/**
 * Where an edit stands: whether the workflow is one the board writes, the text as read or last saved, the text as typed, the last
 * check, and whether a save is out.
 */
export type EditState = {
  readonly editable: boolean;
  readonly base: string;
  readonly text: string;
  readonly checked: Checked | null;
  readonly saving: boolean;
};

/** What Save offers, one word each: only `save` turns it on. */
export type SaveWord = 'readOnly' | 'unchanged' | 'checking' | 'problems' | 'conflict' | 'saving' | 'save';

/**
 * One problem of a check, as the board reads a cause: the step its field names (null for none), the key it is about, its place, its
 * code and words, and what the api suggests: `fix`, the text to write in place of the word at its place, or `hint`, words alone.
 */
export type Problem = {
  readonly step: string | null;
  readonly key: string | null;
  readonly line: number | null;
  readonly column: number | null;
  readonly reason: CauseCode;
  readonly message: string;
  readonly fix: string | null;
  readonly hint: string | null;
};

/** The problems drawn on the file's lines, and those listed above it. */
export type Placed = {
  readonly placed: readonly Problem[];
  readonly above: readonly Problem[];
};

/** Whether the last check answered this very text. */
const answered = (state: EditState) => state.checked !== null && state.checked.text === state.text;

/** Whether the text differs from what was read or last saved. */
const changed = (state: EditState) => state.text !== state.base;

const saveOfferSpec = spec<(state: EditState) => SaveWord>({
  requires: ({ input: [state] }) => state.checked === null || (Number.isInteger(state.checked.problems) && state.checked.problems >= 0),
  ensures: {
    readOnlyNeverSaves: {
      description: 'A workflow the board does not write offers no Save, whatever is typed',
      condition: ({ input: [state], output }) => state.editable || output === 'readOnly',
    },
    nothingChangedNothingToSave: {
      description: 'Text that is what was read or last saved has nothing to save',
      condition: ({ input: [state], output }) => !state.editable || changed(state) || output === 'unchanged',
    },
    savingSaid: {
      description: 'While a save is out, Save says so and is not offered again',
      condition: ({ input: [state], output }) => !(state.editable && changed(state) && state.saving) || output === 'saving',
    },
    uncheckedTextWaits: {
      description: 'Text the last check did not answer waits for its check: typing since the check turns Save off',
      condition: ({ input: [state], output }) =>
        !(state.editable && changed(state) && !state.saving && !answered(state)) || output === 'checking',
    },
    conflictStands: {
      description: 'A text the api found changed since it was read is a conflict, and offers no Save',
      condition: ({ input: [state], output }) =>
        !(state.editable && changed(state) && !state.saving && answered(state) && state.checked?.conflict === true) ||
        output === 'conflict',
    },
    problemsStand: {
      description: 'Save is off while a problem the check answered stands',
      condition: ({ input: [state], output }) =>
        !(
          state.editable &&
          changed(state) &&
          !state.saving &&
          answered(state) &&
          state.checked?.conflict === false &&
          (state.checked?.problems ?? 0) > 0
        ) || output === 'problems',
    },
    saveOnlyWhenClean: {
      description: 'Save is offered exactly when the text changed and the last check answered it with no problem and no conflict',
      condition: ({ input: [state], output }) =>
        (output === 'save') ===
        (state.editable &&
          changed(state) &&
          !state.saving &&
          answered(state) &&
          state.checked?.conflict === false &&
          state.checked?.problems === 0),
    },
  },
});

/** `saveOffer`'s type, which `src/lib/stepEdit.ts` takes: what Save offers where an edit stands. */
export type SaveOffer = Implementation<typeof saveOfferSpec>;

/** Whether two problems are the same one: the same step, place, code, words and suggestion. */
const same = (a: Problem, b: Problem) =>
  a.step === b.step &&
  a.line === b.line &&
  a.column === b.column &&
  a.reason === b.reason &&
  a.message === b.message &&
  a.fix === b.fix &&
  a.hint === b.hint;

/** Whether a problem is drawn on a line of the file `step`, which has `lines` lines. */
const onTheFile = (p: Problem, step: string, lines: number) => p.step === step && p.line !== null && p.line >= 1 && p.line <= lines;

/**
 * The problems of the file's lines from the first line down (`src/lib/byLine.ts`): a sort with a comparison, which the verifier does not
 * read (tsverify's `docs/reads.md`), so declared here with what the laws lean on of it, and held on real problems by `brokenOn`
 * (`test/step-edit.test.ts`).
 */
export const byLineOf = assume(byLine, {
  pure: true,
  ensures: {
    sameCount: {
      description: 'As many problems come out as go in',
      condition: ({ input: [problems], output }) => output.length === problems.length,
    },
    keepsEach: {
      description: 'Every problem that comes out is one that went in',
      condition: ({ input: [problems], output }) => output.every((q) => problems.some((p) => same(p, q))),
    },
    keepsAll: {
      description: 'Every problem that went in comes out',
      condition: ({ input: [problems], output }) => problems.every((p) => output.some((q) => same(p, q))),
    },
    firstLineFirst: {
      description: 'The problems go from the first line down',
      condition: ({ output }) => output.every((p, i) => i === 0 || (output.at(i - 1)?.line ?? 0) <= (p.line ?? 0)),
    },
  },
});

const problemsPlacedSpec = spec<(problems: readonly Problem[], step: string, lines: number) => Placed>({
  requires: ({ input: [problems, , lines] }) =>
    Number.isInteger(lines) &&
    lines >= 1 &&
    problems.every((p) => (p.line === null || Number.isInteger(p.line)) && (p.column === null || Number.isInteger(p.column))),
  ensures: {
    noneDropped: {
      description: 'Every problem the check answered is drawn, on a line or above the file',
      condition: ({ input: [problems], output }) =>
        problems.every((p) => output.placed.some((q) => same(p, q)) || output.above.some((q) => same(p, q))),
    },
    noneMadeUp: {
      description: 'Every problem drawn is one the check answered',
      condition: ({ input: [problems], output }) =>
        output.placed.every((q) => problems.some((p) => same(p, q))) && output.above.every((q) => problems.some((p) => same(p, q))),
    },
    /**
     * Not stated here: that as many problems are drawn as the check answered, none twice, is a count over two lists the solver runs out of
     * work on. `test/step-edit.test.ts` holds it.
     */
    placedOnThisFile: {
      description: "A problem drawn on a line is about this step's file and a line it has",
      condition: ({ input: [, step, lines], output }) => output.placed.every((p) => onTheFile(p, step, lines)),
    },
    restAbove: {
      description: 'A problem of another step, of no line, or of a line the file no longer has, is listed above the file',
      condition: ({ input: [, step, lines], output }) => output.above.every((p) => !onTheFile(p, step, lines)),
    },
    placedInLineOrder: {
      description: 'The problems on the lines are listed from the first line down',
      condition: ({ output }) => output.placed.every((p, i) => i === 0 || (output.placed.at(i - 1)?.line ?? 0) <= (p.line ?? 0)),
    },
  },
});

/** `problemsPlaced`'s type, which `src/lib/stepEdit.ts` takes: each problem of a check put on the file's lines or above it. */
export type ProblemsPlaced = Implementation<typeof problemsPlacedSpec>;

/**
 * What the edit page's press does with a clean text, one word each: `save` writes it (yours) or files it as a proposal the caller
 * approves at once (a factory's own); `propose` files it as a proposal for another to approve; `none` writes nothing (a builtin, the
 * repository's).
 */
export type EditPress = 'save' | 'propose' | 'none';

/** Whether a workflow of `origin` is one the board writes: yours, or a factory's own. */
const written = (origin: DefinitionOrigin) => origin === 'user' || origin === 'factory';

const editPressSpec = spec<(origin: DefinitionOrigin, savesApproved: boolean | undefined) => EditPress>({
  ensures: {
    yoursSaves: {
      description: 'A workflow of yours is saved: you write your own library',
      condition: ({ input: [origin], output }) => origin !== 'user' || output === 'save',
    },
    shippedAndRepositoryWriteNothing: {
      description: "A workflow Nemia comes with, or the repository's, is never written from the board",
      condition: ({ input: [origin], output }) => written(origin) || output === 'none',
    },
    factorySavesUnlessAnotherApproves: {
      description: "A factory's own workflow is saved unless the api's read says someone else approves the change",
      condition: ({ input: [origin, savesApproved], output }) => origin !== 'factory' || savesApproved === false || output === 'save',
    },
    proposeOnlyWhereAnotherApproves: {
      description: "Propose is offered exactly where the workflow is a factory's own and the api's read says the caller cannot approve it",
      condition: ({ input: [origin, savesApproved], output }) =>
        (output === 'propose') === (origin === 'factory' && savesApproved === false),
    },
  },
});

/**
 * `editPress`'s type, which `src/lib/stepEdit.ts` takes: what the edit page's press does, from where the workflow comes from and whether
 * the api's read says the caller's own save would be approved (`status.savesApproved`, absent but on a factory's own workflow).
 */
export type EditPressOf = Implementation<typeof editPressSpec>;
