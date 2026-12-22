/**
 * What the gate's stories read (`components/gate/Gate`): a run whose step `design` waits at its gate with what a story asks of it (the
 * changes behind it, its questions, its budgets, an earlier answer), and the api's answers to an approval and a send-back.
 */
import { http, HttpResponse } from 'msw';
import { defaultViewOf, gateViewOf } from 'objects';
import type { Question, StepCloseout } from '../../src/lib/api/tries';
import type { Frozen } from '../../src/lib/frozen';
import type { StepView } from '../../src/lib/runView';
import { refusal } from './refusal';
import { TARGET_RUNS } from './runs';
import { specOf, twoSteps } from './side';
import { CODES, PLAN, stepOf, tryOf } from './steps';

type Gated = NonNullable<StepView['gate']>;

/** A card the node behind the gate files. */
const card = (name: string, title: string) => ({
  node: 'file-cards',
  kind: 'Card' as const,
  action: 'create' as const,
  name,
  title,
  declined: false,
  accepted: false,
  widenedBy: null,
  message: null,
  objects: [],
});

/** Two cards to file. */
export const CARDS = [
  card('read-the-old-records', 'store: Read the old records before they are cut'),
  card('say-what-is-kept', 'docs: Say what a finished run keeps'),
];

/** A definition change that widens access: it starts unanswered. */
export const WIDENING = {
  node: 'apply-changes',
  kind: 'Proposal' as const,
  action: 'create' as const,
  name: 'let-the-agent-diff',
  title: 'Let the implementer run git diff',
  declined: false,
  accepted: false,
  widenedBy: ['allow Bash(git diff *)'],
  message: null,
  objects: [{ kind: 'Agent' as const, name: 'implementer', verb: 'update' as const, access: null, fields: null }],
};

/** A question that takes one answer, with a pick. */
export const KEEP: Frozen<Question> = {
  title: 'What does a finished run keep?',
  body: 'Its closeouts are read for months; its transcripts almost never.',
  options: [
    { label: 'Its closeouts', meaning: 'Each step says what it did; the transcripts go after a week.' },
    { label: 'Everything', meaning: 'Nothing is lost, and the store keeps growing by 2 GB a month.' },
  ],
  recommended: 'Its closeouts',
  multiple: false,
};

/** A question that takes several answers, two of them its picks. */
export const TOLD: Frozen<Question> = {
  title: 'Who is told before a record goes?',
  body: 'Any of them.',
  options: [
    { label: 'The run page', meaning: 'A line on the run it belongs to.' },
    { label: 'The feed', meaning: 'One entry a night, for all of them.' },
    { label: 'Nobody', meaning: 'The rule is written once, in the docs.' },
  ],
  recommended: ['The run page', 'The feed'],
  multiple: true,
};

/** A question its step has no pick for. */
export const NO_PICK: Frozen<Question> = {
  title: 'When does it start?',
  body: '',
  options: [
    { label: 'Tonight', meaning: 'The first records go at midnight.' },
    { label: 'Next month', meaning: 'After a month of the new page.' },
  ],
  recommended: null,
  multiple: false,
};

/** The caps the step proposes, each beside what runs before it cost where `known`, past its factory's line where `past`. */
export const budgets = (known: boolean, past = false) =>
  ({
    from: 'proposed',
    steps: [
      {
        step: 'implement',
        usd: 16,
        said: '$16.00',
        why: 'It touches three layers, so it is set a quarter above p90.',
        workflow: 12,
        above: true,
        measured: known ? { runs: 14, median: 7.57, p90: 12.75 } : null,
        spent: 0,
      },
      {
        step: 'review',
        usd: 7,
        said: '$7.00',
        why: 'A wide diff, with pictures to read.',
        workflow: 8,
        above: false,
        measured: known ? { runs: 14, median: 4.18, p90: 6.56 } : null,
        spent: 0,
      },
      { step: 'land', usd: 0.5, said: '$0.50', why: null, workflow: null, above: false, measured: null, spent: 0 },
    ],
    said: 'spent $4.40 so far; at most $27.90 under these caps',
    spent: { usd: 4.4, said: '$4.40' },
    rest: { usd: 0, uncapped: [] },
    ...(past ? { line: { usd: 20, said: 'at most $27.90 passes the line of $20 the factory set for a run of build' } } : {}),
  }) satisfies Gated['budgets'];

/** What the step hands on: a paragraph longer than four lines of a narrow gate, and two lists. */
const SPEC: StepCloseout = {
  ...PLAN,
  summary: 'A finished run keeps its closeouts and drops its transcripts after a week.',
  output: {
    goal: 'A finished run keeps what a person reads months later: each closeout, its pictures and what it cost. Its transcripts and its worktrees go a week after it ends, by one pass a night that reads the store as it is and removes what is past its time. A run a person pinned keeps everything. The page of a run says what went and when, so nobody looks for a transcript that is gone.',
    changes: ['store', 'page', 'docs', 'feed'],
    checks: ['a week', 'a pinned run'],
  },
  schema: {
    goal: { type: 'string' },
    changes: { type: 'array', items: { type: 'string' } },
    checks: { type: 'array', items: { type: 'string' } },
  },
};

/** What a planning step gave: a text of six lines and more in a narrow gate, three lists, and the words that head the last. */
const PLANNED = {
  approach:
    'A finished run keeps what a person reads months later: each closeout, its pictures and what it cost. One pass a night reads the store as it is and removes the transcripts and the worktrees of every run that ended more than a week ago, unless a person pinned it. The page of a run says what went and when, so nobody looks for a transcript that is gone, and the feed gets one line a night for all of them. A run that never ended is left alone until a person ends it, and a store with nothing past its time writes no line at all.',
  files: Array.from({ length: 25 }, (_, i) => `src/store/file-${i + 1}.ts`),
  checks: ['a week', 'a pinned run', 'a run that never ended', 'a store with none', 'a restart', 'two passes at once', 'the page'],
  risks: [
    'A person may open a transcript the night it goes: the page says **when it goes** a day before.',
    'The first night removes months of records at once, about 40 GB on a store a year old, and the pass holds the disk while it does; it is cut into batches of a hundred runs, each its own pass, so that a run started that night still gets its turn and the page of a run stays quick to open.',
    'A clock set back keeps a record a day too long.',
    ...Array.from({ length: 6 }, (_, i) => `A smaller risk, the ${i + 4}th of nine, said in a line.`),
  ],
  heading: 'Risks',
};

/** A planning step's schema: its text, its three lists, and a heading. */
const PLANNED_SCHEMA = {
  approach: { type: 'string' },
  files: { type: 'array', items: { type: 'string' } },
  checks: { type: 'array', items: { type: 'string' } },
  risks: { type: 'array', items: { type: 'string' } },
  heading: { type: 'string' },
};

/** A prop bound to the field `name`. */
const bound = (name: string) => ({ $state: `/output/${name}` });

/**
 * A gate view of the approach, how many files and checks, and the first three risks: the text bare, the risks under a title
 * read from a field of its own, bound before the list.
 */
const PLANNED_VIEW = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: {}, children: ['approach', 'files', 'checks', 'risks'] },
    approach: { type: 'Prose', props: { text: bound('approach') }, children: [] },
    files: { type: 'Count', props: { items: bound('files'), one: 'file', many: 'files' }, children: [] },
    checks: { type: 'Count', props: { items: bound('checks'), one: 'check', many: 'checks' }, children: [] },
    risks: { type: 'First', props: { title: bound('heading'), items: bound('risks'), most: 3 }, children: [] },
  },
};

/** The same with the approach placed by its name, so it is headed, and the risks in a group, under a title written out. */
export const NAMED_VIEW = {
  root: 'root',
  elements: {
    ...PLANNED_VIEW.elements,
    root: { type: 'Stack', props: {}, children: ['field:approach', 'files', 'checks', 'group'] },
    group: { type: 'Group', props: { title: 'What may go wrong' }, children: ['risks'] },
    risks: { type: 'First', props: { title: 'Risks', items: bound('risks'), most: 3 }, children: [] },
  },
};

/** A closeout with the gate view `view`, filled as the api serves it; `empty`, the lists it gave nothing in. */
export const viewedCloseout = (empty: readonly (keyof typeof PLANNED)[] = [], view: Parameters<typeof gateViewOf>[0] = PLANNED_VIEW) => {
  const output = { ...PLANNED, ...Object.fromEntries(empty.map((name) => [name, []])) } satisfies Record<string, unknown>;
  const picked = defaultViewOf(
    Object.entries(PLANNED_SCHEMA).map(([name, schema]) => ({ name, schema, shape: null, value: output[name as 'risks'] })),
    [],
  ).elements;
  const fields = Object.keys(PLANNED_SCHEMA).map((name) => ({ name, node: picked[`field:${name}`] ?? null }));
  return { ...SPEC, output, schema: PLANNED_SCHEMA, gateView: gateViewOf(view, fields, output) } as unknown as StepCloseout;
};

/** What a story's gate asks: each is none unless it is given, and its step's closeout is the plain one. */
export type GateAsks = {
  closeout?: StepCloseout;
  changes?: Gated['changes'];
  questions?: readonly Frozen<Question>[];
  budgets?: Gated['budgets'];
  answered?: string;
};

/** The run at its gate, asking what `asks` says; with an earlier answer, the gate is of try 2. */
export function gateRun({ changes = [], questions = [], budgets: caps, answered, closeout: said = SPEC }: GateAsks) {
  const closeout = { ...said, questions: questions.length > 0 ? [{ field: 'open', questions }] : [] } as StepCloseout;
  const asked = { ...tryOf(1, CODES.done, true, { ...SPEC, outcome: 'blocked', needs: 'Say what is kept.' }, false) };
  const second = {
    ...tryOf(2, CODES.gate, true, closeout),
    answer: answered ?? null,
    answeredBy: { kind: 'user', user: 'operator', token: 'ops' },
  };
  const tries = answered ? [asked, second] : [tryOf(1, CODES.gate, true, closeout)];
  const design = {
    ...stepOf(CODES.gate, tries as Parameters<typeof stepOf>[1], true),
    spec: specOf('planner', ['idea'], 'spec', 'opus', 'high'),
    spent: { usd: 4.4, measured: 1, unmeasured: 0, said: '$4.40' },
    budget: { usd: 12, said: '$12', of: '$4.40 of $12', over: false },
    gate: { awaiting: true, approval: null, changes, ...(caps ? { budgets: caps } : {}) },
  } as unknown as StepView;
  const implement = { ...stepOf(CODES.come, []), name: 'implement', spec: specOf('builder', ['spec'], 'change', null, null) } as StepView;
  return { ...twoSteps(design, implement), brief: 'Drop what a finished run no longer needs', waitingOnYou: ['design'], waitingOnYouWords: ['design'] };
}

/** What each press of the gate sent, by its verb, as the last one left it. */
export const gateSent: { approve: unknown; retry: unknown } = { approve: null, retry: null };

/** The words the api refuses an approval with, where a story asks for it. */
export const REFUSED = 'design is not waiting for an approval: it is running. Read the run again.';

/** The api's answers to an approval and a send-back, each kept in `gateSent`; `refused`, the approval is refused. */
export const gateHandlers = (refused = false) => [
  http.get('/api/runs/:name', () => HttpResponse.json(TARGET_RUNS['1sw7'])),
  http.post('/api/namespaces/:namespace/runs/:name/steps/:step/approve', async ({ request }) => {
    gateSent.approve = await request.json();
    if (refused) return HttpResponse.json(refusal(409, REFUSED), { status: 409 });
    return HttpResponse.json({ step: 'design', try: 1, at: '2026-10-12T17:11:00.000Z', message: null, file: 'approve-design-1.json' });
  }),
  http.post('/api/namespaces/:namespace/runs/:name/steps/:step/retry', async ({ request }) => {
    gateSent.retry = await request.json();
    return HttpResponse.json({ try: 2, stopFirst: false, file: 'retry-design-2.json' });
  }),
];
