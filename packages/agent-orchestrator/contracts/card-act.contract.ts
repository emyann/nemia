/**
 * What a card node (`card: create | patch | delete`, `forEach: <step>.<field>`) does to one card of the list a step signed off with
 * (agent-orchestrator, src/card-node/card-act.ts, `cardActOf`): file it, write it, remove it, or skip it and why. Pure: the node reads
 * the card as the store holds it now — there or not, the run's own or not, started (a run holds its claim unreleased,
 * contracts/card-claim.contract.ts) or not, the revision it stands at — hands it with the item to this, and acts on its word. It takes
 * over the generic part of sdlc's janitor's judgement (packages/templates/contracts/clean.contract.ts), which the janitor's own part
 * removes.
 *
 * Level-triggered: the node carries nothing between passes. A card it filed reads as there under the name the run, the node and the item
 * give it (`filed`), one it wrote reads as the patch already (`patched`), and one it removed reads as gone, so a pass run again on the
 * same list changes nothing more and files nothing twice.
 *
 * The words of the line the node's record says of each card are the node's, never these laws': only which act is due.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a card node does to the cards of its list: file new ones, write them, or remove them (its `card:`). */
export type CardVerb = 'create' | 'patch' | 'delete';

/** One card of the list as the node reads it when it acts. */
export type CardAsk = {
  /** The node's `card:`. */
  readonly verb: CardVerb;
  /** A card stands at the item's name: the name the run, the node and the item give it on `create`, the name the item says otherwise. */
  readonly there: boolean;
  /** The card is the run's own card (`from.inbox`); read only where `there`, and never on `create`. */
  readonly own: boolean;
  /** A run holds the card's claim unreleased; read only where `there`, and never on `create`. */
  readonly started: boolean;
  /** The `resourceVersion` the step read and signed off with; read only on `patch` and `delete`. */
  readonly versionRead: string;
  /** The revision the card stands at now, as the api serves it; read only where `there`, and never on `create`. */
  readonly versionNow: string;
  /** The card already reads as the patch makes it: its body and its labels; read only on `patch`, where `there`. */
  readonly reads: boolean;
};

/**
 * What the node does to the card: `create` it, `patch` it (write it at the version read), `delete` it, or skip it, saying why:
 * `filed` (a card already stands at the name a create gives it: filed by an earlier pass), `gone` (no card of that name), `own` (the
 * run's own card, which a list never patches or removes), `started` (a run holds its claim), `patched` (it already reads as the patch
 * makes it), `written` (written since the step read it, so the act signed off is on a card that is no longer the one read).
 */
export type CardAct = 'create' | 'patch' | 'delete' | 'filed' | 'gone' | 'own' | 'started' | 'patched' | 'written';

/** The node acts on a card that stands already: it patches or deletes. */
const onStanding = (a: CardAsk) => a.verb !== 'create';

/** The card stands, is no run's own and is not started: still the inbox's to decide. */
const open = (a: CardAsk) => onStanding(a) && a.there && !a.own && !a.started;

/** A patch whose card, open, already reads as the patch makes it. */
const patchedAlready = (a: CardAsk) => open(a) && a.verb === 'patch' && a.reads;

/** The card, open and not patched already, stands at the version the step read. */
const asRead = (a: CardAsk) => open(a) && !patchedAlready(a) && a.versionNow === a.versionRead;

const cardActOfSpec = spec<(ask: CardAsk) => CardAct>({
  ensures: {
    aCreateFilesAtAFreeName: {
      description: 'A create files the card exactly where no card stands at the name the run, the node and the item give it',
      condition: ({ input: [a], output }) => (output === 'create') === (a.verb === 'create' && !a.there),
    },
    aCreateFiledAlreadyIsDone: {
      description:
        'A create whose name a card stands at already is skipped as filed, and only such a create, so a retry never files twice',
      condition: ({ input: [a], output }) => (output === 'filed') === (a.verb === 'create' && a.there),
    },
    aCardGoneIsSkipped: {
      description: 'A patch or a delete of a card no longer there is skipped as gone, and only such a one',
      condition: ({ input: [a], output }) => (output === 'gone') === (onStanding(a) && !a.there),
    },
    theRunsOwnCardIsNeverTouched: {
      description: "A patch or a delete from a list that names the run's own card is skipped as own, whatever else holds",
      condition: ({ input: [a], output }) => (output === 'own') === (onStanding(a) && a.there && a.own),
    },
    aStartedCardIsSkipped: {
      description: 'A patch or a delete of a card a run holds the claim of, not the run’s own, is skipped as started, and only such a one',
      condition: ({ input: [a], output }) => (output === 'started') === (onStanding(a) && a.there && !a.own && a.started),
    },
    aPatchAlreadyMadeIsLeft: {
      description:
        'A patch of an open card that already reads as the patch makes it is skipped as patched, whatever its version, so a second pass writes nothing',
      condition: ({ input: [a], output }) => (output === 'patched') === patchedAlready(a),
    },
    aCardWrittenSinceItWasReadIsSkipped: {
      description:
        'A patch or a delete of an open card, not already patched, whose version is not the one the step read is skipped as written, and only such a one',
      condition: ({ input: [a], output }) =>
        (output === 'written') === (open(a) && !patchedAlready(a) && a.versionNow !== a.versionRead),
    },
    aPatchAsReadIsWritten: {
      description: 'A patch writes the card exactly where it is open, not already patched, at the version the step read',
      condition: ({ input: [a], output }) => (output === 'patch') === (asRead(a) && a.verb === 'patch'),
    },
    aDeleteAsReadRemoves: {
      description: 'A delete removes the card exactly where it is open at the version the step read',
      condition: ({ input: [a], output }) => (output === 'delete') === (asRead(a) && a.verb === 'delete'),
    },
  },
});

/** `cardActOf`'s type, which src/card-node/card-act.ts takes: what a card node does to one card of its list. */
export type CardActOf = Implementation<typeof cardActOfSpec>;
