/**
 * The answers a person gives at a gate that asks a yes for files (src/facts/gateOwed.ts), before one press sends them all: which files
 * are still to be answered (`filesLeft`), which is shown after an answer (`fileNext`), what the press does then (`filesPress`), what it
 * sends (`filesSent`), and whether the viewer may answer at all (`mayAnswer`). Beside the files it asks about, a gate shows some as not
 * accepted (`unasked`): one of those takes a no and never a yes, and with nothing said of it is neither left to answer nor sent. A draft
 * is of a path at the content it was seen at, as the api's yes is, so one given before the branch moved answers nothing. Whether answers
 * are taken is the api's (`fileAnswersRefused`, packages/agent-orchestrator/contracts/gate-files.contract.ts). Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RoleSubject } from 'objects';

/** A file the gate lists, at the content it has on the branch: null for a removed one. */
export type FileListed = { readonly path: string; readonly content: string | null };

/** What a person said of a file, not sent yet: their answer at the content they saw, with their words, empty where they wrote none. */
export type FileDraft = FileListed & { readonly answer: 'accept' | 'decline'; readonly words: string };

/** Whether a draft is of a file as the gate lists it now. */
const isOf = (draft: FileDraft, file: FileListed) => draft.path === file.path && draft.content === file.content;

/** Whether a file has a draft that answers it so. */
const isSaid = (file: FileListed, drafts: readonly FileDraft[], answer: FileDraft['answer']) =>
  drafts.some((d) => isOf(d, file) && d.answer === answer);

/** Whether a file is still to be answered. */
const isLeft = (file: FileListed, drafts: readonly FileDraft[]) => !drafts.some((d) => isOf(d, file));

/** A path is listed once, and a person's last word on a path is the one kept. */
const once = (files: readonly FileListed[]) => files.every((f, i) => !files.some((g, j) => j !== i && g.path === f.path));

/** No path is both asked about and only shown. */
const apart = (listed: readonly FileListed[], unasked: readonly FileListed[]) =>
  listed.every((f) => !unasked.some((g) => g.path === f.path));

const filesLeftSpec = spec<(listed: readonly FileListed[], drafts: readonly FileDraft[]) => readonly FileListed[]>({
  requires: ({ input: [listed, drafts] }) => once(listed) && once(drafts),
  ensures: {
    everyUnansweredFileIsLeft: {
      description: 'Every listed file with no answer at the content it has now is still to be answered',
      condition: ({ input: [listed, drafts], output }) => listed.every((f) => !isLeft(f, drafts) || output.some((o) => o.path === f.path)),
    },
    onlyUnansweredFilesAreLeft: {
      description: 'Nothing is said to be left but a listed file with no answer at its content',
      condition: ({ input: [listed, drafts], output }) =>
        output.every((o) => isLeft(o, drafts) && listed.some((f) => f.path === o.path && f.content === o.content)),
    },
  },
});

/** `filesLeft`'s type: the files still to be answered, whose number is the count the gate says. */
export type FilesLeft = Implementation<typeof filesLeftSpec>;

const fileNextSpec = spec<(left: readonly boolean[], at: number) => number | null>({
  requires: ({ input: [left, at] }) => Number.isInteger(at) && at >= 0 && at < left.length,
  ensures: {
    noneOnlyWhereNoneIsLeft: {
      description: 'No file is next exactly where every file is answered',
      condition: ({ input: [left], output }) => (output === null) === left.every((l) => !l),
    },
    theNextIsLeft: {
      description: 'The file shown next is one still to be answered',
      condition: ({ input: [left], output }) => output === null || left.some((l, i) => i === output && l),
    },
    onwardFirst: {
      description: 'A file after the one answered is taken before any at or before it, and the nearest of them',
      condition: ({ input: [left, at], output }) => output === null || left.every((l, i) => !(l && i > at) || (output > at && output <= i)),
    },
    thenFromTheStart: {
      description: 'With none left after it, the first file left from the start is taken',
      condition: ({ input: [left, at], output }) => output === null || output > at || left.every((l, i) => !l || output <= i),
    },
  },
});

/** `fileNext`'s type: the index of the file shown once the one at `at` is answered, null where none is left. */
export type FileNext = Implementation<typeof fileNextSpec>;

/** What the gate's one press does of its files: nothing while one is left, approve, or send the work back. */
export type FilesPress = 'waits' | 'approve' | 'send-back';

const filesPressSpec = spec<(listed: readonly FileListed[], unasked: readonly FileListed[], drafts: readonly FileDraft[]) => FilesPress>({
  requires: ({ input: [listed, unasked, drafts] }) => once(listed) && once(unasked) && once(drafts) && apart(listed, unasked),
  ensures: {
    waitsWhileOneIsLeft: {
      description: 'The press waits exactly while a file asked about has no answer at its content: one only shown never makes it wait',
      condition: ({ input: [listed, , drafts], output }) => (output === 'waits') === listed.some((f) => isLeft(f, drafts)),
    },
    approvesOnlyWhatIsAllAccepted: {
      description:
        'The press approves exactly where each file asked about is accepted at its content and no file only shown is declined, as where none is listed',
      condition: ({ input: [listed, unasked, drafts], output }) =>
        (output === 'approve') === (listed.every((f) => isSaid(f, drafts, 'accept')) && !unasked.some((f) => isSaid(f, drafts, 'decline'))),
    },
  },
});

/** `filesPress`'s type. */
export type FilesPressOf = Implementation<typeof filesPressSpec>;

const filesSentSpec = spec<
  (listed: readonly FileListed[], unasked: readonly FileListed[], drafts: readonly FileDraft[]) => readonly FileDraft[]
>({
  requires: ({ input: [listed, unasked, drafts] }) => once(listed) && once(unasked) && once(drafts) && apart(listed, unasked),
  ensures: {
    everyFileAskedAboutIsAnswered: {
      description: 'Each file asked about is answered at the content it is listed at',
      condition: ({ input: [listed], output }) => listed.every((f) => output.some((o) => isOf(o, f))),
    },
    noFileIsAnsweredTwice: {
      description: 'No path is sent more than one answer',
      condition: ({ output }) => once(output),
    },
    aShownFileIsSentOnlyDeclined: {
      description: 'A file only shown is sent exactly where the person declined it at that content, and then as a no',
      condition: ({ input: [, unasked, drafts], output }) =>
        unasked.every((f) => output.some((o) => isOf(o, f)) === isSaid(f, drafts, 'decline')) &&
        output.every((o) => !unasked.some((f) => isOf(o, f)) || o.answer === 'decline'),
    },
    nothingElseIsSent: {
      description: 'Every answer sent is of a file the gate asks about or shows',
      condition: ({ input: [listed, unasked], output }) =>
        output.every((o) => listed.some((f) => isOf(o, f)) || unasked.some((f) => isOf(o, f))),
    },
    acceptedOnlyByAYes: {
      description: 'A file asked about is sent as accepted only where the person accepted it at that content: one left out is a no',
      condition: ({ input: [listed, , drafts], output }) =>
        output.every((o) => !listed.some((f) => isOf(o, f)) || (o.answer === 'accept') === isSaid(o, drafts, 'accept')),
    },
    declinedWithItsWords: {
      description: 'A declined file is sent with the words written for it, and one never answered with none',
      condition: ({ input: [, , drafts], output }) =>
        output.every(
          (o) =>
            o.answer === 'accept' ||
            (isLeft(o, drafts) ? o.words === '' : drafts.some((d) => isOf(d, o) && d.answer === 'decline' && d.words === o.words)),
        ),
    },
    acceptedWithNoWords: {
      description: 'An accepted file is sent with no words',
      condition: ({ output }) => output.every((o) => o.answer === 'decline' || o.words === ''),
    },
  },
});

/**
 * `filesSent`'s type: the answer of each file asked about and each no to one only shown, sent by the press, or by Send back, which
 * declines what is asked about and not accepted.
 */
export type FilesSent = Implementation<typeof filesSentSpec>;

/** Whether the viewer may answer a gate: `unread` while who they are is not known yet, when nothing to press is drawn. */
export type MayAnswer = 'yes' | 'no' | 'unread';

/** Whether a holder may be the viewer: a user by name; a group may hold them, which only the api can say. */
const mayBe = (one: RoleSubject, me: string) => one.kind === 'Group' || (one.kind === 'User' && one.name === me);

const mayAnswerSpec = spec<(holders: readonly RoleSubject[] | null, me: string | null) => MayAnswer>({
  ensures: {
    aGateWithNoHoldersSaidIsTheApis: {
      description: 'Where the gate names no role, or the read does not say who holds it, the answer is offered and the api judges it',
      condition: ({ input: [holders], output }) => holders !== null || output === 'yes',
    },
    unreadOnlyWhileTheViewerIs: {
      description: 'Of a role whose holders are read, nothing is known exactly while the viewer is not',
      condition: ({ input: [holders, me], output }) => (output === 'unread') === (holders !== null && me === null),
    },
    refusedExactlyToWhoCannotHoldIt: {
      description: 'A known viewer is refused exactly where no holder can be them',
      condition: ({ input: [holders, me], output }) =>
        holders === null || me === null || (output === 'no') === !holders.some((one) => mayBe(one, me)),
    },
  },
});

/** `mayAnswer`'s type. */
export type MayAnswerOf = Implementation<typeof mayAnswerSpec>;
