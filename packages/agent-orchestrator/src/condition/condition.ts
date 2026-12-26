/**
 * What a step's condition means (agent-orchestrator): where a check that waits on one stands off what was written for it
 * (`conditionStanding`, proved by contracts/condition-standing.contract.ts), whether a caller may write it (`conditionWriteRefusal`,
 * proved by contracts/condition-write.contract.ts) and whether what it says may be kept (`conditionSaidRefusal`, proved by
 * contracts/condition-said.contract.ts), whether the command that writes it by hand is offered (`conditionByHand`, proved by
 * contracts/condition-by-hand.contract.ts), and the file a write is kept in, read on every pass and laid on the run's record
 * (`personConditions`, `withConditions`, `unconditioned`), as a person's route is (`src/route/person-route.ts`). Pure: the verb writes,
 * the pass reads, and nothing is carried between them.
 */
import type { ByHandReason, ConditionByHand } from '../../contracts/condition-by-hand.contract.ts';
import type { ConditionOverdue } from '../../contracts/condition-overdue.contract.ts';
import type { ConditionRejudged } from '../../contracts/condition-rejudged.contract.ts';
import type { ConditionStanding } from '../../contracts/condition-standing.contract.ts';
import type { ConditionWriter } from '../program/program.ts';
import type { ConditionWriteRefusalOf } from '../../contracts/condition-write.contract.ts';
import type { ConditionSaidRefusalOf } from '../../contracts/condition-said.contract.ts';
import type { Act, Actor, CheckUnblock, ConditionByHand as ByHandOffer, ConditionReason, Remedy, waitShownOf } from 'objects';
import { checkTaskId, firstSentence, type ConditionWritten, type Run, type StepRecord, type TaskPhase } from '../record/record.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';
import { checkStandings } from '../check/index.ts';

/**
 * Where a check that waits on a condition stands: passed once its condition is written True for the try the step is on, refused once it
 * is written False for it, running until then: not written, written Unknown, or written for another try, whose verdict is never the
 * current try's.
 * @param written What was written for the condition, or null where nothing was.
 * @param current The try the step is on, from 1.
 * @public
 */
export const conditionStanding: ConditionStanding = (written, current) => {
  if (written === null || written.try !== current) return 'running';
  if (written.status === 'True') return 'passed';
  if (written.status === 'False') return 'refused';
  return 'running';
};

/**
 * Why a caller may not write a step's condition, or null where it may: a session of the step itself never does (`OwnStep`), a program
 * writes only the conditions its `writes:` names (`Unwritten`), the step must wait on the condition (`Undeclared`), and the write must
 * speak of the try the step is on (`OtherTry`).
 * @param writer The run and step the caller's token was minted for, each null for a caller that is no step's session, and the conditions
 *   its `writes:` names where it is a program, null where it is none.
 * @param target The run, the step, the condition and the try written for.
 * @param step The conditions the step waits on, and the try it is on.
 */
export const conditionWriteRefusal: ConditionWriteRefusalOf = (writer, target, step) => {
  if (writer.run === target.run && writer.step === target.step) return 'OwnStep';
  if (writer.writes !== null && !writer.writes.some((name) => name === target.condition)) return 'Unwritten';
  if (!step.waitsOn.some((name) => name === target.condition)) return 'Undeclared';
  if (target.try !== step.currentTry) return 'OtherTry';
  return null;
};

/**
 * Why what a write says of its condition may not be kept, or null where it may: its writer, a program, declares the states of the
 * condition and the write gives none (`ReasonRequired`) or another (`ReasonNotSupported`); its subject or its link is off its form; or a
 * link has no subject to open. Asked once the caller is known to be one that may write it.
 * @param said The states the writer declares for the condition, null where it declares none; the state written; and the subject and the
 *   link, each against its form.
 */
export const conditionSaidRefusal: ConditionSaidRefusalOf = (said) => {
  const { states, reason, subject, link } = said;
  if (states !== null && reason === null) return 'ReasonRequired';
  if (states !== null && !states.some((state) => state === reason)) return 'ReasonNotSupported';
  if (subject === 'unfit') return 'SubjectInvalid';
  if (link === 'unfit') return 'LinkInvalid';
  return link === 'fits' && subject === 'absent' ? 'SubjectRequired' : null;
};

/**
 * Whether a check that waits on a condition is judged again, because the condition was written again after the check's verdict was
 * recorded and no longer says it: any other word against a verdict of this try, only a False against one a recheck kept. Never on a step
 * whose every check passed, nor where nothing is written for this try. Proved by `contracts/condition-rejudged.contract.ts`.
 * @param r Where the check stands off its task, whether this try recorded it, and what its condition is written now.
 * @public
 */
export const conditionRejudged: ConditionRejudged = (r) => {
  if (r.over || r.written === null) return false;
  if (r.recorded === 'refused') return r.own && r.written !== 'False';
  return r.recorded === 'passed' && (r.written === 'False' || (r.own && r.written === 'Unknown'));
};

export type WrittenFor = ConditionWritten;

/** The statuses a condition is written with, as the record keeps them, spelt here so this pure file loads nothing of `objects`' value. */
const STATUSES = ['True', 'False', 'Unknown'] as const satisfies readonly ConditionWritten['status'][];

/** The words a writer unblocks a False with, as the record keeps them, spelt here so this pure file loads nothing of `objects`' value. */
const UNBLOCKS = ['recheck', 'retry', 'person'] as const satisfies readonly CheckUnblock[];

/** The form of a reason, spelt here so this file loads no value of `objects`; a test holds it equal to `CONDITION_REASON_FORM`. */
export const REASON_FORM = /^[A-Z][A-Za-z0-9]{0,1023}$/;

/** The form of a subject, spelt here as the reason's is; a test holds it equal to `CONDITION_SUBJECT_FORM`. */
export const SUBJECT_FORM = /^\S(?:.{0,62}\S)?$/;

/** The form of a link, spelt here as the reason's is; a test holds it equal to `CONDITION_LINK_FORM`. */
export const LINK_FORM = /^(?=.{1,2048}$)https?:\/\/\S+$/;

/**
 * The name of a condition's file in a run's asks folder: `condition-<step>~<n>~<name>`, which `~` no step's or condition's name holds.
 * @param step The step the condition is written for.
 * @param n The try it speaks of.
 * @param name The condition's name.
 */
export const conditionAsk = (step: string, n: number, name: string) => `condition-${step}~${n}~${name}`;

/** Whether what a condition's record keeps under `actor` says who wrote it: a user or an agent, as the api names its caller. */
const isActor = (value: unknown): value is Actor =>
  typeof value === 'object' && value !== null && 'kind' in value && (value.kind === 'user' || value.kind === 'agent');

/** Whether `value` holds keys, as an object of JSON does. */
const isKeyed = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a kept argument of an act is a value, a choice or an open one. */
const isArgument = (value: unknown) =>
  isKeyed(value) && ('value' in value || (Array.isArray(value.choice) && value.choice.length > 0) || typeof value.open === 'string');

/** Whether `value` is a kept act: a command by its name with its arguments. */
const isAct = (value: unknown): value is Act =>
  isKeyed(value) && typeof value.command === 'string' && isKeyed(value.args) && Object.values(value.args).every(isArgument);

/** Whether `value` is a kept remedy, its commands or its hint; its whole form was checked as it was written (`Remedies`, objects). */
const isRemedy = (value: unknown): value is Remedy =>
  isKeyed(value) &&
  typeof value.name === 'string' &&
  (Array.isArray(value.acts) ? value.acts.length > 0 && value.acts.every(isAct) : typeof value.hint === 'string');

/** Whether `value` is the remedies a write kept: a list of one at least, each of them whole. */
const areRemedies = (value: unknown): value is Remedy[] => Array.isArray(value) && value.length > 0 && value.every(isRemedy);

/** What a condition's record keeps beside its status and its words, each only where it has its form: one that has not is left out. */
const codesOf = ({ unblock, reason, subject, link, remedies }: Readonly<Record<string, unknown>>) => ({
  ...(UNBLOCKS.some((u) => u === unblock) ? { unblock: unblock as CheckUnblock } : {}),
  ...(typeof reason === 'string' && REASON_FORM.test(reason) ? { reason: reason as ConditionReason } : {}),
  ...(typeof subject === 'string' && SUBJECT_FORM.test(subject) ? { subject } : {}),
  ...(typeof link === 'string' && LINK_FORM.test(link) ? { link } : {}),
  ...(areRemedies(remedies) ? { remedies } : {}),
});

/**
 * The conditions written for a run's steps, from the names in its asks and a reader of each: a file that does not read as a condition
 * written conditions nothing. Never consumed: read on every pass, as an approval is.
 * @param names The names of the files in the run's asks folder.
 * @param read A reader of a file there, by its name: what it holds as JSON, or why it could not be read.
 */
export function personConditions(names: readonly string[], read: (name: string) => { read: unknown } | { unreadable: string }) {
  return names.flatMap((name) => {
    if (!name.startsWith('condition-')) return [];
    const held = read(name);
    const said = 'read' in held && typeof held.read === 'object' && held.read !== null ? (held.read as Record<string, unknown>) : {};
    const { step, name: condition, status, message, at, transitionedAt, by, actor } = said;
    const [wrote, tried] = [said.try, typeof said.try === 'number' && Number.isInteger(said.try) && said.try >= 1];
    if (typeof step !== 'string' || typeof condition !== 'string' || typeof wrote !== 'number' || !tried) return [];
    if (!STATUSES.some((s) => s === status) || typeof message !== 'string' || typeof at !== 'string') return [];
    return [
      {
        step,
        name: condition,
        try: wrote,
        status: status as ConditionWritten['status'],
        message,
        at,
        transitionedAt: typeof transitionedAt === 'string' ? transitionedAt : at,
        by: typeof by === 'string' ? by : null,
        ...(isActor(actor) ? { actor } : {}),
        ...codesOf(said),
      } satisfies WrittenFor,
    ];
  });
}

/**
 * The run with each written condition laid on its step's record: under its name for the try the step is on (`conditions`), and by its try
 * then its name for an earlier one (`earlierConditions`), the record of what was said of it. What names a try the step has not reached is
 * not laid.
 * @param run The run whose step records are laid on.
 * @param written The conditions written (`personConditions`).
 */
export const withConditions = <R extends Pick<Run, 'steps'>>(run: R, written: readonly WrittenFor[]) => {
  const steps = { ...run.steps };
  for (const w of written) {
    const record = steps[w.step];
    const current = (record?.tries?.length ?? 0) + 1;
    if (record === undefined || w.try > current) continue;
    const earlier = record.earlierConditions;
    steps[w.step] =
      w.try === current
        ? { ...record, conditions: { ...record.conditions, [w.name]: w } }
        : { ...record, earlierConditions: { ...earlier, [w.try]: { ...earlier?.[w.try], [w.name]: w } } };
  }
  return { ...run, steps };
};

/**
 * A record without any written condition on a step, which is their file's and never the record's: what a rewrite writes.
 * @param run The record a rewrite writes.
 */
export const unconditioned = <R extends Pick<Run, 'steps'>>(run: R) => ({
  ...run,
  steps: Object.fromEntries(
    Object.entries(run.steps).map(([name, record]) => {
      if (record.conditions === undefined && record.earlierConditions === undefined) return [name, record];
      const { conditions: _, earlierConditions: _earlier, ...rest } = record;
      return [name, rest satisfies StepRecord];
    }),
  ),
});

/**
 * What was written for a step's condition on the try it is on, or null where nothing was.
 * @param run The run.
 * @param step The step's name.
 * @param name The condition's name.
 */
export const writtenFor = (run: Pick<Run, 'steps'>, step: string, name: string) => {
  const w = run.steps[step]?.conditions?.[name];
  return w === undefined ? null : w;
};

/**
 * Where a step's check on a condition stands now, off what was written for the try the step is on.
 * @param run The run.
 * @param step The step's name.
 * @param name The condition's name.
 */
export const standingOfCondition = (run: Pick<Run, 'steps'>, step: string, name: string) =>
  conditionStanding(writtenFor(run, step, name), (run.steps[step]?.tries?.length ?? 0) + 1);

/**
 * Whether the command that writes a condition by hand is offered, and why: null where the condition is decided, and where its writer runs
 * within the hour or was not read.
 * @param waited Whether the condition is decided for the step's try, where the program that writes it stands, and whether it is overdue.
 */
export const conditionByHand: ConditionByHand = (waited) => {
  if (waited.decided) return null;
  if (waited.writer === 'Absent' || waited.writer === 'Down') return waited.writer;
  if (waited.writer === 'Pending' || waited.writer === 'Waiting') return 'Pending';
  return waited.overdue ? 'Overdue' : null;
};

/** Where the program that writes a condition stands: `Unread` where the factory's programs were not read, `Absent` where none writes it. */
const writerStands = (writer: ConditionWriter | undefined) => (writer === undefined ? 'Unread' : writer === null ? 'Absent' : writer.phase);

/** What is wrong and what mends it, for each reason the command is offered, off the program that writes the condition. */
const MENDS = {
  Absent: () => 'No program of its factory writes this condition: write it by hand, or add the program that does.',
  Down: (writer) => writer?.message ?? `The program ${writer?.program} is down.`,
  Pending: (writer) =>
    writer?.phase === 'Waiting'
      ? `The program ${writer.program} waits to start${writer.message === undefined ? '' : `: ${writer.message}`}.`
      : `The program ${writer?.program} is not started yet: the daemon starts it within seconds (nemia up keeps it).`,
  Overdue: () => 'It has been written Unknown for an hour or longer: see what its message says, or write it by hand.',
} satisfies Record<ByHandReason | ByHandOffer['reason'], (writer: ConditionWriter | undefined) => string>;

/**
 * The offers to write by hand the conditions a step waits on (`StepCondition.byHand`), by the condition's name: only those
 * `conditionByHand` offers.
 * @param run The run, whose step record holds what was written for the try the step is on.
 * @param step The step's name.
 * @param names The conditions the step's checks wait on.
 * @param read Who writes a condition in the run's factory, left out where its programs were not read; and the pass's clock, in milliseconds
 *   since the epoch, left out where no wait is timed.
 */
export const byHandOffers = (
  run: Pick<Run, 'id' | 'steps'>,
  step: string,
  names: readonly string[],
  read: { readonly writerOf?: ((condition: string) => ConditionWriter) | undefined; readonly now?: number | undefined },
) => {
  const overdue = read.now === undefined ? [] : overdueConditions(run, step, names, read.now);
  const offers: Record<string, ByHandOffer> = {};
  for (const name of names) {
    const writer = read.writerOf?.(name);
    const decided = standingOfCondition(run, step, name) !== 'running';
    const reason = conditionByHand({ decided, writer: writerStands(writer), overdue: overdue.includes(name) });
    if (reason === null) continue;
    offers[name] = {
      reason,
      program: writer?.program ?? null,
      message: MENDS[reason](writer),
      command: `nemia condition ${run.id} ${step} ${name} --status True`,
    };
  }
  return offers;
};

/** Which of a step's waits is the one said, as `objects` has it. */
export type WaitShownOf = typeof waitShownOf;

/**
 * What a step says while its checks wait on conditions, in one sentence about the one it shows (`waitShownOf`): its name, its state (the
 * writer's reason, else its status) and its subject, then the first sentence of its message; or that it is not written yet. Undefined where
 * every condition is decided.
 * @param run The run, whose step record holds what was written for the try the step is on.
 * @param step The step's name.
 * @param names The conditions the step's checks wait on.
 * @param offers Those offered to be written by hand (`byHandOffers`), which are shown first.
 * @param shownOf Which of several waits is the one said (`waitShownOf` of `objects`), handed in: a pure file reads no value of `objects`.
 */
export const conditionWaitWords = (
  run: Pick<Run, 'steps'>,
  step: string,
  names: readonly string[],
  offers: Readonly<Record<string, ByHandOffer>>,
  shownOf: WaitShownOf,
) => {
  const waits = names.map((name) => ({ name, written: writtenFor(run, step, name) }));
  const at = shownOf(waits.map(({ name, written }) => ({ status: written?.status ?? null, byHand: offers[name] !== undefined })));
  const shown = at === null ? undefined : waits[at];
  if (shown === undefined) return undefined;
  const { name, written } = shown;
  if (written === null) return `waits on ${name}, not written yet`;
  const state = [written.reason ?? written.status, written.subject].filter(Boolean).join(', ');
  const said = firstSentence(written.message);
  return `waits on ${name} (${state})${said === '' ? '' : `: ${said}`}`;
};

/**
 * The checks of a step that are judged again, by name, because each one's condition was written again after its verdict was recorded
 * (`conditionRejudged`): none while a check of the step is still running, so nothing is moved from under it.
 * @param run The run, whose step record names the checks' tasks and holds what was written for the try the step is on.
 * @param step The step, whose checks name the conditions they wait on.
 * @param phaseOf The phase of a task the engine holds, by its id.
 */
export const rejudgedConditions = (run: Run, step: StepSpec, phaseOf: (taskId: string) => TaskPhase) => {
  const checks = stepChecks(step);
  if (checks.every((c) => c.condition === undefined)) return [];
  const standing = checkStandings(run, step, phaseOf);
  if (checks.some((c) => standing(c.name) === 'running')) return [];
  const over = checks.every((c) => standing(c.name) === 'passed');
  const tasks = run.steps[step.name]?.check?.tasks;
  return checks
    .filter(
      (c) =>
        c.condition !== undefined &&
        conditionRejudged({
          over,
          recorded: standing(c.name),
          own: tasks === undefined || tasks[c.name] === checkTaskId(run, step.name, undefined, c.name),
          written: writtenFor(run, step.name, c.condition)?.status ?? null,
        }),
    )
    .map((c) => c.name);
};

/** How long a condition may stay written Unknown before the step says it waits on a person: an hour, in milliseconds. */
const CONDITION_PATIENCE = 3_600_000;

/**
 * Whether a check has waited too long on a condition written Unknown: written Unknown for the try the step is on, and Unknown since at
 * least `patience` ago. The check keeps waiting (`conditionStanding` is unchanged); only what the step says moves. Proved by
 * `contracts/condition-overdue.contract.ts`.
 * @param written What was written for the condition, its status's last move as milliseconds since the epoch, or null where nothing was.
 * @param current The try the step is on, from 1.
 * @param now The pass's clock, in milliseconds since the epoch.
 * @param patience How long Unknown may stand, in milliseconds.
 * @public
 */
export const conditionOverdue: ConditionOverdue = (written, current, now, patience) =>
  written !== null && written.try === current && written.status === 'Unknown' && now - written.since >= patience;

/**
 * When the first condition a step's checks wait on turns overdue: the earliest `CONDITION_PATIENCE` after a condition was written
 * Unknown for the try the step is on, in milliseconds since the epoch; null where none is written so, and for a time that does not parse.
 * @param run The run, whose step record holds what was written for the try the step is on.
 * @param step The step's name.
 * @param names The conditions the step's checks wait on.
 */
export const conditionDueAt = (run: Pick<Run, 'steps'>, step: string, names: readonly string[]) => {
  const current = (run.steps[step]?.tries?.length ?? 0) + 1;
  let earliest: number | null = null;
  for (const name of names) {
    const written = writtenFor(run, step, name);
    const since = written === null ? Number.NaN : Date.parse(written.transitionedAt);
    if (written === null || !Number.isFinite(since) || written.status !== 'Unknown' || written.try !== current) continue;
    const due = since + CONDITION_PATIENCE;
    if (earliest === null || due < earliest) earliest = due;
  }
  return earliest;
};

/**
 * The conditions a step's checks wait on that are overdue now: each written Unknown for the try the step is on since `CONDITION_PATIENCE`
 * or longer. A time that does not parse is not overdue.
 * @param run The run, whose step record holds what was written for the try the step is on.
 * @param step The step's name.
 * @param names The conditions the step's checks wait on.
 * @param now The pass's clock, in milliseconds since the epoch.
 */
export const overdueConditions = (run: Pick<Run, 'steps'>, step: string, names: readonly string[], now: number) =>
  names.filter((name) => {
    const written = writtenFor(run, step, name);
    const since = written === null ? Number.NaN : Date.parse(written.transitionedAt);
    return (
      written !== null &&
      Number.isFinite(since) &&
      conditionOverdue(
        { status: written.status, try: written.try, since },
        (run.steps[step]?.tries?.length ?? 0) + 1,
        now,
        CONDITION_PATIENCE,
      )
    );
  });
