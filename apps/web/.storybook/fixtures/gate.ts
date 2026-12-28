/**
 * What the gate's stories read (`components/gate/Gate`): a run whose step `design` waits at its gate with what a story asks of it (the
 * changes behind it, its questions, its budgets, an earlier answer), and the api's answers to an approval and a send-back.
 */
import { http, HttpResponse } from 'msw';
import { type FilesAnswered, type StepAsk, defaultViewOf, gateViewOf } from 'objects';
import type { Question } from '../../src/lib/closeoutParts';
import type { StepCloseout } from '../../src/lib/api/tries';
import type { Frozen } from '../../src/lib/frozen';
import type { StepView } from '../../src/lib/runView';
import { PAGE_BEFORE, PAGE_GROWN, PAGE_PICTURE, PHONE_PICTURE } from '../../src/components/look/stories.fixture';
import { refusal } from './refusal';
import { TARGET_RUNS } from './runs';
import { specOf, twoSteps } from './side';
import { CODES, PLAN, stepOf, tryOf } from './steps';

type Gated = NonNullable<StepView['gate']>;
type OwedItem = NonNullable<Gated['files']>['items'][number];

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
  artifacts: [],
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

/** The same step, which handed on `artifacts` too. */
export const handing = (artifacts: StepCloseout['artifacts']) => ({ ...SPEC, artifacts }) satisfies StepCloseout;

/** The same step, which asks `questions` in a field of its closeout, so its chip has them too. */
export const asking = (questions: readonly Frozen<Question>[]) =>
  ({
    ...SPEC,
    output: { ...SPEC.output, open: questions },
    schema: { ...SPEC.schema, open: { type: 'array' } },
    shapes: { open: 'questions' },
  }) satisfies StepCloseout;

/** An ask as the api serves it: a thing to do, open, unless `over` says otherwise. */
const askOf = (name: string, words: string, why: string, over: Partial<StepAsk> = {}) =>
  ({
    name,
    field: 'asks',
    kind: 'do',
    words,
    why,
    state: 'open',
    metAt: null,
    metBy: null,
    on: null,
    before: [],
    holds: false,
    command: null,
    ...over,
  }) satisfies StepAsk;

/** What a wait is on: a run at work, unless `over` says otherwise. */
const waitedOn = (name: string, over: Partial<NonNullable<StepAsk['on']>> = {}) =>
  ({
    kind: 'Run',
    name,
    run: name,
    title: null,
    status: 'running',
    step: null,
    costUsd: null,
    needsYou: false,
    never: false,
    message: 'it has not succeeded yet',
    ...over,
  }) satisfies StepAsk['on'];

/** A person, as the api names who met an ask. */
const KIM = { kind: 'user', user: 'kim' } as const;

/** What a step can ask around its gate, one of each way it stands. */
export const ASKS = {
  open: askOf('place', 'quick-7c2f succeeds', 'It builds on the git folder that run adds.', {
    kind: 'wait',
    before: ['implement'],
    command: 'nemia release quick-7c2f',
    on: waitedOn('quick-7c2f', { title: 'place: A walled session can commit in its git worktree', step: 'implement', costUsd: 3.11 }),
  }),
  yours: askOf('names', 'the work of card rename-the-pictures succeeds', 'Both change the same names.', {
    kind: 'wait',
    before: ['implement'],
    command: 'nemia release quick-3e8b',
    on: waitedOn('rename-the-pictures', {
      kind: 'Card',
      run: 'quick-3e8b',
      title: 'board: Rename every picture',
      status: 'awaiting approval',
      step: 'review',
      costUsd: 6.4,
      needsYou: true,
    }),
  }),
  notStarted: askOf('docs', 'the work of card say-what-is-kept succeeds', 'It links the page that card writes.', {
    kind: 'wait',
    before: ['implement'],
    command: 'nemia start say-what-is-kept',
    on: waitedOn('say-what-is-kept', {
      kind: 'Card',
      run: null,
      title: 'docs: Say what a finished run keeps',
      status: null,
      message: 'no run was started from it yet',
    }),
  }),
  met: askOf('fences', 'quick-9a1d succeeds', 'Review is read-only once it lands.', {
    kind: 'wait',
    before: ['implement'],
    state: 'met',
    metAt: '2026-10-12T15:02:00.000Z',
    on: waitedOn('quick-9a1d', { title: 'agents: Review is read-only', status: 'succeeded', message: 'it succeeded' }),
  }),
  never: askOf('keys', 'quick-the-long-named-run-that-moves-every-key-of-the-store-1sw7 succeeds', 'It reads the keys that run moves.', {
    kind: 'wait',
    before: ['implement'],
    command: 'nemia retry quick-the-long-named-run-that-moves-every-key-of-the-store-1sw7 implement',
    on: waitedOn('quick-the-long-named-run-that-moves-every-key-of-the-store-1sw7', {
      title: 'store: Move every key of the store',
      status: 'failed',
      needsYou: true,
      never: true,
      message: 'it failed, so it is not met without you',
    }),
  }),
  toDo: askOf('protect', 'Require the review on the main branch', 'Only an owner of the repository can set it.', {
    command: 'nemia condition r-1 design protect --status True',
  }),
  done: askOf('token', 'Renew the token the pictures are read with', 'It ends this week.', {
    state: 'met',
    metAt: '2026-10-12T16:40:00.000Z',
    metBy: KIM,
  }),
} satisfies Record<string, StepAsk>;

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

/** A view of the risks alone. */
export const RISKS_VIEW = {
  ...PLANNED_VIEW,
  elements: { ...PLANNED_VIEW.elements, root: { type: 'Stack', props: {}, children: ['risks'] } },
};

/** The gate's first view with the approach placed by its name, so it is headed, and the risks in a group, under a title written out. */
export const NAMED_VIEW = {
  root: 'root',
  elements: {
    ...PLANNED_VIEW.elements,
    root: { type: 'Stack', props: {}, children: ['field:approach', 'files', 'checks', 'group'] },
    group: { type: 'Group', props: { title: 'What may go wrong' }, children: ['risks'] },
    risks: { type: 'First', props: { title: 'Risks', items: bound('risks'), most: 3 }, children: [] },
  },
};

/** The first view with the files the step handed on, last. */
export const FILES_VIEW = {
  root: 'root',
  elements: {
    ...PLANNED_VIEW.elements,
    root: { type: 'Stack', props: {}, children: [...PLANNED_VIEW.elements.root.children, 'handed'] },
    handed: { type: 'Files', props: { title: 'Files to look at' }, children: [] },
  },
};

/**
 * A closeout with the gate view `view`, filled as the api serves it; `empty`, the lists it gave nothing in; `artifacts`, the files it
 * named.
 */
export const viewedCloseout = (
  empty: readonly (keyof typeof PLANNED)[] = [],
  view: Parameters<typeof gateViewOf>[0] = PLANNED_VIEW,
  artifacts: StepCloseout['artifacts'] = [],
) => {
  const output = { ...PLANNED, ...Object.fromEntries(empty.map((name) => [name, []])) } satisfies Record<string, unknown>;
  const picked = defaultViewOf(
    Object.entries(PLANNED_SCHEMA).map(([name, schema]) => ({ name, schema, shape: null, value: output[name as 'risks'] })),
    [],
  ).elements;
  const fields = Object.keys(PLANNED_SCHEMA).map((name) => ({ name, node: picked[`field:${name}`] ?? null }));
  const gateView = gateViewOf(view, fields, output, artifacts.length > 0);
  return { ...SPEC, output, artifacts, schema: PLANNED_SCHEMA, gateView } as unknown as StepCloseout;
};

/** A text a gate asks about, as the api serves it. */
export const OWED_TEXT = 'accent: ink\ncorner: cut\ngrain: quiet\n';

/** A file a gate asks a yes for, a modified picture unless `over` says otherwise, its content named by `over` or its path. */
export const owedFile = (path: string, over: Partial<OwedItem> = {}) =>
  ({ path, change: 'modified', content: `at-${path}`, kind: 'image', before: PAGE_BEFORE, after: PAGE_PICTURE, accepted: false, ...over }) satisfies OwedItem;

/** Where the api serves a file of the gate that is no picture of these stories. */
export const owedAt = (path: string) => `/api/runs/r-1/steps/design/gate/files/${encodeURIComponent(path)}?at=b2c3`;

/** The files of a gate, read. */
export const owed = (...items: OwedItem[]) => ({ base: 'a1b2', head: 'b2c3', items, message: null }) satisfies Gated['files'];

/** One of each way a file is changed and shown: three modified pictures, an added one, a removed one, a text and one with no preview. */
export const OWED = {
  home: owedFile('board/home.png'),
  runs: owedFile('board/runs.png', { after: PAGE_GROWN }),
  phone: owedFile('board/phone.png', { before: PHONE_PICTURE, after: PHONE_PICTURE }),
  added: owedFile('board/inbox.png', { change: 'added', before: null }),
  removed: owedFile('board/old-home.png', { change: 'removed', content: null, after: null }),
  text: owedFile('theme/ink.yaml', { kind: 'text', before: owedAt('theme/ink.yaml'), after: owedAt('theme/ink.yaml') }),
  font: owedFile('theme/a-face-whose-name-is-as-long-as-a-file-can-reasonably-have.woff2', {
    kind: 'other',
    before: owedAt('theme/face.woff2'),
    after: owedAt('theme/face.woff2'),
  }),
};

/** Where the api serves the before of a picture whose commit git no longer has: `goneHandler` answers it. */
const GONE = '/api/runs/r-1/steps/design/gate/files/board%2Fphone.png?at=0000';

/** The api's answer to a file at a commit git no longer has. */
export const goneHandler = http.get('/api/runs/r-1/steps/design/gate/files/:file', () => new HttpResponse(null, { status: 404 }));

/** A file of the gate as it was accepted, or declined for `message`. */
const answeredAs = ({ accepted: _, ...file }: OwedItem, message?: string) =>
  ({ ...file, ...(message === undefined ? { answer: 'accept' as const } : { answer: 'decline' as const, message }) }) satisfies FilesAnswered['items'][number];

/** The answers of a try at its gate: whoever gave them, when, and the files. */
const answeredWith = (...items: FilesAnswered['items']) =>
  [
    { at: '2026-10-12T17:09:00.000Z', actor: { kind: 'user', user: 'operator' }, base: 'a1b2', head: 'b2c3', items },
  ] satisfies FilesAnswered[];

/**
 * The answers of a try sent back, with words for the whole: a pair accepted, one declined with words of its own, one accepted with its
 * before gone, and a file with no preview, declined with none of its own.
 */
export const ANSWERED = answeredWith(
  answeredAs(OWED.home),
  answeredAs(OWED.runs, 'The action is under the fold.\nPut it beside the title, where the board has it on every other page.'),
  answeredAs({ ...OWED.phone, before: GONE }),
  { ...answeredAs(OWED.font), answer: 'decline' },
).map((answer) => ({ ...answer, message: 'Put the action beside the title.' }));

/** The answer of a try approved: two pairs accepted. */
export const ACCEPTED = answeredWith(answeredAs(OWED.home), answeredAs(OWED.runs));

/** Where the api serves the `n`th of many changed pictures, at one of the gate's two commits. */
const manyAt = (path: string, at: 'a1b2' | 'b2c3') => `/api/runs/r-1/steps/design/gate/files/${encodeURIComponent(path)}?at=${at}`;

/**
 * `count` modified pictures in `folder`, each at addresses of its own: a folder a story, since a picture the page has drawn once is not
 * asked for again.
 */
export const owedMany = (count: number, folder: string) =>
  owed(
    ...Array.from({ length: count }, (_, i) => {
      const path = `${folder}/page-${String(i + 1).padStart(3, '0')}.png`;
      return owedFile(path, { before: manyAt(path, 'a1b2'), after: manyAt(path, 'b2c3') });
    }),
  );

/** The pictures a story asked of its gate since it began: the originals, the previews and the thumbnails, each by its file's name. */
export const picturesAsked = { originals: new Set<string>(), previews: new Set<string>(), thumbnails: new Set<string>() };

/** Which of them each word of `?as=` asks. */
const ASKED_AS = { thumbnail: 'thumbnails', preview: 'previews' } as const;

/** Forgets what a story before asked. */
export const forgetPictures = () => {
  picturesAsked.originals.clear();
  picturesAsked.previews.clear();
  picturesAsked.thumbnails.clear();
};

/** The api's answer to each picture of `owedMany`, which `picturesAsked` keeps: a before without its last card, an after with it. */
export const picturesHandler = http.get<{ file: string }>('/api/runs/r-1/steps/design/gate/files/:file', ({ params: { file }, request }) => {
  const asked = new URL(request.url).searchParams;
  const before = asked.get('at') === 'a1b2';
  const as = asked.get('as');
  picturesAsked[as === 'thumbnail' || as === 'preview' ? ASKED_AS[as] : 'originals'].add(`${file} ${before ? 'before' : 'after'}`);
  const picture = before ? PAGE_BEFORE : PAGE_PICTURE;
  return new HttpResponse(decodeURIComponent(picture.slice(picture.indexOf(',') + 1)), { headers: { 'content-type': 'image/svg+xml' } });
});

/** What a story's gate asks: each is none unless it is given, and its step's closeout is the plain one. */
export type GateAsks = {
  closeout?: StepCloseout;
  asks?: readonly StepAsk[];
  changes?: Gated['changes'];
  questions?: readonly Frozen<Question>[];
  budgets?: Gated['budgets'];
  role?: Gated['role'];
  files?: Gated['files'];
  answered?: string;
};

/** The run at its gate, asking what `asks` says; with an earlier answer, the gate is of try 2. */
export function gateRun({ asks = [], changes = [], questions = [], budgets: caps, role, files, answered, closeout: said = SPEC }: GateAsks) {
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
    ...(asks.length > 0 ? { stepAsks: asks } : {}),
    gate: { awaiting: true, approval: null, changes, ...(caps ? { budgets: caps } : {}), ...(role ? { role } : {}), ...(files ? { files } : {}) },
  } as unknown as StepView;
  const implement = { ...stepOf(CODES.come, []), name: 'implement', spec: specOf('builder', ['spec'], 'change', null, null) } as StepView;
  return { ...twoSteps(design, implement), brief: 'Drop what a finished run no longer needs', waitingOnYou: ['design'], waitingOnYouWords: ['design'] };
}

/** What each press of the gate sent, by its verb, as the last one left it. */
export const gateSent: { approve: unknown; retry: unknown; ticks: { ask: string; body: unknown }[] } = { approve: null, retry: null, ticks: [] };

/** The things to do said done in a story since it began, by name, and who draws them (`Placed`). */
let ticked: ReadonlySet<string> = new Set();
const drawers = new Set<() => void>();

/** Reads `ticked` as a store React follows. */
export const tickedNow = {
  subscribe: (drawn: () => void) => {
    drawers.add(drawn);
    return () => drawers.delete(drawn);
  },
  read: () => ticked,
};

/** Forgets what a story before sent and ticked. */
export const forgetSent = () => {
  Object.assign(gateSent, { approve: null, retry: null, ticks: [] });
  ticked = new Set();
};

/** `asks` with each thing said done in the story met, as the api would serve them again. */
export const askedAgain = (asks: readonly StepAsk[], done: ReadonlySet<string>) =>
  asks.map((ask) => (done.has(ask.name) ? { ...ask, state: 'met' as const, metAt: '2026-10-12T17:10:00.000Z', metBy: KIM } : ask));

/** The words the api refuses a tick with, where a story asks for it. */
export const TICK_REFUSED = 'design is on try 2, and this speaks of try 1. Read the run again.';

/** The words the api refuses an approval with, where a story asks for it. */
export const REFUSED = 'design is not waiting for an approval: it is running. Read the run again.';

/** The api's answers to an approval, a send-back and a tick, each kept in `gateSent`; `refused`, the approval and the tick are refused. */
export const gateHandlers = (refused = false) => [
  http.put<{ condition: string }, { status: 'True' | 'Unknown'; try: number }>(
    '/api/namespaces/:namespace/runs/:name/steps/:step/conditions/:condition',
    async ({ params: { condition: ask }, request }) => {
      const body = await request.json();
      gateSent.ticks.push({ ask, body });
      if (refused) return HttpResponse.json(refusal(409, TICK_REFUSED), { status: 409 });
      const next = new Set(ticked);
      if (body.status === 'True') next.add(ask);
      else next.delete(ask);
      ticked = next;
      for (const drawn of drawers) drawn();
      const at = '2026-10-12T17:10:00.000Z';
      const written = { name: ask, try: body.try, status: body.status, message: '', writtenAt: at, lastTransitionTime: at };
      return HttpResponse.json({ condition: { ...written, reason: null, subject: null, link: null, unblock: null, by: KIM } });
    },
  ),
  http.get('/api/runs/:name', () => HttpResponse.json(TARGET_RUNS['1sw7'])),
  http.post('/api/namespaces/:namespace/runs/:name/steps/:step/approve', async ({ request }) => {
    gateSent.approve = await request.json();
    if (refused) return HttpResponse.json(refusal(409, REFUSED), { status: 409 });
    const declines = (gateSent.approve as { files?: { answer: string }[] }).files?.some((one) => one.answer === 'decline');
    const sentBack = declines ? { sentBack: { step: 'design', try: 2 } } : {};
    const at = '2026-10-12T17:11:00.000Z';
    return HttpResponse.json({ step: 'design', try: 1, at, message: null, file: 'approve-design-1.json', ...sentBack });
  }),
  http.post('/api/namespaces/:namespace/runs/:name/steps/:step/retry', async ({ request }) => {
    gateSent.retry = await request.json();
    return HttpResponse.json({ try: 2, stopFirst: false, file: 'retry-design-2.json' });
  }),
];
