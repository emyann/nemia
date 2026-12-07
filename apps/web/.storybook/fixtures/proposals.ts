/**
 * A factory's proposals and the reads its pane and its pages draw from, for their stories (`Factory/ProposalCard`, `Frame/Sidebar`):
 * proposals typed by `objects`' own `Proposal` (`proposal`, `reviewGrown`, `hireMade`, `hireRemoved`, `rulesEdited`), with the
 * definitions they change as they stand now (`definitionsNow`), so a key the api adds or renames fails the typecheck here first; a factory
 * as the board views it (`factoryView`); a card not started (`unstartedCard`) or queued (`queuedCard`); and the frame's light answer of the
 * runs (`openRuns`). Each story seeds its own query client with them (`seeded`), its queries never
 * asked of the network, so the part draws the state the story names.
 */
import { QueryClient } from '@tanstack/react-query';
import { OWNER_USER, PROPOSAL_OFFERS, type Proposal, type ProposalPhase } from 'objects';
import type { InboxEntry } from '../../src/lib/api/inbox';
import { definitionNowKey } from '../../src/lib/api/proposals';

/** The factory every fixture here is in. */
export const FACTORY = 'nemia';

/** The instant every fixture is dated to, so a story draws the same words whatever day it is drawn on. */
const AT = '2026-11-15T18:00:00.000Z';

/** The phases that follow a decline: the person's, named. */
const DECLINING: readonly ProposalPhase[] = ['declined'];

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
    ...(PROPOSAL_OFFERS[phase].approve || DECLINING.includes(phase) ? {} : { approvedBy: { by: 'person' as const, at: AT } }),
    ...(DECLINING.includes(phase) ? { declinedBy: { user: OWNER_USER, at: AT } } : {}),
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

/**
 * A proposal that applies when the run that proposed it ends well, approved and not yet applied: Decline is all it offers, and its box
 * links the run.
 * @param name The proposal's name.
 */
export const runEnds = (name: string) => {
  const base = proposal(name, 'approved');
  return {
    ...base,
    spec: { ...base.spec, applyAt: 'run-end' },
    status: { ...base.status, proposedBy: { agent: 'grace', run: 'board-a-story-r2d2', step: 'implement' } },
  } satisfies Proposal;
};

/**
 * A proposal that failed to apply, with the machinery's sentence.
 * @param name The proposal's name.
 */
export const failedToApply = (name: string) => {
  const base = proposal(name, 'failed');
  return { ...base, status: { ...base.status, message: 'build moved to revision 9 while this applied: nothing was written.' } } satisfies Proposal;
};

/** Fifteen lines of the factory's rules as they stand. */
const RULES_LONG = Array.from({ length: 15 }, (_, i) => `Rule ${i + 1}: keep to what the change is for.`).join('\n');

/**
 * A workflow whose steps carry `bodies`, each a step named for its place.
 * @param names The steps' names.
 * @param bodies Each step's body.
 * @param keys The keys of the step `implement`, where it has some.
 */
const stepsSpec = (names: readonly string[], bodies: readonly string[], keys: Record<string, unknown> = {}) => ({
  steps: names.map((name, at) => ({ name, keys: name === 'implement' ? { agent: 'grace', ...keys } : { agent: 'seldon' }, body: bodies[at] ?? '' })),
});

/** Seven lines a step body grows by. */
const SEVEN = Array.from({ length: 7 }, (_, i) => `Read it again: step ${i + 1}.`).join('\n');

/** Build's and quick's steps as `rulesMoved` found them. */
const MOVED_NOW = {
  build: stepsSpec(['plan', 'implement', 'review'], ['Write the plan.', 'Build the change.', 'Review the change.']),
  quick: stepsSpec(['implement', 'review'], ['Build the change.', 'Review the change.']),
};

/**
 * A proposal like person-dplyg, applied: the factory's rules cut from fifteen lines to one, build's three step bodies and quick's two
 * grown by seven lines, each kept as it stood (`status.before`) with its revisions, so it offers its undo.
 * @param name The proposal's name.
 */
export const rulesMoved = (name: string) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Proposal',
    metadata: { name, namespace: FACTORY, creationTimestamp: AT, resourceVersion: `${name}-1` },
    spec: {
      objects: [
        { kind: 'Factory', verb: 'update', metadata: { name: FACTORY, resourceVersion: 'factory-3' }, spec: { rules: 'Read RULES.md before you start.' } },
        {
          kind: 'Workflow',
          verb: 'update',
          metadata: { name: 'build', namespace: FACTORY, resourceVersion: 'build-7' },
          spec: stepsSpec(['plan', 'implement', 'review'], ['Write the plan.', 'Build the change.', 'Review the change.'].map((b) => `${b}\n${SEVEN}`)),
        },
        {
          kind: 'Workflow',
          verb: 'update',
          metadata: { name: 'quick', namespace: FACTORY, resourceVersion: 'quick-2' },
          spec: stepsSpec(['implement', 'review'], ['Build the change.', 'Review the change.'].map((b) => `${b}\n${SEVEN}`)),
        },
      ],
      title: 'The rules live in RULES.md, and each step reads it first',
      body: 'Every step was told the rules in its own words, and they drifted.\n\n- The rules are one file now.\n- Each step reads it before it starts.',
    },
    status: {
      phase: 'applied',
      proposedBy: { agent: 'nemia' },
      approvedBy: { by: 'person' as const, user: OWNER_USER, at: AT },
      changes: [
        { resource: 'factories', name: FACTORY, verb: 'update', access: 'same' },
        { resource: 'workflows', name: 'build', verb: 'update', access: 'same' },
        { resource: 'workflows', name: 'quick', verb: 'update', access: 'same' },
      ],
      widens: false,
      before: [
        { kind: 'Factory' as const, metadata: { name: FACTORY, resourceVersion: 'factory-3' }, spec: { rules: RULES_LONG } },
        { kind: 'Workflow' as const, metadata: { name: 'build', resourceVersion: 'build-7' }, spec: MOVED_NOW.build },
        { kind: 'Workflow' as const, metadata: { name: 'quick', resourceVersion: 'quick-2' }, spec: MOVED_NOW.quick },
      ],
      revisions: ['nemia-4', 'build-8', 'quick-3'],
    },
  }) satisfies Proposal;

/** Six tools a step may not use, and the seven that replace them. */
const DENIED_NOW = ['Bash(git push *)', 'Bash(gh *)', 'WebFetch', 'WebSearch', 'Task', 'NotebookEdit'];
const DENIED_NEXT = [
  'Bash(git merge *)',
  'Bash(rm -rf *)',
  'Bash(curl *)',
  'Bash(ssh *)',
  'Bash(sudo *)',
  'Bash(docker *)',
  'Bash(kill *)',
];

/** An implement step's body as it stands: four lines. */
const IMPLEMENT_NOW = 'Build the change.\nRead the spec.\nSay what you did.\nSign off.';

/** The same body with its last three lines replaced by ten. */
const IMPLEMENT_NEXT = `Build the change.\n${Array.from({ length: 10 }, (_, i) => `Check ${i + 1} before you sign off.`).join('\n')}`;

/**
 * A proposal like person-w14y1, waiting and widening access: the implement step of build and of quick, its refused tools six out and
 * seven in, its body ten lines added and three removed.
 * @param name The proposal's name.
 */
export const implementWidened = (name: string) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Proposal',
    metadata: { name, namespace: FACTORY, creationTimestamp: AT, resourceVersion: `${name}-1` },
    spec: {
      objects: ['build', 'quick'].map((workflow) => ({
        kind: 'Workflow' as const,
        verb: 'update' as const,
        metadata: { name: workflow, namespace: FACTORY, resourceVersion: `${workflow}-5` },
        spec: stepsSpec(['implement'], [IMPLEMENT_NEXT], { disallowedTools: DENIED_NEXT }),
      })),
      title: 'The implement step refuses what it never needed, and checks before it signs off',
      body: 'It refused six tools and needed none of them.\n\n- Seven others are refused instead.\n- It checks its work before it signs off.',
    },
    status: {
      phase: 'waiting',
      proposedBy: { agent: 'grace', run: 'board-a-story-r2d2', step: 'implement' },
      changes: [
        { resource: 'workflows', name: 'build', verb: 'update', access: 'widens' },
        { resource: 'workflows', name: 'quick', verb: 'update', access: 'widens' },
      ],
      widens: true,
    },
  }) satisfies Proposal;

/** The definitions `implementWidened` changes as they stand now, which replace `definitionsNow`' build where seeded after it. */
export const widenedNow = ['build', 'quick'].map(
  (workflow) =>
    [definitionNowKey(FACTORY, 'Workflow', workflow), stepsSpec(['implement'], [IMPLEMENT_NOW], { disallowedTools: DENIED_NOW })] as const,
);
