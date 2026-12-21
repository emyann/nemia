/**
 * What the closeout view's stories read (`components/closeout/CloseoutView`): a design step's closeout and an implement step's, each
 * with the fields its author declared for a person beside those the next step works from, and the view its author wrote over them.
 */
import { viewStateOf, type CloseoutViewSpec } from '../../src/lib/closeoutView';
import { fieldChanges, proposedOf } from 'objects';
import type { StepView } from '../../src/lib/runView';
import { closeoutRun } from './closeout';
import { definitionsNow, reviewGrown, toolsChanged } from './proposals';

/** A file the spec changes, and why. */
const change = (path: string, why: string) => ({ path, why });

/** The one question the spec leaves open, as its closeout asks it. */
const KEEP_OR_DROP = {
  title: 'Keep the frozen-run read?',
  body: 'A run frozen before this change still holds the cards shape. Reading it costs one file under `former/`.',
  options: [
    { label: 'keep', meaning: 'Old runs stay readable; one former schema stays.' },
    { label: 'drop', meaning: 'No former schema; a run frozen before reads as unread.' },
  ],
  recommended: 'keep',
  multiple: false,
};

/** A design step's closeout: what a person decides on first, then the spec the next step builds from. */
const SPEC = {
  output: {
    did: 'Specced a choice for each item at a gate: a person approving a step that lists cards can decline some of them, from the board, the CLI and the MCP port.',
    decide: 'Approve this spec as one change, or send it back.',
    departs: [
      'Drops the `nemia/v1` cards shape with no compatibility path; only the frozen-run read under `former/` is kept.',
      "Bumps sdlc's version, a minor.",
    ],
    open: [KEEP_OR_DROP],
    risks: ['Twelve files across `objects`, the orchestrator, the api, the client and the board, in one change.'],
    constraints: [
      'Nothing in a package names a workflow, a step or an agent of a team.',
      'Every state word at a door is a closed union with its glossary row.',
      'The api, the CLI and the MCP port offer the choice alike.',
      'A decline names an item listed behind the gate, else the approval is refused before anything is written.',
    ],
    changes: [
      change('packages/objects/src/words.ts', '`CARD_ACTS` gains `declined`'),
      change('packages/objects/src/run-step.ts', 'the approval takes the declined items'),
      change('packages/agent-orchestrator/src/wait-point/wait-point.ts', 'the choice is kept on the approval of the try'),
      change('packages/agent-orchestrator/src/card-node/card-node.ts', 'a declined item is left, and said'),
      change('packages/agent-orchestrator/src/former/former.ts', 'the cards shape of before, read for a frozen run'),
      change('apps/api/src/runs/approve.ts', 'the endpoint takes `declined`'),
      change('apps/cli/src/commands/runs/approve.ts', '`--decline <item>`, repeatable'),
      change('apps/web/src/components/gate/GateItems.tsx', 'a check tile for each item'),
      change('apps/web/src/components/gate/GateItems.stories.tsx', 'its stories'),
      change('apps/web/src/lib/gateItems.ts', 'which items a yes applies'),
      change('packages/templates/sdlc/nemia.yaml', 'the version'),
      change('packages/templates/released.json', 'its record'),
    ],
    tests: ['A decline of an item the gate does not list is refused `Invalid`.', 'Declining every item still approves the step.'],
    estimate: {
      head: 'Where the $68 goes',
      rows: [
        { what: 'implement', amount: 52, said: '$52', none: false },
        { what: 'review', amount: 14, said: '$14', none: false },
        { what: 'land', amount: 2, said: '$2', none: false },
      ],
      foot: 'From the last five build runs.',
    },
    spread: [
      { name: 'orchestrator', value: 3, figure: '3', note: 'orchestrator' },
      { name: 'board', value: 3, figure: '3', note: 'board' },
      { name: 'objects', value: 2, figure: '2', note: 'objects' },
      { name: 'templates', value: 2, figure: '2', note: 'templates' },
      { name: 'api', value: 1, figure: '1', note: 'api' },
      { name: 'client', value: 1, figure: '1', note: 'client' },
    ],
    handsOver: 'spec',
  },
  schema: {
    did: { type: 'string' },
    decide: { type: 'string' },
    departs: { type: 'array', items: { type: 'string' } },
    open: { type: 'array' },
    risks: { type: 'array', items: { type: 'string' } },
    constraints: { type: 'array', items: { type: 'string' } },
    changes: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, why: { type: 'string' } } } },
    tests: { type: 'array', items: { type: 'string' } },
    estimate: { type: 'object' },
    spread: { type: 'array', items: { type: 'object' } },
    handsOver: { type: 'string', enum: ['spec', 'cut'] },
  },
  shapes: { handsOver: 'words', open: 'questions' },
  questions: [{ field: 'open', questions: [KEEP_OR_DROP] }],
};

/** How many items the list at `path` holds, as a view computes it. */
const count = (path: string) => ({ $computed: 'count', args: { of: { $state: path } } });

/** A list of the output behind a title and its count, closed until a person opens it, drawn by the part `type` from its `prop`. */
const closed = (title: string, field: string, type: 'List' | 'Table', prop: 'items' | 'rows') => ({
  [`more:${field}`]: { type: 'Disclosure', props: { title, count: count(`/output/${field}`) }, children: [`all:${field}`] },
  [`all:${field}`]: { type, props: { [prop]: { $state: `/output/${field}` } }, children: [] },
});

/** A field of the output under a title, by its own widget. */
const titled = (title: string, field: string) => ({
  [`section:${field}`]: { type: 'Section', props: { title }, children: [`field:${field}`] },
  [`field:${field}`]: { type: 'Field', props: { name: field }, children: [] },
});

/** A figure under its label, on plain ink, with no breakdown. */
const stat = (label: string, value: unknown) => ({ type: 'Stat', props: { label, value, hue: null, breakdown: null }, children: [] });

/**
 * The view the design step's author wrote: what was done and what is asked first, what departs from the ask in a frame of its own, the
 * open question and the risks, the spec's sizes as figures with the estimate's breakdown and where the files land, and the material the
 * next step works from closed behind its counts.
 */
export const SPEC_VIEW: CloseoutViewSpec = {
  root: 'root',
  elements: {
    root: {
      type: 'Stack',
      props: { gap: 'large' },
      children: ['did', 'section:decide', 'departs', 'section:open', 'section:risks', 'section:sizes', 'more'],
    },
    did: { type: 'Prose', props: { text: { $state: '/output/did' } }, children: [] },
    'section:decide': { type: 'Section', props: { title: 'You decide' }, children: ['decide'] },
    decide: { type: 'Prose', props: { text: { $state: '/output/decide' } }, children: [] },
    departs: { type: 'Frame', props: { hue: 'yours' }, children: ['section:departs'] },
    ...titled('Departs from the ask', 'departs'),
    ...titled('Open', 'open'),
    ...titled('Risks', 'risks'),
    'section:sizes': { type: 'Section', props: { title: 'Size' }, children: ['sizes', 'spread'] },
    sizes: { type: 'Row', props: {}, children: ['size:estimate', 'size:changes', 'size:tests', 'size:constraints'] },
    'size:estimate': {
      type: 'Stat',
      props: { label: 'Estimate', value: '$68', hue: 'yours', breakdown: { $state: '/output/estimate' } },
      children: [],
    },
    'size:changes': stat('Files', count('/output/changes')),
    'size:tests': stat('Tests', count('/output/tests')),
    'size:constraints': stat('Constraints', count('/output/constraints')),
    spread: { type: 'SplitBar', props: { label: 'Files by package', parts: { $state: '/output/spread' } }, children: [] },
    more: { type: 'Stack', props: { gap: 'small' }, children: ['more:constraints', 'more:changes', 'more:tests'] },
    ...closed('Constraints', 'constraints', 'List', 'items'),
    ...closed('Changes', 'changes', 'Table', 'rows'),
    ...closed('Tests', 'tests', 'List', 'items'),
  },
};

/** An implement step's closeout: what it built, what departs from the spec, and the pull request it handed on. */
const CHANGE = {
  output: {
    did: 'Built the choice for each item at a gate as the spec says it, in twelve files.',
    departs: ['`--decline` also takes a comma-joined list, which the spec did not ask.'],
    checks: 'ci passed at the head.',
    added: 412,
    removed: 96,
    commit: '2a8463a30c1f9d4e7b05a6c3d8e2f1a9b4c7d6e5',
  },
  schema: {
    did: { type: 'string' },
    departs: { type: 'array', items: { type: 'string' } },
    checks: { type: 'string' },
    added: { type: 'number' },
    removed: { type: 'number' },
    commit: { type: 'string' },
  },
  shapes: {},
  questions: [],
  values: [{ name: 'pr', value: 'https://example.test/pr/1658', link: 'https://example.test/pr/1658' }],
  thing: 'change',
};

/**
 * The view the implement step's author wrote: what was built, the checks as a notice, what departs from the spec, the lines it changed
 * beside its commit, and the pull request once.
 */
export const CHANGE_VIEW: CloseoutViewSpec = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: { gap: 'large' }, children: ['did', 'checks', 'section:departs', 'section:change', 'pr'] },
    did: { type: 'Prose', props: { text: { $state: '/output/did' } }, children: [] },
    checks: { type: 'Notice', props: { title: 'Checks', text: { $state: '/output/checks' }, tone: 'note' }, children: [] },
    ...titled('Departs from the spec', 'departs'),
    'section:change': { type: 'Section', props: { title: 'Change' }, children: ['change'] },
    change: { type: 'Row', props: {}, children: ['lines', 'commit'] },
    lines: { type: 'DiffCount', props: { added: { $state: '/output/added' }, removed: { $state: '/output/removed' } }, children: [] },
    commit: { type: 'CopyId', props: { id: { $state: '/output/commit' }, of: 'commit' }, children: [] },
    pr: { type: 'Link', props: { label: 'Pull request', href: { $state: '/values/pr' } }, children: [] },
  },
};

/** An object a step proposes to change: its kind and name, what the change does to it and to access, and the lines it moves. */
const proposed = (kind: string, name: string, verb: string, access: string, added: number | null, removed: number | null) => ({
  kind,
  name,
  verb,
  access,
  added,
  removed,
});

/** A reviewing step's closeout: what it found, and the definitions it proposes to change, which its gate lists. */
const PROPOSES = {
  output: {
    did: 'Read the factory\'s instructions and found two rules that contradict each other, and one skill no step is given.',
    objects: [
      proposed('Agent', 'grace', 'update', 'same', 12, 3),
      proposed('Workflow', 'build', 'update', 'widens', 4, 0),
      proposed('Skill', 'running-tests-before-a-push', 'create', 'same', null, null),
      proposed('Role', 'reviewer', 'delete', 'narrows', null, null),
    ],
  },
  schema: { did: { type: 'string' }, objects: { type: 'array', items: { type: 'object' } } },
  shapes: {},
  questions: [],
  thing: 'corrections',
};

/** A chip for each object of the list at `path`, side by side. */
const chips = (path: string) => ({
  chips: { type: 'Row', props: {}, repeat: { statePath: path, key: 'name' }, children: ['chip'] },
  chip: {
    type: 'ObjectChip',
    props: {
      kind: { $item: 'kind' },
      name: { $item: 'name' },
      phase: 'waiting',
      verb: { $item: 'verb' },
      access: { $item: 'access' },
      added: { $item: 'added' },
      removed: { $item: 'removed' },
    },
    children: [],
  },
});

/** The view the reviewing step's author wrote: what it found, then a chip for each definition it proposes to change. */
export const PROPOSES_VIEW: CloseoutViewSpec = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: { gap: 'large' }, children: ['did', 'section:objects'] },
    did: { type: 'Prose', props: { text: { $state: '/output/did' } }, children: [] },
    'section:objects': { type: 'Section', props: { title: 'Proposes' }, children: ['chips'] },
    ...chips('/output/objects'),
  },
};

/** One part of the catalog under its own name, for the story that shows them all. */
const shown = (name: string, type: string, props: Record<string, unknown>, children: Record<string, object> = {}) => ({
  [`part:${name}`]: { type: 'Section', props: { title: name }, children: [`show:${name}`] },
  [`show:${name}`]: { type, props, children: Object.keys(children) },
  ...children,
});

/** A line of text a layout part holds, in the story that shows them all. */
const line = (text: string) => ({ type: 'Prose', props: { text }, children: [] });

/** Every part the catalog names, each under its name, over the design step's closeout. */
const PARTS_SHOWN = {
  ...shown('Stack', 'Stack', { gap: 'small' }, { 'stack:a': line('One.'), 'stack:b': line('Two, under it.') }),
  ...shown('Row', 'Row', {}, { 'row:a': stat('Files', 12), 'row:b': stat('Tests', 2) }),
  ...shown('Section', 'Section', { title: 'A title' }, { 'section:a': line('What the section holds.') }),
  ...shown('Disclosure', 'Disclosure', { title: 'Constraints', count: 4 }, { 'closed:a': line('Drawn once opened.') }),
  ...shown('Frame', 'Frame', { hue: 'alive' }, { 'frame:a': line('What the frame holds.') }),
  ...shown('Prose', 'Prose', { text: { $state: '/output/did' } }),
  ...shown('Stat', 'Stat', { label: 'Estimate', value: '$68', hue: 'yours', breakdown: { $state: '/output/estimate' } }),
  ...shown('Table', 'Table', { rows: { $state: '/output/changes' } }),
  ...shown('List', 'List', { items: { $state: '/output/constraints' } }),
  ...shown('Rows', 'Rows', { value: { rounds: 3, cost: '$80', gate: 'review' } }),
  ...shown('DiffCount', 'DiffCount', { added: 412, removed: 96 }),
  ...shown('SplitBar', 'SplitBar', { label: 'Files by package', parts: { $state: '/output/spread' } }),
  ...shown('CompareBars', 'CompareBars', {
    label: 'Cost by step',
    rows: [
      { name: 'design', now: 9, before: 7, figure: '$9' },
      { name: 'implement', now: 52, before: 44, figure: '$52' },
      { name: 'review', now: 14, before: 15, figure: '$14' },
    ],
  }),
  ...shown('ObjectChip', 'ObjectChip', {
    kind: 'Agent',
    name: 'grace',
    phase: 'waiting',
    verb: 'update',
    access: 'widens',
    added: 12,
    removed: 3,
  }),
  ...shown('Tag', 'Tag', { word: { $state: '/output/handsOver' } }),
  ...shown('CopyId', 'CopyId', { id: '2a8463a30c1f9d4e7b05a6c3d8e2f1a9b4c7d6e5', of: 'commit' }),
  ...shown('Notice', 'Notice', { title: 'Checks', text: 'ci passed at the head.', tone: 'note' }),
  ...shown('Link', 'Link', { label: 'Pull request', href: 'https://example.test/pr/1658' }),
  ...shown('YesNo', 'YesNo', { value: true, note: 'no change widens access' }),
  ...shown('Figure', 'Figure', { value: 5 }),
  ...shown('Json', 'Json', { value: [1, 'two', { three: 3 }] }),
  ...shown('Parts', 'Parts', {
    parts: [
      { name: 'skill', title: 'Write the skill', after: [] },
      { name: 'give', title: 'Give it to review', after: ['skill'] },
    ],
  }),
  ...shown('ChangeList', 'ChangeList', { items: [{ action: 'create', name: 'tidy-the-inbox', body: 'Tidy the inbox', labels: ['area=board'] }] }),
  ...shown('Changes', 'Changes', { step: 'review', awaiting: true, changes: { $state: '/gate/changes' } }),
  ...shown('Questions', 'Questions', { field: 'open', questions: { $state: '/questions/open' } }),
  ...shown('Budgets', 'Budgets', { step: 'review', budgets: { $state: '/gate/budgets' } }),
};

/** The catalog, drawn: every part a view may name, under its name. */
export const CATALOG_VIEW: CloseoutViewSpec = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: { gap: 'large' }, children: Object.keys(PARTS_SHOWN).filter((key) => key.startsWith('part:')) },
    ...PARTS_SHOWN,
  },
};

/**
 * A view a newer template wrote for an older board, and one that tries to act: a part the catalog does not name, a part with an event,
 * and a field the step does not declare, beside one part that draws.
 */
export const STRAY_VIEW: CloseoutViewSpec = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: { gap: 'medium' }, children: ['did', 'chart', 'press', 'gone'] },
    did: { type: 'Prose', props: { text: { $state: '/output/did' } }, children: [] },
    chart: { type: 'Chart', props: { of: { $state: '/output/changes' } }, children: [] },
    press: {
      type: 'Row',
      props: {},
      children: [],
      on: { press: { action: 'setState', params: { statePath: '/output/did', value: 'changed' } } },
    },
    gone: { type: 'Field', props: { name: 'verdict' }, children: [] },
  },
};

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
      { step: 'review', usd: 60, said: '$60.00', why: 'Five parts, as the two wide runs took.', workflow: 40, above: true },
      { step: 'land', usd: 8, said: '$8.00', why: null, workflow: 16, above: false },
    ],
    said: 'spent $3.10 so far; at most $71.10 under these caps',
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
    odd: { type: 'array' },
  },
  shapes: { pr: 'link', head: 'commit', cut: 'parts', open: 'questions', changes: 'changes', budgets: 'budgets' },
  questions: [{ field: 'open', questions: [SPLIT] }],
  thing: 'corrections',
};

/** The reviewing step's run at its gate, with the shaped closeout above and what the gate made of it. */
export const shapedRun = () => {
  const run = closeoutRun(SHAPED);
  return { ...run, step: { ...run.step, gate: SHAPED_GATE } as StepView };
};

/** What the catalog's story reads: the design step's output, its question, and what a gate made of a reviewing step's shaped fields. */
export const catalogState = () => viewStateOf(SPEC.output, [], { questions: SPEC.questions, gate: SHAPED_GATE });

/** The design step's run, with the closeout above. */
export const specRun = () => closeoutRun(SPEC);

/** The reviewing step's run, with the closeout above. */
export const proposesRun = () => closeoutRun(PROPOSES);

/** The implement step's run, with the closeout above. */
export const changeRun = () => closeoutRun(CHANGE);
