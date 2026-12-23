/**
 * What a step asks around its gate (agent-orchestrator, src/step-asks/step-asks.ts): its closeout's field of the shape `asks`, a list
 * of two kinds. A `wait` names a run or a card, and is met when that work succeeds. A `do` is something only a person can do outside
 * Nemia, and is met when a person says so (`nemia condition <run> <step> <ask> --status True`). Seven decisions, each pure:
 *
 * - `asksRefused`: why the list itself is refused at sign-off, from the closeout and the step alone.
 * - `waitAskRefused`: why one wait is refused at sign-off, from what the store says of what it names.
 * - `askWriteRefused`: why a person's word on one ask is refused.
 * - `askStateOf`: whether an ask is open or met.
 * - `approvalHolds`: what an approval holds the run until, written with the approval in one transaction.
 * - `sentUnderHold` and `approvalHoldLifts`: what a hold an approval put lets go on at once, and whether taking an approval back lifts it.
 * - `heldFirst`: which nodes after the gate an open wait holds first, for a person to read at the gate.
 *
 * An ask never refuses an approval: none of these is read by `approvalRefusal`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CardRelease } from './card-release.contract.ts';
import type { WaitStanding } from './waited-run.contract.ts';

/** What a wait names: a run by its id, or a card by its name. */
export type AskTarget = { readonly kind: 'Run' | 'Card'; readonly name: string };

/** An ask as the list's own refusal reads it: its name, and what it waits on, null for a `do`. */
export type AskNamed = { readonly name: string; readonly on: AskTarget | null };

/**
 * Why a list of asks is refused, and the ask it is about: `Twice`, two asks of one name; `WaitedTwice`, two waits on one thing;
 * `Taken`, a name a check of the step already waits on as its condition, so one written word would answer both.
 */
export type AsksRefusal = { readonly reason: 'Twice' | 'WaitedTwice' | 'Taken'; readonly name: string };

/** Whether two waits name the same thing. */
const sameTarget = (a: AskTarget | null, b: AskTarget | null) => a !== null && b !== null && a.kind === b.kind && a.name === b.name;

/** Whether no two asks share a name. */
const namedOnce = (asks: readonly AskNamed[]) => asks.every((a, i) => asks.every((b, j) => i === j || a.name !== b.name));

/** Whether no two waits name the same thing. */
const waitedOnce = (asks: readonly AskNamed[]) => asks.every((a, i) => asks.every((b, j) => i === j || !sameTarget(a.on, b.on)));

/** Whether no ask takes the name of a condition the step's checks wait on. */
const namesFree = (asks: readonly AskNamed[], conditions: readonly string[]) => asks.every((a) => !conditions.includes(a.name));

const asksRefusedSpec = spec<(asks: readonly AskNamed[], conditions: readonly string[]) => AsksRefusal | null>({
  ensures: {
    aTakenListKeepsEveryRule: {
      description: 'A list is taken only where each ask has a name of its own, no thing is waited on twice, and no name is a condition’s',
      condition: ({ input: [asks, conditions], output }) =>
        output !== null || (namedOnce(asks) && waitedOnce(asks) && namesFree(asks, conditions)),
    },
    aRefusalSaysARuleTheListBreaks: {
      description: 'A list is refused only for a rule it breaks, and the reason is that rule',
      condition: ({ input: [asks, conditions], output }) =>
        output === null ||
        (output.reason === 'Twice' && !namedOnce(asks)) ||
        (output.reason === 'WaitedTwice' && !waitedOnce(asks)) ||
        (output.reason === 'Taken' && !namesFree(asks, conditions)),
    },
    aRefusalNamesAnAskOfTheList: {
      description: 'The ask a refusal names is one of the list, so the step finds it',
      condition: ({ input: [asks], output }) => output === null || asks.some((a) => a.name === output.name),
    },
  },
  /** A list that breaks two rules is refused for either: each is said again until none is broken. */
  open: ['output.reason', 'output.name'],
});
/** `asksRefused`'s type: why a list of asks is refused at sign-off, or null. */
export type AsksRefused = Implementation<typeof asksRefusedSpec>;

/**
 * What the store says of what a wait names, read once for the task that signed off. `known`: the store has that run or card. `own`: it
 * is the run itself, or a card the run was started from. `cancelled`: the run was cancelled, or the card's work was. `waitsBack`: it
 * waits, by any route, on the run that asks (`routeTo`, wait/wait.ts).
 */
export type WaitedFacts = {
  readonly known: boolean;
  readonly own: boolean;
  readonly cancelled: boolean;
  readonly waitsBack: boolean;
};

/** Why a wait is refused at sign-off, in the order it is said. */
export type WaitAskRefusal = 'Unknown' | 'Itself' | 'Cancelled' | 'Circle';

const waitAskRefusedSpec = spec<(facts: WaitedFacts) => WaitAskRefusal | null>({
  ensures: {
    takenExactlyWhenItCanEnd: {
      description:
        'A wait is taken exactly when what it names exists, is not the run itself, was not cancelled and does not wait on the run: one already met, or on a run that failed, is taken',
      condition: ({ input: [f], output }) => (output === null) === (f.known && !f.own && !f.cancelled && !f.waitsBack),
    },
    unknownIsSaidFirst: {
      description: 'A wait on a run or a card the store does not have is refused as unknown, whatever else is so',
      condition: ({ input: [f], output }) => f.known || output === 'Unknown',
    },
    itselfIsSaidNext: {
      description: 'A wait on the run itself, or on its own card, is refused as itself',
      condition: ({ input: [f], output }) => !f.known || !f.own || output === 'Itself',
    },
    cancelledIsSaidNext: {
      description: 'A wait on other work that was cancelled is refused as cancelled',
      condition: ({ input: [f], output }) => !f.known || f.own || !f.cancelled || output === 'Cancelled',
    },
    aCircleIsRefused: {
      description: 'A wait on other work that already waits on this run is refused as a circle',
      condition: ({ input: [f], output }) => !f.known || f.own || f.cancelled || !f.waitsBack || output === 'Circle',
    },
  },
});
/** `waitAskRefused`'s type: why a wait is refused at sign-off, or null. */
export type WaitAskRefused = Implementation<typeof waitAskRefusedSpec>;

/** A word written on an ask: the ask's kind, whether a person writes it, the try it speaks of and the try the step is on. */
export type AskWrite = { readonly kind: 'wait' | 'do'; readonly person: boolean; readonly try: number; readonly currentTry: number };

/** Why a word on an ask is refused: no person writes it, the ask is a wait, or it speaks of another try. */
export type AskWriteRefusal = 'NotPerson' | 'Waits' | 'OtherTry';

const askWriteRefusedSpec = spec<(write: AskWrite) => AskWriteRefusal | null>({
  ensures: {
    onlyAPersonSaysItIsDone: {
      description: 'No session, program or other agent writes on an ask, whatever its kind and its try',
      condition: ({ input: [w], output }) => w.person || output === 'NotPerson',
    },
    aWaitIsNeverTicked: {
      description: 'A person’s word on a wait is refused: the work it names meets it, or a person releases it',
      condition: ({ input: [w], output }) => !w.person || w.kind !== 'wait' || output === 'Waits',
    },
    anotherTrysAskIsRefused: {
      description: 'A person’s word on a thing to do is refused where it speaks of a try the step is not on',
      condition: ({ input: [w], output }) => !w.person || w.kind !== 'do' || w.try === w.currentTry || output === 'OtherTry',
    },
    aPersonTicksAThingToDo: {
      description: 'A person’s word on a thing to do, for the try the step is on, is taken',
      condition: ({ input: [w], output }) => !(w.person && w.kind === 'do' && w.try === w.currentTry) || output === null,
    },
  },
});
/** `askWriteRefused`'s type: why a word on an ask is refused, or null. */
export type AskWriteRefused = Implementation<typeof askWriteRefusedSpec>;

/**
 * An ask as its state is judged: a wait on a run by where that wait stands, a wait on a card by where the card's work does, and a thing
 * to do by the status a person wrote on it for this try, null where none did.
 */
export type AskRead =
  | { readonly kind: 'wait'; readonly on: 'Run'; readonly standing: WaitStanding }
  | { readonly kind: 'wait'; readonly on: 'Card'; readonly release: CardRelease }
  | { readonly kind: 'do'; readonly status: 'True' | 'False' | 'Unknown' | null };

/** Where an ask stands. */
export type AskState = 'open' | 'met';

const askStateSpec = spec<(ask: AskRead) => AskState>({
  ensures: {
    aWaitOnARunIsMetExactlyOnceReleased: {
      description:
        'A wait on a run is met exactly when that run releases its waiters, by its success or a person’s hand: never while it runs, failed, was cancelled or is gone',
      condition: ({ input: [ask], output }) =>
        !(ask.kind === 'wait' && ask.on === 'Run') || (output === 'met') === (ask.standing.kind === 'released'),
    },
    aWaitOnACardIsMetExactlyOnceItsWorkIs: {
      description: 'A wait on a card is met exactly when its work releases what waits on the card: never while no run was started from it',
      condition: ({ input: [ask], output }) =>
        !(ask.kind === 'wait' && ask.on === 'Card') || (output === 'met') === (ask.release.kind === 'released'),
    },
    aThingToDoIsMetExactlyOnceAPersonSaysSo: {
      description: 'A thing to do is met exactly while a person’s word on it says True: no word, or one taken back, leaves it open',
      condition: ({ input: [ask], output }) => ask.kind !== 'do' || (output === 'met') === (ask.status === 'True'),
    },
  },
});
/** `askStateOf`'s type: whether an ask is open or met. */
export type AskStateOf = Implementation<typeof askStateSpec>;

/** A wait of the gated step as the approval reads it: what it names, and whether it is met. */
export type GateWaitRead = { readonly on: AskTarget; readonly met: boolean };

/** What an approval holds its run until: the runs, and the cards, still waited on. */
export type ApprovalHold = { readonly runs: readonly string[]; readonly cards: readonly string[] };

/** Whether some wait on `kind` of `name` is open. */
const openOn = (waits: readonly GateWaitRead[], kind: 'Run' | 'Card', name: string) =>
  waits.some((w) => !w.met && w.on.kind === kind && w.on.name === name);

const approvalHoldsSpec = spec<(waits: readonly GateWaitRead[], follows: boolean) => ApprovalHold | null>({
  ensures: {
    holdsExactlyWhenAWaitIsOpenAndSomethingFollows: {
      description:
        'An approval puts a hold exactly when a wait of its step is open and the gate has something after it to hold: with every wait met, or none, it holds nothing',
      condition: ({ input: [waits, follows], output }) => (output !== null) === (follows && waits.some((w) => !w.met)),
    },
    everyOpenWaitIsHeldFor: {
      description: 'A hold an approval puts names every open wait, the run or the card it is on, one that can never be met among them',
      condition: ({ input: [waits], output }) =>
        output === null ||
        waits.every((w) => w.met || (w.on.kind === 'Run' ? output.runs.includes(w.on.name) : output.cards.includes(w.on.name))),
    },
    nothingElseIsHeldFor: {
      description: 'A hold an approval puts names nothing but an open wait',
      condition: ({ input: [waits], output }) =>
        output === null || (output.runs.every((r) => openOn(waits, 'Run', r)) && output.cards.every((c) => openOn(waits, 'Card', c))),
    },
  },
});
/** `approvalHolds`' type: what an approval holds its run until, or null for no hold. */
export type ApprovalHolds = Implementation<typeof approvalHoldsSpec>;

/**
 * A node due while its run is held: whether it carries out the changes a gate's approval accepted (a card node with `forEach`), and the
 * gated steps it comes after.
 */
export type DueNode = { readonly applies: boolean; readonly behind: readonly string[] };

const sentUnderHoldSpec = spec<(node: DueNode, gate: string | null) => boolean>({
  ensures: {
    aPersonsHoldStopsEverything: {
      description: 'Under a hold a person put, nothing due is sent',
      condition: ({ input: [, gate], output }) => gate !== null || output === false,
    },
    workWaits: {
      description: 'Under any hold, a node that does not carry out accepted changes waits for the lift',
      condition: ({ input: [node], output }) => node.applies || output === false,
    },
    anotherGatesChangesWait: {
      description: 'Changes listed behind another gate than the one whose approval put the hold wait for the lift',
      condition: ({ input: [node, gate], output }) => gate === null || node.behind.includes(gate) || output === false,
    },
    whatTheApprovalAcceptedIsCarriedOut: {
      description: 'The changes the approval accepted are carried out at once, under the hold that same approval put',
      condition: ({ input: [node, gate], output }) => !(gate !== null && node.applies && node.behind.includes(gate)) || output === true,
    },
  },
});
/** `sentUnderHold`'s type: whether a node due is sent though its run is held. */
export type SentUnderHold = Implementation<typeof sentUnderHoldSpec>;

/** One try of one gated step. */
export type GateTry = { readonly step: string; readonly try: number };

const approvalHoldLiftsSpec = spec<(approval: GateTry, heldBy: GateTry | null) => boolean>({
  ensures: {
    aPersonsHoldStays: {
      description: 'Taking an approval back leaves a hold a person put',
      condition: ({ input: [, heldBy], output }) => heldBy !== null || output === false,
    },
    itsOwnHoldGoesWithIt: {
      description: 'Taking an approval back lifts the hold that approval put, and no other approval’s',
      condition: ({ input: [approval, heldBy], output }) =>
        heldBy === null || output === (heldBy.step === approval.step && heldBy.try === approval.try),
    },
  },
});
/** `approvalHoldLifts`' type: whether taking `approval` back lifts the hold, `heldBy` the approval that put it, null for a person's. */
export type ApprovalHoldLifts = Implementation<typeof approvalHoldLiftsSpec>;

/**
 * A node that comes after a gate, as an open wait's line reads it: its name; what it is, a node that carries out the changes the approval
 * accepts (`applies`), a condition that routes (`routes`) or any other (`works`); whether the gated step's own closeout already routes
 * past it (`passed`); and whether it comes, directly or through another, after some work or some condition behind the same gate.
 */
export type NodeBehind = {
  readonly name: string;
  readonly role: 'applies' | 'routes' | 'works';
  readonly passed: boolean;
  readonly afterWork: boolean;
  readonly afterRoute: boolean;
};

/** Whether `node` is the first work on its way from the gate, and not on a way the closeout routes past. */
const firstWork = (node: NodeBehind) => node.role === 'works' && !node.passed && !node.afterWork;

/** Whether `node` is the first condition on its way from the gate. */
const firstRoute = (node: NodeBehind) => node.role === 'routes' && !node.afterRoute;

const heldFirstSpec = spec<(behind: readonly NodeBehind[]) => readonly string[]>({
  ensures: {
    theFirstWorkIsNamed: {
      description: 'What waits is named by the first work behind the gate, on each way the closeout does not already route past',
      condition: ({ input: [behind], output }) => behind.every((b) => !firstWork(b) || output.includes(b.name)),
    },
    onlyThatWorkWhereThereIsSome: {
      description: 'Where some work comes first behind the gate, nothing else is named: no later step, no condition, no node that applies',
      condition: ({ input: [behind], output }) =>
        !behind.some(firstWork) || output.every((name) => behind.some((b) => b.name === name && firstWork(b))),
    },
    elseTheConditionIsNamed: {
      description: 'Where no work is known to come, the first condition behind the gate is named, since the approval holds it too',
      condition: ({ input: [behind], output }) => behind.some(firstWork) || behind.every((b) => !firstRoute(b) || output.includes(b.name)),
    },
    nothingElseIsNamed: {
      description:
        'Every name is of the first work or the first condition, so a gate with nothing but accepted changes behind it names none',
      condition: ({ input: [behind], output }) =>
        output.every((name) => behind.some((b) => b.name === name && (firstWork(b) || firstRoute(b)))),
    },
  },
});
/** `heldFirst`'s type: the nodes an open wait holds first, once its gate is approved. */
export type HeldFirst = Implementation<typeof heldFirstSpec>;
