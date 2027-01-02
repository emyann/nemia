/**
 * A factory's proposals and the reads its pane and its pages draw from, for their stories (`Factory/ProposalCard`, `Frame/Sidebar`):
 * proposals typed by `objects`' own `Proposal` (`proposal`, `declined`, `reviewGrown`, `hireMade`, `hireRemoved`, `rulesEdited`,
 * `settingChanged`, `settingWidened`), with the definitions they change as they stand now (`definitionsNow`), so a key the api adds or
 * renames fails the typecheck here first; a factory as the board views it (`factoryView`); the list's own items (`listed`, `LISTED`), the
 * factory's proposals modelled on the owner's list, with the instant and the zone its pictures are drawn at (`LIST_NOW`, `LIST_ZONE`); a
 * card not started (`unstartedCard`) or queued (`queuedCard`); and the frame's light answer of the runs (`openRuns`). Each story seeds its
 * own query client with them (`seeded`), its queries never asked of the network, so the part draws the state the story names.
 */
import { QueryClient } from '@tanstack/react-query';
import { OWNER_USER, PROPOSAL_OFFERS, type Decided, type Proposal, type ProposalPhase } from 'objects';
import { GOOD_VIEW, NOTES_SCHEMA } from './views';
import type { InboxEntry } from '../../src/lib/api/inbox';
import { definitionNowKey } from '../../src/lib/api/proposals';
import type { ProposalListed } from '../../src/lib/proposals';
import type { FactoryApply } from '../../contracts/factory-apply.contract';

/** The factory every fixture here is in. */
export const FACTORY = 'nemia';

/** The instant every fixture is dated to, so a story draws the same words whatever day it is drawn on. */
const AT = '2026-11-15T18:00:00.000Z';

/** The person's own decision, as a press on the board records it. */
const OWN = { how: 'own' } as const satisfies Decided;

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
    ...(PROPOSAL_OFFERS[phase].approve || DECLINING.includes(phase) ? {} : { approvedBy: { by: 'person' as const, at: AT, decided: OWN } }),
    ...(DECLINING.includes(phase) ? { declinedBy: { user: OWNER_USER, at: AT, decided: OWN } } : {}),
    changes: [{ resource: 'hires', name: 'build.plan', verb: 'update', access: widens ? 'widens' : 'same' }],
    widens,
  },
}) satisfies Proposal;

/**
 * A proposal the person declined, as the api answers it: the machinery's sentence, and beside who declined it the words they gave.
 * @param name The proposal's name.
 * @param message Why they declined it; none where they gave none.
 * @param decided Whose decision it was.
 */
export const declined = (name: string, message?: string, decided: Decided = OWN) => {
  const made = proposal(name, 'declined');
  const declinedBy = { user: OWNER_USER, at: AT, decided, ...(message === undefined ? {} : { message }) };
  return { ...made, status: { ...made.status, declinedBy, message: 'it was declined.' } } satisfies Proposal;
};

/**
 * The factory `name` as the board views it: one repository, the workflow `build`, nothing scheduled, trusted and mounted.
 * @param name The factory's name.
 * @param isDefault Whether it is the default factory, which holds no proposal.
 */
export const factoryView = (name: string, isDefault = false) => ({
  name,
  default: isDefault,
  deleting: false,
  worksOn: ['/work/nemia'],
  workflows: ['build'],
  hires: {},
  error: null,
  commands: {
    attach: `nemia edit factories/${name}`,
    rm: `nemia delete factories/${name}`,
    add: `nemia factory add ${name} --volume /work/nemia:rw`,
    trust: `nemia factory trust ${name}`,
    volume: `nemia apply -f volume.yaml -n ${name}`,
    home: null,
  },
  template: null,
  untrusted: [],
  upgrade: null,
  apply: 'applied' as FactoryApply,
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
  counts: { waiting, inFlight: 0, onParts: 0, finished: 0 },
  waiting: [],
  inFlight: [],
  onParts: [],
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
  description: 'An intent to main.',
  body: 'Build the change the spec describes.',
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

/** The factory's attached workflows, rules and settings as they stand, the parts a proposal of it may change. */
const FACTORY_NOW = {
  workflows: ['build'],
  rules: RULES_NOW,
  settings: { testCommand: 'npm test', stepMemory: '1Gi', language: 'en' },
};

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

/**
 * A proposal that changes one of the factory's three settings, the memory its steps ask for, waiting.
 * @param name The proposal's name.
 */
export const settingChanged = (name: string) =>
  ({
    ...proposal(name, 'waiting'),
    spec: {
      objects: [
        {
          kind: 'Factory',
          verb: 'update',
          metadata: { name: FACTORY, resourceVersion: 'factory-3' },
          spec: { settings: { stepMemory: '3Gi' } },
        },
      ],
      title: 'a step ran out of memory',
    },
    status: {
      phase: 'waiting',
      proposedBy: { agent: 'nemia' },
      changes: [{ resource: 'factories', name: FACTORY, verb: 'update', access: 'same' }],
      widens: false,
    },
  }) satisfies Proposal;

/**
 * A proposal that changes the setting a step's check runs, waiting: it widens access, and says by what.
 * @param name The proposal's name.
 */
export const settingWidened = (name: string) =>
  ({
    ...proposal(name, 'waiting'),
    spec: {
      objects: [
        {
          kind: 'Factory',
          verb: 'update',
          metadata: { name: FACTORY, resourceVersion: 'factory-3' },
          spec: { settings: { testCommand: 'npm test && npm run lint' } },
        },
      ],
      title: 'the check lints too',
    },
    status: {
      phase: 'waiting',
      proposedBy: { agent: 'nemia' },
      changes: [
        {
          resource: 'factories',
          name: FACTORY,
          verb: 'update',
          access: 'widens',
          widenedBy: ['build/implement: its check command changes'],
        },
      ],
      widens: true,
    },
  }) satisfies Proposal;

/** A file of the home nobody owns, whole, as it stands. */
const HOME_SETTINGS = JSON.stringify({ permissions: { allow: ['Read'], deny: ['Bash(rm *)'] } }, null, 2);

/** The factory as it stands with its home's files, which `homeChanged` reads. */
export const homeNow = [
  [
    definitionNowKey(FACTORY, 'Factory', FACTORY, true),
    { workflows: ['build'], homeFiles: { 'CLAUDE.md': '# Here\n', '.claude/settings.json': `${HOME_SETTINGS}\n` } },
  ],
  [definitionNowKey(FACTORY, 'Skill', 'charts'), { description: 'Draw a chart.', body: 'Draw it from the figures.\n', storedIn: 'home' }],
] as const;

/**
 * A proposal on the factory's home, waiting: a skill made in it, one taken out, and a file nobody owns removed; each says what the
 * approver should know.
 * @param name The proposal's name.
 */
export const homeChanged = (name: string) =>
  ({
    ...proposal(name, 'waiting'),
    spec: {
      objects: [
        {
          kind: 'Skill',
          verb: 'create',
          metadata: { name: 'write-a-report' },
          spec: { description: 'Write a report.', body: 'Say what was found first.\n', storedIn: 'home' },
        },
        { kind: 'Skill', verb: 'delete', metadata: { name: 'charts', resourceVersion: 'skill-1' } },
        {
          kind: 'Factory',
          verb: 'update',
          metadata: { name: FACTORY, resourceVersion: 'factory-3' },
          spec: { homeFiles: { '.claude/settings.json': null } },
        },
      ],
      title: 'the home holds what is used',
    },
    status: {
      phase: 'waiting',
      proposedBy: { agent: 'nemia' },
      changes: [
        {
          resource: 'skills',
          name: 'write-a-report',
          verb: 'create',
          access: 'widens',
          widenedBy: ['skill write-a-report: every step is offered it'],
        },
        {
          resource: 'skills',
          name: 'charts',
          verb: 'delete',
          access: 'narrows',
          warnings: ['agent planner still names charts, and is given the skill of that name found elsewhere.'],
        },
        {
          resource: 'factories',
          name: FACTORY,
          verb: 'update',
          access: 'widens',
          widenedBy: ['home .claude/settings.json: no longer denies Bash(rm *)'],
          warnings: [
            'Once applied, no undo writes it back. The text of .claude/settings.json stays in this proposal as long as the factory is kept, and only who may approve it reads it there.',
          ],
        },
      ],
      widens: true,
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

/** The instant the list's pictures are drawn at: noon in Paris on Sunday the 6th of December 2026. */
export const LIST_NOW = new Date('2026-12-06T11:00:00.000Z');

/** The zone the list's pictures say their days and hours in, so they draw the same on every machine. */
export const LIST_ZONE = 'Europe/Paris';

/** One object a listed proposal changes: its kind and name, what is done to it, and the lines its change adds and removes. */
type ListedObject = {
  readonly kind: ProposalListed['spec']['objects'][number]['kind'];
  readonly name: string;
  readonly verb?: 'create' | 'update' | 'delete';
  readonly lines?: { added: number; removed: number };
  readonly widens?: boolean;
};

/** What a listed proposal differs in from an applied one of the owner's. */
type ListedMore = {
  readonly by?: ProposalListed['status']['proposedBy'];
  readonly approvedBy?: ProposalListed['status']['approvedBy'] | null;
  readonly declinedBy?: ProposalListed['status']['declinedBy'];
  readonly message?: string;
};

/** The phases a proposal the person approved stands in. */
const JUDGED_YES: readonly ProposalPhase[] = ['approved', 'applying', 'applied'];

const PLURAL = { Workflow: 'workflows', Agent: 'agents', Hire: 'hires', Skill: 'skills', McpServer: 'mcpservers', Factory: 'factories', LibraryAdd: 'libraryadds', Role: 'roles', RoleBinding: 'rolebindings' } as const;

/**
 * A proposal as the list serves it: named `name`, in `phase`, made at `at`, titled `title`, changing `objects`; by default proposed by the
 * owner and, past waiting, approved by them.
 * @param name The proposal's name.
 * @param phase Where it stands.
 * @param at When it was made, an ISO time.
 * @param title Its title.
 * @param objects The objects it changes.
 * @param more Who proposed, approved or declined it, and the message of a failed one.
 */
export const listed = (name: string, phase: ProposalPhase, at: string, title: string, objects: readonly ListedObject[], more: ListedMore = {}) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Proposal',
    metadata: { name, namespace: FACTORY, creationTimestamp: at, resourceVersion: `${name}-1` },
    spec: {
      title,
      objects: objects.map((o) => ({ kind: o.kind, verb: o.verb ?? 'update', metadata: { name: o.name, namespace: FACTORY } })),
    },
    status: {
      phase,
      proposedBy: more.by ?? { user: 'owner' },
      ...(more.approvedBy === null || !JUDGED_YES.includes(phase)
        ? {}
        : { approvedBy: more.approvedBy ?? { by: 'person' as const, user: 'owner', at, decided: OWN } }),
      ...(more.declinedBy === undefined ? {} : { declinedBy: more.declinedBy }),
      ...(more.message === undefined ? {} : { message: more.message }),
      changes: objects.map((o) => ({
        resource: PLURAL[o.kind],
        name: o.name,
        verb: o.verb ?? 'update',
        access: o.widens === true ? ('widens' as const) : ('same' as const),
        ...(o.lines === undefined ? {} : { lines: o.lines }),
      })),
      widens: objects.some((o) => o.widens === true),
    },
  }) satisfies ProposalListed;

/** The owner's list, as the pictures draw it: person-w14y1 waiting, then applied, declined and failed proposals across four days. */
export const LISTED = [
  listed(
    'person-w14y1',
    'waiting',
    '2026-11-27T15:11:00.000Z',
    'The owner chose "Allow named pages": implement may run the e2e pages its change touches, by name, never the whole e2e.',
    [
      { kind: 'Workflow', name: 'build', lines: { added: 17, removed: 9 }, widens: true },
      { kind: 'Workflow', name: 'quick', lines: { added: 17, removed: 9 }, widens: true },
    ],
  ),
  listed(
    'person-r9k2c',
    'applied',
    '2026-12-06T01:12:00.000Z',
    "The owner noticed that the factory's rules tell every agent things that concern only some. The rules are told to every step, so they should hold for every agent whichever it is.",
    [
      { kind: 'Factory', name: FACTORY, lines: { added: 1, removed: 15 } },
      { kind: 'Workflow', name: 'build', lines: { added: 21, removed: 0 } },
      { kind: 'Workflow', name: 'quick', lines: { added: 14, removed: 0 } },
    ],
  ),
  listed(
    'grace-m2ml8',
    'applied',
    '2026-12-05T19:35:00.000Z',
    "Card team: Review runs code-review with its inputs said: the paragraph the adapt-a-skill builtin drafts for build's review step.",
    [{ kind: 'Workflow', name: 'build', lines: { added: 14, removed: 0 } }],
    { by: { agent: 'grace', run: 'board-a-story-r2d2', step: 'implement' } },
  ),
  listed(
    'person-up2a1',
    'applied',
    '2026-12-04T18:37:00.000Z',
    "The resolution of nemia's upgrade to 8.13.1: the Agent iris as the choices for its conflicts compose it",
    [{ kind: 'Agent', name: 'iris', lines: { added: 2, removed: 0 } }],
  ),
  listed(
    'person-up2a0',
    'declined',
    '2026-12-04T18:36:00.000Z',
    "The resolution of nemia's upgrade to 8.13.1: the Agent iris as the choices for its conflicts compose it",
    [{ kind: 'Agent', name: 'iris' }],
  ),
  listed(
    'person-sd3a2',
    'applied',
    '2026-12-03T17:48:00.000Z',
    "The resolution of nemia's upgrade to 8.11.0: the Agent seldon as the choices for its conflicts compose it",
    [{ kind: 'Agent', name: 'seldon', lines: { added: 3, removed: 3 }, widens: true }],
  ),
  listed(
    'person-fl4x9',
    'failed',
    '2026-11-30T22:55:00.000Z',
    'Trial: implement runs in Claude Code Code Mode, so a wide mechanical change is one program and not hundreds of turns.',
    [{ kind: 'Workflow', name: 'quick' }],
    { message: 'build moved since it was proposed: propose it again.' },
  ),
] satisfies readonly ProposalListed[];

/** A list that holds the owner's list less its waiting proposal: what the picture of the rows draws. */
export const LISTED_AT_REST = LISTED.filter((proposal) => !PROPOSAL_OFFERS[proposal.status.phase].approve);

/** A view's text that places one field more than `GOOD_VIEW`, so a proposal of it changes the file. */
const LONGER_VIEW = GOOD_VIEW.replace('"field:notes"', '"field:notes", "field:files"');

/** An agent's spec that holds `view`, over the schema every fixture of a view is of. */
const viewedAgent = (view: string) => ({
  keys: { output: 'implementer.schema.json', view: 'implementer.view.json' },
  output: { file: 'implementer.schema.json', text: JSON.stringify(NOTES_SCHEMA) },
  view: { file: 'implementer.view.json', text: view },
});

/** A workflow's spec whose step `plan` is `agent`'s and holds `gateView`. */
const viewedWorkflow = (agent: string, gateView: string) => ({
  nodes: [{ name: 'plan', keys: { kind: 'step', agent, gateView: 'plan.gate-view.json' }, body: 'Write the plan.' }],
  files: [{ path: 'plan.gate-view.json', text: gateView }],
});

/**
 * A proposal that changes the view of an agent, `implementer`, and the gate view of a step that `filler` fills.
 * @param name The proposal's name.
 * @param phase Where it stands.
 * @param filler The step's agent: `implementer`, which the proposal carries, by default.
 */
export const viewsChanged = (name: string, phase: ProposalPhase, filler = 'implementer') => {
  const made = proposal(name, phase);
  return {
    ...made,
    spec: {
      title: 'the plan reads better',
      objects: [
        { kind: 'Agent', verb: 'update', metadata: { name: 'implementer', resourceVersion: 'agent-1' }, spec: viewedAgent(LONGER_VIEW) },
        { kind: 'Workflow', verb: 'update', metadata: { name: 'build', resourceVersion: 'build-1' }, spec: viewedWorkflow(filler, LONGER_VIEW) },
      ],
    },
    status: {
      ...made.status,
      changes: [
        { resource: 'agents', name: 'implementer', verb: 'update', access: 'same' },
        { resource: 'workflows', name: 'build', verb: 'update', access: 'same' },
      ],
    },
  } satisfies Proposal as Proposal;
};

/**
 * `changed` with its agent's output schema left out, as an apply may leave it: the one the definition holds stays.
 * @param changed The proposal, as `viewsChanged` makes it.
 */
export const outputLeftOut = (changed: Proposal) =>
  ({
    ...changed,
    spec: {
      ...changed.spec,
      objects: changed.spec.objects.map((object) =>
        object.kind === 'Agent' ? { ...object, spec: { ...viewedAgent(LONGER_VIEW), output: undefined } } : object,
      ),
    },
  }) satisfies Proposal as Proposal;

/** The definitions `viewsChanged` changes, as they stand now, with `reviewer`, an agent there is, and `nobody`, one there is not. */
export const viewsNow = [
  [definitionNowKey(FACTORY, 'Agent', 'implementer'), viewedAgent(GOOD_VIEW)],
  [definitionNowKey(FACTORY, 'Workflow', 'build'), viewedWorkflow('implementer', GOOD_VIEW)],
  [definitionNowKey(FACTORY, 'Agent', 'reviewer'), viewedAgent(GOOD_VIEW)],
  [definitionNowKey(FACTORY, 'Agent', 'nobody'), null],
] as const;
