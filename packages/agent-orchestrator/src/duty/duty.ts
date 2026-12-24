/**
 * A duty of a run that a program of its factory holds, in setup or in teardown: where it is and what moves it (`dutyMove`), where it
 * stands and why (`dutyStands`), whether what waits on it still waits (`dutyHolds`), when it is late (`dutyLate`) and who may answer it
 * (`dutyWriteRefusal`), each proved by `contracts/run-duty.contract.ts`; and the machine's diagram (`dutyDiagram`). None of them names a
 * run, a step or a program, so whatever else takes a duty later holds it by the same machine. Pure.
 */
import type {
  DutyEvent,
  DutyHolds,
  DutyLate,
  DutyMark,
  DutyMoved,
  DutyStands,
  DutyWriteRefused,
} from '../../contracts/run-duty.contract.ts';

/** Every place of a duty, in the order the diagram names them. */
const DUTY_MARKS: readonly DutyMark[] = ['idle', 'asked', 'failed', 'done'];

/** Every event, each with the fact that makes it, as the diagram says it. */
const DUTY_EVENTS: Readonly<Record<DutyEvent, string>> = {
  ask: 'its phase asks it',
  True: 'answered True',
  False: 'answered False',
  Unknown: 'answered Unknown',
  reopen: 'what it was asked of goes on again',
};

/** The names of the duties Nemia holds itself, which no program's takes. */
export const OWN_DUTIES = ['worktree', 'dependencies'] as const;

/** The mark an answer leaves a duty with. */
const ANSWERED = { True: 'done', False: 'failed', Unknown: 'asked' } as const satisfies Record<'True' | 'False' | 'Unknown', DutyMark>;

/**
 * What `event` does to a duty at `from`: move it, leave it as it is, or be refused, where it answers a duty nobody asked. Pure.
 * @param from Where the duty is.
 * @param event What happened: it is asked, answered, or to be asked anew.
 */
export const dutyMove: DutyMoved = (from, event) => {
  if (event === 'ask') return from === 'idle' ? { kind: 'edge', to: 'asked' } : { kind: 'stays' };
  if (event === 'reopen') return from === 'idle' ? { kind: 'stays' } : { kind: 'edge', to: 'idle' };
  if (from === 'idle') return { kind: 'refused' };
  const to = event === 'True' ? ANSWERED.True : event === 'False' ? ANSWERED.False : ANSWERED.Unknown;
  return from === 'done' || from === to ? { kind: 'stays' } : { kind: 'edge', to };
};

/**
 * Where a duty stands, and why. Pure.
 * @param facts Where the duty is, and whether a program of the factory declares it now.
 */
export const dutyStands: DutyStands = (facts) => {
  if (facts.mark === 'done') return { state: 'done', reason: null };
  if (!facts.held) return { state: 'pending', reason: 'HolderGone' };
  if (facts.mark === 'failed') return { state: 'failed', reason: 'Failed' };
  return { state: 'pending', reason: facts.mark === 'idle' ? 'NotAsked' : 'Asked' };
};

/**
 * Whether what waits on a duty still waits: only on a required one a program holds, until it is done or its longest wait has passed. Pure.
 * @param facts The duty, how long ago it was asked, and the longest what waits on it waits, null for as long as it takes.
 */
export const dutyHolds: DutyHolds = (facts) => {
  if (facts.mark === 'done' || !facts.required || !facts.held) return false;
  return facts.mark === 'idle' || facts.mostMs === null || facts.waitedMs < facts.mostMs;
};

/**
 * Whether a duty is late: asked, not done, and asked its time ago or more. Pure.
 * @param facts Where the duty is, how long ago it was asked, and after how long it is late.
 */
export const dutyLate: DutyLate = (facts) => (facts.mark === 'asked' || facts.mark === 'failed') && facts.waitedMs >= facts.lateMs;

/**
 * Why an answer to a duty is refused, or null where it is taken. Pure.
 * @param writer Who answers: a person, or a program that declares the duty now.
 * @param duty The duty as it is answered, or null where the run has none of the name.
 * @param tried Which asking the answer speaks of, 1 for the first.
 */
export const dutyWriteRefusal: DutyWriteRefused = (writer, duty, tried) => {
  if (duty === null) return 'Undeclared';
  if (!writer.person && !writer.holds) return 'Unwritten';
  if (duty.mark === 'idle') return 'NotAsked';
  return tried === duty.tries ? null : 'OtherTry';
};

/**
 * A duty as a Mermaid state diagram: every move `dutyMove` makes, by the fact that makes it.
 * @public
 */
export const dutyDiagram = () =>
  [
    'stateDiagram-v2',
    '  [*] --> idle',
    ...DUTY_MARKS.flatMap((from) =>
      (Object.keys(DUTY_EVENTS) as DutyEvent[]).flatMap((event) => {
        const move = dutyMove(from, event);
        return move.kind === 'edge' ? [`  ${from} --> ${move.to}: ${DUTY_EVENTS[event]}`] : [];
      }),
    ),
  ].join('\n');
