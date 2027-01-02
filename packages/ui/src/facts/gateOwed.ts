/**
 * The answers a person gives at a gate that asks a yes for files, before its press sends them together: which files are left
 * (`filesLeft`), which is shown after an answer (`fileNext`), what the press does (`filesPress`) and sends (`filesSent`), and whether the
 * viewer may answer (`mayAnswer`), each proved by `contracts/gate-owed.contract.ts`; then how the gate's list is handed to the frame
 * (`owedFiles`) and its answers to the api (`filesBody`). Pure.
 */
import type { FilesAnswered, RunApprove, RunStepStatus } from 'objects';
import type {
  FileDraft,
  FileListed,
  FileNext,
  FilesLeft,
  FilesPressOf,
  FilesSent,
  MayAnswerOf,
} from '../../contracts/gate-owed.contract.ts';
import type { Frozen } from './frozen.ts';

export type { FileDraft, FilesPress, MayAnswer } from '../../contracts/gate-owed.contract.ts';

/** The files a gate lists, and why they are not read, as the step's gate serves them. */
export type OwedFiles = Frozen<NonNullable<NonNullable<RunStepStatus['gate']>['files']>>;

/** A person's yes or no to a file, in a word. */
export const ANSWERED = { accept: 'Accepted', decline: 'Declined' } as const;

/** A file a gate lists. */
export type OwedFile = OwedFiles['items'][number];

/**
 * What the person said of a file at the content the gate lists it at, undefined where nothing.
 * @param file The file, as the gate lists it.
 * @param drafts What the person said so far.
 */
export const draftOf = (file: FileListed, drafts: readonly FileDraft[]) =>
  drafts.find((d) => d.path === file.path && d.content === file.content);

/**
 * The files still to be answered: each the gate lists with no answer at the content it has now.
 * @param listed The files the gate lists.
 * @param drafts What the person said so far.
 */
export const filesLeft: FilesLeft = (listed, drafts) =>
  listed.filter((f) => !drafts.some((d) => d.path === f.path && d.content === f.content));

/**
 * The file shown once one is answered: the nearest left after it, else the first left, null where none is.
 * @param left Whether each file is still to be answered, in the order drawn.
 * @param at The index of the one answered.
 */
export const fileNext: FileNext = (left, at) => {
  const onward = left.findIndex((l, i) => l && i > at);
  if (onward !== -1) return onward;
  const first = left.findIndex((l) => l);
  return first === -1 ? null : first;
};

/**
 * What the gate's press does of its files: it waits while one asked about is left, approves where all of them are accepted and none only
 * shown is declined, and sends back else.
 * @param listed The files the gate asks about.
 * @param unasked The files it shows as not accepted.
 * @param drafts What the person said so far.
 */
export const filesPress: FilesPressOf = (listed, unasked, drafts) => {
  const said = (f: FileListed, answer: FileDraft['answer']) =>
    drafts.some((d) => d.path === f.path && d.content === f.content && d.answer === answer);
  if (listed.some((f) => !said(f, 'accept') && !said(f, 'decline'))) return 'waits';
  return listed.every((f) => said(f, 'accept')) && !unasked.some((f) => said(f, 'decline')) ? 'approve' : 'send-back';
};

/**
 * What is sent of the files: an answer to each asked about, one never answered as a no, and the no to each only shown that was declined.
 * @param listed The files the gate asks about.
 * @param unasked The files it shows as not accepted.
 * @param drafts What the person said so far.
 */
export const filesSent: FilesSent = (listed, unasked, drafts) => {
  const noOf = (f: FileListed) => ({
    path: f.path,
    content: f.content,
    answer: 'decline' as const,
    words: draftOf(f, drafts)?.words ?? '',
  });
  return [
    ...listed.map((f) =>
      draftOf(f, drafts)?.answer === 'accept' ? { path: f.path, content: f.content, answer: 'accept' as const, words: '' } : noOf(f),
    ),
    ...unasked.filter((f) => draftOf(f, drafts)?.answer === 'decline').map(noOf),
  ];
};

/**
 * Whether the viewer may answer the gate, as far as the board can tell: a group may hold them, which only the api can say.
 * @param holders Who holds the gate's role, null where it names none or the read does not say.
 * @param me The viewer's name, null while it is not read.
 */
export const mayAnswer: MayAnswerOf = (holders, me) => {
  if (holders === null) return 'yes';
  if (me === null) return 'unread';
  return holders.some((one) => one.kind === 'Group' || (one.kind === 'User' && one.name === me)) ? 'yes' : 'no';
};

/** The word of how the branch changed a file: a modified one is shown beside its before, and needs none. */
const MARKS = { modified: undefined, removed: 'Removed', added: 'New' } as const;

/**
 * The gate's files as `filesShown` takes a step's: a modified one with its before, a removed one as it was, an added one as it is, each
 * with the sentence a step said of it and the word of how it changed, where there is one.
 * @param items The files the gate lists, or those of an answer it was given.
 */
export const owedFiles = (items: readonly Pick<OwedFile, 'path' | 'change' | 'kind' | 'before' | 'after' | 'says'>[]) =>
  items.flatMap(({ path, change, kind, before, after, says }) => {
    const url = after ?? before;
    if (url === null) return [];
    const mark = MARKS[change];
    return [
      {
        path,
        relativePath: path,
        name: path,
        url,
        kind,
        ...(says === undefined ? {} : { says }),
        ...(mark === undefined ? {} : { mark }),
        ...(change === 'modified' && before !== null ? { before: { path, url: before } } : {}),
      },
    ];
  });

/**
 * The answers as the api takes them, each with the content it is for and its words where any were written.
 * @param sent What is sent of the files (`filesSent`).
 */
export const filesBody = (sent: readonly FileDraft[]) =>
  sent.map(({ path, content, answer, words }) => ({
    path,
    content,
    answer,
    ...(words.trim() ? { message: words } : {}),
  })) satisfies RunApprove['files'];

/** What a person said of a gate's files so far: the answers given, and the declines whose words are still being written. */
export type FileAnswers = { drafts: readonly FileDraft[]; writing: readonly FileDraft[] };

/**
 * The answers that stand: a file whose words are still being written is unanswered until they are given, whatever was said of it before.
 * @param answers What the person said so far.
 */
export const answersStanding = (answers: FileAnswers) =>
  answers.drafts.filter((one) => !answers.writing.some((open) => open.path === one.path && open.content === one.content));

/** A file a gate asked about, with the answer it got: who gave it, when and whose decision it was, and the words of a no. */
export type AnsweredFile = ReturnType<typeof owedFiles>[number] & {
  readonly said: Frozen<Pick<FilesAnswered, 'at' | 'actor' | 'decided'>> & {
    readonly answer: FileDraft['answer'];
    readonly words: string | null;
  };
};

/**
 * The files left that no words are being written for.
 * @param items The files the gate lists.
 * @param answers What the person said so far.
 */
export const freeOf = (items: readonly OwedFile[], answers: FileAnswers) =>
  filesLeft(items, answersStanding(answers)).filter((file) => draftOf(file as OwedFile, answers.writing) === undefined) as OwedFile[];

/**
 * What was said of the files once every one free to answer is accepted: those already answered, and those whose words are being written, as
 * they are.
 * @param items The files the gate lists.
 * @param answers What the person said so far.
 */
export const allAccepted = (items: readonly OwedFile[], answers: FileAnswers) => {
  const yes = freeOf(items, answers).map(({ path, content }) => ({ path, content, answer: 'accept' as const, words: '' }));
  return { drafts: [...answers.drafts.filter((d) => !yes.some((y) => y.path === d.path)), ...yes], writing: answers.writing };
};
