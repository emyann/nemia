/** What the look's stories draw their parts with: runs' steps in each state a rail shows, and the grounds a part is shown on. */
import type { CSSProperties } from 'react';
import type { RunView } from '@/lib/api/judged';

/** A step of a rail, by its name and its codes, its check's verdict, its note and whether its next round is due. */
type RailStep = Pick<RunView['steps'][number], 'name' | 'phase' | 'reason' | 'on' | 'via' | 'verdict' | 'note' | 'roundDue'>;

/** The codes of each state the stories draw. */
const VERIFIED = {
  phase: 'succeeded',
  reason: 'CheckPassed',
  on: null,
  via: null,
  verdict: { result: 'passed', exit: 0 },
  note: null,
  roundDue: false,
} as const;
const APPROVAL = { phase: 'waiting', reason: 'AwaitingApproval', on: null, via: null, verdict: null, note: null, roundDue: false } as const;
const WORKING = { phase: 'running', reason: 'Running', on: null, via: null, verdict: null, note: null, roundDue: false } as const;
const TO_COME = { phase: 'pending', reason: 'Pending', on: null, via: null, verdict: null, note: null, roundDue: false } as const;
const REFUSED_CHECK = {
  phase: 'failed',
  reason: 'CheckFailed',
  on: null,
  via: null,
  verdict: { result: 'failed', exit: 1 },
  note: null,
  roundDue: false,
} as const;

/** What a step of each mark has coded, for a story that draws a graph by marks: `done` is verified, `failure` failed, `off` skipped. */
export const CODES = {
  done: VERIFIED,
  alive: WORKING,
  yours: APPROVAL,
  failure: { ...REFUSED_CHECK, phase: 'failed', reason: 'Failed', verdict: null },
  waits: { phase: 'waiting', reason: 'Waiting', on: 'limit', via: null, verdict: null, note: null, roundDue: false },
  todo: TO_COME,
  off: { phase: 'succeeded', reason: 'Skipped', on: null, via: null, verdict: null, note: null, roundDue: false },
} as const satisfies Record<string, Omit<RailStep, 'name'>>;

/** A run at its gate: every step verified, the last waiting on a person's word. */
export const GATE: RailStep[] = [
  { name: 'design', ...VERIFIED },
  { name: 'implement', ...VERIFIED },
  { name: 'review', ...VERIFIED },
  { name: 'land', ...APPROVAL },
];

/** A run at work on its second step. */
export const AT_WORK: RailStep[] = [
  { name: 'design', ...VERIFIED },
  { name: 'implement', ...WORKING },
  { name: 'review', ...TO_COME },
  { name: 'land', ...TO_COME },
];

/** A run whose second step failed its check. */
export const REFUSED: RailStep[] = [
  { name: 'design', ...VERIFIED },
  { name: 'implement', ...REFUSED_CHECK },
  { name: 'review', ...TO_COME },
];

/** The build workflow's graph, among the steps a run has: a chain, and review looping back to implement for three rounds. */
const chainOf = (steps: readonly RailStep[]) => {
  const names = steps.map((one) => one.name);
  const edges: Array<RunView['graph']['edges'][number]> = names.slice(1).map((to, i) => ({ from: names[i], to, kind: 'after' }));
  if (names.includes('review') && names.includes('implement')) edges.push({ from: 'review', to: 'implement', kind: 'loop', rounds: 3 });
  return { roots: names.slice(0, 1), edges, nodes: names.map((name) => ({ name, kind: 'step' as const })) };
};

/** A hold on a run until another lands. */
const HOLD: NonNullable<RunView['holding']> = {
  at: '2026-11-15T17:30:00.000Z',
  runs: [{ run: 'cli-the-api-only-consumer-1sw7', missing: false, cancelledAt: null, failed: false, released: false }],
  word: 'held until cli-the-api-only-consumer-1sw7 succeeds',
  advice: '',
  waitingOnYou: false,
};

/** Build's gate: design approved after it, its closeout waiting. */
const BUILD_GATES: RunView['gates'] = [{ step: 'design' }];

/**
 * A run of `steps` as its graph draws it: build's graph among them, design gated.
 * @param steps The run's steps.
 * @param held Whether a person holds it.
 */
export const graphRun = (steps: RailStep[], held = false) => ({
  steps,
  graph: chainOf(steps),
  gates: BUILD_GATES.filter((gate) => steps.some((one) => one.name === gate.step)),
  cancelledAt: null,
  holding: held ? HOLD : null,
});

/** A card's ground around a part, as a part stands on a card. */
export const ON_CARD: CSSProperties = { display: 'inline-block', padding: 16, background: 'var(--md-sys-color-surface-container-low)' };

/** The page's own ground around a part, with room for a glow. */
export const ON_PLAIN: CSSProperties = { display: 'inline-block', padding: 40, background: 'var(--md-sys-color-background)' };

/** A ground unlike the page's and the card's, on which a cut corner painted over is seen. */
export const ON_OTHER: CSSProperties = { display: 'inline-block', padding: 40, background: 'var(--md-sys-color-inverse-surface)' };

/** What a card in a frame holds its lines in. */
export const CARD: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 16, padding: '22px 26px 24px' };

/** Parts side by side. */
export const ROW: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 };
