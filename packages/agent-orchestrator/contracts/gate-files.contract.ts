/**
 * A gate that asks a yes for each file a run's branch changes (agent-orchestrator, src/gate-files/gate-files.ts), as GitHub's required
 * reviewers by path hold a pull request. The gate names path globs and which changes need a yes, and apart from them the globs under which
 * an added file needs one; the files are the branch's, read by the run's place against the base, never a closeout's word. A yes belongs to
 * a path and the content it had, a removal being a content of its own (`null`), and it is kept for the run, so a file is asked about again
 * only once its content is another. A file the gate names and does not ask about is shown as not accepted: it takes a no, never a yes, and
 * holds nothing until a person says no to it, after which it waits for their yes as any file asked about does.
 *
 * Six decisions: which files are still owed a yes (`filesOwed`), whose emptiness is what lets a gate hold nothing; which are shown beside
 * them as not accepted (`filesUnasked`); whether the answers given are taken (`fileAnswersRefused`); what they come to, file by file
 * (`filesAnswered`); whether a gate takes a no now (`gateNo`), one that held nothing among them; and whether an approval still covers what
 * the gate lists once the branch moved under it (`approvalCovers`), since content changed after a yes must not go on as accepted. Whether
 * a glob names a path is read before (`matches`, src/branches/branches.ts) and handed in as `named` and `namedAdded`. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How a file differs from the base: a renamed file is one removed and one added, and a file that changed its type is modified. */
export type GateFileChange = 'modified' | 'removed' | 'added';

/** A file at a content: its path from the repository's root, and what names the content alone, null for a file that is gone. */
export type FileAt = { readonly path: string; readonly content: string | null };

/** A file the gate lists: what changed of it, at the content it has on the branch. */
export type FileOwed = FileAt & { readonly change: GateFileChange };

/** A file the branch changed, whether a glob of the gate's `paths` names it, and whether one of its `added` does. */
export type FileChanged = FileOwed & { readonly named: boolean; readonly namedAdded: boolean };

/**
 * What a gate asks, as `gate: { files: { paths, changes, added } }` says it: the changes that need a yes of the files under `paths`, and
 * the globs under which an added file needs one whatever `changes` says; none where `added` is absent.
 */
export type GateFiles = {
  readonly paths: readonly string[];
  readonly changes: readonly GateFileChange[];
  readonly added?: readonly string[];
};

/**
 * What a pass read of the files a gate asks about, on the record of the gated step: the task it was read for, the commit of the base the
 * branch left and the commit of the branch, each file owed a yes there, and each shown as not accepted; the last absent from a record
 * written before the gate kept them.
 */
export type GateFilesRead = {
  readonly taskId: string;
  readonly base: string;
  readonly head: string;
  readonly owed: readonly FileOwed[];
  readonly unasked?: readonly FileOwed[];
};

/** Whether two say one file at one content. */
const oneContent = (a: FileAt, b: FileAt) => a.path === b.path && a.content === b.content;

/**
 * Whether the gate asks about this change of this file, accepted or not: as its paths and changes say, as an added file under the globs
 * for those, or because a person declined the file in this run.
 */
const asksOf = (file: FileChanged, changes: readonly GateFileChange[], declined: readonly string[]) =>
  (file.named && (changes.includes(file.change) || declined.includes(file.path))) || (file.namedAdded && file.change === 'added');

/** Whether a file was accepted at the content it has. */
const isAccepted = (file: FileAt, accepted: readonly FileAt[]) => accepted.some((a) => oneContent(a, file));

/** What the two lists of a gate are read from: the branch's files, the changes asked about, the files accepted, the paths declined. */
type FilesRead = (
  changed: readonly FileChanged[],
  changes: readonly GateFileChange[],
  accepted: readonly FileAt[],
  declined: readonly string[],
) => readonly FileOwed[];

const filesOwedSpec = spec<FilesRead>({
  ensures: {
    everyFileAskedAndNotAcceptedIsOwed: {
      description: 'Every file the branch changed that the gate asks about and nobody accepted at its present content is listed',
      condition: ({ input: [changed, changes, accepted, declined], output }) =>
        changed.every(
          (c) => !asksOf(c, changes, declined) || isAccepted(c, accepted) || output.some((o) => oneContent(o, c) && o.change === c.change),
        ),
    },
    anAcceptedContentIsNotAskedAgain: {
      description: 'No file is listed at a content already accepted',
      condition: ({ input: [, , accepted], output }) => output.every((o) => !isAccepted(o, accepted)),
    },
    onlyWhatTheBranchChangedAndTheGateAsks: {
      description:
        'Each file listed is one the branch changed that the gate asks about: by its path and change, as an added file under the globs for those, or once a person declined it',
      condition: ({ input: [changed, changes, , declined], output }) =>
        output.every((o) => changed.some((c) => asksOf(c, changes, declined) && oneContent(c, o) && c.change === o.change)),
    },
  },
});

/** `filesOwed`'s type: the files of a branch still owed a yes, none where the gate holds nothing. */
export type FilesOwed = Implementation<typeof filesOwedSpec>;

/** Whether the gate names this file and asks nothing of it: it is shown as not accepted unless it was accepted at this content. */
const isUnasked = (file: FileChanged, changes: readonly GateFileChange[], declined: readonly string[]) =>
  file.named && !asksOf(file, changes, declined);

const filesUnaskedSpec = spec<FilesRead>({
  ensures: {
    everyFileNamedAndNotAskedIsShown: {
      description: 'Every file the branch changed under the paths of the gate that it does not ask about and nobody accepted is shown',
      condition: ({ input: [changed, changes, accepted, declined], output }) =>
        changed.every(
          (c) =>
            !isUnasked(c, changes, declined) || isAccepted(c, accepted) || output.some((o) => oneContent(o, c) && o.change === c.change),
        ),
    },
    neverOneAcceptedNorAskedAbout: {
      description: 'Each file shown as not accepted is one the branch changed under those paths, that the gate does not ask about',
      condition: ({ input: [changed, changes, , declined], output }) =>
        output.every((o) => changed.some((c) => isUnasked(c, changes, declined) && oneContent(c, o) && c.change === o.change)),
    },
    anAcceptedContentIsNotShownAsNotAccepted: {
      description: 'No file is shown as not accepted at a content a person accepted',
      condition: ({ input: [, , accepted], output }) => output.every((o) => !isAccepted(o, accepted)),
    },
  },
});

/** `filesUnasked`'s type: the files of a branch the gate names and asks nothing of, shown as not accepted. */
export type FilesUnasked = Implementation<typeof filesUnaskedSpec>;

/**
 * One answer of a file: accepted or declined, whether words came with it, and the content it was given for where the caller says it, so a
 * yes is never taken of a content its giver did not see.
 */
export type FileAnswer = {
  readonly path: string;
  readonly answer: 'accept' | 'decline';
  readonly worded: boolean;
  readonly content?: string | null;
};

/**
 * Why answers are refused, and the file it is about: `Unlisted`, no file the gate lists or shows; `Unasked`, accepted where the gate only
 * shows it as not accepted; `Twice`, answered more than once; `Moved`, given for a content the file no longer has; `Wordless`, declined
 * with no words; `Unanswered`, left out where others are accepted by name.
 */
export type FileAnswersRefused = {
  readonly reason: 'Unlisted' | 'Unasked' | 'Twice' | 'Moved' | 'Wordless' | 'Unanswered';
  readonly path: string;
};

/** Whether an answer names a file the gate lists. */
const isListed = (listed: readonly FileOwed[], path: string) => listed.some((f) => f.path === path);

/** A gate has a path once, in one of its two lists: a branch has one content at a path, asked about or not. */
const once = (listed: readonly FileOwed[], unasked: readonly FileOwed[]) =>
  listed.every((f, i) => !listed.some((g, j) => j !== i && g.path === f.path) && !isListed(unasked, f.path)) &&
  unasked.every((f, i) => !unasked.some((g, j) => j !== i && g.path === f.path));

/** Whether two answers name `path`. */
const isTwice = (answers: readonly FileAnswer[], path: string) =>
  answers.some((a, i) => a.path === path && answers.some((b, j) => j !== i && b.path === path));

/** Whether an answer was given for a content the listed file has not. */
const isMoved = (listed: readonly FileOwed[], a: FileAnswer) =>
  a.content !== undefined && listed.some((f) => f.path === a.path && f.content !== a.content);

/** Whether the answers accept a file by name, which leaves no other unsaid. */
const acceptsByName = (answers: readonly FileAnswer[]) => answers.some((a) => a.answer === 'accept');

/** Whether an answer can stand by itself: a yes to a listed file, or a no with words to one listed or shown, at the content it has. */
const stands = (listed: readonly FileOwed[], unasked: readonly FileOwed[], a: FileAnswer) =>
  a.answer === 'accept'
    ? isListed(listed, a.path) && !isMoved(listed, a)
    : (isListed(listed, a.path) || isListed(unasked, a.path)) && !isMoved(listed, a) && !isMoved(unasked, a) && a.worded;

const fileAnswersRefusedSpec = spec<
  (listed: readonly FileOwed[], unasked: readonly FileOwed[], answers: readonly FileAnswer[]) => FileAnswersRefused | null
>({
  requires: ({ input: [listed, unasked] }) => once(listed, unasked),
  /** Where several answers are wrong, which is said first is the code's choice: every one is refused, and each reason given is so. */
  open: ['output.reason', 'output.path'],
  ensures: {
    noAnswerTakesTheGateWhole: {
      description: 'An approval that names no file is taken: it is a yes to each file listed, and to none only shown',
      condition: ({ input: [, , answers], output }) => answers.length > 0 || output === null,
    },
    takenOnlyWhereEachAnswerStands: {
      description:
        'Answers are taken only where each is a yes to a listed file or a no with words to one listed or shown, at the content it has where one is given',
      condition: ({ input: [listed, unasked, answers], output }) => output !== null || answers.every((a) => stands(listed, unasked, a)),
    },
    takenOnlyWhereEachFileIsAnsweredOnce: {
      description: 'Answers are taken only where no file is answered twice',
      condition: ({ input: [, , answers], output }) => output !== null || answers.every((a) => !isTwice(answers, a.path)),
    },
    aYesByNameLeavesNoneUnsaid: {
      description: 'Where a file is accepted by name, answers are taken only once every listed file is answered: silence is then no yes',
      condition: ({ input: [listed, , answers], output }) =>
        output !== null || !acceptsByName(answers) || listed.every((f) => answers.some((a) => a.path === f.path)),
    },
    eachReasonIsSo: {
      description: 'What a refusal says of the file it names is so: a file only shown is never said to be unanswered',
      condition: ({ input: [listed, unasked, answers], output }) => {
        if (output === null) return true;
        const { reason, path } = output;
        switch (reason) {
          case 'Unlisted':
            return !isListed(listed, path) && !isListed(unasked, path) && answers.some((a) => a.path === path);
          case 'Unasked':
            return isListed(unasked, path) && answers.some((a) => a.path === path && a.answer === 'accept');
          case 'Twice':
            return isTwice(answers, path);
          case 'Moved':
            return answers.some((a) => a.path === path && (isMoved(listed, a) || isMoved(unasked, a)));
          case 'Wordless':
            return answers.some((a) => a.path === path && a.answer === 'decline' && !a.worded);
          case 'Unanswered':
            return acceptsByName(answers) && isListed(listed, path) && !answers.some((a) => a.path === path);
        }
      },
    },
  },
});

/** `fileAnswersRefused`'s type: why the answers given at a gate are refused, null where they are taken. */
export type FileAnswersRefusedOf = Implementation<typeof fileAnswersRefusedSpec>;

/** What the answers come to: each listed file accepted or declined, and each file only shown that was declined, at its content. */
export type FilesAnswered = { readonly accepted: readonly FileAt[]; readonly declined: readonly FileAt[] };

/** Whether the answers decline the file at `path`. */
const isDeclined = (answers: readonly FileAnswer[], path: string) => answers.some((a) => a.path === path && a.answer === 'decline');

const filesAnsweredSpec = spec<
  (listed: readonly FileOwed[], unasked: readonly FileOwed[], answers: readonly FileAnswer[]) => FilesAnswered
>({
  ensures: {
    aFileNotDeclinedIsAccepted: {
      description: 'Every listed file no answer declines is accepted, at the content it is listed at',
      condition: ({ input: [listed, , answers], output }) =>
        listed.every((f) => isDeclined(answers, f.path) || output.accepted.some((a) => oneContent(a, f))),
    },
    aFileDeclinedIsDeclined: {
      description: 'Every file listed or shown that an answer declines is declined, at the content it has there',
      condition: ({ input: [listed, unasked, answers], output }) =>
        listed.every((f) => !isDeclined(answers, f.path) || output.declined.some((d) => oneContent(d, f))) &&
        unasked.every((f) => !isDeclined(answers, f.path) || output.declined.some((d) => oneContent(d, f))),
    },
    noYesButOfAListedFile: {
      description: 'Nothing is accepted but a listed file at its listed content that no answer declines: never one only shown',
      condition: ({ input: [listed, , answers], output }) =>
        output.accepted.every((a) => !isDeclined(answers, a.path) && listed.some((f) => oneContent(f, a))),
    },
    noNoButOfADeclinedFile: {
      description: 'Nothing is declined but a file listed or shown, at the content it has there, that an answer declines',
      condition: ({ input: [listed, unasked, answers], output }) =>
        output.declined.every(
          (d) => isDeclined(answers, d.path) && (listed.some((f) => oneContent(f, d)) || unasked.some((f) => oneContent(f, d))),
        ),
    },
  },
});

/** `filesAnswered`'s type: each listed file accepted or declined by answers `fileAnswersRefused` took. */
export type FilesAnsweredOf = Implementation<typeof filesAnsweredSpec>;

/**
 * Where a gate of files stands, as a no to one of its files is judged: `done`, its step did its own work; `approved`, an approval of the
 * try stands; `holds`, it waits for a person; `handedOn`, a step after it is filed, or none follows it; `nextDone`, a step right after it
 * did its work, or none follows it.
 */
export type GateStands = {
  readonly done: boolean;
  readonly approved: boolean;
  readonly holds: boolean;
  readonly handedOn: boolean;
  readonly nextDone: boolean;
};

/**
 * Whether a gate takes a no now: `takes`; `not-done`, its step has not done its work; `approved`, the approval is to be taken back first;
 * or `gone-on`, the run went on past it.
 */
export type GateNo = 'takes' | 'not-done' | 'approved' | 'gone-on';

const gateNoSpec = spec<(gate: GateStands) => GateNo>({
  /** A gate approved holds nothing. */
  requires: ({ input: [gate] }) => !(gate.approved && gate.holds),
  ensures: {
    nothingBeforeItsStepIsDone: {
      description: 'A gate whose step has not done its work takes no answer, and says that',
      condition: ({ input: [gate], output }) => (output === 'not-done') === !gate.done,
    },
    aGateThatWaitsTakesIt: {
      description: 'A gate that waits for a person takes a no, whatever was filed after it before the branch moved',
      condition: ({ input: [gate], output }) => !(gate.done && gate.holds) || output === 'takes',
    },
    anApprovalIsTakenBackFirst: {
      description: 'An approval nothing was filed on is to be taken back before a no, and only such a one',
      condition: ({ input: [gate], output }) => (output === 'approved') === (gate.done && gate.approved && !gate.handedOn),
    },
    aGateThatHeldNothingTakesItUntilTheNextIsDone: {
      description: 'A gate that opened by itself takes a no while what comes right after it has not done its work, and none after',
      condition: ({ input: [gate], output }) =>
        !gate.done || gate.approved || gate.holds || output === (gate.nextDone ? 'gone-on' : 'takes'),
    },
    aYesHandedOnStands: {
      description: 'Once a step is filed on an approval, no file of it is declined',
      condition: ({ input: [gate], output }) => !(gate.done && gate.approved && gate.handedOn) || output === 'gone-on',
    },
  },
});

/** `gateNo`'s type: whether a gate of files takes a no now, or why it does not. */
export type GateNoOf = Implementation<typeof gateNoSpec>;

const approvalCoversSpec = spec<(owed: readonly FileAt[], accepted: readonly FileAt[]) => boolean>({
  ensures: {
    exactlyWhereEachContentOwedWasAccepted: {
      description:
        'An approval stands for what the gate lists now exactly where it accepted each file listed at the content it has now: a file changed since opens the gate again',
      condition: ({ input: [owed, accepted], output }) => output === owed.every((o) => accepted.some((a) => oneContent(a, o))),
    },
  },
});

/** `approvalCovers`'s type: whether an approval's accepted files cover those the gate lists after the branch moved. */
export type ApprovalCovers = Implementation<typeof approvalCoversSpec>;
