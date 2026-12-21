/**
 * What the closeout view's stories read (`components/closeout/CloseoutView`): a design step's closeout and an implement step's, each
 * with the fields its author declared for a person beside those the next step works from, and the view its author wrote over them.
 */
import type { CloseoutViewSpec } from '../../src/lib/closeoutView';
import { closeoutRun } from './closeout';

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
    handsOver: { type: 'string', enum: ['spec', 'cut'] },
  },
  shapes: { handsOver: 'words', open: 'questions' },
  questions: [{ field: 'open', questions: [KEEP_OR_DROP] }],
};

/** How many items the list at `path` holds, as a view computes it. */
const count = (path: string) => ({ $computed: 'count', args: { of: { $state: path } } });

/** A list of the output behind a title and its count, closed until a person opens it. */
const closed = (title: string, field: string) => ({
  [`more:${field}`]: { type: 'Disclosure', props: { title, count: count(`/output/${field}`) }, children: [`field:${field}`] },
  [`field:${field}`]: { type: 'Field', props: { name: field }, children: [] },
});

/** A field of the output under a title. */
const titled = (title: string, field: string) => ({
  [`section:${field}`]: { type: 'Section', props: { title }, children: [`field:${field}`] },
  [`field:${field}`]: { type: 'Field', props: { name: field }, children: [] },
});

/**
 * The view the design step's author wrote: what was done and what is asked first, what departs from the ask, the open question and the
 * risks, the spec's sizes as figures, and the material the next step works from closed behind its counts.
 */
export const SPEC_VIEW: CloseoutViewSpec = {
  root: 'root',
  elements: {
    root: {
      type: 'Stack',
      props: { gap: 'large' },
      children: ['did', 'section:decide', 'section:departs', 'section:open', 'section:risks', 'sizes', 'more'],
    },
    did: { type: 'Prose', props: { text: { $state: '/output/did' } }, children: [] },
    'section:decide': { type: 'Section', props: { title: 'You decide' }, children: ['decide'] },
    decide: { type: 'Prose', props: { text: { $state: '/output/decide' } }, children: [] },
    ...titled('Departs from the ask', 'departs'),
    ...titled('Open', 'open'),
    ...titled('Risks', 'risks'),
    sizes: { type: 'Row', props: {}, children: ['size:changes', 'size:tests', 'size:constraints'] },
    'size:changes': { type: 'Stat', props: { label: 'Files', value: count('/output/changes') }, children: [] },
    'size:tests': { type: 'Stat', props: { label: 'Tests', value: count('/output/tests') }, children: [] },
    'size:constraints': { type: 'Stat', props: { label: 'Constraints', value: count('/output/constraints') }, children: [] },
    more: { type: 'Stack', props: { gap: 'small' }, children: ['more:constraints', 'more:changes', 'more:tests'] },
    ...closed('Constraints', 'constraints'),
    ...closed('Changes', 'changes'),
    ...closed('Tests', 'tests'),
  },
};

/** An implement step's closeout: what it built, what departs from the spec, and the pull request it handed on. */
const CHANGE = {
  output: {
    did: 'Built the choice for each item at a gate as the spec says it, in twelve files.',
    departs: ['`--decline` also takes a comma-joined list, which the spec did not ask.'],
    checks: 'ci passed at the head.',
  },
  schema: { did: { type: 'string' }, departs: { type: 'array', items: { type: 'string' } }, checks: { type: 'string' } },
  shapes: {},
  questions: [],
  values: [{ name: 'pr', value: 'https://example.test/pr/1658', link: 'https://example.test/pr/1658' }],
  thing: 'change',
};

/** The view the implement step's author wrote: what was built, what departs from the spec, the checks, and the pull request once. */
export const CHANGE_VIEW: CloseoutViewSpec = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: { gap: 'large' }, children: ['did', 'section:departs', 'section:checks', 'pr'] },
    did: { type: 'Prose', props: { text: { $state: '/output/did' } }, children: [] },
    ...titled('Departs from the spec', 'departs'),
    ...titled('Checks', 'checks'),
    pr: { type: 'Link', props: { label: 'Pull request', href: { $state: '/values/pr' } }, children: [] },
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

/** The design step's run, with the closeout above. */
export const specRun = () => closeoutRun(SPEC);

/** The implement step's run, with the closeout above. */
export const changeRun = () => closeoutRun(CHANGE);
