/**
 * A factory's proposals and the reads its pane and its pages draw from, for their stories (`Factory/ProposalCard`, `Frame/Sidebar`):
 * proposals typed by `objects`' own `Proposal` (`proposal`, `reviewGrown`, `hireMade`, `hireRemoved`, `rulesEdited`), with the
 * definitions they change as they stand now (`definitionsNow`), so a key the api adds or renames fails the typecheck here first; a factory
 * as the board views it (`factoryView`); a card not started (`unstartedCard`) or queued (`queuedCard`); and the frame's light answer of the
 * runs (`openRuns`). Each story seeds its own query client with them (`seeded`), its queries never
 * asked of the network, so the part draws the state the story names.
 */
import { QueryClient } from '@tanstack/react-query';
import { PROPOSAL_OFFERS, type Proposal, type ProposalPhase } from 'objects';
import type { InboxEntry } from '../../src/lib/api/inbox';
import { definitionNowKey } from '../../src/lib/api/proposals';

/** The factory every fixture here is in. */
export const FACTORY = 'nemia';

/** The instant every fixture is dated to, so a story draws the same words whatever day it is drawn on. */
const AT = '2026-11-15T18:00:00.000Z';

/**
 * A proposal of Nemia's that hires an agent into a step of `build`, in `phase`, widening access where `widens` says so; approved by the
 * person once its phase is past waiting.
 * @param name The proposal's name.
 * @param phase Where it stands.
 * @param widens Whether it widens access.
 */
export const proposal = (name: string, phase: ProposalPhase, widens = false) => ({
  apiVersion: 'nemia/v1',
  kind: 'Proposal',
  metadata: { name, namespace: FACTORY, creationTimestamp: AT, resourceVersion: `${name}-1` },
  spec: {
    objects: [
      {
        kind: 'Hire',
        verb: 'update',
        metadata: { name: 'build.plan', namespace: FACTORY, resourceVersion: 'hire-1' },
        spec: { workflow: 'build', step: 'plan', agent: 'seldon' },
      },
    ],
    title: 'the plan needs its notes written',
  },
  status: {
    phase,
    proposedBy: { agent: 'nemia' },
    ...(PROPOSAL_OFFERS[phase].approve ? {} : { approvedBy: { by: 'person' as const, at: AT } }),
    changes: [{ resource: 'hires', name: 'build.plan', verb: 'update', access: widens ? 'widens' : 'same' }],
    widens,
  },
}) satisfies Proposal;

/**
 * The factory `name` as the board views it: one repository, the workflow `build`, nothing scheduled, trusted and mounted.
 * @param name The factory's name.
 * @param isDefault Whether it is the default factory, which holds no proposal.
 */
export const factoryView = (name: string, isDefault = false) => ({
  name,
  default: isDefault,
  worksOn: ['/work/nemia'],
  workflows: ['build'],
  hires: {},
  error: null,
  commands: {
    attach: `nemia edit factories/${name}`,
    rm: `nemia delete factories/${name}`,
    add: `nemia factory add ${name} --volume /work/nemia:rw`,
    schedule: `nemia apply -f schedule.yaml -n ${name}`,
    trust: `nemia factory trust ${name}`,
    volume: `nemia apply -f volume.yaml -n ${name}`,
    trigger: `nemia apply -f trigger.yaml -n ${name}`,
    home: null,
  },
  template: null,
  untrusted: [],
  volumes: [],
  costLines: {},
  workflowRepos: { build: 'nemia' },
  access: 'record' as const,
  firstWorkflow: null,
});

/**
 * A card of `factory` filed and not started.
 * @param name The card's name.
 * @param factory The factory it is filed in.
 */
export const unstartedCard = (name: string, factory: string) => ({
  labels: {},
  name,
  file: `${name}.md`,
  title: name,
  workflow: 'build',
  repo: '/work/nemia',
  factory,
  from: [],
  startedAs: [],
  state: 'filed',
  phase: 'notStarted',
  followedBy: [],
  chained: false,
  error: null,
  filedAt: AT,
  factoryRepo: null,
}) satisfies InboxEntry;

/**
 * A card of `factory` queued at `place` in the order the tick starts cards in.
 * @param name The card's name.
 * @param factory The factory it is filed in.
 * @param place Its place in the queue, from 1.
 */
export const queuedCard = (name: string, factory: string, place: number) => ({
  ...unstartedCard(name, factory),
  state: 'queued',
  queued: { at: AT, place },
}) satisfies InboxEntry;

/** The frame's light answer of the runs: `waiting` runs wait on the person, none listed, since the sidebar reads the counts alone. */
export const openRuns = (waiting: number) => ({
  asOf: AT,
  counts: { waiting, inFlight: 0, finished: 0 },
  waiting: [],
  inFlight: [],
});

/**
 * A query client holding `data` under each key, whose queries never fetch and never go stale: a story's part draws what it is seeded
 * with and asks the network nothing.
 * @param data Each query's key and the data it holds.
 */
export function seeded(data: ReadonlyArray<readonly [readonly unknown[], unknown]>) {
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false, retry: false, staleTime: Infinity } } });
  for (const [key, value] of data) client.setQueryData(key, value);
  return client;
}

/** The hire `proposal` changes, as it stands now: the step `plan` of `build`, with no agent hired into it. */
const HIRE_NOW = { workflow: 'build', step: 'plan' };

/** The body of build's review step as it stands: ten lines. */
const REVIEW_BODY = [
  'Read the change against its plan.',
  'Run the tests the change touched.',
  'Read every line the change adds.',
  'Name each finding with its file and line.',
  'Say what fails, and how it fails.',
  'Ask for another round where a finding stands.',
  'Pass the change where none does.',
  'Never change the code yourself.',
  'Keep to what the change is for.',
  'Sign off with your findings.',
].join('\n');

/** The paragraph grace-m2ml8 adds to the review step's body: fourteen lines. */
const PARAGRAPH = [
  'Before you pass a change, read its pictures:',
  'each story whose look it changed on purpose',
  'has its approved picture redrawn in the diff.',
  'Open the before and the after side by side,',
  'and name what moved that the plan did not say.',
  'A picture that moved with no word of why',
  'is a finding, as a test weakened would be.',
  'A picture that did not move where the plan',
  'says the look changed is a finding too.',
  'Read them in both themes where both are drawn.',
  'Say in your findings which pictures you read,',
  'and which you could not open, and why.',
  'Never pass a change whose pictures you did not read.',
  'Its author answers each finding in the next round.',
].join('\n');

/** Build's workflow, its implement step on `model` and its review step's body `review`. */
const buildSpec = (model: string, review: string) => ({
  readme: '---\ndescription: An intent to main.\n---\nBuild the change the spec describes.',
  steps: [
    { name: 'plan', keys: { agent: 'seldon' }, body: 'Write the plan.' },
    { name: 'implement', keys: { agent: 'grace', model }, body: 'Build the change.' },
    { name: 'review', keys: { agent: 'agora' }, body: review },
  ],
});

/** Build's workflow as it stands now. */
const BUILD_NOW = buildSpec('opus', REVIEW_BODY);

/**
 * A proposal like grace-m2ml8, in `phase`: build's review step's body grown by a paragraph and its implement step's model changed; once
 * applied, which offers its undo, it keeps build as it stood (`status.before`).
 * @param name The proposal's name.
 * @param phase Where it stands.
 */
export const reviewGrown = (name: string, phase: ProposalPhase) => {
  const applied = PROPOSAL_OFFERS[phase].undo;
  return {
    apiVersion: 'nemia/v1',
    kind: 'Proposal',
    metadata: { name, namespace: FACTORY, creationTimestamp: AT, resourceVersion: `${name}-1` },
    spec: {
      objects: [
        {
          kind: 'Workflow',
          verb: 'update',
          metadata: { name: 'build', namespace: FACTORY, resourceVersion: 'build-7' },
          spec: buildSpec('sonnet', `${REVIEW_BODY}\n\n${PARAGRAPH}`),
        },
      ],
      title: 'the review passed a change whose pictures it never opened',
    },
    status: {
      phase,
      proposedBy: { agent: 'grace', run: 'board-a-story-r2d2', step: 'implement' },
      ...(PROPOSAL_OFFERS[phase].approve ? {} : { approvedBy: { by: 'person' as const, at: AT } }),
      changes: [{ resource: 'workflows', name: 'build', verb: 'update', access: 'same' }],
      widens: false,
      ...(applied
        ? { before: [{ kind: 'Workflow' as const, metadata: { name: 'build', resourceVersion: 'build-7' }, spec: BUILD_NOW }], revisions: ['8'] }
        : {}),
    },
  } satisfies Proposal;
};

/**
 * A proposal that makes the hire of `seldon` into `plan` of `review`, a definition not there before it, waiting.
 * @param name The proposal's name.
 */
export const hireMade = (name: string) =>
  ({
    ...proposal(name, 'waiting'),
    spec: {
      objects: [
        { kind: 'Hire', verb: 'create', metadata: { name: 'review.plan', namespace: FACTORY }, spec: { workflow: 'review', step: 'plan', agent: 'seldon' } },
      ],
      title: 'review needs a plan before it reads',
    },
    status: {
      phase: 'waiting',
      proposedBy: { agent: 'nemia' },
      changes: [{ resource: 'hires', name: 'review.plan', verb: 'create', access: 'widens' }],
      widens: true,
    },
  }) satisfies Proposal;

/**
 * A proposal that removes the hire `proposal` changes, waiting.
 * @param name The proposal's name.
 */
export const hireRemoved = (name: string) =>
  ({
    ...proposal(name, 'waiting'),
    spec: {
      objects: [{ kind: 'Hire', verb: 'delete', metadata: { name: 'build.plan', namespace: FACTORY, resourceVersion: 'hire-1' } }],
      title: 'plan writes its own notes now',
    },
    status: {
      phase: 'waiting',
      proposedBy: { agent: 'nemia' },
      changes: [{ resource: 'hires', name: 'build.plan', verb: 'delete', access: 'narrows' }],
      widens: false,
    },
  }) satisfies Proposal;

/** The factory's rules as they stand: five lines every hired agent is told. */
const RULES_NOW = [
  '# Rules',
  '- Commit on your branch, in small commits.',
  '- Never push.',
  '- Run the tests of what you changed.',
  '- Say a refused call at the top of your sign-off.',
].join('\n');

/** The factory's attached workflows and rules as they stand, the parts a proposal of it may change. */
const FACTORY_NOW = { workflows: ['build'], rules: RULES_NOW };

/**
 * A proposal that edits one line of the factory's rules, waiting.
 * @param name The proposal's name.
 */
export const rulesEdited = (name: string) =>
  ({
    ...proposal(name, 'waiting'),
    spec: {
      objects: [
        {
          kind: 'Factory',
          verb: 'update',
          metadata: { name: FACTORY, resourceVersion: 'factory-3' },
          spec: { rules: RULES_NOW.replace('- Never push.', '- Never push, and never merge.') },
        },
      ],
      title: 'a step merged its own branch',
    },
    status: {
      phase: 'waiting',
      proposedBy: { agent: 'nemia' },
      changes: [{ resource: 'factories', name: FACTORY, verb: 'update', access: 'same' }],
      widens: false,
    },
  }) satisfies Proposal;

/** An agent's spec as it stands: its tools, comma-joined. */
const AGENT_NOW = { keys: { tools: 'Read, Grep, Glob, Edit, Write, Bash(git log --format=%H,%s)' } };

/**
 * A proposal that changes the tools of the agent `implementer`: one in, three out, three kept, waiting.
 * @param name The proposal's name.
 */
export const toolsChanged = (name: string) =>
  ({
    ...proposal(name, 'waiting'),
    spec: {
      objects: [
        {
          kind: 'Agent',
          verb: 'update',
          metadata: { name: 'implementer', resourceVersion: 'agent-1' },
          spec: { keys: { tools: 'Read, Grep, Bash(git log --format=%H,%s), WebFetch' } },
        },
      ],
      title: 'it only reads and fetches',
    },
    status: {
      phase: 'waiting',
      proposedBy: { agent: 'nemia' },
      changes: [{ resource: 'agents', name: 'implementer', verb: 'update', access: 'same' }],
      widens: false,
    },
  }) satisfies Proposal;

/** The definitions the proposals here change, as they stand now, under the keys their diffs read them by (`definitionNowQuery`). */
export const definitionsNow = [
  [definitionNowKey(FACTORY, 'Factory', FACTORY), FACTORY_NOW],
  [definitionNowKey(FACTORY, 'Hire', 'build.plan'), HIRE_NOW],
  [definitionNowKey(FACTORY, 'Workflow', 'build'), BUILD_NOW],
  [definitionNowKey(FACTORY, 'Agent', 'implementer'), AGENT_NOW],
] as const;
