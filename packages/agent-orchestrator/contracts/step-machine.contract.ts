/**
 * A step's lifecycle in a run, as a machine (agent-orchestrator, src/step-machine/step-machine.ts): whether a step reading `from` on one
 * pass and `to` on the next made a move the machine draws (`stepMove`). `ownStatus` and `standing` (status.ts) work the word out
 * afresh on every pass, from facts, and keep doing so: the machine decides nothing a pass does. It is the drawing of what they may
 * do, held to them by a replay of their scenarios (`step-machine.test.ts`), whose every consecutive pair of words must be a move
 * this answers `edge` or `stays`.
 *
 * The laws say what a step's words mean, not the table: a step in flight is never unfiled, nothing is verified before it ran,
 * and a step judged by a check never reads as one with none. A route not taken skips only what was never filed, and a workflow node that
 * filed its card stays `sent`. A join that passed stays `joined`, whatever becomes of its parts' runs later, and it is no work of its own:
 * it is never filed, checked or tried, so it moves among its own words alone.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepStatus } from '../src/record/record.ts';

/**
 * What a pair of a step's words is: no move (`stays`), a move the machine draws, named by the event that makes it (`edge`), or
 * one it does not draw (`refused`), which the replay fails on.
 */
export type StepTransition = { kind: 'stays' } | { kind: 'edge'; event: string } | { kind: 'refused' };

/** A step's word: `StepStatus` itself, `skipped` (a node on a route not taken) and `sent` (a workflow node that filed its card) in it. */
export type StepWord = StepStatus;

/** The words only a step judged by a check reads: `verified` needs a passed check, and `checking` and `failed (check)` one filed. */
const CHECKED: ReadonlySet<StepWord> = new Set<StepWord>(['checking', 'verified', 'failed (check)']);

/** Whether `word` is one of `words`: over plain strings, so a law may name a word the status does not carry yet. */
const is = (word: string, words: readonly string[]) => words.includes(word);

/** The words no step is left out from: nothing of it filed, its work done or at its gate, or a node that is no work of its own. */
const NEVER_LEFT_OUT: readonly string[] = [
  'pending',
  'skipped',
  'sent',
  'verified',
  'unverified',
  'awaiting approval',
  'joining',
  'part stopped',
  'joined',
];

/** The words a join alone reads. */
const JOIN: readonly string[] = ['joining', 'part stopped', 'joined'];

const stepMoveSpec = spec<(from: StepWord, to: StepWord) => StepTransition>({
  /**
   * Which move between two different words is drawn and which refused is the table's, held to `stepStatus` by the replay
   * (`step-machine.test.ts`), not a law: the laws say only the moves no table may draw.
   */
  open: ['output.kind'],
  ensures: {
    stayingIsNoMove: {
      description: 'A step that reads the same word on two passes made no move, and two different words are always a move',
      condition: ({ input: [from, to], output }) => (from === to) === (output.kind === 'stays'),
    },
    nothingInFlightIsUnfiled: {
      description:
        'A step in flight — its session running, its check or its landing pending — is never unfiled: a filed step reads pending again only once it stopped or signed off, where a round, a send-back or an ending’s gate leaves it',
      condition: ({ input: [from, to], output }) =>
        (from !== 'running' && from !== 'checking') || to !== 'pending' || output.kind === 'refused',
    },
    /**
     * Loosened from the law that nothing is satisfied before it ran, which refused `unverified` from `pending` too. The routing build
     * loosens it there, on purpose: a condition whose eval is a table has no session to run, and reads `unverified` on the pass its
     * producer's closeout is read and its table answers. That `pending → unverified` is a condition's alone is held by the replay
     * (`step-machine.test.ts`), which walks it on a table condition and on nothing else.
     */
    verifiedOnlyAfterItRan: {
      description:
        'A step not yet filed is never verified on the next pass: a check judges work done, and only a condition its table answered is satisfied unfiled',
      condition: ({ input: [from, to], output }) => from !== 'pending' || to !== 'verified' || output.kind === 'refused',
    },
    aCheckedStepNeverReadsUnchecked: {
      description:
        'A step judged by a check never reads unverified, nor one with no check verified, checking or failed (check): its check is frozen with it',
      condition: ({ input: [from, to], output }) =>
        !((CHECKED.has(from) && to === 'unverified') || (from === 'unverified' && CHECKED.has(to))) || output.kind === 'refused',
    },
    skippedExactlyFromPending: {
      description:
        'A route not taken skips a node never filed, and nothing else: a move into skipped is drawn exactly from pending, since once a follower is filed the route is settled',
      condition: ({ input: [from, to], output }) => to !== 'skipped' || from === to || (output.kind === 'edge') === (from === 'pending'),
    },
    unskippedExactlyToPending: {
      description:
        'A skipped node moves exactly back to pending: a new route, named before any follower is filed, un-skips a node that was never filed',
      condition: ({ input: [from, to], output }) => from !== 'skipped' || from === to || (output.kind === 'edge') === (to === 'pending'),
    },
    sentExactlyFromPending: {
      description:
        'A workflow node reads sent exactly from pending: the card it files is its whole work, with no session, check or gate before it',
      condition: ({ input: [from, to], output }) => to !== 'sent' || from === to || (output.kind === 'edge') === (from === 'pending'),
    },
    onlyAStoppedStepIsLeftOut: {
      description:
        'A step is left out only from work or a stop: never one unfiled, skipped, done, sent, at its gate, or a join',
      condition: ({ input: [from, to], output }) =>
        !is(to, ['left out']) || !is(from, NEVER_LEFT_OUT) || output.kind === 'refused',
    },
    aCardFiledStaysFiled: {
      description:
        'A workflow node that sent its card never moves again: a card filed is never taken back, and no round crosses a condition',
      condition: ({ input: [from, to], output }) => from !== 'sent' || from === to || output.kind === 'refused',
    },
    aPassedJoinStaysPassed: {
      description: 'A join that passed never moves again: a part retried, called off or forgotten later does not undo it',
      condition: ({ input: [from, to], output }) => !is(from, ['joined']) || from === to || output.kind === 'refused',
    },
    aJoinMovesAmongItsOwnWords: {
      description: 'A join is entered only from pending, and is left for no word but its own: it files, checks and tries nothing',
      condition: ({ input: [from, to], output }) =>
        from === to || is(from, JOIN) === is(to, JOIN) || (from === 'pending' && is(to, JOIN)) || output.kind === 'refused',
    },
    anEdgeNamesItsEvent: {
      description: 'A move the machine draws says what made it',
      condition: ({ output }) => output.kind !== 'edge' || output.event.trim() !== '',
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type StepMove = Implementation<typeof stepMoveSpec>;
