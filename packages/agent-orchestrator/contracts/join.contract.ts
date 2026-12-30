/**
 * What becomes of a node not yet filed (agent-orchestrator, src/route/route.ts, `nodeFate`), from its parents' words and, for a node a
 * condition starts, the routes of that condition that name it (`routes:`, on the condition's file) and the route it answered on the try
 * the condition is on. Worked out on every pass, beside
 * `stepStatus`, and carried nowhere: `skipped` spreads down the graph from the conditions' answers, and a join runs once one parent ran
 * and every other is skipped or left out. `assess`'s ready loop acts on it.
 *
 * - `ready`: file it. Its route is taken (or no condition starts it), every parent is satisfied, skipped or left out, and one ran — or it
 * has no parent.
 * - `skipped`: it never runs on this route — its condition answered another, or every parent is skipped.
 * - `unreachable`: a parent stops what follows it, or none is left that ran, one of them left out; and its route does not skip it first.
 * - `waits`: neither yet — a parent still in flight, or a condition that has not answered.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepStatus } from '../src/record/record.ts';

/** A step's word, with the two the routing build adds to `StepStatus` (implement adds them there; this then reads `StepStatus`). */
export type NodeWord = StepStatus;

/** What a node not yet filed does on this pass. */
export type Fate = 'ready' | 'waits' | 'skipped' | 'unreachable';

/** A parent a follower may be filed on: work it did, a card it filed (`sent`), or a join whose parts are all over (`joined`). */
const satisfies = (w: NodeWord) => w === 'verified' || w === 'unverified' || w === 'sent' || w === 'joined';

/** A route not taken: neither satisfies nor stops. */
const skipped = (w: NodeWord) => w === 'skipped';

/**
 * A parent the run goes on without (`left out`, contracts/left-out.contract.ts): it stopped, and this node said it runs on what finished.
 * Over a plain string, so a law may name it before objects' `STEP_STATUSES` carries it.
 */
const LEFT_OUT: readonly string[] = ['left out'];
const leftOut = (w: NodeWord) => LEFT_OUT.includes(w);

/**
 * The machinery's stops (`stopsFollowers`, step-meaning.ts): each a person's, or a break — `lost`, a task the engine has no record of, and
 * `part stopped`, a join that asks a person about a part, among them. Over plain strings, so the list holds `lost` before objects'
 * `STEP_STATUSES` carries it.
 */
const STOPPING: readonly string[] = [
  'blocked',
  'unsigned',
  'awaiting approval',
  'exhausted',
  'over budget',
  'budget exhausted',
  'denied',
  'failed (check)',
  'failed',
  'stopped',
  'lost',
  'part stopped',
];
const stops = (w: NodeWord) => STOPPING.includes(w);

/** Its condition answered a route that does not start it. */
const offRoute = (routes: readonly string[] | undefined, answered: string | undefined) =>
  routes !== undefined && answered !== undefined && !routes.includes(answered);

/** Its route is taken: no condition starts it, or its condition answered a route that starts it. */
const onRoute = (routes: readonly string[] | undefined, answered: string | undefined) =>
  routes === undefined || (answered !== undefined && routes.includes(answered));

const nodeFateSpec = spec<(routes: readonly string[] | undefined, answered: string | undefined, parents: readonly NodeWord[]) => Fate>({
  /**
   * Which of `waits` and `unreachable` a node no law places reads is the code's: the laws say only what must be ready, skipped or
   * stopped.
   */
  open: ['output'],
  ensures: {
    offItsRouteIsSkipped: {
      description: 'A node whose condition answered a route that does not start it is skipped',
      condition: ({ input: [routes, answered], output }) => !offRoute(routes, answered) || output === 'skipped',
    },
    everyParentSkippedIsSkipped: {
      description: 'A node every parent of which is skipped is skipped too: a skip spreads down the graph',
      condition: ({ input: [, , parents], output }) => !(parents.length > 0 && parents.every(skipped)) || output === 'skipped',
    },
    readyExactlyWhenJoined: {
      description:
        'A node is filed exactly when its route is taken, every parent is satisfied, skipped or left out, and at least one ran — or it has none',
      condition: ({ input: [routes, answered, parents], output }) =>
        (output === 'ready') ===
        (onRoute(routes, answered) &&
          parents.every((p) => satisfies(p) || skipped(p) || leftOut(p)) &&
          (parents.length === 0 || parents.some(satisfies))),
    },
    aStopStopsWhatIsOnItsRoute: {
      description: 'A parent that stops what follows makes a node on its route unreachable, never ready and never skipped',
      condition: ({ input: [routes, answered, parents], output }) =>
        offRoute(routes, answered) || !parents.some(stops) || output === 'unreachable',
    },
    nothingLeftToRunOnIsUnreachable: {
      description: 'A node on its route whose parents are all skipped or left out, one at least left out, is unreachable: nothing ran for it',
      condition: ({ input: [routes, answered, parents], output }) =>
        offRoute(routes, answered) ||
        !parents.some(leftOut) ||
        !parents.every((p) => skipped(p) || leftOut(p)) ||
        output === 'unreachable',
    },
    skippedOnlyByARoute: {
      description: 'A node is skipped only by a route not taken: its own, or every parent skipped',
      condition: ({ input: [routes, answered, parents], output }) =>
        output !== 'skipped' || offRoute(routes, answered) || (parents.length > 0 && parents.every(skipped)),
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type NodeFate = Implementation<typeof nodeFateSpec>;
