/**
 * What closes a workflow's handing on, and what a node that starts another workflow hands the run it starts (agent-orchestrator,
 * src/workflow/gap.ts). A workflow's page, `WORKFLOW.md`, says what a run of it `takes:` (each thing by name, optional or not) and what it
 * `handsBack:` (things its nodes produce); a workflow node hands the run it starts the things it `consumes:`.
 *
 * `gapRefusal`, read at load after `flowRefusal` (which already refuses a thing two nodes produce, a thing no node and no take produces,
 * and a product with no schema) and after the cycle rule, refuses, in this order, each naming the first at fault in the workflow's order:
 * - `handsBackUnproduced`: a thing the page hands back that no node produces;
 * - `fieldOfTaken`: a node reads a field of a taken thing (its `forEach:` or its table's `from:`), which no schema of this workflow types;
 * - `skippable`: a node consumes a thing whose producer a route can skip: some route reaches the node without passing the producer;
 * - `unread`: a thing a node produces that no node consumes and the page does not hand back;
 * - `takenUnread`: a thing the page takes that no node consumes.
 * Whether a route can skip a producer is worked out by the caller on the workflow's worked-out order (`skippable` on each read): a walk
 * from the nodes that wait on nothing that reaches the reader with the producer taken away.
 *
 * Each decision reads facts worked out by its caller one thing at a time (who produces or reads a thing, whether a route can skip it,
 * whether a take is handed), so each law reads one fact and none compares two lists.
 *
 * `gapAt` says which key a gap's cause is about, so a client marks the line to mend and a test tells two gaps apart by their code: a key
 * of the page (`handsBack:`, `takes:`), or a key of the node at fault: the one it produces by, or the one it reads the thing by. The
 * words stay `gapWords`'.
 *
 * `handingRefusal`, asked of each workflow or `forEach:` node whose started workflow's page is found, refuses, in this order:
 * - `missing`: a thing the started workflow takes, not optional, that the node does not hand;
 * - `unwanted`: a thing the node hands that the started workflow does not take;
 * - `withheld`: a thing the started workflow takes as optional that the node does not hand though its own workflow has it before the
 *   node (produced on every route that reaches it, or taken by its own run).
 * A `forEach:` node hands each item's run the same things: the item is that run's brief, never a taken thing.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The key of a node's file it reads a thing by: its `forEach:`, its table's `route:`, or its `consumes:` where neither names it. */
export type ReadKey = 'consumes' | 'forEach' | 'route';

/**
 * One thing a node reads: its name, the key it reads it by, its producer (null where the run's start produces it: a thing the page
 * takes), whether a route can reach the node without passing that producer, and whether the node reads a field of it (its `forEach:`,
 * its table's `from:`).
 */
export type GapRead = {
  readonly thing: string;
  readonly key: ReadKey;
  readonly producer: string | null;
  readonly skippable: boolean;
  readonly field: boolean;
};

/**
 * A node as `gapRefusal` reads it: its name, the thing it produces (null for none), whether that thing is one no node reads and the page
 * does not hand back, and every thing it reads, each once.
 */
export type GapNode = {
  readonly name: string;
  readonly produces: string | null;
  readonly unread: boolean;
  readonly reads: readonly GapRead[];
};

/** A thing the page hands back, and whether some node produces it. */
export type GapBack = { readonly thing: string; readonly produced: boolean };

/** A thing the page takes, and whether some node reads it. */
export type GapTake = { readonly thing: string; readonly read: boolean };

/**
 * A workflow as `gapRefusal` reads it: its nodes in its order, and what its page hands back and takes. The facts that compare lists (who
 * produces a thing, who reads it) are worked out by the caller, one for each thing, so each law reads one fact at a time.
 */
export type GapWorkflow = {
  readonly nodes: readonly GapNode[];
  readonly takes: readonly GapTake[];
  readonly handsBack: readonly GapBack[];
};

/** What a workflow's handing on comes to: it closes, or the first gap. */
export type GapRefused =
  | { readonly kind: 'closed' }
  | { readonly kind: 'handsBackUnproduced'; readonly thing: string }
  | { readonly kind: 'fieldOfTaken'; readonly node: string; readonly thing: string; readonly key: ReadKey }
  | { readonly kind: 'skippable'; readonly node: string; readonly thing: string; readonly key: ReadKey; readonly producer: string }
  | { readonly kind: 'unread'; readonly node: string; readonly thing: string }
  | { readonly kind: 'takenUnread'; readonly thing: string };

/** Whether a read takes a field of a taken thing. */
const fieldOfTaken = (r: GapRead) => r.producer === null && r.field;

const anyBack = (w: GapWorkflow) => w.handsBack.some((b) => !b.produced);
const anyField = (w: GapWorkflow) => w.nodes.some((n) => n.reads.some(fieldOfTaken));
const anySkippable = (w: GapWorkflow) => w.nodes.some((n) => n.reads.some((r) => r.skippable));
const anyUnread = (w: GapWorkflow) => w.nodes.some((n) => n.unread);
const anyTakenUnread = (w: GapWorkflow) => w.takes.some((t) => !t.read);

const gapRefusalSpec = spec<(w: GapWorkflow) => GapRefused>({
  requires: ({ input: [w] }) =>
    w.nodes.every((n) => (!n.unread || n.produces !== null) && n.reads.every((r) => r.producer !== null || !r.skippable)),
  ensures: {
    closedExactlyWhenNoGap: {
      description:
        'A workflow closes exactly when everything handed back is produced, no field of a taken thing is read, no read can be skipped, everything produced is read or handed back, and everything taken is read',
      condition: ({ input: [w], output }) =>
        (output.kind === 'closed') === !(anyBack(w) || anyField(w) || anySkippable(w) || anyUnread(w) || anyTakenUnread(w)),
    },
    handsBackUnproducedFirst: {
      description: 'A thing handed back that no node produces is the first gap refused',
      condition: ({ input: [w], output }) => (output.kind === 'handsBackUnproduced') === anyBack(w),
    },
    fieldOfTakenSecond: {
      description: 'A field of a taken thing read is refused where everything handed back is produced',
      condition: ({ input: [w], output }) => (output.kind === 'fieldOfTaken') === (!anyBack(w) && anyField(w)),
    },
    skippableThird: {
      description: 'A read whose producer a route can skip is refused where no earlier gap is',
      condition: ({ input: [w], output }) => (output.kind === 'skippable') === (!anyBack(w) && !anyField(w) && anySkippable(w)),
    },
    unreadFourth: {
      description: 'A product nothing reads and the page does not hand back is refused where no earlier gap is',
      condition: ({ input: [w], output }) =>
        (output.kind === 'unread') === (!anyBack(w) && !anyField(w) && !anySkippable(w) && anyUnread(w)),
    },
    handsBackNamesTheFirst: {
      description: 'An unproduced thing handed back is named as the first such in the page',
      condition: ({ input: [w], output }) =>
        output.kind !== 'handsBackUnproduced' || output.thing === w.handsBack.find((b) => !b.produced)?.thing,
    },
    fieldOfTakenNamesTheFirst: {
      description: 'A field of a taken thing is named with the first node in order that reads one, and the first such thing it reads',
      condition: ({ input: [w], output }) => {
        if (output.kind !== 'fieldOfTaken') return true;
        const first = w.nodes.find((n) => n.reads.some(fieldOfTaken));
        return first !== undefined && output.node === first.name && output.thing === first.reads.find(fieldOfTaken)?.thing;
      },
    },
    skippableNamesTheFirst: {
      description: 'A skippable read is named with the first node in order that has one, the first such thing it reads and its producer',
      condition: ({ input: [w], output }) => {
        if (output.kind !== 'skippable') return true;
        const first = w.nodes.find((n) => n.reads.some((r) => r.skippable));
        const read = first?.reads.find((r) => r.skippable);
        return (
          first !== undefined &&
          read !== undefined &&
          output.node === first.name &&
          output.thing === read.thing &&
          output.producer === read.producer
        );
      },
    },
    fieldOfTakenSaysItsKey: {
      description: 'A field of a taken thing is refused at the key the node reads it by',
      condition: ({ input: [w], output }) =>
        output.kind !== 'fieldOfTaken' || output.key === w.nodes.find((n) => n.reads.some(fieldOfTaken))?.reads.find(fieldOfTaken)?.key,
    },
    skippableSaysItsKey: {
      description: 'A skippable read is refused at the key the node reads the thing by',
      condition: ({ input: [w], output }) =>
        output.kind !== 'skippable' ||
        output.key === w.nodes.find((n) => n.reads.some((r) => r.skippable))?.reads.find((r) => r.skippable)?.key,
    },
    unreadNamesTheFirst: {
      description: 'An unread product is named with the first node in order that makes one, and the thing it makes',
      condition: ({ input: [w], output }) => {
        if (output.kind !== 'unread') return true;
        const first = w.nodes.find((n) => n.unread);
        return first !== undefined && output.node === first.name && output.thing === first.produces;
      },
    },
    takenUnreadNamesTheFirst: {
      description: 'A taken thing nothing reads is named as the first such in the page',
      condition: ({ input: [w], output }) => output.kind !== 'takenUnread' || output.thing === w.takes.find((t) => !t.read)?.thing,
    },
  },
});

/** `gapRefusal`'s type, which `src/workflow/gap.ts` takes. */
export type GapRefusal = Implementation<typeof gapRefusalSpec>;

/** A gap found: what `gapRefusal` answers where a workflow does not close. */
export type GapFound = Exclude<GapRefused, { kind: 'closed' }>;

/** Where a gap is mended: a key of the workflow's page, or a key of the file of the node named. */
export type GapPlace =
  | { readonly on: 'page'; readonly key: 'handsBack' | 'takes' }
  | { readonly on: 'node'; readonly node: string; readonly key: 'produces' | ReadKey };

const gapAtSpec = spec<(gap: GapFound) => GapPlace>({
  ensures: {
    unproducedOnHandsBack: {
      description: "A thing handed back that no node produces is refused at the page's `handsBack:`",
      condition: ({ input: [gap], output }) => gap.kind !== 'handsBackUnproduced' || (output.on === 'page' && output.key === 'handsBack'),
    },
    takenUnreadOnTakes: {
      description: "A taken thing nothing reads is refused at the page's `takes:`",
      condition: ({ input: [gap], output }) => gap.kind !== 'takenUnread' || (output.on === 'page' && output.key === 'takes'),
    },
    unreadOnProduces: {
      description: 'A product nothing reads is refused at the `produces:` of the node that makes it',
      condition: ({ input: [gap], output }) =>
        gap.kind !== 'unread' || (output.on === 'node' && output.node === gap.node && output.key === 'produces'),
    },
    readOnItsKey: {
      description: 'A read that cannot be made is refused at the key the node reads the thing by',
      condition: ({ input: [gap], output }) =>
        (gap.kind !== 'fieldOfTaken' && gap.kind !== 'skippable') ||
        (output.on === 'node' && output.node === gap.node && output.key === gap.key),
    },
  },
});

/** `gapAt`'s type, which `src/workflow/gap.ts` takes: the key a gap's cause is about. */
export type GapAt = Implementation<typeof gapAtSpec>;

/**
 * A thing a workflow's page takes, as a node that starts the workflow sees it: its name, whether a run may start without it, whether the
 * node hands it, and whether the node's own workflow has it before the node (produced on every route that reaches it, or taken by its
 * own run).
 */
export type HandingTake = {
  readonly name: string;
  readonly optional: boolean;
  readonly handed: boolean;
  readonly had: boolean;
};

/** A thing a node hands, and whether the started workflow's page takes it. */
export type HandingHanded = { readonly thing: string; readonly taken: boolean };

/**
 * What a workflow or `forEach:` node hands the run it starts, as `handingRefusal` reads it: what the started workflow's page takes, in
 * its order, and what the node hands, in its order, each once. A `forEach:` node hands each item's run the same things: the item is that
 * run's brief, never a taken thing.
 */
export type Handing = {
  readonly hands: readonly HandingHanded[];
  readonly takes: readonly HandingTake[];
};

/** What a node's handing comes to: it hands what the started workflow takes, or the first fault. */
export type HandingRefused =
  | { readonly kind: 'hands' }
  | { readonly kind: 'missing'; readonly take: string }
  | { readonly kind: 'unwanted'; readonly thing: string }
  | { readonly kind: 'withheld'; readonly take: string };

/** Whether a take is required and not handed. */
const missingTake = (t: HandingTake) => !t.optional && !t.handed;

/** Whether an optional take is not handed though the node's workflow has it. */
const withheldTake = (t: HandingTake) => t.optional && !t.handed && t.had;

const anyMissing = (h: Handing) => h.takes.some(missingTake);
const anyUnwanted = (h: Handing) => h.hands.some((x) => !x.taken);
const anyWithheld = (h: Handing) => h.takes.some(withheldTake);

const handingRefusalSpec = spec<(h: Handing) => HandingRefused>({
  ensures: {
    handsExactlyWhenMatched: {
      description:
        'A node hands what the started workflow takes exactly when it hands every required take, nothing the page does not take, and every optional take its workflow has',
      condition: ({ input: [h], output }) => (output.kind === 'hands') === !(anyMissing(h) || anyUnwanted(h) || anyWithheld(h)),
    },
    missingFirst: {
      description: 'A required take not handed is the first fault refused',
      condition: ({ input: [h], output }) => (output.kind === 'missing') === anyMissing(h),
    },
    unwantedSecond: {
      description: 'A handed thing the started workflow does not take is refused where every required take is handed',
      condition: ({ input: [h], output }) => (output.kind === 'unwanted') === (!anyMissing(h) && anyUnwanted(h)),
    },
    missingNamesTheFirst: {
      description: 'A missing take is named as the first required take in the page that the node does not hand',
      condition: ({ input: [h], output }) => output.kind !== 'missing' || output.take === h.takes.find(missingTake)?.name,
    },
    unwantedNamesTheFirst: {
      description: 'An unwanted thing is named as the first the node hands that the page does not take',
      condition: ({ input: [h], output }) => output.kind !== 'unwanted' || output.thing === h.hands.find((x) => !x.taken)?.thing,
    },
    withheldNamesTheFirst: {
      description: 'A withheld take is named as the first optional take in the page the node has and does not hand',
      condition: ({ input: [h], output }) => output.kind !== 'withheld' || output.take === h.takes.find(withheldTake)?.name,
    },
  },
});

/** `handingRefusal`'s type, which `src/workflow/gap.ts` takes. */
export type HandingRefusal = Implementation<typeof handingRefusalSpec>;
