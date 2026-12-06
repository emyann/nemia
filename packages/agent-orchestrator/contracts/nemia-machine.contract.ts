/**
 * Nemia's session as one machine (agent-orchestrator, src/nemia/nemia.ts): where she is, read afresh from the facts the keeper reads on a
 * beat (`nemiaStateOf`), and what each act of the keeper does to her from where she is (`nemiaMove`). The keeper (`src/nemia/keep.verb.ts`)
 * reads her state once a beat, through the one gatherer `nemia status` reads it through too (`src/nemia/her-state.verb.ts`), and asks
 * `nemiaMove` before each act it owes (`nemiaDue`, contracts/nemia-keep.contract.ts), carrying the state each move lands on to the next act
 * of the beat; an act the machine refuses is written nowhere. Her diagram is printed from these two functions.
 *
 * What the person and the engine do outside the keeper — a message in her chat, a binding made or taken back, her task ended from outside — is no move of
 * this machine: it changes the facts, and the next reading says where she is. The machine's words are declared here and taken by the
 * code, so this file reads nothing of `src`. The states are objects' (`NemiaState`), which the api serves as `NemiaStatus.state`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { NemiaState } from 'objects';
import type { HerSubscription, HerTask, Keeping, NemiaAct } from './nemia-keep.contract.ts';

export type { NemiaState };

/**
 * What her state is read from, of all the keeper reads on a beat: the bindings that name her, her task's id, her folder's trust, whether the keeper's
 * last beat failed, the record's marks, the chat.
 */
export type NemiaFacts = Pick<Keeping, 'bound' | 'task' | 'trusted' | 'unkept' | 'rested' | 'heard' | 'owed' | 'answered'>;

/** What an act of the keeper does to her: moves her to another state, leaves her where she is, or is refused, written nowhere. */
export type NemiaMove = { readonly kind: 'edge'; readonly to: NemiaState } | { readonly kind: 'stays' } | { readonly kind: 'refused' };

/** Her task is open: filed, not settled, and no stop asked. */
const isOpen = (t: HerTask | undefined) => t !== undefined && !t.settled && !t.stopRequested;

/** Someone wants her: a binding that names her, or a word of the person's in her chat waiting for her. */
const wanted = (k: NemiaFacts) => k.bound || k.owed === true || k.answered === true;

/**
 * A new task of hers is owed: none open, she is wanted, and she never had one, the last was put to rest, or the person spoke after it
 * ended.
 */
const mayFile = (k: NemiaFacts, t: HerTask | undefined) =>
  !isOpen(t) && wanted(k) && (t === undefined || k.rested === true || k.heard === true);

/** Her subscription tells her current task, with her scope and her selectors. */
const proper = (k: NemiaFacts, s: HerSubscription | undefined) =>
  s !== undefined && k.task !== undefined && s.task === k.task && s.scoped && s.selected;

/** Her open task, not put to rest by the keeper. */
const live = (k: NemiaFacts, t: HerTask | undefined) => isOpen(t) && k.rested !== true;

/** Her task ended with no rest of the keeper's, and the person has said nothing since. */
const stoppedUnheard = (k: NemiaFacts, t: HerTask | undefined) => t !== undefined && !isOpen(t) && k.rested !== true && k.heard !== true;

/** Her task put to rest by the keeper and not settled yet, no new one owed. */
const goingToRest = (k: NemiaFacts, t: HerTask | undefined) => t !== undefined && k.rested === true && !t.settled && !mayFile(k, t);

const nemiaStateOfSpec = spec<(facts: NemiaFacts, task: HerTask | undefined, subscribed: HerSubscription | undefined) => NemiaState>({
  ensures: {
    keptExactlyWhenOperatingSubscribed: {
      description: 'She is kept exactly when her task is open, not put to rest, a binding names her and her subscription is hers',
      condition: ({ input: [k, t, s], output }) => (output === 'kept') === (live(k, t) && k.bound && proper(k, s)),
    },
    filedExactlyWhenOperatingUnsubscribed: {
      description:
        'She is filed exactly when her task is open, not put to rest, a binding names her and no subscription of hers tells it',
      condition: ({ input: [k, t, s], output }) => (output === 'filed') === (live(k, t) && k.bound && !proper(k, s)),
    },
    talkingExactlyWhenOpenAndUnbound: {
      description: 'She is talking exactly when her task is open, not put to rest, and no binding names her',
      condition: ({ input: [k, t], output }) => (output === 'talking') === (live(k, t) && !k.bound),
    },
    leavingExactlyWhenRestedUnsettled: {
      description: 'She is leaving exactly when the keeper put her task to rest, it has not settled, and no new task is owed',
      condition: ({ input: [k, t], output }) => (output === 'leaving') === goingToRest(k, t),
    },
    dueExactlyWhenAFilingIsOwedTrusted: {
      description:
        'She is due exactly when a new task is owed — none open, she is wanted, and her last was put to rest or spoken to since it ended — her folder is not known untrusted, and the keeper’s last beat did not fail',
      condition: ({ input: [k, t], output }) => (output === 'due') === (mayFile(k, t) && k.trusted !== false && k.unkept !== true),
    },
    untrustedExactlyWhenAFilingIsOwedUntrusted: {
      description:
        'She is untrusted exactly when a new task is owed and her harness does not trust her folder, whether or not the keeper’s last beat failed: the trust is the cause the person mends first',
      condition: ({ input: [k, t], output }) => (output === 'untrusted') === (mayFile(k, t) && k.trusted === false),
    },
    unkeptExactlyWhenAFilingIsOwedAndTheLastBeatFailed: {
      description:
        'She is unkept exactly when a new task is owed, her folder is not known untrusted, and the keeper’s record says its last beat failed',
      condition: ({ input: [k, t], output }) => (output === 'unkept') === (mayFile(k, t) && k.trusted !== false && k.unkept === true),
    },
    stoppedExactlyWhenEndedAndUnheard: {
      description:
        'She is stopped exactly when her task ended with no rest of the keeper’s and the person has said nothing since: a word after the end lifts it',
      condition: ({ input: [k, t], output }) => (output === 'stopped') === stoppedUnheard(k, t),
    },
    restingExactlyWhenNothingElse: {
      description:
        'She is resting exactly when no task of hers is open, none is owed, none ended unheard, and none is still being put to rest',
      condition: ({ input: [k, t], output }) =>
        (output === 'resting') === (!isOpen(t) && !mayFile(k, t) && !stoppedUnheard(k, t) && !goingToRest(k, t)),
    },
  },
});

/** Where she is, read from the facts of a beat. */
export type NemiaStateOf = Implementation<typeof nemiaStateOfSpec>;

/** The acts that only speak to her session or mark it, which change nothing of where she is. */
const speaks = (a: NemiaAct) => a === 'markIdle' || a === 'sayCustom' || a === 'sayOutbox' || a === 'record' || a === 'answer';

/** Whether `move` goes to `to`. */
const goes = (move: NemiaMove, to: NemiaState) => move.kind === 'edge' && move.to === to;

const nemiaMoveSpec = spec<(from: NemiaState, act: NemiaAct, bound: boolean) => NemiaMove>({
  ensures: {
    trustTakesAnUntrustedFolderToDue: {
      description: 'Her folder’s trust given moves her from untrusted to due, and is refused from every other state',
      condition: ({ input: [from, act], output }) =>
        act !== 'trust' || (from === 'untrusted' ? goes(output, 'due') : output.kind === 'refused'),
    },
    aFilingLandsByTheBinding: {
      description:
        'A filing from due, or tried again from unkept, lands on filed while a binding names her and on talking while none does, and is refused from every other state',
      condition: ({ input: [from, act, bound], output }) =>
        act !== 'file' || (from === 'due' || from === 'unkept' ? goes(output, bound ? 'filed' : 'talking') : output.kind === 'refused'),
    },
    aSubscriptionKeepsAFiledSession: {
      description: 'Her subscription put moves her from filed to kept, and is refused from every other state',
      condition: ({ input: [from, act], output }) =>
        act !== 'subscribe' || (from === 'filed' ? goes(output, 'kept') : output.kind === 'refused'),
    },
    aDropNeverUnsubscribesAKeptSession: {
      description: 'A subscription of hers dropped leaves her where she is, and is refused while she is kept under it',
      condition: ({ input: [from, act], output }) =>
        act !== 'drop' || (from === 'kept' ? output.kind === 'refused' : output.kind === 'stays'),
    },
    aRestEndsTheConversationAlone: {
      description:
        'A rest moves her from talking to leaving, leaves her leaving where its stop was not yet taken, and is refused from every other state, operating above all',
      condition: ({ input: [from, act], output }) =>
        act !== 'rest' ||
        (from === 'talking' ? goes(output, 'leaving') : from === 'leaving' ? output.kind === 'stays' : output.kind === 'refused'),
    },
    aRollEndsALiveSession: {
      description:
        'A roll moves her from kept or talking to leaving, bound or not, and is refused from every other state: the filing after it is owed by the facts it leaves',
      condition: ({ input: [from, act], output }) =>
        act !== 'roll' || (from === 'kept' || from === 'talking' ? goes(output, 'leaving') : output.kind === 'refused'),
    },
    anEndMarkedOnlyWhileStopped: {
      description: 'Her task’s end with no rest is marked only while she is stopped, and the mark leaves her stopped',
      condition: ({ input: [from, act], output }) =>
        act !== 'markStopped' || (from === 'stopped' ? output.kind === 'stays' : output.kind === 'refused'),
    },
    wordsOnlyToASessionTheKeeperSpeaksTo: {
      description:
        'Words said to her session, her questions written down, the person’s answers carried and her idle mark are taken only while she is kept or talking, and leave her there',
      condition: ({ input: [from, act], output }) =>
        !speaks(act) || (from === 'kept' || from === 'talking' ? output.kind === 'stays' : output.kind === 'refused'),
    },
    nothingTheKeeperDoesLiftsAStop: {
      description: 'No act of the keeper moves her out of stopped: only the person’s word after the end does',
      condition: ({ input: [from], output }) => from !== 'stopped' || output.kind !== 'edge',
    },
  },
});

/** What an act of the keeper does to her from where she is. */
export type NemiaMoved = Implementation<typeof nemiaMoveSpec>;
