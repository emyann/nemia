/**
 * A gate that asks a yes for each file a run's branch changes (`gate: { files: { paths, changes, added } }`): which files are still owed
 * one (`filesOwed`) and which are only shown as not accepted (`filesUnasked`), whether answers are taken (`fileAnswersRefused`) and what
 * they come to (`filesAnswered`), whether the gate takes a no now (`gateNo`), whether an approval still covers the branch
 * (`approvalCovers`), each proved by `contracts/gate-files.contract.ts`; whether one of them may be read at a commit (`gateFileAsked`,
 * proved by `contracts/gate-file-asked.contract.ts`); the answers it was given, each kept once (`answersKept`, proved
 * by `contracts/files-answered.contract.ts`); and what follows of them on a run: when the gate holds nothing (`noFileOwed`), the branch
 * it reads (`gateBranchOf`), the loop its no goes to (`loopBefore`), the yeses and the answers kept (`filesKept`, `approvalsKept`), the
 * list as it is served (`gateFilesServed`), what a step said of each (`fileSaysOf`), and the answers of a try as they are
 * (`filesAnsweredServed`). Its reads and writes are `gate-files.verb.ts`'s, `gate-file.verb.ts`'s and `answers.verb.ts`'s. Pure.
 */
import type {
  ApprovalCovers,
  FileAnswersRefused,
  FileAnswersRefusedOf,
  FileAt,
  FileChanged,
  FileOwed,
  FilesAnsweredOf,
  FilesOwed,
  FilesUnasked,
  GateFileChange,
  GateFilesRead,
  GateNoOf,
} from '../../contracts/gate-files.contract.ts';
import type { Actor, Decided } from 'objects';
import { tryOf, type Approval, type Run, type StepRecord } from '../record/record.ts';
import type { Closeout } from '../closeout/index.ts';
import type { StepSpec } from '../step/step.ts';
import { downstreamOf } from '../workspace/index.ts';
import { typeOf } from '../resource/index.ts';
import type { FilesListed, GateFileAskedOf } from '../../contracts/gate-file-asked.contract.ts';
import type { AnswerMark, AnswersKept, FilesAnswer } from '../../contracts/files-answered.contract.ts';

/** Whether the gate asks about a file: as its paths and changes say, as an added file under its globs for those, or once declined. */
const isAskedAbout = (file: FileChanged, changes: readonly GateFileChange[], declined: readonly string[]) =>
  (file.named && (changes.includes(file.change) || declined.includes(file.path))) || (file.namedAdded && file.change === 'added');

/** Whether a file was accepted at the content it has. */
const isAcceptedIn = (file: FileAt, accepted: readonly FileAt[]) =>
  accepted.some((a) => a.path === file.path && a.content === file.content);

/** A file the branch changed, as a gate lists it. */
const listedOf = ({ path, content, change }: FileChanged) => ({ path, content, change });

/**
 * The files of a branch still owed a yes: each it changed that the gate asks about, at no content accepted.
 * @param changed The files the branch changed, each with whether the gate names its path, and as an added file.
 * @param changes The changes the gate asks about.
 * @param accepted The files accepted so far, each at its content.
 * @param declined The paths a person declined in the run, asked about whatever changed of them.
 */
export const filesOwed: FilesOwed = (changed, changes, accepted, declined) =>
  changed.filter((c) => isAskedAbout(c, changes, declined) && !isAcceptedIn(c, accepted)).map(listedOf);

/**
 * The files of a branch the gate names and does not ask about, shown as not accepted: none a person accepted at its content.
 * @param changed The files the branch changed, each with whether the gate names its path, and as an added file.
 * @param changes The changes the gate asks about.
 * @param accepted The files accepted so far, each at its content.
 * @param declined The paths a person declined in the run, which the gate asks about instead.
 */
export const filesUnasked: FilesUnasked = (changed, changes, accepted, declined) =>
  changed.filter((c) => c.named && !isAskedAbout(c, changes, declined) && !isAcceptedIn(c, accepted)).map(listedOf);

/**
 * Why the answers given at a gate are refused, and the file it is about: null where they are taken.
 * @param listed The files the gate asks about.
 * @param unasked The files it shows as not accepted, which take a no and never a yes.
 * @param answers The answers given, each to a path.
 */
export const fileAnswersRefused: FileAnswersRefusedOf = (listed, unasked, answers) => {
  const refused = (reason: FileAnswersRefused['reason'], at: { readonly path: string }) => ({ reason, path: at.path });
  const names = (files: readonly FileAt[], a: { readonly path: string }) => files.some((f) => f.path === a.path);
  const unlisted = answers.find((a) => !names(listed, a) && !names(unasked, a));
  if (unlisted !== undefined) return refused('Unlisted', unlisted);
  const accepted = answers.find((a) => a.answer === 'accept' && names(unasked, a));
  if (accepted !== undefined) return refused('Unasked', accepted);
  const twice = answers.find((a, i) => answers.some((b, j) => j !== i && b.path === a.path));
  if (twice !== undefined) return refused('Twice', twice);
  const movedIn = (files: readonly FileOwed[]) =>
    answers.find((a) => a.content !== undefined && files.some((f) => f.path === a.path && f.content !== a.content));
  const moved = movedIn(listed) ?? movedIn(unasked);
  if (moved !== undefined) return refused('Moved', moved);
  const wordless = answers.find((a) => a.answer === 'decline' && !a.worded);
  if (wordless !== undefined) return refused('Wordless', wordless);
  if (!answers.some((a) => a.answer === 'accept')) return null;
  const unanswered = listed.find((f) => !answers.some((a) => a.path === f.path));
  return unanswered === undefined ? null : refused('Unanswered', unanswered);
};

/**
 * What answers taken come to: each file asked about declined where one declines it, accepted else, and each only shown that one declines.
 * @param listed The files the gate asks about.
 * @param unasked The files it shows as not accepted.
 * @param answers The answers given, each to a path.
 */
export const filesAnswered: FilesAnsweredOf = (listed, unasked, answers) => {
  const declines = (path: string) => answers.some((a) => a.path === path && a.answer === 'decline');
  const at = (f: FileAt) => ({ path: f.path, content: f.content });
  return {
    accepted: listed.filter((f) => !declines(f.path)).map(at),
    declined: [...listed.filter((f) => declines(f.path)).map(at), ...unasked.filter((f) => declines(f.path)).map(at)],
  };
};

/**
 * Whether a gate takes a no now, or why it does not.
 * @param gate Where the gate stands.
 */
export const gateNo: GateNoOf = (gate) => {
  if (!gate.done) return 'not-done';
  if (gate.holds) return 'takes';
  if (gate.approved) return gate.handedOn ? 'gone-on' : 'approved';
  return gate.nextDone ? 'gone-on' : 'takes';
};

/**
 * Whether an approval covers what its gate lists now: each file owed was accepted at the content it has now.
 * @param owed The files the gate lists.
 * @param accepted The files the approval accepted.
 */
export const approvalCovers: ApprovalCovers = (owed, accepted) =>
  owed.every((o) => accepted.some((a) => a.path === o.path && a.content === o.content));

/**
 * Whether one file may be read at a commit for a person who compares what a branch changed: only one a list names, at the base or at the
 * branch as that list was read.
 * @param lists The lists: a gate's, the one it asks about now and the one of each answer (`filesListsOf`); or one for each branch of a
 * run's result, the pictures it changed (`CHANGED_FILE`).
 * @param path The file's path from the repository's root.
 * @param at The commit it is asked at.
 */
export const gateFileAsked: GateFileAskedOf = (lists, path, at) => {
  if (lists.length === 0) return 'unread';
  const naming = lists.filter((list) => list.paths.some((p) => p === path));
  if (naming.length === 0) return 'unlisted';
  return naming.some((list) => at === list.base || at === list.head) ? 'asked' : 'moved';
};

/**
 * The answers kept on a step once one more is met, oldest first: at its end, and once however often a pass meets it.
 * @param kept The answers kept so far.
 * @param answer The answer met.
 */
export const answersKept: AnswersKept = (kept, answer) =>
  kept.some((k) => k.try === answer.try && k.at === answer.at) ? kept : [...kept, answer];

/**
 * Whether the gate of `step` asks a yes for files alone and none is owed one: a pass read them for the task the step is on, and each is
 * accepted at its content, or the branch changed none. Such a gate holds nothing. One a run was started with (`nemia start --gate`) asks
 * for the whole closeout besides, and holds.
 * @param step The gated step: its name, and the files its gate asks about.
 * @param run The run's record: the gates it was started with, and what was read of the step's files.
 */
export function noFileOwed(step: Pick<StepSpec, 'name' | 'gateFiles'>, run: Pick<Run, 'gates' | 'steps'>) {
  if (step.gateFiles === undefined || (run.gates ?? []).includes(step.name)) return false;
  const record = run.steps[step.name];
  return record?.gateFiles !== undefined && record.gateFiles.taskId === record.taskId && record.gateFiles.owed.length === 0;
}

/**
 * What a pass read of the files of the task the step is on, undefined where none has read them for it.
 * @param record The gated step's record.
 */
export const filesReadOf = (record: StepRecord | undefined) =>
  record?.gateFiles !== undefined && record.gateFiles.taskId === record.taskId ? record.gateFiles : undefined;

/**
 * The looping step whose loop made the work a step after it is gated on: the last one before it, in the workflow's order. A no at the
 * gate goes to its target. Undefined where no loop stands before the step.
 * @param steps The workflow's steps, in their order.
 * @param name The gated step.
 */
export const loopBefore = (steps: readonly StepSpec[], name: string) =>
  steps.filter((s) => s.loop !== undefined && s.name !== name && downstreamOf(steps, s.name).has(name)).at(-1);

/**
 * The branch whose files a gate asks about: the step's own, or, for one that has none (a wait node with no workspace before it, a command
 * filed before commands kept theirs), that of the nearest step before it, by first parents, that has one. Undefined where none has.
 * @param steps The workflow's steps.
 * @param run The run's record.
 * @param step The gated step.
 */
export function gateBranchOf(steps: readonly StepSpec[], run: Run, step: StepSpec) {
  for (let at: StepSpec | undefined = step; at !== undefined;) {
    const branch = run.steps[at.name]?.branch;
    if (branch !== undefined) return branch;
    const [parent]: readonly string[] = at.after;
    at = steps.find((s) => s.name === parent);
  }
  return undefined;
}

/**
 * The branches a run's gates of files read, each once: a tip of one that moves asks its gate again.
 * @param steps The workflow's steps.
 * @param run The run's record.
 */
export const gateBranches = (steps: readonly StepSpec[], run: Run) => [
  ...new Set(steps.flatMap((s) => (s.gateFiles !== undefined && run.steps[s.name]?.taskId ? (gateBranchOf(steps, run, s) ?? []) : []))),
];

/**
 * The branches whose merge lands the files of a gate: the one it reads, and those of the steps after it, whose work holds it.
 * @param steps The workflow's steps.
 * @param run The run's record.
 * @param step The gated step.
 */
export function landingBranches(steps: readonly StepSpec[], run: Run, step: StepSpec) {
  const own = gateBranchOf(steps, run, step);
  const found = new Set<string>(own === undefined ? [] : [own]);
  const past = new Set([step.name]);
  for (const name of past) for (const next of steps) if (next.after.includes(name)) past.add(next.name);
  for (const name of past) {
    const branch = run.steps[name]?.branch;
    if (branch !== undefined) found.add(branch);
  }
  return [...found];
}

/** The files of `kept` and those of `more` it does not hold at that content. */
const filesJoined = (kept: readonly FileAt[], more: readonly FileAt[]) => [
  ...kept,
  ...more.filter((f) => !kept.some((k) => k.path === f.path && k.content === f.content)).map((f) => ({ path: f.path, content: f.content })),
];

/** A step's record with one more answer of its gate kept; the same record where none is given. */
const withAnswer = (record: StepRecord, answer: FilesAnswer | undefined) =>
  answer === undefined ? record : { ...record, filesAnswered: answersKept(record.filesAnswered ?? [], answer) };

/**
 * A step's record with files accepted for good: beside those it kept, and off the list of those still owed; and with the answer they came
 * in kept beside them, whatever it says of each file.
 * @param was The gated step's record.
 * @param accepted The files accepted, each at its content.
 * @param answer The answer whole, undefined where none was written.
 */
export function filesKept(was: StepRecord, accepted: readonly FileAt[], answer: FilesAnswer | undefined) {
  const record = withAnswer(was, answer);
  if (accepted.length === 0) return record;
  const kept = filesJoined(record.filesAccepted ?? [], accepted);
  const read = record.gateFiles;
  const owed = read?.owed.filter((o) => !kept.some((k) => k.path === o.path && k.content === o.content));
  return {
    ...record,
    filesAccepted: kept,
    ...(read === undefined || owed === undefined ? {} : { gateFiles: { ...read, owed } }),
  } satisfies StepRecord as StepRecord;
}

/**
 * Whether the approval of the try a step is on no longer covers the files its gate lists: the branch moved after the yes, and the gate
 * asks again. Never of a gate that asks about no file.
 * @param run The run's record.
 * @param approval The approval.
 */
export function approvalOutrun(run: Run, approval: Approval) {
  const read = filesReadOf(run.steps[approval.step]);
  return approval.try === tryOf(run, approval.step) && read !== undefined && !approvalCovers(read.owed, approval.files ?? []);
}

/**
 * The run's steps once approvals are spent: the files each accepted, and its answer, kept on its step, so they outlive the approval. The
 * same object where none accepted a file.
 * @param run The run's record.
 * @param spent The approvals that are over.
 */
export function approvalsKept(run: Run, spent: readonly Approval[]) {
  let steps = run.steps;
  for (const { step, files, filesAnswer } of spent) {
    const record = steps[step];
    if (record !== undefined && files?.length) steps = { ...steps, [step]: filesKept(record, files, filesAnswer) };
  }
  return steps;
}

/**
 * The paths a person declined at a step's gate in the run, which it asks about from then on.
 * @param record The gated step's record.
 */
export const declinedOf = (record: StepRecord) => [
  ...new Set((record.filesAnswered ?? []).flatMap((a) => a.files.filter((f) => f.answer === 'decline').map((f) => f.path))),
];

/**
 * What a gate asks about, as one word the record keeps: a workflow refreshed to others is read again.
 * @param step The gated step.
 */
export const gateAsked = (step: Pick<StepSpec, 'gateFiles'>) =>
  JSON.stringify([step.gateFiles?.paths ?? [], step.gateFiles?.changes ?? [], step.gateFiles?.added ?? []]);

/** The most files shown as not accepted that a step's record keeps, each of which can be declined; the rest are counted. */
const UNASKED_MOST = 100;

/**
 * The files shown as not accepted as a step's record keeps them: the first hundred, and how many more there are.
 * @param unasked The files the gate names and does not ask about (`filesUnasked`).
 */
export const unaskedKept = (unasked: readonly FileOwed[]) => ({
  unasked: unasked.slice(0, UNASKED_MOST),
  ...(unasked.length > UNASKED_MOST ? { unaskedMore: unasked.length - UNASKED_MOST } : {}),
});

/** A file declined, with what is wrong with it where words of its own came with it. */
export type FileDeclined = FileAt & { readonly message?: string };

/** What was said of a gate's files before it, a sentence by path. */
type FileSays = ReadonlyMap<string, string>;

/**
 * What the steps up to a gate said of the files they handed on, by path: of the gated step and every one before it, in the workflow's
 * order, the last sentence said. A file is known by its path from the repository's root, exactly as its step wrote it.
 * @param steps The run's steps, in the workflow's order.
 * @param gate The gated step's name.
 * @param closeoutOf The closeout of a step by its name, an error where it did not read, or undefined where it has none.
 */
export const fileSaysOf = (
  steps: readonly StepSpec[],
  gate: string,
  closeoutOf: (step: string) => Closeout | { error: string } | undefined,
) =>
  new Map(
    steps
      .filter((s) => s.name === gate || downstreamOf(steps, s.name).has(gate))
      .flatMap((s) => {
        const closeout = closeoutOf(s.name);
        if (closeout === undefined || 'error' in closeout) return [];
        return closeout.artifacts.flatMap(({ path, says }) => (says ? [[path, says] as const] : []));
      }),
  ) satisfies FileSays;

/**
 * What an answer is given with: which try it is for, when, the words for the whole, who and whose decision it was, each where there is
 * one, and what was said of its files before it.
 */
type AnswerGiven = AnswerMark & {
  readonly message?: string | undefined;
  readonly actor?: Actor | undefined;
  readonly decided?: Decided | undefined;
  readonly says?: FileSays;
};

/**
 * An answer of a gate of files whole, as it is kept: each file asked about, accepted unless it is declined, and each only shown that is
 * declined, at the commits the list was read at. Undefined where it answers no file.
 * @param read The list as the gate read it.
 * @param given Which try it is for, when, the files declined, the words for the whole, who and whose decision it was, each where there is
 * one, and what was said of the files.
 */
export function filesAnswerOf(
  read: Pick<GateFilesRead, 'base' | 'head' | 'owed' | 'unasked'> | undefined,
  given: AnswerGiven & { readonly declined: readonly FileDeclined[] },
) {
  if (read === undefined) return undefined;
  const shown = (read.unasked ?? []).filter((f) => given.declined.some((d) => d.path === f.path));
  const answered = [...read.owed, ...shown];
  if (answered.length === 0) return undefined;
  const files = answered.map(({ path, content, change }) => {
    const no = given.declined.find((d) => d.path === path);
    const says = given.says?.get(path);
    return {
      path,
      content,
      change,
      answer: no === undefined ? 'accept' : 'decline',
      ...(no?.message ? { message: no.message } : {}),
      ...(says === undefined ? {} : { says }),
    } as const;
  });
  return {
    try: given.try,
    at: given.at,
    base: read.base,
    head: read.head,
    files,
    ...(given.message === undefined ? {} : { message: given.message }),
    ...(given.actor === undefined ? {} : { actor: given.actor }),
    ...(given.decided === undefined ? {} : { decided: given.decided }),
  } satisfies FilesAnswer;
}

/**
 * What an approval holds of a gate of files: each file accepted, and the answer whole; nothing where it accepts none.
 * @param record The gated step's record.
 * @param accepted The files it accepts, each at its content.
 * @param given Which try it is for, when, the words, who and whose decision it was, each where there is one, and what was said of the
 * files.
 */
export function filesGranted(record: StepRecord | undefined, accepted: readonly FileAt[], given: AnswerGiven) {
  if (accepted.length === 0) return {};
  const filesAnswer = filesAnswerOf(filesReadOf(record), { ...given, declined: [] });
  return { files: accepted, ...(filesAnswer === undefined ? {} : { filesAnswer }) };
}

/**
 * The answer an approval that stands holds. One written before answers were kept is read from the list last read for its try: each file it
 * accepted that the list still has.
 */
const answerStanding = (record: StepRecord | undefined, { filesAnswer, files, ...given }: Approval) => {
  const read = filesReadOf(record);
  if (filesAnswer !== undefined || read === undefined) return filesAnswer;
  const owed = read.owed.filter((o) => files?.some((f) => f.path === o.path && f.content === o.content));
  return filesAnswerOf({ ...read, owed }, { ...given, declined: [] });
};

/** Every answer a step's gate was given in the run, oldest first, that of the approval that stands last. */
const answersOf = (record: StepRecord | undefined, approval: Approval | undefined) => {
  const kept = record?.filesAnswered ?? [];
  const standing = approval && answerStanding(record, approval);
  return standing === undefined ? kept : answersKept(kept, standing);
};

/**
 * The lists of files a step's gate may be asked to show one of: those it asks about and shows now, and the one of each answer it was given.
 * @param record The gated step's record, undefined where the run has none.
 * @param approval The approval that stands of the step, undefined where none does.
 */
export const filesListsOf = (record: StepRecord | undefined, approval: Approval | undefined) => {
  const read = filesReadOf(record);
  const listed = (base: string, head: string, files: readonly FileAt[]) => ({ base, head, paths: files.map((f) => f.path) });
  return [
    ...(read === undefined ? [] : [listed(read.base, read.head, [...read.owed, ...(read.unasked ?? [])])]),
    ...answersOf(record, approval).map((a) => listed(a.base, a.head, a.files)),
  ] satisfies FilesListed[];
};

/**
 * What the work is sent back for: the words given for the whole, then each declined file with its own.
 * @param gate The gated step.
 * @param message The words given for the whole, undefined where none were.
 * @param declined The files declined.
 */
export const declinedWords = (gate: string, message: string | undefined, declined: readonly FileDeclined[]) =>
  [
    ...(message === undefined ? [] : [message.trim(), ...(declined.length ? [''] : [])]),
    ...(declined.length ? [`Declined at the gate of ${gate}, each to be changed:`] : []),
    ...declined.map((f) => `- ${f.path}${f.message === undefined ? '' : `: ${f.message.trim()}`}`),
  ].join('\n');

/** Where the api serves a file a gate lists as it is at a commit (`steps.gateFile`), so an address is of one content. */
const gateFileUrl = (run: string, step: string, path: string, at: string) =>
  `/api/runs/${encodeURIComponent(run)}/steps/${encodeURIComponent(step)}/gate/files/${encodeURIComponent(path)}?at=${encodeURIComponent(at)}`;

/** How a file is shown and where it is read, before and after, of a list read at `base` and `head`: null where it has no such side. */
const servedAt = (run: string, step: string, base: string | undefined, head: string | undefined) => {
  const readAt = (path: string, at: string | undefined) => (at === undefined ? null : gateFileUrl(run, step, path, at));
  return (f: FileOwed) => ({
    kind: typeOf(f.path).kind,
    before: f.change === 'added' ? null : readAt(f.path, base),
    after: f.change === 'removed' ? null : readAt(f.path, head),
  });
};

/**
 * The answers a try of a step was given at a gate of files, as the step's tries serve them, oldest first: who and when, and each file with
 * its answer and where it is read before and after. Empty for a try that was given none.
 * @param run The run's record.
 * @param step The gated step's name.
 * @param tryNo The try.
 * @param approval The approval that stands of the step, undefined where none does.
 */
export const filesAnsweredServed = (run: Run, step: string, tryNo: number, approval: Approval | undefined) =>
  answersOf(run.steps[step], approval)
    .filter((a) => a.try === tryNo)
    .map(({ try: _, files, ...answer }) => {
      const served = servedAt(run.id, step, answer.base, answer.head);
      return { ...answer, items: files.map((f) => ({ ...f, ...served(f) })) };
    });

/** Why the files of a gate are not read, for the try its record is on. */
const unreadWhy = (record: Run['steps'][string] | undefined) => {
  const unread = record?.gateFilesUnread;
  if (unread !== undefined && unread.taskId === record?.taskId) return unread.message;
  return 'The files the branch changed are not read yet: the next pass reads them once the step has signed off.';
};

/** What was said of the file at `path`, as a list of files serves it: no field where nothing was. */
const saidAt = (says: FileSays, path: string) => {
  const said = says.get(path);
  return said === undefined ? {} : { says: said };
};

/**
 * The files a gate shows as not accepted, each as `serve` serves it, how one is declined and how many more there are; nothing where there
 * is none.
 */
const unaskedServed = <F>(run: Run, step: StepSpec, serve: (file: FileOwed) => F) => {
  const { unasked = [], unaskedMore } = filesReadOf(run.steps[step.name]) ?? {};
  const declineWith = `nemia approve ${run.id} ${step.name} --decline-file "<path>=<what is wrong>"`;
  return {
    ...(unasked.length ? { unasked: unasked.map(serve), declineWith } : {}),
    ...(unaskedMore === undefined ? {} : { unaskedMore }),
  };
};

/**
 * The files a gate asks about, as the Run object and `nemia decide` serve them: each still owed a yes or accepted by the approval that
 * stands, with where it is read before and after and what a step said of it, those it only shows as not accepted (`unasked`), those
 * accepted earlier in the run (`kept`), or why they are not read. Undefined for a gate that asks about no file.
 * @param run The run's record.
 * @param step The gated step.
 * @param approval The approval of the try the step is on, undefined where none stands.
 * @param says What was said of the files before the gate (`fileSaysOf`); nothing where the caller shows none of it.
 */
export function gateFilesServed(run: Run, step: StepSpec, approval: Approval | undefined, says: FileSays = new Map()) {
  if (step.gateFiles === undefined) return undefined;
  const record = run.steps[step.name];
  const read = filesReadOf(record);
  const yes = approval?.files ?? [];
  const served = servedAt(run.id, step.name, read?.base, read?.head);
  return {
    base: read?.base ?? null,
    head: read?.head ?? null,
    items: (read?.owed ?? []).map((f) => ({
      ...f,
      ...served(f),
      accepted: yes.some((a) => a.path === f.path && a.content === f.content),
      ...saidAt(says, f.path),
    })),
    ...unaskedServed(run, step, (f) => ({ ...f, ...served(f), ...saidAt(says, f.path) })),
    ...(record?.filesAccepted?.length ? { kept: record.filesAccepted } : {}),
    message: read === undefined ? unreadWhy(record) : null,
  };
}

/**
 * The files of each gate of a run that asks about files, by its step (`gateFilesServed`).
 * @param run The run's record.
 * @param steps The run's steps.
 * @param approvalOf The approval that stands of a step, by its name.
 * @param closeoutOf The closeout of a step by its name, or undefined where it has none.
 */
export const gatesFilesServed = (
  run: Run,
  steps: readonly StepSpec[],
  approvalOf: (step: string) => Approval | undefined,
  closeoutOf: (step: string) => Closeout | undefined,
) =>
  Object.fromEntries(
    steps.flatMap((step) => {
      const files = run.steps[step.name]?.taskId
        ? gateFilesServed(run, step, approvalOf(step.name), fileSaysOf(steps, step.name, closeoutOf))
        : undefined;
      return files === undefined ? [] : [[step.name, files] as const];
    }),
  );
