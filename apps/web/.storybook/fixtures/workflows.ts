/**
 * Workflows drawn with a shape, for the stories of the Workflows list and a workflow's page: each a `WorkflowListing` with its steps, its
 * graph and what it needs (`BUILD`, `QUICK`, `NIGHTLY`), and the triggers of a factory that start them (`TRIGGERS`).
 */
import type { Trigger } from 'objects';
import { UNSET } from '../../src/lib/builder';
import type { WorkflowStepSpec } from '../../src/lib/api/library';
import type { ListedStep, WorkflowListing } from '../../src/lib/api/workflows';
import { listing } from './factories';
import { FACTORY } from './proposals';

/** A step of a workflow with the keys `spec` sets, and no more. */
const step = (name: string, spec: Partial<WorkflowStepSpec> = {}) =>
  ({ name, spec: { ...UNSET, ...spec }, body: '', own: null, hired: null, layers: null, mcp: [] }) satisfies ListedStep;

const BODY = [
  'Takes an intent that is settled and leaves one decision: a shape a person approves first.',
  '',
  'Refuses a change that has no test, and a change that touches more than one area at once.',
  '',
  'Costs a few dollars a run, most of it in the review rounds.',
  '',
  'Hands a pull request on and lands it once the checks pass.',
].join('\n');

/** A workflow of the five kinds of node, a gate, a loop, a route and a hand-off once for each item: the whole of the mark's alphabet. */
export const BUILD = {
  ...listing('build'),
  description: 'An intent to main: design, implement, review, land.',
  takes: [
    { name: 'intent', description: 'What the person wants built, settled by an intake run before it.', optional: true },
    { name: 'a-very-long-name-of-a-thing-that-must-break-in-a-narrow-column', description: '', optional: false },
  ],
  handsBack: ['merged-change'],
  body: BODY,
  needs: [
    { name: 'github', message: 'A GitHub login the machine can push with.' },
    { name: 'git-identity', message: 'A name and an email for its commits.' },
  ],
  files: ['notes.md', 'schemas/plan.json'],
  steps: [
    step('design', { agent: 'seldon', model: 'opus', effort: 'high', gate: true, budget: 6 }),
    step('next', { kind: 'condition', routes: '{ spec: implement, cut: start-parts }', after: ['design'] }),
    step('implement', { agent: 'grace', model: 'sonnet', effort: 'medium', after: ['next'], budget: 24 }),
    step('review', { agent: 'agora', model: 'opus', after: ['implement'], loop: 'implement', rounds: 5, budget: 7 }),
    step('land', { after: ['review'], waitsFor: ['ci', 'turn'] }),
    step('start-parts', { after: ['next'], forEach: 'design.parts' }),
  ],
  graph: {
    roots: ['design'],
    nodes: [
      { name: 'design', kind: 'step' },
      { name: 'next', kind: 'condition' },
      { name: 'implement', kind: 'step' },
      { name: 'review', kind: 'step' },
      { name: 'land', kind: 'wait' },
      { name: 'start-parts', kind: 'workflow', workflow: 'build', forEach: 'design.parts' },
    ],
    edges: [
      { from: 'design', to: 'next', kind: 'after', field: 'handsOver' },
      { from: 'next', to: 'implement', kind: 'route', route: 'spec' },
      { from: 'implement', to: 'review', kind: 'after' },
      { from: 'review', to: 'implement', kind: 'loop', rounds: 5 },
      { from: 'review', to: 'land', kind: 'after' },
      { from: 'next', to: 'start-parts', kind: 'route', route: 'cut', field: 'parts' },
    ],
  },
} satisfies WorkflowListing;

/** A short chain with a loop: a card that settles its change. */
export const QUICK = {
  ...listing('quick'),
  description: 'A card that settles its change, to main.',
  files: [],
  steps: [
    step('implement', { agent: 'grace', model: 'sonnet', budget: 24 }),
    step('review', { agent: 'agora', model: 'opus', after: ['implement'], loop: 'implement', rounds: 2 }),
    step('land', { after: ['review'], waitsFor: ['ci'] }),
  ],
  graph: {
    roots: ['implement'],
    nodes: [
      { name: 'implement', kind: 'step' },
      { name: 'review', kind: 'step' },
      { name: 'land', kind: 'wait' },
    ],
    edges: [
      { from: 'implement', to: 'review', kind: 'after' },
      { from: 'review', to: 'implement', kind: 'loop', rounds: 2 },
      { from: 'review', to: 'land', kind: 'after' },
    ],
  },
} satisfies WorkflowListing;

/** A workflow of one step and two commands, which a schedule starts. */
export const NIGHTLY = {
  ...listing('nightly'),
  description: 'Tidies what the day left: one agent reads the stats and two commands clean up after it.',
  files: [],
  steps: [
    step('tidy', { agent: 'argus', model: 'sonnet', gate: true }),
    step('prune', { after: ['tidy'] }),
    step('report', { after: ['prune'] }),
  ],
  graph: {
    roots: ['tidy'],
    nodes: [
      { name: 'tidy', kind: 'step' },
      { name: 'prune', kind: 'command' },
      { name: 'report', kind: 'command' },
    ],
    edges: [
      { from: 'tidy', to: 'prune', kind: 'after' },
      { from: 'prune', to: 'report', kind: 'after' },
    ],
  },
} satisfies WorkflowListing;

/** A trigger of the factory, as the api serves it, for the workflow `target`, firing `when`. */
const trigger = (name: string, target: string, when: Trigger['spec']['when']) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Trigger',
    metadata: { name, namespace: FACTORY, creationTimestamp: '2026-11-15T18:00:00.000Z', resourceVersion: `${name}-1` },
    spec: { when, target: { kind: 'Workflow', name: target } },
    status: { since: '2026-11-15T18:00:00.000Z', from: 'factory', quota: 'spends' },
  }) satisfies Trigger;

/** A card trigger that sends labelled cards to `quick`, and a schedule that starts `nightly` on Mondays. */
export const TRIGGERS: Trigger[] = [
  trigger('ready-cards', 'quick', { kind: 'cards', labelSelector: 'sdlc/stage=sprint' }),
  trigger('nightly', 'nightly', { kind: 'time', cron: '0 9 * * 1', brief: 'Tidy.', tz: 'Europe/Paris' }),
];
