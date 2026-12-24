/**
 * A duty a factory's program holds in a run's setup or teardown (agent-orchestrator, src/duty/duty.ts; no code yet): where it is asked and
 * how it was answered, as a machine (`dutyMove`), what is served of it (`dutyStands`), whether it keeps what waits on it (`dutyHolds`),
 * whether it is late (`dutyLate`) and who may answer it (`dutyWriteRefusal`). Its state is written on a row of its own beside the run's,
 * in the run's keyspace, by those moves alone, so a restart keeps when it was asked.
 *
 * Nothing here names a run, a program or what a duty does: whatever has a phase that asks something and waits for it can hold one.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whether `n` is a whole number of milliseconds well inside what a double holds exactly. */
const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2 ** 50;

/** Where a duty is: not asked (`idle`), asked and not decided, answered as failed, or answered as done. */
export type DutyMark = 'idle' | 'asked' | 'failed' | 'done';

/**
 * What moves a duty: its phase asks it (`ask`); it is answered done (`True`), failed (`False`) or not decided yet (`Unknown`); or what it
 * was asked of goes on again, so it is to be asked anew (`reopen`).
 */
export type DutyEvent = 'ask' | 'True' | 'False' | 'Unknown' | 'reopen';

/** What an event does: move it, leave it as it is, or be refused, since nobody asked it. */
export type DutyMove = { readonly kind: 'edge'; readonly to: DutyMark } | { readonly kind: 'stays' } | { readonly kind: 'refused' };

/** Whether `event` is an answer. */
const isAnswer = (event: DutyEvent) => event === 'True' || event === 'False' || event === 'Unknown';

/** Where `move` leaves a duty that was at `from`. */
const after = (from: DutyMark, move: DutyMove) => (move.kind === 'edge' ? move.to : from);

const dutyMoveSpec = spec<(from: DutyMark, event: DutyEvent) => DutyMove>({
  ensures: {
    onlyAnAskedDutyIsAnswered: {
      description: 'An event is refused exactly when it answers a duty nobody asked',
      condition: ({ input: [from, event], output }) => (output.kind === 'refused') === (from === 'idle' && isAnswer(event)),
    },
    askingAsksOnce: {
      description: 'A duty not asked becomes asked, and asking again one already asked, failed or done changes nothing',
      condition: ({ input: [from, event], output }) => event !== 'ask' || after(from, output) === (from === 'idle' ? 'asked' : from),
    },
    aDutyDoneStaysDone: {
      description: 'No answer changes a duty that is done, so a late one never undoes a skip',
      condition: ({ input: [from, event], output }) => !(from === 'done' && isAnswer(event)) || output.kind === 'stays',
    },
    anAnswerIsKeptAsSaid: {
      description: 'An asked or failed duty is done, failed or asked still as its answer says True, False or Unknown',
      condition: ({ input: [from, event], output }) =>
        !((from === 'asked' || from === 'failed') && isAnswer(event)) ||
        after(from, output) === (event === 'True' ? 'done' : event === 'False' ? 'failed' : 'asked'),
    },
    reopeningForgetsTheAnswer: {
      description: 'A duty reopened is not asked, whatever was answered',
      condition: ({ input: [from, event], output }) => event !== 'reopen' || after(from, output) === 'idle',
    },
    anEdgeMoves: {
      description: 'A move to where the duty already is is no move',
      condition: ({ input: [from], output }) => output.kind !== 'edge' || output.to !== from,
    },
  },
});
export type DutyMoved = Implementation<typeof dutyMoveSpec>;

/** Why a program's duty is not done: not asked yet, asked and not answered, answered as failed, or no program holds it any more. */
export type DutyReason = 'NotAsked' | 'Asked' | 'Failed' | 'HolderGone';

/** Where a duty stands, in the words every duty of a run has (`run-setup.contract.ts`, `run-teardown.contract.ts`), and why. */
export type DutyStood = { readonly state: 'pending' | 'done' | 'failed'; readonly reason: DutyReason | null };

/** What `dutyStands` reads: where the duty is, and whether a program of the factory declares it now. */
export type DutyStandsFacts = { readonly mark: DutyMark; readonly held: boolean };

const dutyStandsSpec = spec<(facts: DutyStandsFacts) => DutyStood>({
  ensures: {
    doneExactlyWhenAnsweredSo: {
      description: 'A duty is done exactly when it was answered so, and gives no reason exactly then',
      condition: ({ input: [f], output }) => (output.state === 'done') === (f.mark === 'done') && (output.reason === null) === (f.mark === 'done'),
    },
    oneNobodyHoldsSaysSo: {
      description: 'A duty not done that no program holds any more says so, whatever was asked or answered',
      condition: ({ input: [f], output }) => (output.reason === 'HolderGone') === (f.mark !== 'done' && !f.held),
    },
    aHeldOneSaysWhereItIs: {
      description: 'A duty a program holds and has not done says whether it was asked, and whether it failed',
      condition: ({ input: [f], output }) =>
        f.mark === 'done' || !f.held || output.reason === (f.mark === 'idle' ? 'NotAsked' : f.mark === 'asked' ? 'Asked' : 'Failed'),
    },
    failedExactlyWhenItSaysFailed: {
      description: 'A duty is failed exactly when its reason is that it failed',
      condition: ({ output }) => (output.state === 'failed') === (output.reason === 'Failed'),
    },
  },
});
export type DutyStands = Implementation<typeof dutyStandsSpec>;

/** What `dutyHolds` reads: how long the duty has been asked, and the longest what waits on it waits, null for as long as it takes. */
export type DutyHoldsFacts = {
  readonly required: boolean;
  readonly held: boolean;
  readonly mark: DutyMark;
  /** How long ago it was asked, in ms; 0 where it was not. */
  readonly waitedMs: number;
  readonly mostMs: number | null;
};

const dutyHoldsSpec = spec<(facts: DutyHoldsFacts) => boolean>({
  requires: ({ input: [f] }) => whole(f.waitedMs) && (f.mostMs === null || whole(f.mostMs)),
  ensures: {
    whatIsNotOwedHoldsNothing: {
      description: 'A duty that is done, that is optional, or that no program holds any more keeps nothing waiting',
      condition: ({ input: [f], output }) => (f.mark !== 'done' && f.required && f.held) || !output,
    },
    anUnaskedOneHolds: {
      description: 'A required duty a program holds keeps what waits on it until it has been asked',
      condition: ({ input: [f], output }) => !(f.required && f.held && f.mark === 'idle') || output,
    },
    anAskedOneHoldsUntilItsTime: {
      description: 'A required duty asked and not done, failed or not, holds until its longest wait has passed, and for ever where it has none',
      condition: ({ input: [f], output }) =>
        !(f.required && f.held && (f.mark === 'asked' || f.mark === 'failed')) || output === (f.mostMs === null || f.waitedMs < f.mostMs),
    },
  },
});
export type DutyHolds = Implementation<typeof dutyHoldsSpec>;

/** What `dutyLate` reads: where the duty is, how long ago it was asked, and after how long it is late, in ms. */
export type DutyLateFacts = { readonly mark: DutyMark; readonly waitedMs: number; readonly lateMs: number };

const dutyLateSpec = spec<(facts: DutyLateFacts) => boolean>({
  requires: ({ input: [f] }) => whole(f.waitedMs) && whole(f.lateMs),
  ensures: {
    lateExactlyOnceItsTimePassed: {
      description: 'A duty is late exactly when it was asked, is not done, and was asked its time ago or more',
      condition: ({ input: [f], output }) => output === ((f.mark === 'asked' || f.mark === 'failed') && f.waitedMs >= f.lateMs),
    },
  },
});
export type DutyLate = Implementation<typeof dutyLateSpec>;

/** Who answers: a person, or not; and whether it is a program of the run's factory that declares the duty now. */
export type DutyWriter = { readonly person: boolean; readonly holds: boolean };

/** Why an answer is refused: the run has no such duty, the writer may not answer it, nobody asked it, or it speaks of another asking. */
export type DutyWriteRefusal = 'Undeclared' | 'Unwritten' | 'NotAsked' | 'OtherTry';

/** The duty as it is answered: where it is and how many times it has been asked; null where the run has none of the name. */
export type DutyAsked = { readonly mark: DutyMark; readonly tries: number } | null;

const dutyWriteRefusalSpec = spec<(writer: DutyWriter, duty: DutyAsked, tried: number) => DutyWriteRefusal | null>({
  ensures: {
    aDutyTheRunHasNot: {
      description: 'An answer to a duty the run has not is refused so, whoever writes it, and no other is',
      condition: ({ input: [, duty], output }) => (output === 'Undeclared') === (duty === null),
    },
    onlyItsProgramOrAPerson: {
      description: 'A duty is answered by a person or by the program that holds it, and by no one else',
      condition: ({ input: [writer, duty], output }) => duty === null || (output === 'Unwritten') === !(writer.person || writer.holds),
    },
    onlyOnceAsked: {
      description: 'One who may answer is refused before the duty is asked, a person too, and says so',
      condition: ({ input: [writer, duty], output }) =>
        duty === null || !(writer.person || writer.holds) || (output === 'NotAsked') === (duty.mark === 'idle'),
    },
    onlyForThisAsking: {
      description: 'An answer to an asked duty that speaks of an asking before is refused, and one that speaks of this one is taken',
      condition: ({ input: [writer, duty, tried], output }) =>
        duty === null ||
        !(writer.person || writer.holds) ||
        duty.mark === 'idle' ||
        output === (tried === duty.tries ? null : 'OtherTry'),
    },
  },
});
export type DutyWriteRefused = Implementation<typeof dutyWriteRefusalSpec>;
