/** What the look's stories draw their parts with: runs' steps in each state a rail shows, and the grounds a part is shown on. */
import type { CSSProperties } from 'react';
import type { RunView } from '@/lib/api/judged';

/** A step of a rail, by its name and its codes, its check's verdict, its note and whether its next round is due. */
type RailStep = Pick<RunView['steps'][number], 'name' | 'phase' | 'reason' | 'on' | 'via' | 'verdict' | 'note' | 'roundDue' | 'checking'>;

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
  half: { ...WORKING, reason: 'Checking', checking: 'condition' },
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
  message: null,
  blockers: [],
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

/** A picture of `width` by `height` as a data address, so no story reads the network: a black page with `shapes` drawn on it in greys. */
const drawnPicture = (width: number, height: number, shapes: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%"/>${shapes}</svg>`,
  )}`;

/** Three cards in a row of a page 1440 wide. */
const CARDS = [60, 475, 890]
  .map(
    (x) =>
      `<rect x="${x}" y="66" width="372" height="176" fill="white" fill-opacity="0.12" stroke="white" stroke-opacity="0.1" stroke-width="2"/>`,
  )
  .join('');

/** The page's one action, bottom right of its cards. */
const ACTION = '<path d="M1164 324h146l40 28v36h-186z" fill="white" fill-opacity="0.85"/>';

/** A panel that lay over the page before. */
const PANEL =
  '<rect x="250" y="40" width="430" height="560" fill="white" fill-opacity="0.25" stroke="white" stroke-opacity="0.2" stroke-width="2"/>';

/** A page's picture, 1440 by 900. */
export const PAGE_PICTURE = drawnPicture(1440, 900, CARDS + ACTION);

/** The same page before, a panel over it and no action. */
export const PAGE_BEFORE = drawnPicture(1440, 900, CARDS + PANEL);

/** The page after, grown to 1200 tall. */
export const PAGE_GROWN = drawnPicture(
  1440,
  1200,
  `${CARDS}${ACTION}<rect x="60" y="960" width="1320" height="176" fill="white" fill-opacity="0.12" stroke="white" stroke-opacity="0.1" stroke-width="2"/>`,
);

/** A page as a phone draws it, 390 by 844. */
export const PHONE_PICTURE = drawnPicture(
  390,
  844,
  [24, 220, 416]
    .map((y) => `<rect x="20" y="${y}" width="350" height="172" fill="white" fill-opacity="0.12" stroke="white" stroke-opacity="0.2"/>`)
    .join(''),
);

/** An address whose bytes are no picture. */
export const NO_PICTURE = 'data:image/png;base64,AAAA';

/** A markdown note of 214 lines. */
export const LONG_NOTE = [
  '# The empty inbox',
  '',
  'What was tried, and what was kept.',
  '',
  ...Array.from({ length: 210 }, (_, i) =>
    i % 5 === 0 ? `- **Try ${i / 5 + 1}**: the words and the one action.` : `  - Point ${i % 5} of it.`,
  ),
].join('\n');

/** A log of 1,208 lines. */
export const LONG_LOG = Array.from({ length: 1208 }, (_, i) =>
  i === 1207 ? 'done: 1,207 tests passed' : `ok ${String(i + 1).padStart(4, '0')}  test/page-${(i % 37) + 1}.test.ts`,
).join('\n');
