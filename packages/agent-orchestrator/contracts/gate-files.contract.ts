/**
 * A gate that asks a yes for each file a run's branch changes (agent-orchestrator, src/gate-files/gate-files.ts), as GitHub's required
 * reviewers by path hold a pull request. The gate names path globs and which changes need a yes; the files are the branch's, read by the
 * run's place against the base, never a closeout's word. A yes belongs to a path and the content it had, a removal being a content of its
 * own (`null`), and it is kept for the run, so a file is asked about again only once its content is another.
 *
 * Four decisions: which files are still owed a yes (`filesOwed`), whose emptiness is what lets a gate hold nothing; whether the answers
 * given are taken (`fileAnswersRefused`); what they come to, file by file (`filesAnswered`); and whether an approval still covers what the
 * gate lists once the branch moved under it (`approvalCovers`), since content changed after a yes must not go on as accepted. Whether a
 * glob names a path is read before (`matches`, src/branches/branches.ts) and handed in as `named`. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How a file differs from the base: a renamed file is one removed and one added, and a file that changed its type is modified. */
export type GateFileChange = 'modified' | 'removed' | 'added';

/** A file at a content: its path from the repository's root, and what names the content alone, null for a file that is gone. */
export type FileAt = { readonly path: string; readonly content: string | null };

/** A file the gate lists: what changed of it, at the content it has on the branch. */
export type FileOwed = FileAt & { readonly change: GateFileChange };

/** A file the branch changed, and whether a path glob of the gate names it. */
export type FileChanged = FileOwed & { readonly named: boolean };

/** What a gate asks, as `gate: { files: { paths, changes } }` says it. */
export type GateFiles = { readonly paths: readonly string[]; readonly changes: readonly GateFileChange[] };

/**
 * What a pass read of the files a gate asks about, on the record of the gated step: the task it was read for, the commit of the base the
 * branch left and the commit of the branch, and each file owed a yes there.
 */
export type GateFilesRead = {
  readonly taskId: string;
  readonly base: string;
  readonly head: string;
  readonly owed: readonly FileOwed[];
};

/** Whether two say one file at one content. */
const oneContent = (a: FileAt, b: FileAt) => a.path === b.path && a.content === b.content;

/** Whether the gate asks about this change of this file, accepted or not. */
const asksOf = (file: FileChanged, changes: readonly GateFileChange[]) => file.named && changes.includes(file.change);

const filesOwedSpec = spec<
  (changed: readonly FileChanged[], changes: readonly GateFileChange[], accepted: readonly FileAt[]) => readonly FileOwed[]
>({
  ensures: {
    everyFileAskedAndNotAcceptedIsOwed: {
      description: 'Every file the branch changed that the gate asks about and nobody accepted at its present content is listed',
      condition: ({ input: [changed, changes, accepted], output }) =>
        changed.every(
          (c) =>
            !asksOf(c, changes) || accepted.some((a) => oneContent(a, c)) || output.some((o) => oneContent(o, c) && o.change === c.change),
        ),
    },
    anAcceptedContentIsNotAskedAgain: {
      description: 'No file is listed at a content already accepted',
      condition: ({ input: [, , accepted], output }) => output.every((o) => !accepted.some((a) => oneContent(a, o))),
    },
    onlyWhatTheBranchChangedAndTheGateAsks: {
      description: 'Each file listed is one the branch changed, under a path the gate names and by a change it asks about',
      condition: ({ input: [changed, changes], output }) =>
        output.every((o) => changed.some((c) => asksOf(c, changes) && oneContent(c, o) && c.change === o.change)),
    },
  },
});

/** `filesOwed`'s type: the files of a branch still owed a yes, none where the gate holds nothing. */
export type FilesOwed = Implementation<typeof filesOwedSpec>;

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
 * Why answers are refused, and the file it is about: `Unlisted`, no file the gate lists; `Twice`, answered more than once; `Moved`, given
 * for a content the file no longer has; `Wordless`, declined with no words; `Unanswered`, left out where others are accepted by name.
 */
export type FileAnswersRefused = { readonly reason: 'Unlisted' | 'Twice' | 'Moved' | 'Wordless' | 'Unanswered'; readonly path: string };

/** Whether an answer names a file the gate lists. */
const isListed = (listed: readonly FileOwed[], path: string) => listed.some((f) => f.path === path);

/** Whether two answers name `path`. */
const isTwice = (answers: readonly FileAnswer[], path: string) =>
  answers.some((a, i) => a.path === path && answers.some((b, j) => j !== i && b.path === path));

/** Whether an answer was given for a content the listed file has not. */
const isMoved = (listed: readonly FileOwed[], a: FileAnswer) =>
  a.content !== undefined && listed.some((f) => f.path === a.path && f.content !== a.content);

/** Whether the answers accept a file by name, which leaves no other unsaid. */
const acceptsByName = (answers: readonly FileAnswer[]) => answers.some((a) => a.answer === 'accept');

const fileAnswersRefusedSpec = spec<(listed: readonly FileOwed[], answers: readonly FileAnswer[]) => FileAnswersRefused | null>({
  /** A gate lists a path once: a branch has one content at a path. */
  requires: ({ input: [listed] }) => listed.every((f, i) => !listed.some((g, j) => j !== i && g.path === f.path)),
  /** Where several answers are wrong, which is said first is the code's choice: every one is refused, and each reason given is so. */
  open: ['output.reason', 'output.path'],
  ensures: {
    noAnswerTakesTheGateWhole: {
      description: 'An approval that names no file is taken: it is a yes to each file listed',
      condition: ({ input: [, answers], output }) => answers.length > 0 || output === null,
    },
    takenOnlyWhereEachAnswerStands: {
      description: 'Answers are taken only where each names a listed file, at the content it has where one is given, a decline with words',
      condition: ({ input: [listed, answers], output }) =>
        output !== null || answers.every((a) => isListed(listed, a.path) && !isMoved(listed, a) && (a.answer === 'accept' || a.worded)),
    },
    takenOnlyWhereEachFileIsAnsweredOnce: {
      description: 'Answers are taken only where no file is answered twice',
      condition: ({ input: [, answers], output }) => output !== null || answers.every((a) => !isTwice(answers, a.path)),
    },
    aYesByNameLeavesNoneUnsaid: {
      description: 'Where a file is accepted by name, answers are taken only once every listed file is answered: silence is then no yes',
      condition: ({ input: [listed, answers], output }) =>
        output !== null || !acceptsByName(answers) || listed.every((f) => answers.some((a) => a.path === f.path)),
    },
    eachReasonIsSo: {
      description: 'What a refusal says of the file it names is so',
      condition: ({ input: [listed, answers], output }) => {
        if (output === null) return true;
        const { reason, path } = output;
        switch (reason) {
          case 'Unlisted':
            return !isListed(listed, path) && answers.some((a) => a.path === path);
          case 'Twice':
            return isTwice(answers, path);
          case 'Moved':
            return answers.some((a) => a.path === path && isMoved(listed, a));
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

/** What the answers come to: each listed file accepted or declined, at the content it is listed at. */
export type FilesAnswered = { readonly accepted: readonly FileAt[]; readonly declined: readonly FileAt[] };

/** Whether the answers decline the file at `path`. */
const isDeclined = (answers: readonly FileAnswer[], path: string) => answers.some((a) => a.path === path && a.answer === 'decline');

const filesAnsweredSpec = spec<(listed: readonly FileOwed[], answers: readonly FileAnswer[]) => FilesAnswered>({
  ensures: {
    aFileNotDeclinedIsAccepted: {
      description: 'Every listed file no answer declines is accepted, at the content it is listed at',
      condition: ({ input: [listed, answers], output }) =>
        listed.every((f) => isDeclined(answers, f.path) || output.accepted.some((a) => oneContent(a, f))),
    },
    aFileDeclinedIsDeclined: {
      description: 'Every listed file an answer declines is declined, at the content it is listed at',
      condition: ({ input: [listed, answers], output }) =>
        listed.every((f) => !isDeclined(answers, f.path) || output.declined.some((d) => oneContent(d, f))),
    },
    noYesButOfAListedFile: {
      description: 'Nothing is accepted but a listed file at its listed content that no answer declines',
      condition: ({ input: [listed, answers], output }) =>
        output.accepted.every((a) => !isDeclined(answers, a.path) && listed.some((f) => oneContent(f, a))),
    },
    noNoButOfADeclinedFile: {
      description: 'Nothing is declined but a listed file at its listed content that an answer declines',
      condition: ({ input: [listed, answers], output }) =>
        output.declined.every((d) => isDeclined(answers, d.path) && listed.some((f) => oneContent(f, d))),
    },
  },
});

/** `filesAnswered`'s type: each listed file accepted or declined by answers `fileAnswersRefused` took. */
export type FilesAnsweredOf = Implementation<typeof filesAnsweredSpec>;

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
