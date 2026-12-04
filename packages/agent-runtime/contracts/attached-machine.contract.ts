/**
 * An attached session's run file as a machine (agent-runtime, src/harness/claude/attached-machine.ts): what an event does to the
 * word its run file says (`attachedMove`). The word is read afresh from the file before each write, never carried, and the store that
 * writes the file asks this function first (`writeRun`, src/harness/claude/attached-file.ts): a move it refuses is one nothing
 * writes. The laws below say every answer it gives, so the result is open nowhere.
 *
 * The machine's words are declared here and taken by the code, so this file reads nothing of `src` and stands before the code does.
 *
 * The laws are the holder's: a run file is started once, a parked file is its holder's last word until another holder takes it up or
 * ends it, an ended session stays ended, and a fact written beside the word never moves it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a holder writes of a session: `working` while a holder runs a turn of it, `idle` once a long-lived session's turn ended and it
 * waits with its input open for the next words, `parked` once a holder let it go, for the next to resume; `completed`, `failed` or
 * `canceled` once it ended.
 */
export type AttachedState = 'working' | 'idle' | 'parked' | 'completed' | 'failed' | 'canceled';

/** The word a run file is read at before a write: its state, or `none` where there is no run file, or none a holder wrote. */
export type AttachedFrom = AttachedState | 'none';

/**
 * What moves a run file: a holder starts a new session (`started`) or takes up one left behind (`taken-up`); a turn begins or goes on
 * (`worked`: words heard, a cut told, a turn that left words unanswered); a long-lived session's turn ends with nothing owed
 * (`waited`); a fact is written beside the word (`noted`); the holder lets it go (`let-go`) and then takes its process's facts off
 * (`released`); the session ends as it says (`completed`, `failed`, `canceled`).
 */
export type AttachedEvent =
  | 'started'
  | 'taken-up'
  | 'worked'
  | 'waited'
  | 'noted'
  | 'let-go'
  | 'released'
  | 'completed'
  | 'failed'
  | 'canceled';

/** What an event does to a run file at a word: moves it to another, leaves the word as it stands (the facts written), or is refused. */
export type AttachedMove =
  | { readonly kind: 'edge'; readonly to: AttachedState }
  | { readonly kind: 'stays' }
  | { readonly kind: 'refused' };

/** The word a run file says after `move`, made at `from`; undefined where the move was refused and nothing is written. */
const lands = (from: AttachedFrom, move: AttachedMove) =>
  move.kind === 'edge' ? move.to : move.kind === 'stays' ? from : undefined;

/** A word a holder still runs the session in: at work, idle between turns, or let go for the next holder. */
const open = (from: AttachedFrom) => from === 'working' || from === 'idle' || from === 'parked';

/** A word of a session a holder runs in this process now: at work or idle, never parked. */
const held = (from: AttachedFrom) => from === 'working' || from === 'idle';

/** A word of a session that ended. */
const over = (from: AttachedFrom) => from === 'completed' || from === 'failed' || from === 'canceled';

const attachedMoveSpec = spec<(from: AttachedFrom, event: AttachedEvent) => AttachedMove>({
  ensures: {
    noEdgeToItself: {
      description: 'A move that leaves the word as it stands says so (`stays`), never an edge back to the same word',
      condition: ({ input: [from], output }) => output.kind !== 'edge' || output.to !== from,
    },
    aRunFileIsStartedOnce: {
      description: 'A new session is started, at work, exactly where no run file stands: one already written is never started over',
      condition: ({ input: [from, event], output }) =>
        event !== 'started' || lands(from, output) === (from === 'none' ? 'working' : undefined),
    },
    onlyAnOpenSessionIsTakenUp: {
      description: 'A take-up resumes the session at work exactly where a holder still runs it, let go or not; never an ended one',
      condition: ({ input: [from, event], output }) =>
        event !== 'taken-up' || lands(from, output) === (open(from) ? 'working' : undefined),
    },
    wordsPutAHeldSessionAtWork: {
      description:
        'Words heard, a cut told or a turn that left words unanswered put a held session at work; a parked file is the last word of the holder that let it go, and an ended one is over',
      condition: ({ input: [from, event], output }) =>
        event !== 'worked' || lands(from, output) === (held(from) ? 'working' : undefined),
    },
    aHeldTurnEndsIdle: {
      description: 'A turn that ended with nothing owed leaves a held session idle, and is refused on any other file',
      condition: ({ input: [from, event], output }) =>
        event !== 'waited' || lands(from, output) === (held(from) ? 'idle' : undefined),
    },
    aLetGoParksWhatIsHeld: {
      description: 'A let-go parks a session at work or idle, and is refused on a file already parked, ended or absent',
      condition: ({ input: [from, event], output }) =>
        event !== 'let-go' || lands(from, output) === (held(from) ? 'parked' : undefined),
    },
    aReleaseTouchesOnlyAParkedFile: {
      description: 'Taking the process facts of a let-go off leaves a parked file parked, and writes no other file',
      condition: ({ input: [from, event], output }) =>
        event !== 'released' || lands(from, output) === (from === 'parked' ? 'parked' : undefined),
    },
    factsNeverMoveTheWord: {
      description:
        'A fact written beside the word leaves it as it stands, on a held or ended file; never on a parked one, the last word of the holder that let it go, nor where none stands',
      condition: ({ input: [from, event], output }) =>
        event !== 'noted' || lands(from, output) === (held(from) || over(from) ? from : undefined),
    },
    anOpenSessionEndsAsItSays: {
      description:
        'An end lands on its own word from any open file, the take-up of one left behind included, and is refused where none stands or one already ended',
      condition: ({ input: [from, event], output }) =>
        (event !== 'completed' && event !== 'failed' && event !== 'canceled') ||
        lands(from, output) === (open(from) ? event : undefined),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type AttachedMoved = Implementation<typeof attachedMoveSpec>;
