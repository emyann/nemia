/**
 * What the stories of a field's parts read (`components/closeout/ViewNode`, the closeout reader): a reviewing step's closeout with a
 * field of every kind a schema can say, so its view holds every part the catalog names, and what its gate made of its shaped fields.
 */
import { defaultViewOf, fieldChanges, proposedOf, type FieldShape, type StepAsk } from 'objects';
import type { StepView } from '../../src/lib/runView';
import { closeoutRun } from './closeout';
import { definitionsNow, reviewGrown, toolsChanged } from './proposals';

/** The one question the reviewing step leaves open. */
const SPLIT = {
  title: 'Split the skill in two?',
  body: 'Reading pictures and naming what departs are two jobs today.',
  options: [
    { label: 'keep', meaning: 'One skill, as proposed.' },
    { label: 'split', meaning: 'Two skills; review is given both.' },
  ],
  recommended: 'keep',
  multiple: false,
};

/** One definition as a gate serves it: its fields diffed against the definition as it stands in the fixtures. */
const diffed = (kind: 'Workflow' | 'Agent', name: string, spec: unknown) => {
  const now = definitionsNow.find(([key]) => key.includes(kind) && key.includes(name))?.[1];
  return { kind, name, verb: 'update' as const, access: 'same' as const, fields: fieldChanges(kind, name, now, proposedOf(kind, now, spec)) };
};

/** What the gate made of the reviewing step's shaped fields: its change judged, each definition diffed, and the budgets it proposes. */
const SHAPED_GATE = {
  awaiting: true,
  approval: null,
  budgets: {
    from: 'proposed' as const,
    steps: [
      { step: 'review', usd: 60, said: '$60.00', why: 'Five parts, as the two wide runs took.', workflow: 40, above: true, measured: null, spent: 0 },
      { step: 'land', usd: 8, said: '$8.00', why: null, workflow: 16, above: false, measured: null, spent: 0 },
    ],
    said: 'spent $3.10 so far; at most $71.10 under these caps',
    spent: { usd: 3.1, said: '$3.10' },
    rest: { usd: 0, uncapped: [] },
  },
  changes: [
    {
      node: 'apply-changes',
      kind: 'Proposal' as const,
      action: 'create' as const,
      name: 'review-opens-its-pictures',
      title: 'Review opens the pictures it is handed',
      declined: false,
      accepted: false,
      widenedBy: [],
      message: null,
      objects: [
        diffed('Workflow', 'build', reviewGrown('p', 'waiting').spec.objects[0].spec),
        diffed('Agent', 'implementer', toolsChanged('p').spec.objects[0].spec),
      ],
    },
  ],
};

/** One ask as the api serves it: a thing to do, open, unless `over` says otherwise. */
const ask = (name: string, words: string, why: string, over: Partial<StepAsk> = {}) =>
  ({ name, field: 'asks', kind: 'do', words, why, state: 'open', metAt: null, metBy: null, on: null, holds: false, command: null, ...over }) satisfies StepAsk;

/** What a wait is on, at work unless `over` says otherwise. */
const on = (name: string, message: string, over: Partial<NonNullable<StepAsk['on']>> = {}) =>
  ({ kind: 'Run', name, run: name, title: null, status: 'running', step: null, costUsd: null, needsYou: false, message, ...over }) satisfies StepAsk['on'];

/** What the reviewing step asks around its gate: a wait at work, one met, one never met on its own, a thing to do open and one done. */
const ASKED: readonly StepAsk[] = [
  ask('pictures', 'Wait on run build-7c2f', 'It adds the pictures this change reads.', {
    kind: 'wait',
    holds: true,
    on: on('build-7c2f', 'build-7c2f is running'),
    command: 'nemia release build-7c2f',
  }),
  ask('fences', 'Wait on card fences-read-only', 'Review is read-only once it lands.', {
    kind: 'wait',
    state: 'met',
    on: on('fences-read-only', 'its work succeeded', { kind: 'Card', run: 'quick-3e8b', status: 'succeeded' }),
  }),
  ask('names', 'Wait on run the-long-named-run-that-renames-every-picture-of-the-board-9a1d', 'Both change the same names.', {
    kind: 'wait',
    on: on('the-long-named-run-that-renames-every-picture-of-the-board-9a1d', 'it failed: retry it, or release what waits on it', {
      status: 'failed',
      needsYou: true,
    }),
    command: 'nemia release the-long-named-run-that-renames-every-picture-of-the-board-9a1d',
  }),
  ask('protect', 'Require the review on the main branch', 'Only an owner of the repository can set it.'),
  ask('token', 'Renew the token the pictures are read with', 'It ends this week.', {
    state: 'met',
    metAt: '2026-10-01T09:12:00.000Z',
    metBy: { kind: 'user' },
  }),
];

/** A reviewing step's closeout with a field of every kind a schema can say, shaped or plain, and no view of its author's. */
const SHAPED = {
  output: {
    found: 'Review judges pictures it never opens: **9 of 18** handed pictures were read over the last five runs.',
    verdict: 'changes',
    safe: true,
    runsRead: 5,
    pr: 'https://example.test/pr/1670',
    head: '2a8463a30c1f9d4e7b05a6c3d8e2f1a9b4c7d6e5',
    evidence: ['build-7c2f: 0 of 4 opened', 'build-9a1d: 2 of 5 opened', 'quick-3e8b: 3 of 3 opened'],
    byStep: [
      { step: 'review', handed: 12, opened: 4 },
      { step: 'implement', handed: 6, opened: 5 },
    ],
    cost: { spent: '$3.10', cap: '$10.00' },
    cut: [
      { name: 'skill', title: 'Write the skill', after: [] },
      { name: 'give', title: 'Give it to review', after: ['skill'] },
    ],
    open: [SPLIT],
    changes: [{ kind: 'Proposal', action: 'create', name: 'review-opens-its-pictures', title: 'Review opens the pictures it is handed' }],
    budgets: [
      { step: 'review', usd: 60, why: 'Five parts, as the two wide runs took.' },
      { step: 'land', usd: 8 },
    ],
    asks: ASKED.map(({ name, kind, words, why }) => ({ name, kind, what: words, why })),
    odd: [1, 'two', { three: 3 }],
  },
  schema: {
    found: { type: 'string' },
    verdict: { type: 'string', enum: ['changes', 'nothing'] },
    safe: { type: 'boolean', description: 'no change widens access' },
    runsRead: { type: 'integer' },
    pr: { type: 'string' },
    head: { type: 'string' },
    evidence: { type: 'array', items: { type: 'string' } },
    byStep: { type: 'array', items: { type: 'object' } },
    cost: { type: 'object' },
    cut: { type: 'array' },
    open: { type: 'array' },
    changes: { type: 'array' },
    budgets: { type: 'array' },
    asks: { type: 'array' },
    odd: { type: 'array' },
  },
  shapes: { pr: 'link', head: 'commit', cut: 'parts', open: 'questions', changes: 'changes', budgets: 'budgets', asks: 'asks' },
  questions: [{ field: 'open', questions: [SPLIT] }],
  thing: 'corrections',
};

/** The view the api serves with the closeout above: the default view of its fields. */
const SHAPED_VIEW = defaultViewOf(
  Object.entries(SHAPED.schema).map(([name, schema]) => ({
    name,
    schema,
    shape: (SHAPED.shapes as Record<string, FieldShape>)[name] ?? null,
    value: (SHAPED.output as Record<string, unknown>)[name],
  })),
  ['open'],
);

/** The reviewing step's run at its gate, with the shaped closeout above, its view as the api serves it, and what the gate made of it. */
export const shapedRun = () => {
  const run = closeoutRun(SHAPED);
  const closeout = { ...run.step.closeout, view: SHAPED_VIEW };
  return { ...run, step: { ...run.step, closeout, gate: SHAPED_GATE, stepAsks: ASKED } as unknown as StepView };
};
