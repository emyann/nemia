/**
 * A gate that asks a yes for each file a run's branch changes (`gate: { files: { paths, changes } }`): which files are still owed one
 * (`filesOwed`), whether answers are taken (`fileAnswersRefused`) and what they come to (`filesAnswered`), whether an approval still covers
 * the branch (`approvalCovers`), each proved by `contracts/gate-files.contract.ts`; whether one of them may be read at a commit
 * (`gateFileAsked`, proved by `contracts/gate-file-asked.contract.ts`); and what follows of them on a run: when the gate holds nothing
 * (`noFileOwed`), the branch it reads (`gateBranchOf`), the loop its no goes to (`loopBefore`), the yeses kept (`filesKept`,
 * `approvalsKept`), and the list as it is served (`gateFilesServed`). Its reads and writes are `gate-files.verb.ts`'s,
 * `gate-file.verb.ts`'s and `answers.verb.ts`'s. Pure.
 */
import type {
  ApprovalCovers,
  FileAnswersRefused,
  FileAnswersRefusedOf,
  FileAt,
  FilesAnsweredOf,
  FilesOwed,
} from '../../contracts/gate-files.contract.ts';
import { tryOf, type Approval, type Run, type StepRecord } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { downstreamOf } from '../workspace/index.ts';
import { typeOf } from '../resource/index.ts';
import type { GateFileAskedOf } from '../../contracts/gate-file-asked.contract.ts';

/**
 * The files of a branch still owed a yes: each it changed that the gate names and asks about, at no content accepted.
 * @param changed The files the branch changed, each with whether the gate names its path.
 * @param changes The changes the gate asks about.
 * @param accepted The files accepted so far, each at its content.
 */
export const filesOwed: FilesOwed = (changed, changes, accepted) =>
  changed
    .filter((c) => c.named && changes.includes(c.change) && !accepted.some((a) => a.path === c.path && a.content === c.content))
    .map((c) => ({ path: c.path, content: c.content, change: c.change }));

/**
 * Why the answers given at a gate are refused, and the file it is about: null where they are taken.
 * @param listed The files the gate lists.
 * @param answers The answers given, each to a path.
 */
export const fileAnswersRefused: FileAnswersRefusedOf = (listed, answers) => {
  const refused = (reason: FileAnswersRefused['reason'], at: { readonly path: string }) => ({ reason, path: at.path });
  const unlisted = answers.find((a) => !listed.some((f) => f.path === a.path));
  if (unlisted !== undefined) return refused('Unlisted', unlisted);
  const twice = answers.find((a, i) => answers.some((b, j) => j !== i && b.path === a.path));
  if (twice !== undefined) return refused('Twice', twice);
  const moved = answers.find((a) => a.content !== undefined && listed.some((f) => f.path === a.path && f.content !== a.content));
  if (moved !== undefined) return refused('Moved', moved);
  const wordless = answers.find((a) => a.answer === 'decline' && !a.worded);
  if (wordless !== undefined) return refused('Wordless', wordless);
  if (!answers.some((a) => a.answer === 'accept')) return null;
  const unanswered = listed.find((f) => !answers.some((a) => a.path === f.path));
  return unanswered === undefined ? null : refused('Unanswered', unanswered);
};

/**
 * What answers taken come to: each listed file declined where one declines it, accepted else.
 * @param listed The files the gate lists.
 * @param answers The answers given, each to a path.
 */
export const filesAnswered: FilesAnsweredOf = (listed, answers) => {
  const declines = (path: string) => answers.some((a) => a.path === path && a.answer === 'decline');
  const at = (f: FileAt) => ({ path: f.path, content: f.content });
  return { accepted: listed.filter((f) => !declines(f.path)).map(at), declined: listed.filter((f) => declines(f.path)).map(at) };
};

/**
 * Whether an approval covers what its gate lists now: each file owed was accepted at the content it has now.
 * @param owed The files the gate lists.
 * @param accepted The files the approval accepted.
 */
export const approvalCovers: ApprovalCovers = (owed, accepted) =>
  owed.every((o) => accepted.some((a) => a.path === o.path && a.content === o.content));

/**
 * Whether one file may be read at a commit for the person who answers the gate: only one the gate lists, at the base or at the branch as
 * the gate read them.
 * @param read What was read of the gate's files, null where nothing is.
 * @param path The file's path from the repository's root.
 * @param at The commit it is asked at.
 */
export const gateFileAsked: GateFileAskedOf = (read, path, at) => {
  if (read === null) return 'unread';
  if (!read.owed.some((f) => f.path === path)) return 'unlisted';
  return at === read.base || at === read.head ? 'asked' : 'moved';
};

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
 * The branch whose files a gate asks about: the step's own, or, for one that has none (a command, which runs in its first parent's
 * workspace), that of the nearest step before it, by first parents, that has one. Undefined where none has.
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

/** The files of `kept` and those of `more` it does not hold at that content. */
const filesJoined = (kept: readonly FileAt[], more: readonly FileAt[]) => [
  ...kept,
  ...more.filter((f) => !kept.some((k) => k.path === f.path && k.content === f.content)).map((f) => ({ path: f.path, content: f.content })),
];

/**
 * A step's record with files accepted for good: beside those it kept, and off the list of those still owed.
 * @param record The gated step's record.
 * @param accepted The files accepted, each at its content.
 */
export function filesKept(record: StepRecord, accepted: readonly FileAt[]) {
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
 * The run's steps once approvals are spent: the files each accepted kept on its step, so they outlive the approval. The same object where
 * none accepted a file.
 * @param run The run's record.
 * @param spent The approvals that are over.
 */
export function approvalsKept(run: Run, spent: readonly Approval[]) {
  let steps = run.steps;
  for (const { step, files } of spent) {
    const record = steps[step];
    if (record !== undefined && files?.length) steps = { ...steps, [step]: filesKept(record, files) };
  }
  return steps;
}

/** A file declined, with what is wrong with it where words of its own came with it. */
export type FileDeclined = FileAt & { readonly message?: string };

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

/**
 * The files a gate asks about, as the Run object and `nemia decide` serve them: each still owed a yes or accepted by the approval that
 * stands, with where it is read before and after, those accepted earlier in the run (`kept`), or why they are not read. Undefined for a
 * gate that asks about no file.
 * @param run The run's record.
 * @param step The gated step.
 * @param approval The approval of the try the step is on, undefined where none stands.
 */
export function gateFilesServed(run: Run, step: StepSpec, approval: Approval | undefined) {
  if (step.gateFiles === undefined) return undefined;
  const record = run.steps[step.name];
  const read = filesReadOf(record);
  const unread = record?.gateFilesUnread;
  const yes = approval?.files ?? [];
  const readAt = (path: string, at: string | undefined) => (at === undefined ? null : gateFileUrl(run.id, step.name, path, at));
  return {
    base: read?.base ?? null,
    head: read?.head ?? null,
    items: (read?.owed ?? []).map((f) => ({
      ...f,
      kind: typeOf(f.path).kind,
      before: f.change === 'added' ? null : readAt(f.path, read?.base),
      after: f.change === 'removed' ? null : readAt(f.path, read?.head),
      accepted: yes.some((a) => a.path === f.path && a.content === f.content),
    })),
    ...(record?.filesAccepted?.length ? { kept: record.filesAccepted } : {}),
    message:
      read !== undefined
        ? null
        : unread !== undefined && unread.taskId === record?.taskId
          ? unread.message
          : 'The files the branch changed are not read yet: the next pass reads them once the step has signed off.',
  };
}

/**
 * The files of each gate of a run that asks about files, by its step (`gateFilesServed`).
 * @param run The run's record.
 * @param steps The run's steps.
 * @param approvalOf The approval that stands of a step, by its name.
 */
export const gatesFilesServed = (run: Run, steps: readonly StepSpec[], approvalOf: (step: string) => Approval | undefined) =>
  Object.fromEntries(
    steps.flatMap((step) => {
      const files = run.steps[step.name]?.taskId ? gateFilesServed(run, step, approvalOf(step.name)) : undefined;
      return files === undefined ? [] : [[step.name, files] as const];
    }),
  );
