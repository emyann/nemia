/**
 * A step's lifecycle in a run, drawn as a machine: its states, the words a step's status is said in (`StepStatus`), and the moves
 * between them (`STEP_EDGES`), each named by the fact that makes it; what a word means to a reader is `step-meaning.ts`'s. Pure, and it
 * decides nothing: `ownStatus` and `standing` (`status.ts`) work the word out afresh on every pass, and `assess` acts on it. This is the
 * drawing of what they do, held to them by a
 * replay of a step's record moved fact by fact (`step-machine.test.ts`), which fails on a pair of words this does not draw and on an edge
 * no walk takes. `stepMove` says what a pair is, as its contract proves (`contracts/step-machine.contract.ts`); `stepDiagram` prints it
 * for the package's README, between `diagram:step` markers.
 */
import type { StepStatus } from '../record/record.ts';
import type { StepMove } from '../../contracts/step-machine.contract.ts';

/** One move of a step's word, from a state to another, on the fact that makes it. */
export type StepEdge = { from: StepStatus; to: StepStatus; event: string };

/** A step's lifecycle as plain data: its first state, its states, its final ones (none: a round or a try files any again), and edges. */
export type StepMachineGraph = { initial: StepStatus; states: StepStatus[]; final: StepStatus[]; edges: StepEdge[] };

/**
 * Every word a step is said in, with the name the diagram draws it by. Typed over `StepStatus`, so that a word added there with no state
 * here fails the typecheck.
 */
const STEP_STATES = {
  pending: { id: 'pending' },
  running: { id: 'running' },
  checking: { id: 'checking' },
  verified: { id: 'verified' },
  unverified: { id: 'unverified' },
  'awaiting approval': { id: 'awaiting_approval' },
  exhausted: { id: 'exhausted' },
  blocked: { id: 'blocked' },
  unsigned: { id: 'unsigned' },
  denied: { id: 'denied' },
  'failed (check)': { id: 'failed_check' },
  failed: { id: 'failed' },
  stopped: { id: 'stopped' },
  lost: { id: 'lost' },
  'budget exhausted': { id: 'budget_exhausted' },
  'over budget': { id: 'over_budget' },
  skipped: { id: 'skipped' },
  omitted: { id: 'omitted' },
  sent: { id: 'sent' },
  joining: { id: 'joining' },
  'part stopped': { id: 'part_stopped' },
  joined: { id: 'joined' },
} satisfies Record<StepStatus, { id: string }>;

const isStepStatus = (word: string): word is StepStatus => word in STEP_STATES;

/**
 * The moves `stepStatus` makes, each walked by the replay: a step filed and its session signing off, its check, its gate, the ways a try
 * stops and the try after it, being over its budget, and a loop's round.
 *
 * A filed step reads `pending` again only where its try is moved behind with none in its place: a round unfiles every step of its loop but
 * its target (`roundFiled`). A step in flight — its session running or its check pending — is never unfiled.
 *
 * Routing adds a node's moves before it is filed: a table condition answers unfiled (`unverified`, or `unsigned` where its table names no
 * route), a node off the route taken reads `skipped` until a new route takes it, and a workflow node reads `sent` once its card is filed.
 * A join, which files nothing, moves on its parts' runs alone. A step the run goes on without (`omitted`) goes into it from
 * work or from each stop `STEP_MEANS` calls `passable`, and leaves it only until a step after it is filed.
 */
export const STEP_EDGES: readonly StepEdge[] = [
  { from: 'pending', to: 'running', event: 'filed' },
  { from: 'pending', to: 'unverified', event: 'answered by its table' },
  { from: 'pending', to: 'unsigned', event: 'its table answered no route' },
  { from: 'pending', to: 'skipped', event: 'its route not taken' },
  { from: 'pending', to: 'joining', event: 'its split started its parts' },
  { from: 'pending', to: 'part stopped', event: 'a part of its split is stopped' },
  { from: 'pending', to: 'joined', event: 'its split started no part' },
  { from: 'joining', to: 'part stopped', event: 'a part failed or was called off' },
  { from: 'part stopped', to: 'joining', event: 'the part mended or released' },
  { from: 'joining', to: 'joined', event: 'every part over' },
  { from: 'part stopped', to: 'joined', event: 'its last part released' },
  { from: 'pending', to: 'sent', event: 'its card filed' },
  { from: 'pending', to: 'checking', event: 'filed with nothing to run: its checks laid' },
  { from: 'skipped', to: 'pending', event: 'a new route, before a follower is filed' },
  { from: 'running', to: 'unverified', event: 'signed, with no check' },
  { from: 'running', to: 'checking', event: 'signed, with a check' },
  { from: 'running', to: 'awaiting approval', event: 'signed, at its gate' },
  { from: 'running', to: 'exhausted', event: 'again, at its rounds' },
  { from: 'running', to: 'blocked', event: 'signed blocked' },
  { from: 'running', to: 'unsigned', event: 'ended with no closeout the run accepts' },
  { from: 'running', to: 'denied', event: 'signed, denied a call under denials fail' },
  { from: 'running', to: 'failed', event: 'its session failed' },
  { from: 'running', to: 'stopped', event: 'its session stopped' },
  { from: 'running', to: 'lost', event: 'the engine lost its task' },
  { from: 'running', to: 'budget exhausted', event: 'cut off at its budget' },
  { from: 'running', to: 'over budget', event: 'failed, over its budget' },
  { from: 'checking', to: 'verified', event: 'its check passed' },
  { from: 'checking', to: 'awaiting approval', event: 'its check passed, at its gate' },
  { from: 'checking', to: 'failed (check)', event: 'its check refused or did not finish' },
  { from: 'checking', to: 'over budget', event: 'its check refused, over its budget' },
  { from: 'verified', to: 'running', event: 'a round files its target again' },
  { from: 'verified', to: 'pending', event: 'a round unfiles its loop' },
  { from: 'unverified', to: 'pending', event: 'a round unfiles its loop' },
  { from: 'awaiting approval', to: 'verified', event: 'approved, checked' },
  { from: 'awaiting approval', to: 'unverified', event: 'approved' },
  { from: 'awaiting approval', to: 'running', event: 'sent back from its gate' },
  { from: 'exhausted', to: 'unverified', event: 'accepted at its rounds' },
  { from: 'exhausted', to: 'pending', event: 'a round on your word' },
  { from: 'blocked', to: 'running', event: 'tried again' },
  { from: 'blocked', to: 'over budget', event: 'its session settled, over its budget' },
  { from: 'blocked', to: 'checking', event: 'its failed check run again, nothing committed since' },
  { from: 'unsigned', to: 'running', event: 'tried again' },
  { from: 'denied', to: 'running', event: 'tried again' },
  { from: 'failed (check)', to: 'running', event: 'tried again' },
  { from: 'failed (check)', to: 'checking', event: 'checked again, or a wait node tried again' },
  { from: 'failed', to: 'running', event: 'tried again' },
  { from: 'stopped', to: 'running', event: 'tried again' },
  { from: 'lost', to: 'running', event: 'tried again, fresh' },
  { from: 'budget exhausted', to: 'running', event: 'tried again, with a budget' },
  { from: 'budget exhausted', to: 'checking', event: 'its check run on your word' },
  { from: 'over budget', to: 'running', event: 'tried again, with a budget' },
  { from: 'over budget', to: 'pending', event: 'a round on your word, with a budget' },
  { from: 'running', to: 'omitted', event: 'the run goes on without it' },
  { from: 'checking', to: 'omitted', event: 'the run goes on without it' },
  { from: 'blocked', to: 'omitted', event: 'the run goes on without it' },
  { from: 'unsigned', to: 'omitted', event: 'the run goes on without it' },
  { from: 'exhausted', to: 'omitted', event: 'the run goes on without it' },
  { from: 'over budget', to: 'omitted', event: 'the run goes on without it' },
  { from: 'budget exhausted', to: 'omitted', event: 'the run goes on without it' },
  { from: 'denied', to: 'omitted', event: 'the run goes on without it' },
  { from: 'failed (check)', to: 'omitted', event: 'the run goes on without it' },
  { from: 'failed', to: 'omitted', event: 'the run goes on without it' },
  { from: 'stopped', to: 'omitted', event: 'the run goes on without it' },
  { from: 'lost', to: 'omitted', event: 'the run goes on without it' },
  { from: 'omitted', to: 'blocked', event: 'no step before its follower is done' },
  { from: 'omitted', to: 'unsigned', event: 'no step before its follower is done' },
  { from: 'omitted', to: 'exhausted', event: 'no step before its follower is done' },
  { from: 'omitted', to: 'over budget', event: 'no step before its follower is done' },
  { from: 'omitted', to: 'budget exhausted', event: 'no step before its follower is done' },
  { from: 'omitted', to: 'denied', event: 'no step before its follower is done' },
  { from: 'omitted', to: 'failed (check)', event: 'no step before its follower is done' },
  { from: 'omitted', to: 'failed', event: 'no step before its follower is done' },
  { from: 'omitted', to: 'stopped', event: 'no step before its follower is done' },
  { from: 'omitted', to: 'lost', event: 'no step before its follower is done' },
  { from: 'omitted', to: 'running', event: 'tried again, its follower not filed' },
  { from: 'omitted', to: 'checking', event: 'checked again, its follower not filed' },
  { from: 'omitted', to: 'unverified', event: 'accepted at its rounds, its follower not filed' },
  { from: 'omitted', to: 'pending', event: 'a round on your word, its follower not filed' },
];

/**
 * What a step reading `from` on one pass and `to` on the next did: stayed, moved along an edge, or a move the machine does not draw.
 * @param from The step's status on one pass.
 * @param to Its status on the next.
 */
export const stepMove: StepMove = (from, to) => {
  if (from === to) return { kind: 'stays' };
  const edge = STEP_EDGES.find((e) => e.from === from && e.to === to);
  return edge ? { kind: 'edge', event: edge.event } : { kind: 'refused' };
};

/** A step's lifecycle as plain data, a fresh copy each call. */
export const stepMachineGraph = () =>
  ({
    initial: 'pending',
    states: Object.keys(STEP_STATES).filter(isStepStatus),
    final: [],
    edges: STEP_EDGES.map((e) => ({ ...e })),
  }) satisfies StepMachineGraph;

/**
 * A step's lifecycle as a Mermaid state diagram: each word named once, then the edges. Held in the package's README between `diagram:step`
 * markers.
 * @param graph The machine drawn; the step's own where not given.
 */
export const stepDiagram = (graph: StepMachineGraph = stepMachineGraph()) => {
  const id = (s: StepStatus) => STEP_STATES[s].id;
  return [
    'stateDiagram-v2',
    `  [*] --> ${id(graph.initial)}`,
    ...graph.states.map((s) => `  state "${s}" as ${id(s)}`),
    ...graph.edges.map((e) => `  ${id(e.from)} --> ${id(e.to)}: ${e.event}`),
    ...graph.final.map((s) => `  ${id(s)} --> [*]`),
  ].join('\n');
};
