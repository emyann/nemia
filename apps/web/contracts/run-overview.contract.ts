/**
 * What a run's page says of the run at one height (src/lib/runOverview.ts), read from the Run as served and never from a workflow's or
 * a step's name: where its result line takes its words from (`resultSourceOf`), which nodes get a row of their own and which fold into
 * one line (`rowsOf`), the plain fact a row says (`factOf`), whether a row shows its spend (`spendShown`), and what Took names beside the
 * wall time (`tookOf`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What came of a node that sends: something went (a run, a card, a definition), or it ran and nothing did, as on an empty list. */
export type Sending = 'something' | 'nothing';

/**
 * A node of a run as the result line reads it, in the run's order: its name; for a wait node that is done, the conditions it
 * waited on whose last write is True with a sentence, in the order the wait lists them (empty for any other node); what came of its
 * sending, null for a node that has not sent; the thing it makes where it is done and declares one (`produces`), else null; and the
 * route it took where it is a condition node that routed, else null.
 */
export type ResultNode = {
  readonly name: string;
  readonly met: readonly string[];
  readonly sent: Sending | null;
  readonly made: string | null;
  readonly routed: string | null;
};

/**
 * Where the result line takes its words: the met conditions of the last wait that has any, drawn as their writers wrote them; else the
 * latest of what its nodes sent and made: where the last node that did either sent something, every node that sent something, in the run's
 * order, with the last node that made a thing; where it only made a thing, that node, with the last route taken; else nothing. A node that
 * sent nothing is no result.
 */
export type ResultSource =
  | { readonly kind: 'met'; readonly step: string; readonly conditions: readonly string[] }
  | { readonly kind: 'sent'; readonly steps: readonly string[]; readonly made: string | null }
  | { readonly kind: 'made'; readonly step: string; readonly route: string | null }
  | { readonly kind: 'nothing' };

const lastOf = (nodes: readonly ResultNode[], has: (n: ResultNode) => boolean) => nodes.filter(has).at(-1) ?? null;
const metIn = (n: ResultNode) => n.met.length > 0;
const madeIn = (n: ResultNode) => n.made !== null;
const routedIn = (n: ResultNode) => n.routed !== null;
const sentIn = (n: ResultNode) => n.sent === 'something';
/** The last node that sent something or made a thing: what the run did last. */
const latestOf = (nodes: readonly ResultNode[]) => lastOf(nodes, (n) => sentIn(n) || madeIn(n));
const sameNames = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b.at(i));

const resultSourceOfSpec = spec<(nodes: readonly ResultNode[]) => ResultSource>({
  ensures: {
    metFirst: {
      description: 'Where a wait met conditions, the line says the met conditions of the last such wait, every one in its order',
      condition: ({ input: [nodes], output }) => {
        const wait = lastOf(nodes, metIn);
        return wait === null || (output.kind === 'met' && output.step === wait.name && sameNames(output.conditions, wait.met));
      },
    },
    nothingSentIsNoResult: {
      description: 'Where no node sent something, the line never says a sending, whatever ran and sent nothing',
      condition: ({ input: [nodes], output }) => nodes.some(sentIn) || output.kind !== 'sent',
    },
    thenSentLast: {
      description:
        'Where no wait met one and the last node to send or make sent something, the line says every node that did, in order, and the last that made',
      condition: ({ input: [nodes], output }) => {
        const latest = latestOf(nodes);
        return (
          nodes.some(metIn) ||
          latest === null ||
          !sentIn(latest) ||
          (output.kind === 'sent' &&
            sameNames(
              output.steps,
              nodes.filter(sentIn).map((n) => n.name),
            ) &&
            output.made === (lastOf(nodes, madeIn)?.name ?? null))
        );
      },
    },
    aLaterMadeOutranksASending: {
      description: 'Where no wait met one and the last node to send or make only made, the line says that node, and the last route taken',
      condition: ({ input: [nodes], output }) => {
        const latest = latestOf(nodes);
        return (
          nodes.some(metIn) ||
          latest === null ||
          sentIn(latest) ||
          (output.kind === 'made' && output.step === latest.name && output.route === (lastOf(nodes, routedIn)?.name ?? null))
        );
      },
    },
    elseNothing: {
      description: 'Where none met, none sent something and none made, the line says the run handed nothing on',
      condition: ({ input: [nodes], output }) => nodes.some(metIn) || nodes.some(sentIn) || nodes.some(madeIn) || output.kind === 'nothing',
    },
  },
});

/** `resultSourceOf`'s type, which src/lib/runOverview.ts takes. */
export type ResultSourceOf = Implementation<typeof resultSourceOfSpec>;

/**
 * A node as the step list reads it: its name; whether it runs a session by its kind (a step with an agent, whether it has run yet or
 * not); whether it waits on conditions or on runs; whether it sent a run, runs, a card or cards; and whether a person answered its gate.
 */
export type RowNode = {
  readonly name: string;
  readonly session: boolean;
  readonly waits: boolean;
  readonly sent: boolean;
  readonly answered: boolean;
};

/** The step list: the nodes drawn as a row each, in the run's order, and those folded into one line, in the run's order. */
export type StepRows = { readonly rows: readonly string[]; readonly folded: readonly string[] };

/** The least number of idle nodes that fold: one alone keeps its row. */
const FOLD_AT_LEAST = 2;

/** Whether a node did no work a row would say: it runs no session, waits on nothing, sent nothing, and no person answered its gate. */
const idle = (n: RowNode) => !n.session && !n.waits && !n.sent && !n.answered;

/**
 * Two laws of `rowsOf` are held by a test (apps/web/test/run-overview.test.ts) and not by the verifier, which leaves them `bounded` (out
 * of work, 16 s each, arrays of nodes searched to four): where two idle nodes or more stand, the fold holds exactly the idle nodes in the
 * run's order; and every node not folded has a row, in the run's order, and no folded node has one.
 */
const rowsOfSpec = spec<(nodes: readonly RowNode[]) => StepRows>({
  ensures: {
    oneAloneIsNotFolded: {
      description: 'Where fewer than two idle nodes stand, nothing folds',
      condition: ({ input: [nodes], output }) => nodes.filter(idle).length >= FOLD_AT_LEAST || output.folded.length === 0,
    },
  },
});

/** `rowsOf`'s type, which src/lib/runOverview.ts takes. */
export type RowsOf = Implementation<typeof rowsOfSpec>;

/**
 * A node as its row's fact reads it: whether a route skipped it; what it sent, by kind, null where nothing; the route it took, null where
 * none; how many conditions it met (0 on a node that waits on none); and the thing it makes where it is done and declares one, else null.
 */
export type FactNode = {
  readonly skipped: boolean;
  readonly sent: 'run' | 'runs' | 'card' | 'cards' | null;
  readonly routed: string | null;
  readonly met: number;
  readonly made: string | null;
};

/**
 * What a row's fact says: that the node was skipped, what it sent, the route it took, the conditions it met, the thing it made, else
 * its state.
 */
export type FactKind = 'skipped' | 'sent' | 'routed' | 'waited' | 'made' | 'state';

const factOfSpec = spec<(node: FactNode) => FactKind>({
  requires: ({ input: [node] }) => Number.isInteger(node.met) && node.met >= 0,
  ensures: {
    skippedFirst: {
      description: 'A node a route skipped says so, whatever else it holds',
      condition: ({ input: [n], output }) => !n.skipped || output === 'skipped',
    },
    thenSent: {
      description: 'A node that ran and sent says what it sent',
      condition: ({ input: [n], output }) => n.skipped || n.sent === null || output === 'sent',
    },
    thenRouted: {
      description: 'A node that ran, sent nothing and took a route says the route',
      condition: ({ input: [n], output }) => n.skipped || n.sent !== null || n.routed === null || output === 'routed',
    },
    thenWaited: {
      description: 'A wait that met conditions, having sent nothing and routed nowhere, says how many it met',
      condition: ({ input: [n], output }) => n.skipped || n.sent !== null || n.routed !== null || n.met === 0 || output === 'waited',
    },
    thenMade: {
      description: 'A node that made a thing, and did none of the above, says the thing',
      condition: ({ input: [n], output }) =>
        n.skipped || n.sent !== null || n.routed !== null || n.met > 0 || n.made === null || output === 'made',
    },
    elseItsState: {
      description: 'A node that did none of these says its state',
      condition: ({ input: [n], output }) =>
        n.skipped || n.sent !== null || n.routed !== null || n.met > 0 || n.made !== null || output === 'state',
    },
  },
});

/** `factOf`'s type, which src/lib/runOverview.ts takes. */
export type FactOf = Implementation<typeof factOfSpec>;

/** The share of a cap, in tenths, past which a row shows its spend: about 70%. */
const SPEND_SHOWN_TENTHS = 7;

/** The most cents either figure holds, a hundred billion dollars: far under what a double keeps whole when multiplied by ten. */
const MOST_CENTS = 1e12;

const spendShownSpec = spec<(spentCents: number, capCents: number | null) => boolean>({
  requires: ({ input: [spent, cap] }) =>
    Number.isInteger(spent) &&
    spent >= 0 &&
    spent <= MOST_CENTS &&
    (cap === null || (Number.isInteger(cap) && cap >= 0 && cap <= MOST_CENTS)),
  ensures: {
    noCapNoSpend: {
      description: 'A row whose step has no cap, or a cap of nothing, shows no spend',
      condition: ({ input: [, cap], output }) => (cap !== null && cap > 0) || !output,
    },
    shownPastTheLine: {
      description: 'A row shows its spend exactly where it reached about 70% of its cap',
      condition: ({ input: [spent, cap], output }) => cap === null || cap <= 0 || output === spent * 10 >= cap * SPEND_SHOWN_TENTHS,
    },
  },
});

/** `spendShown`'s type, which src/lib/runOverview.ts takes. */
export type SpendShown = Implementation<typeof spendShownSpec>;

/** Where a run's wall time went, in ms, as the served `clock` splits it (`RunClock`, objects): its waits on a person and on a run slot. */
export type TookClock = { readonly wallMs: number; readonly personMs: number; readonly slotMs: number };

/** What Took names beside the wall time: the larger of the run's waits, by what it waited on, or none. */
export type TookWait = { readonly on: 'person' | 'slot'; readonly ms: number } | null;

/** The least wait Took names: a minute. */
const TOOK_NAMES_FROM_MS = 60_000;

const tookOfSpec = spec<(clock: TookClock) => TookWait>({
  requires: ({ input: [c] }) => c.wallMs >= 0 && c.personMs >= 0 && c.slotMs >= 0,
  ensures: {
    namesTheLargerWait: {
      description: 'Took names the larger of the two waits, the wait on a person where they are equal, with its time',
      condition: ({ input: [c], output }) =>
        output === null ||
        (output.on === 'person' ? output.ms === c.personMs && c.personMs >= c.slotMs : output.ms === c.slotMs && c.slotMs > c.personMs),
    },
    namesAWaitOfAMinute: {
      description: 'Took names a wait exactly where one lasted a minute or more',
      condition: ({ input: [c], output }) => (output !== null) === (c.personMs >= TOOK_NAMES_FROM_MS || c.slotMs >= TOOK_NAMES_FROM_MS),
    },
  },
});

/** `tookOf`'s type, which src/lib/runOverview.ts takes. */
export type TookOf = Implementation<typeof tookOfSpec>;
