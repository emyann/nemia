/**
 * An attached session's run file as a state machine: the word its run file says (`AttachedState`), read afresh from the file before
 * each write and never carried, the events that move it (`AttachedEvent`), and what each does at each word (`attachedMove`), proved
 * law by law (contracts/attached-machine.contract.ts). The store that writes the file asks `attachedMove` before it writes
 * (`writeRun`, attached-file.ts), so a move it does not make is one nothing writes. What a word means to a reader is a table over the
 * words (`OPEN`, `IN_TURN`, `LET_GO`, `SIGHTED_AS`), so a word added with no line there fails the typecheck. The machine's words are
 * the contract's, which this file takes and hands on. `attachedDiagram` prints it for the package's README, between
 * `diagram:attached` markers. Pure.
 */
import type { SessionState } from '../../core/index.ts';
import type {
  AttachedEvent,
  AttachedFrom,
  AttachedMove,
  AttachedMoved,
  AttachedState,
} from '../../../contracts/attached-machine.contract.ts';

export type { AttachedEvent, AttachedFrom, AttachedMove, AttachedState } from '../../../contracts/attached-machine.contract.ts';

/** Every word a run file says, in the order the diagram names them. */
export const ATTACHED_STATES = ['working', 'idle', 'parked', 'completed', 'failed', 'canceled'] as const satisfies readonly AttachedState[];

/** Every event, each with the fact that makes it, as the diagram says it. */
export const ATTACHED_EVENTS: Readonly<Record<AttachedEvent, string>> = {
  started: 'a new session started',
  'taken-up': 'a holder took the session up',
  worked: 'words heard, a cut told, or words left unanswered',
  waited: 'a turn ended with nothing owed',
  noted: 'a fact written beside the word',
  'let-go': 'its holder let it go',
  released: 'the process facts of a let-go taken off',
  completed: 'it completed',
  failed: 'it failed',
  canceled: 'it was canceled',
};

const held = (from: AttachedFrom) => from === 'working' || from === 'idle';
const open = (from: AttachedFrom) => held(from) || from === 'parked';
const over = (from: AttachedFrom) => from === 'completed' || from === 'failed' || from === 'canceled';

const stays = { kind: 'stays' } as const satisfies AttachedMove;
const edge = (to: AttachedState, from: AttachedFrom) => (to === from ? stays : ({ kind: 'edge', to } as const));
const refused = { kind: 'refused' } as const satisfies AttachedMove;
const lands = (ok: boolean, word: AttachedState, from: AttachedFrom) => (ok ? edge(word, from) : refused);

/**
 * What an event does to a run file at a word (contracts/attached-machine.contract.ts).
 * @param from The word the run file says, read from the file now; `none` where there is none.
 * @param event What is asked of the file: a start, a take-up, a turn's move, a fact, a let-go or an end.
 */
export const attachedMove: AttachedMoved = (from: AttachedFrom, event: AttachedEvent) => {
  switch (event) {
    case 'started':
      return lands(from === 'none', 'working', from);
    case 'taken-up':
      return lands(open(from), 'working', from);
    case 'worked':
      return lands(held(from), 'working', from);
    case 'waited':
      return lands(held(from), 'idle', from);
    case 'noted':
      return held(from) || over(from) ? stays : refused;
    case 'let-go':
      return lands(held(from), 'parked', from);
    case 'released':
      return from === 'parked' ? stays : refused;
    case 'completed':
    case 'failed':
    case 'canceled':
      return lands(open(from), event, from);
  }
};

/** Whether a holder still runs the session in a word: at work, idle between turns, or let go for the next holder. */
export const OPEN: Readonly<Record<AttachedState, boolean>> = {
  working: true,
  idle: true,
  parked: true,
  completed: false,
  failed: false,
  canceled: false,
};

/** Whether a turn runs at a word, which a call can be in, be held back in, or be interrupted. */
export const IN_TURN: Readonly<Record<AttachedState, boolean>> = {
  working: true,
  idle: false,
  parked: false,
  completed: false,
  failed: false,
  canceled: false,
};

/** Whether a word is the last of the holder that let the session go: any holder takes it up, and its follower's push is over. */
export const LET_GO: Readonly<Record<AttachedState, boolean>> = {
  working: false,
  idle: false,
  parked: true,
  completed: false,
  failed: false,
  canceled: false,
};

/** The state a sighting says for a word: a session nobody holds is `working`, one idle between turns is `input-required`. */
export const SIGHTED_AS: Readonly<Record<AttachedState, SessionState>> = {
  working: 'working',
  idle: 'input-required',
  parked: 'working',
  completed: 'completed',
  failed: 'failed',
  canceled: 'canceled',
};

const attachedEdges = () =>
  (['none', ...ATTACHED_STATES] as const).flatMap((from) =>
    (Object.keys(ATTACHED_EVENTS) as AttachedEvent[]).flatMap((event) => {
      const move = attachedMove(from, event);
      return move.kind === 'edge' ? [{ from, to: move.to, event }] : [];
    }),
  );

/**
 * The run file as a Mermaid state diagram: every move `attachedMove` makes, by the fact that makes it.
 * @public
 */
export const attachedDiagram = () =>
  ['stateDiagram-v2', '  [*] --> none', ...attachedEdges().map((e) => `  ${e.from} --> ${e.to}: ${ATTACHED_EVENTS[e.event]}`)].join('\n');
