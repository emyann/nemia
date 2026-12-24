/**
 * The duties a run holds of its factory's programs, over the machine of one (`duty.ts`): what a run freezes of them at its start
 * (`frozenDuties`), who holds each now (`heldNow`), what they keep waiting (`duties*`), when they are next to be looked at (`dutyAt`), and
 * each as it is served and told (`dutyServed`, `dutyWords`). Pure.
 */
import type { DutyPhase, SetupDuty } from 'objects';
import type { Program } from '../factory/factory.ts';
import type { ProgramStanding } from '../program/program.ts';
import { dutyHolds, dutyLate, dutyStands } from './duty.ts';
import type { RunDuty } from './duty.model.ts';

/** Who declares each duty of a factory now, by the duty's phase and name; null where the factory does not read, so nobody can say. */
export type DutyHolders = ReadonlyMap<string, string> | null;

/** The key a duty is held under among a factory's. */
const holderKey = (phase: DutyPhase, name: string) => `${phase} ${name}`;

/**
 * Who declares each duty among `programs`. Pure.
 * @param programs A factory's programs, by name.
 */
export const holdersOf = (programs: Readonly<Record<string, Program>>) =>
  new Map(
    Object.entries(programs).flatMap(([name, program]) =>
      (program.duties ?? []).map((duty) => [holderKey(duty.phase, duty.condition), name] as const),
    ),
  ) satisfies DutyHolders;

/**
 * The duties a run freezes at its start: each its factory's programs declare then, not asked yet. Pure.
 * @param programs The factory's programs, by name.
 */
export const frozenDuties = (programs: Readonly<Record<string, Program>>) =>
  Object.entries(programs).flatMap(([program, { duties }]) =>
    (duties ?? []).map(
      ({ condition, phase, optional }) =>
        ({
          name: condition,
          phase,
          required: !optional,
          program,
          held: true,
          mark: 'idle',
          tries: 0,
          askedAt: null,
          answer: null,
        }) satisfies RunDuty,
    ),
  );

/**
 * `duty` with who holds it now: the program that declares it, by the name it has now, or nobody, the last one's name kept. Left as it is
 * where the factory does not read. Pure.
 * @param duty The duty as its row keeps it.
 * @param holders Who declares each duty of the run's factory now.
 */
export const heldNow = (duty: RunDuty, holders: DutyHolders) => {
  if (holders === null) return duty;
  const program = holders.get(holderKey(duty.phase, duty.name));
  if ((program !== undefined) === duty.held && (program ?? duty.program) === duty.program) return duty;
  return { ...duty, held: program !== undefined, program: program ?? duty.program } satisfies RunDuty;
};

/** How long ago `duty` was asked, 0 where it was not. */
const waitedOf = (duty: RunDuty, now: number) => (duty.askedAt === null ? 0 : Math.max(0, Math.floor(now - duty.askedAt)));

/**
 * The duties of one phase of a run. Pure.
 * @param run The run, whose duties are read.
 * @param phase The phase.
 */
export const dutiesIn = (run: { readonly duties?: readonly RunDuty[] | undefined }, phase: DutyPhase) =>
  (run.duties ?? []).filter((duty) => duty.phase === phase);

/** Whether `duty` was asked and is not done, which is what a run owes. @param duty The duty as its row keeps it. */
export const isOwed = (duty: RunDuty) => duty.mark === 'asked' || duty.mark === 'failed';

/**
 * What a run owes, by the names of its duties: a setup duty asked and not done until the run ends, a teardown duty asked until it is done.
 * Pure.
 * @param duties The run's duties, none where it holds none.
 * @param ended Whether the run has ended.
 */
export const owedBy = (duties: readonly RunDuty[] | undefined, ended: boolean) =>
  (duties ?? []).filter((duty) => isOwed(duty) && (duty.phase === 'teardown' || !ended)).map((duty) => duty.name);

/**
 * Those of `duties` that keep what waits on them waiting. Pure.
 * @param duties The duties of one phase.
 * @param now The time now, in epoch milliseconds.
 * @param mostMs The longest what waits on one waits, null for as long as it takes.
 */
export const dutiesHolding = (duties: readonly RunDuty[], now: number, mostMs: number | null) =>
  duties.filter((duty) => dutyHolds({ ...duty, waitedMs: waitedOf(duty, now), mostMs }));

/**
 * What a run's teardown duties ask of it: one holds what is on disk, one is not done and holds nothing, or none is left to do. Pure.
 * @param duties The run's teardown duties.
 * @param now The time now, in epoch milliseconds.
 * @param mostMs The longest a worktree waits for one.
 */
export const teardownOwes = (duties: readonly RunDuty[], now: number, mostMs: number) => {
  if (dutiesHolding(duties, now, mostMs).length > 0) return 'holding';
  return duties.some((duty) => duty.mark !== 'done') ? 'owed' : 'none';
};

/**
 * When what is said or done of the duties next changes by the clock alone: the earliest moment after `now` at which one asked becomes late
 * or has been waited for its longest, or null where none comes. Pure.
 * @param duties The duties of one phase.
 * @param now The time now, in epoch milliseconds.
 * @param after How long after its asking a duty is late, and the longest it is waited for where there is one, in milliseconds.
 */
export const dutyAt = (duties: readonly RunDuty[], now: number, after: readonly number[]) => {
  const at = duties
    .filter(isOwed)
    .flatMap(({ askedAt }) => (askedAt === null ? [] : after.map((ms) => askedAt + ms)))
    .filter((moment) => moment > now);
  return at.length ? Math.min(...at) : null;
};

/** What a duty is told against: its run, the time now, after how long it is late, and where the factory's programs stand, where read. */
export type DutyTold = {
  readonly run: string;
  /** Whether the run has ended: nothing waits for a duty of its setup then, and it owes none. */
  readonly ended: boolean;
  readonly now: number;
  readonly lateMs: number;
  readonly programs?: readonly ProgramStanding[] | undefined;
};

/**
 * Whether `duty` is late (`dutyLate`). Pure.
 * @param duty The duty as its row keeps it.
 * @param told The time now, and after how long a duty is late.
 */
export const isLate = (duty: RunDuty, told: Pick<DutyTold, 'now' | 'lateMs'>) =>
  dutyLate({ mark: duty.mark, waitedMs: waitedOf(duty, told.now), lateMs: told.lateMs });

/** The command a person skips `duty` with. */
const skipOf = (duty: RunDuty, run: string) => `nemia condition ${run} ${duty.name} --status True`;

/** Whether the program that holds `duty` runs, in words; none where nobody read it. */
const runsWords = (duty: RunDuty, programs: DutyTold['programs']) => {
  if (programs === undefined) return '';
  const one = programs.find((p) => p.name === duty.program);
  if (one?.phase === 'Running') return ', which is running';
  return one === undefined ? ', which is not running' : `, which is not running (${one.phase.toLowerCase()})`;
};

/** The time a duty was asked at, as its words say it, to the minute. */
const askedWords = (askedAt: number | null) =>
  askedAt === null ? '' : ` at ${new Date(askedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

/** Whether `duty` is of the setup of a run that ended: nothing waits for it, and the run owes it no more. */
const isOver = (duty: RunDuty, told: Pick<DutyTold, 'ended'>) => duty.phase === 'setup' && told.ended;

/** The command that skips `duty`, after what it is for: a required setup alone keeps the run from going on. */
const skipWords = (duty: RunDuty, run: string) => {
  if (duty.phase === 'teardown') return `To skip it: ${skipOf(duty, run)}`;
  return duty.required ? `To go on without it: ${skipOf(duty, run)}` : `The run does not wait for it. To skip it: ${skipOf(duty, run)}`;
};

/**
 * What a person reads of a duty that is not done, null once it is: which program holds it, what it answered, and, where the duty is late or
 * nobody holds it, whether the program runs and the command that skips it. The words stay the same while the duty does. Pure.
 * @param duty The duty as its row keeps it.
 * @param told The run and whether it ended, the time now, after how long a duty is late, and where the programs stand, where read.
 */
export const dutyWords = (duty: RunDuty, told: DutyTold) => {
  const { name, program, mark, answer } = duty;
  if (mark === 'done') return null;
  if (isOver(duty, told)) return `the run ended before ${name} of its setup was done, and nothing waits for it any more`;
  if (!duty.held)
    return `no program of its factory takes ${name} any more (${program} did)${mark === 'idle' ? '' : `: skip it with ${skipOf(duty, told.run)}`}`;
  if (mark === 'idle')
    return `the program ${program} is asked for ${name} ${duty.phase === 'setup' ? 'when the run is due to file its first step' : 'when the ended run gives back what it holds'}`;
  const said = answer?.message ? `: ${answer.message}` : '';
  const stood = `the program ${program} ${mark === 'failed' ? `answered that ${name} failed` : `was asked for ${name}${askedWords(duty.askedAt)}`}${said}`;
  if (!isLate(duty, told)) return stood;
  return `${stood}. It is late: ${program}${runsWords(duty, told.programs) || ' has not finished it'}. ${skipWords(duty, told.run)}`;
};

/**
 * A program's duty as it is served, in the shape Nemia's own duties of the phase have (`SetupDuty`, `TeardownDuty`). Pure.
 * @param duty The duty as its row keeps it.
 * @param told The run, the time now, after how long a duty is late, and where the programs stand, where read.
 */
export const dutyServed = (duty: RunDuty, told: DutyTold) =>
  ({
    name: duty.name,
    holder: duty.program,
    required: duty.required,
    ...dutyStands(duty),
    message: dutyWords(duty, told),
    ...(duty.askedAt === null
      ? {}
      : {
          asked: {
            at: new Date(duty.askedAt).toISOString(),
            try: duty.tries,
            ...(duty.answer?.message ? { message: duty.answer.message } : {}),
            late: !isOver(duty, told) && isLate(duty, told),
          },
        }),
  }) satisfies SetupDuty;
