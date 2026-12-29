/**
 * A workflow's folder for the stories of its Files tab (`Pages/Workflow`) and of Signs off with (`Pages/WorkflowStepPage`): two steps,
 * one with the reviewer hired into it, which declares an output of its own that the step adds a field to, and a note no step uses.
 * Each is typed by the board's own reads of `objects`.
 */
import { NOTHING_BESIDE } from '../../src/lib/api/library';
import type { StepOutputServed } from 'objects';
import type { AgentListing } from '../../src/lib/api/agents';
import type { ListedStep, WorkflowListing } from '../../src/lib/api/workflows';
import { UNSET } from '../../src/lib/builder';
import { listing } from './factories';
import { reviewer } from './reviewer';

/** The schema the agent declares: what it says of a change. */
const AGENT_SCHEMA = JSON.stringify(
  { type: 'object', properties: { notes: { type: 'string', description: 'What was found.' } }, required: ['notes'] },
  null,
  2,
);

/** The schema the step declares: the field it adds to the agent's. */
const STEP_SCHEMA = JSON.stringify(
  { type: 'object', properties: { again: { type: 'boolean', description: 'Whether another round is worth it.' } }, required: ['again'] },
  null,
  2,
);

/** What the step signs off with: the agent's field, then the step's. */
export const SIGNED_OFF: StepOutputServed = {
  file: 'check.schema.json',
  schema: {
    type: 'object',
    properties: {
      notes: { type: 'string', description: 'What was found.' },
      again: { type: 'boolean', description: 'Whether another round is worth it.' },
    },
    required: ['notes', 'again'],
  },
  owners: {
    notes: { by: 'agent', name: 'reviewer', file: 'reviewer.schema.json' },
    again: { by: 'step', name: 'check', file: 'check.schema.json' },
  },
};

/** The agent hired into `check`, with the schema it declares. */
export const HIRED: AgentListing & { factories: string[] } = {
  ...reviewer,
  beside: { ...NOTHING_BESIDE, output: { file: 'reviewer.schema.json', text: AGENT_SCHEMA } },
};

const step = (name: string, own: ListedStep['own'], hired: string | null, output: StepOutputServed | null, body: string) =>
  ({ name, spec: { ...UNSET, agent: hired }, body, own, hired, layers: null, mcp: [], output }) satisfies ListedStep;

/** A workflow of two steps, read in the stories' factory, with every file of its folder. */
export const PAPER = {
  ...listing('paper'),
  description: 'A draft, then a check of it.',
  body: 'Each draft is read by a second pair of eyes before it is done.',
  steps: [
    step('draft', null, null, null, 'Write the draft.'),
    {
      ...step('check', { keys: ['output'], body: '' }, 'reviewer', SIGNED_OFF, ''),
      layers: {
        agent: 'reviewer',
        instructions: '',
        custom: '',
        factory: null,
        agentSkills: [],
        policy: '',
        addedSkills: [],
        fence: [],
        task: null,
        via: 'prompt',
      },
    },
  ],
  graph: {
    roots: ['draft'],
    nodes: [
      { name: 'draft', kind: 'step' },
      { name: 'check', kind: 'step' },
    ],
    edges: [{ from: 'draft', to: 'check', kind: 'after' }],
  },
  schemas: ['check.schema.json'],
  nodes: [
    { name: 'draft', keys: { kind: 'step', place: 'folder' } },
    { name: 'check', keys: { kind: 'step', output: 'check.schema.json' } },
  ],
  sources: [
    { path: 'WORKFLOW.md', text: '---\ndescription: A draft, then a check of it.\n---\nEach draft is read by a second pair of eyes before it is done.\n' },
    { path: 'check.md', text: '---\nkind: step\nafter: draft\noutput: check.schema.json\n---\n' },
    { path: 'draft.md', text: '---\nkind: step\nplace: folder\n---\nWrite the draft.\n' },
    { path: 'notes.md', text: 'A note no step uses.\n' },
  ],
  fileTexts: [{ path: 'check.schema.json', text: STEP_SCHEMA }],
} satisfies WorkflowListing;
