/**
 * The runs, steps, closeouts and readers that the markup tests of more than one of the board's component folders draw with
 * (`components-<noun>.test.ts`): each written once here and imported by name. A fixture one folder's tests alone use stays in that
 * file.
 *
 * Node runs a test's TypeScript as it is, and not a component's JSX: `./tsx.ts` registers the hooks that load one, so every component
 * below is imported after it, dynamically.
 */
import { coded, EXIT_1, PASSED, triedAs, type Word } from './run.fixture.ts';
import './tsx.ts';

const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
type RunDetail = import('../src/lib/runView.ts').RunDetail;
type StepAttempts = import('../src/lib/api/tries.ts').StepAttempts;
type StepUsed = import('../src/lib/api/usage.ts').StepUsed;
type StepTry = import('../src/lib/api/tries.ts').StepTry;
type StepCloseout = import('../src/lib/api/tries.ts').StepCloseout;
type Question = import('ui/facts/closeoutParts').Question;
const Answering = await import('../src/components/gate/Decide.tsx');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { formContextOf } = await import('../src/lib/viewContext.ts');
const { ViewNode } = await import('ui/parts');
const { fieldKey, fieldPartOf } = await import('objects');
const { MotionRoot } = await import('../src/components/look/MotionRoot.tsx');
type View = import('ui/facts/viewParts').View;
type ViewContext = import('ui/facts/viewContext').ViewContext;
type Field = { name: string; widget: import('objects').FieldWidget; value: unknown };
type Answer = import('../src/lib/asks.ts').Answer;

export const at = '2026-09-13T00:00:00.000Z';

/** A step's usage as the api gives it where nobody measured any: `wf decide`'s words, and nothing counted. */
export const UNMEASURED: StepUsed = {
  usage: null,
  used: 'not measured',
  cost: 'not measured',
  costUsd: null,
  apiMs: null,
  toolMs: null,
  read: null,
  peak: null,
  rebuilt: 0,
};

/** A run of one looping step out of rounds, as GET /api/runs/:id gives it, with `note` on its step. */
export function runWith(note: string | null) {
  return {
    id: 'r-1',
    factory: null,
    labels: {},
    kinds: [],
    refresh: 'nemia refresh r-1',
    brief: 'Go round again',
    decide: 'nemia decide r-1',
    repo: '/code/app',
    place: 'git',
    work: null,
    workflowDir: '/code/app/workflow',
    workflowPage: null,
    try: null,
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    createdAt: at,
    startedAt: at,
    cancelledAt: null,
    pruned: null,
    onDisk: { worktrees: true, files: true },
    setup: [],
    teardown: null,
    owes: [],
    after: [],
    waiting: null,
    context: [],
    holdUntil: [],
    holding: null,
    assignee: null,
    status: 'failed',
    phase: 'failed',
    reason: 'Failed',
    on: null,
    via: null,
    moving: false,
    cost: null,
    atWork: null,
    tokens: null,
    read: null,
    waitingOnYou: ['review'],
    waitingOnYouWords: ['review'],
    toDecide: null,
    gates: [],
    warning: null,
    graph: { roots: ['review'], edges: [], nodes: [{ name: 'review', kind: 'step' }] },
    steps: [
      {
        name: 'review',
        spec: null,
        filed: null,
        body: 'Review it.',
        told: null,
        read: true,
        layers: null,
        taskParts: null,
        taskId: 't-1',
        workspace: null,
        branch: 'wf/r-1/implement',
        ...coded('rounds exhausted'),
        note,
        roundDue: false,
        commands: { approve: 'nemia approve r-1 review', retry: 'nemia retry r-1 review', say: 'nemia say r-1 review' },
        needs: null,
        waitingFor: null,
        approve: null,
        denied: null,
        sessionUnread: null,
        queuedFor: null,
        gate: null,
        lastLine: null,
        said: [],
        asked: null,
        closeout: null,
        unreadable: null,
        check: null,
        attempts: {
          count: 1,
          latest: { startedAt: at, ended: 'succeeded', endedAt: at, reason: 'harness', release: null, harness: null, model: null },
        },
        used: UNMEASURED,
        spent: null,
        budget: null,
        raise: null,
        tries: [
          {
            try: 1,
            round: 1,
            cause: null,
            current: true,
            taskId: 't-1',
            note,
            ...triedAs('rounds exhausted'),
            check: null,
            closeout: null,
            asked: null,
            unreadable: null,
            answer: null,
            attempts: {
              count: 1,
              latest: { startedAt: at, ended: 'succeeded', endedAt: at, reason: 'harness', release: null, harness: null, model: null },
            },
          },
        ],
        shown: 1,
        timeline: [],
      },
    ],
    timeline: {
      rounds: [],
      run: {
        loop: null,
        round: null,
        tasks: 0,
        inFlight: 0,
        queuedMs: 0,
        ranMs: 0,
        wallMs: null,
        queued: '—',
        ran: '—',
        wall: 'not known',
        cost: null,
      },
    },
  } satisfies RunDetail;
}

/** The run of one step, `review`, with the word and note `wf get runs` gives it, and who the api says is waited on. */
export function runOf(
  status: Word,
  { note = null, waitingOnYou, cancelledAt = null }: { note?: string | null; waitingOnYou: string[]; cancelledAt?: string | null },
) {
  const run = runWith(note);
  return {
    ...run,
    cancelledAt,
    waitingOnYou,
    waitingOnYouWords: waitingOnYou,
    steps: [{ ...run.steps[0], ...coded(status) }],
  } satisfies RunDetail;
}

export const unescaped = (text: string) =>
  text.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>');

/**
 * The class tokens of the first tag in `html` that carries `mark` (a data mark as the markup writes it, `data-unread="dev"`), and none
 * where no tag does: a test reads one class that carries a meaning as a token, never the whole string of classes beside it.
 */
export const classesAt = (html: string, mark: string) =>
  (new RegExp(`<[^>]*${mark}[^>]*>`)
    .exec(html)?.[0]
    .match(/\bclass="([^"]*)"/)?.[1]
    .split(/\s+/) ?? []) satisfies string[];

/** A markup's text, tags taken for separators: each run of text between two tags, trimmed, and none of the empty ones. */
export const textsOf = (html: string) =>
  html
    .split(/<[^>]+>/)
    .map((text) => unescaped(text).trim())
    .filter(Boolean) satisfies string[];

export const tookAt = '2026-09-13T00:12:30.000Z';

export const ranOnce: StepAttempts = {
  count: 1,
  latest: { startedAt: at, ended: 'succeeded', endedAt: tookAt, reason: 'harness', release: null, harness: null, model: null },
};

export const closeoutSaying = (summary: string, more: Partial<StepCloseout> = {}) =>
  ({
    outcome: 'done',
    summary,
    needs: null,
    apiVersion: null,
    body: null,
    values: [],
    refused: [],
    artifacts: [],
    output: {},
    missing: [],
    replies: null,
    schema: {},
    tallies: [],
    questions: [],
    raw: { outcome: 'done', summary },
    ...more,
  }) satisfies StepCloseout;

/**
 * implement on its third try, as the api gives it: refused by its check on the first, tried again by `retries:`, then sent round by
 * review's loop.
 */
export const threeTries: StepTry[] = [
  {
    try: 1,
    round: 1,
    cause: 'retries',
    current: false,
    taskId: 'r-1-implement',
    note: null,
    phase: 'succeeded',
    reason: 'Succeeded',
    on: null,
    via: null,
    message: 'succeeded',
    attempts: ranOnce,
    check: {
      name: 'check',
      command: 'npm test',
      started: null,
      ended: null,
      taskId: 'r-1-implement-check',
      verdict: EXIT_1,
      unblock: null,
      oomKilled: null,
      refused: { exit: 'exit 1', stdout: null, stderr: { lines: [], truncated: false }, unreadable: null },
    },
    closeout: closeoutSaying('Added the cache.'),
    asked: { questions: 0, toDo: 0 },
    unreadable: null,
    answer: null,
  },
  {
    try: 2,
    round: 1,
    cause: 'round',
    current: false,
    taskId: 'r-1-implement-try2',
    note: 'try 2, by retries: 1',
    phase: 'succeeded',
    reason: 'Succeeded',
    on: null,
    via: null,
    message: 'succeeded',
    attempts: ranOnce,
    check: {
      name: 'check',
      command: 'npm test',
      started: null,
      ended: null,
      taskId: 'r-1-implement-try2-check',
      verdict: PASSED,
      unblock: null,
      oomKilled: null,
      refused: null,
    },
    closeout: closeoutSaying('Fixed the failing test.'),
    asked: { questions: 0, toDo: 0 },
    unreadable: null,
    answer: null,
  },
  {
    try: 3,
    round: 2,
    cause: null,
    current: true,
    taskId: 'r-1-implement-try3',
    note: 'round 2 of 3',
    phase: 'running',
    reason: 'Running',
    on: null,
    via: null,
    message: 'running (working)',
    attempts: {
      count: 2,
      latest: { startedAt: tookAt, ended: null, endedAt: null, reason: null, release: null, harness: null, model: null },
    },
    check: {
      name: 'check',
      command: 'npm test',
      started: null,
      ended: null,
      taskId: null,
      verdict: null,
      unblock: null,
      oomKilled: null,
      refused: null,
    },
    closeout: null,
    asked: null,
    unreadable: null,
    answer: null,
  },
];

export const cut: Question = {
  title: 'How is the card cut?',
  body: 'It is **big**.',
  options: [
    { label: 'a', meaning: 'The shape and the board first.' },
    { label: 'b', meaning: 'All of it at once.' },
  ],
  recommended: 'a',
  multiple: false,
};

export const where: Question = {
  title: 'Where do the answers go?',
  body: 'Either or both.',
  options: [
    { label: 'retry', meaning: 'Into the next try.' },
    { label: 'gate', meaning: 'With the approval.' },
  ],
  recommended: null,
  multiple: true,
};

export const LOGIN =
  'Could not refresh your login because another Claude Code process is refreshing it (or exited mid-refresh) · Try again in a minute';

/**
 * What the harness says a blocked session waits for, as the api gives it: the words a card or a node says, and what a person does about it.
 */
export const WAIT = { words: 'waiting for a permission prompt', advice: 'answer it in Claude Code: claude agents, session ae/t-1/1' };

/** The run of one step, `review`, in `status`, with what the api says it needs and who it says is waited on. */
export function needing(
  status: Word,
  needs: Partial<Pick<RunDetail['steps'][number], 'needs' | 'waitingFor' | 'lastLine' | 'denied'>>,
  over: { waitingOnYou: string[]; cancelledAt?: string | null },
) {
  const run = runOf(status, over);
  return {
    ...run,
    steps: [
      {
        ...run.steps[0],
        needs: null,
        waitingFor: null,
        lastLine: null,
        asked: null,
        denied: null,
        sessionUnread: null,
        queuedFor: null,
        ...needs,
      },
    ],
  } satisfies RunDetail;
}

/** The Decide section's answers for `offers`, rendered inside the query client their asks are made with. */
export const offersMarkup = (offers: Answer[]) =>
  renderToStaticMarkup(
    createElement(QueryClientProvider, { client: new QueryClient() }, createElement(Answering.Offers, { runId: 'r-1', offers })),
  );

/** The run of one step, `review`, waiting at its gate on you — as the api gives it: its word, the need, and its gate. */
export const atGate = (over: Partial<RunDetail['steps'][number]> = {}, run: Partial<RunDetail> = {}) => {
  const base = runOf('awaiting approval', { waitingOnYou: ['review'] });
  return {
    ...base,
    status: 'awaiting approval',
    phase: 'waiting',
    waitingOnYouWords: ['approve review'],
    gates: [{ step: 'review' }],
    ...run,
    steps: [
      {
        ...base.steps[0],
        needs: null,
        lastLine: null,
        asked: null,
        approve: 'approve review',
        gate: { awaiting: true, approval: null },
        ...over,
      },
    ],
  } satisfies RunDetail;
};

/** A component rendered inside the query client its writes are made with. */
export const withClient = (element: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, element));

/** A closeout's fields read once its step is at rest: their `output`, and the `questions` of each that asks some. */
export const readingOf = (output: Record<string, unknown>, questions: Record<string, ViewContext['data']['questions'][string]> = {}) => {
  const open = formContextOf('r-1', 'review', {}, () => {});
  return {
    ...open,
    state: 'settled',
    may: { answer: false, tick: false },
    data: { ...open.data, output, questions },
    does: { ...open.does, answer: null },
  } satisfies ViewContext;
};

/** One declared field drawn read only, under no title: by its own node of `view`, or the one its widget picks. */
export const fieldDrawn = ({ name, widget, value }: Field, { questions, view }: { questions?: readonly Question[]; view?: View } = {}) => {
  const key = fieldKey(name);
  const own = { root: key, elements: { [key]: fieldPartOf(widget, { name, schema: null, shape: null, value }, questions ? [name] : []) } };
  return createElement(ViewNode, {
    view: view?.elements[key] ? view : own,
    at: key,
    context: readingOf({ [name]: value }, questions === undefined ? {} : { [name]: questions }),
    named: true,
  });
};

/** What `wf get runs` says of a run at its gate, as the api gives it (`RunToDecide`). */
const SHIP_SAYS = 'Merge this run onto the base branch, or abort on any failure.';

const toShip = {
  kind: 'approve' as const,
  step: 'ship',
  back: ['ship'],
  onto: 'main',
  said: `${SHIP_SAYS} — wf approve r-1 ship`,
  command: 'wf approve r-1 ship',
};

/**
 * A run of implement → ship at ship's gate: implement signed off with a summary and a file, ship is unfiled and `awaiting approval`, and
 * the run carries what there is to decide.
 */
export function endingRun(over: Partial<RunDetail> = {}) {
  const run = runWith(null);
  const base = run.steps[0];
  const implement = {
    ...base,
    name: 'implement',
    taskId: 't-1',
    ...coded('unverified · done'),
    branch: 'wf/r-1/implement',
    gate: null,
    approve: null,
    closeout: closeoutSaying('## What changed', {
      body: '## What changed\n\n- the cap on runs in flight',
      artifacts: [{ path: 'RESPONSE.md' }],
    }),
  };
  const ship = {
    ...base,
    name: 'ship',
    taskId: null,
    ...coded('awaiting approval'),
    branch: null,
    body: `${SHIP_SAYS}\n\nLook at the checkout first.`,
    closeout: null,
    approve: 'approve ship',
    gate: { awaiting: true, approval: null },
    spec: {
      harness: 'claude',
      model: null,
      effort: null,
      after: ['review'],
      context: null,
      place: null,
      resume: null,
      fence: null,
      sandbox: null,
      tools: null,
      deadlineSeconds: null,
      loop: null,
      rounds: null,
    },
  };
  {
    const made: RunDetail = {
      ...run,
      status: 'failed',
      waitingOnYou: ['ship'],
      waitingOnYouWords: ['approve ship'],
      toDecide: toShip,
      gates: [{ step: 'ship' }],
      graph: {
        roots: ['implement'],
        edges: [{ from: 'implement', to: 'ship', kind: 'after' }],
        nodes: [
          { name: 'implement', kind: 'step' },
          { name: 'ship', kind: 'step' },
        ],
      },
      steps: [implement, ship],
      ...over,
    };
    return made;
  }
}

/** A plan's closeout as the api gives it, its fields in the order its schema declares them: files long enough to fold, risks not. */
export const planCloseout: StepCloseout = {
  outcome: 'done',
  summary: 'Parse the flag, then store it.',
  needs: null,
  apiVersion: null,
  body: null,
  values: [],
  refused: [],
  artifacts: [],
  replies: null,
  missing: [],
  tallies: [],
  questions: [],
  raw: {},
  output: {
    approach: 'Parse `--flag` in cli.ts and store it on the run record.',
    files: ['cli.ts', 'run.ts', 'store.ts', 'README.md'].map((path) => ({ path, change: `edit ${path}` })),
    steps: ['Parse it', 'Store it'],
    risks: ['An old record has no flag'],
  },
  schema: {
    approach: { type: 'string' },
    files: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, change: { type: 'string' } } } },
    steps: { type: 'array', items: { type: 'string' } },
    risks: { type: 'array', items: { type: 'string' } },
  },
};

/** `element` under the board's recipes, as its root draws every page: what a tag in a meaning takes its colour from. */
// oxlint-disable-next-line react/no-children-prop -- createElement's type wants `children` among the props, and a .ts file has no JSX.
const underRecipes = (element: ReturnType<typeof createElement>) => createElement(MotionRoot, { children: element });

/** A page's piece inside a router, with the queries it reads already answered: a route link needs the router. */
export async function routedWith(element: ReturnType<typeof createElement>, data: Array<[readonly unknown[], unknown]> = []) {
  const { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } = await import('@tanstack/react-router');
  const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory() });
  const client = new QueryClient();
  for (const [key, value] of data) client.setQueryData(key, value);
  return renderToStaticMarkup(
    // oxlint-disable-next-line react/no-children-prop -- createElement's type wants `children` among the props, and a .ts file has no JSX.
    createElement(RouterContextProvider, { router, children: createElement(QueryClientProvider, { client }, underRecipes(element)) }),
  );
}

/** A piece that reads the address (`useBar`), drawn as a loaded root route's page, with the queries it reads already answered. */
export async function pagedWith(element: ReturnType<typeof createElement>, data: Array<[readonly unknown[], unknown]> = []) {
  const { createMemoryHistory, createRootRoute, createRouter, RouterProvider } = await import('@tanstack/react-router');
  const router = createRouter({ routeTree: createRootRoute({ component: () => element }), history: createMemoryHistory() });
  await router.load();
  const client = new QueryClient();
  for (const [key, value] of data) client.setQueryData(key, value);
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, underRecipes(createElement(RouterProvider, { router }))));
}

/** A factory as the api lists it, for the switcher: on one repository, offering one workflow; `extra` puts keys over it. */
export const filed = (name: string, extra: Partial<import('../src/lib/api/factories.ts').Factory> = {}) =>
  ({
    name,
    default: false,
    deleting: false,
    worksOn: ['/code/nemia'],
    workflows: ['build'],
    hires: {},
    error: null,
    commands: {
      attach: `nemia edit factories/${name}`,
      rm: `nemia delete factories/${name}`,
      add: `nemia factory add ${name} --volume <path|url>:rw`,
      trust: `nemia factory trust ${name}`,
      volume: `nemia apply -f volume.yaml -n ${name}`,
      home: null,
    },
    untrusted: [],
    upgrade: null,
    volumes: [],
    costLines: {},
    workflowRepos: {},
    access: 'record' as const,
    firstWorkflow: null,
    apply: 'applied' as const,
    template: null,
    ...extra,
  }) satisfies import('../src/lib/api/factories.ts').Factory;

/** Her session up and reached, bound to Edit in a factory. */
export const nemiaUp = {
  bindings: [{ factory: 'mill', binding: 'nemia', role: 'edit' }],
  task: 'nemia-1',
  phase: 'running',
  sessionId: '0123456789abcdef',
  reach: ['attach 01234567', 'https://example.test/code/session_0123'],
  bridge: { url: 'https://example.test/code/session_0123', why: null },
  state: 'kept',
};

/**
 * The line of `html` that says why her folder could not be trusted, its markup whole, or empty where there is none.
 * @param html A page's markup.
 */
export const trustLineOf = (html: string) => /<p data-nemia-trust[^>]*>[\s\S]*?<\/p>/.exec(html)?.[0] ?? '';

/** Why the keeper could not trust her folder, as the api answers it: the refusal's words, naming the fix. */
export const UNTRUSTED =
  "Claude Code's file /home/me/.claude.json did not take the trust of her folder /store/nemia: make it read as a JSON object again";

/** A card as the inbox lists it, named `idea`, with `extra` over it. */
export const inboxCard = (extra: Record<string, unknown> = {}) =>
  ({
    name: 'idea',
    labels: {},
    file: 'idea.md',
    title: 'An idea',
    workflow: null,
    repo: null,
    factory: null,
    from: [],
    startedAs: [],
    state: 'filed',
    error: null,
    body: 'An idea',
    filedAt: null,
    ...extra,
  }) as never;

/** A factory as the api lists it, working on `repos`. */
const listedFactory = (name: string, repos: string[], error: string | null = null) => ({
  name,
  default: name === 'default',
  deleting: false,
  worksOn: repos,
  workflows: name === 'default' ? null : ['dev'],
  hires: {},
  error,
  commands: { attach: '', rm: '', add: '', schedule: '' },
  workflowRepos: {},
  access: 'record' as const,
  template: null,
});

/** Your store, as the api answers it, with the line that files a factory. */
export const STORE_ANSWER: [readonly unknown[], unknown] = [
  ['store'],
  { workflows: '', agents: '', skills: '', fileFactory: 'nemia factory add <name> --volume <path|url>:rw', turnOnNemia: '' },
];

export const LISTED = [listedFactory('default', ['/code/app']), listedFactory('solo', ['/r/a']), listedFactory('pair', ['/r/a', '/r/b'])];

/** A proposal of `acme` named `nemia-ab12c` in `phase`, changing one hire to widen access where `widens`. */
export const proposalIn = (phase: import('objects').ProposalPhase, widens: boolean, applyAt?: 'run-end') =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Proposal',
    metadata: { name: 'nemia-ab12c', namespace: 'acme', resourceVersion: '3', creationTimestamp: '2026-11-06T10:00:00Z' },
    spec: { objects: [], title: 'the planner reads more', ...(applyAt ? { applyAt } : {}) },
    status: {
      phase,
      proposedBy: { agent: 'nemia' },
      changes: [{ resource: 'hires', name: 'build.plan', verb: 'update', access: widens ? 'widens' : 'same' }],
      widens,
      ...(phase === 'applied' ? { approvedBy: { by: 'person' as const, at: '2026-11-06T10:05:00Z' } } : {}),
    },
  }) satisfies import('objects').Proposal;

/** `element` rendered with the proposal `proposal` read already, as the page's loader leaves it. */
export async function withProposal(proposal: import('objects').Proposal, element: Parameters<typeof routedWith>[0]) {
  return routedWith(element, [[['proposal', 'acme', 'nemia-ab12c'], proposal]]);
}

/**
 * Each of the ds kit's Buttons in `html`, in order: its type, whether it is disabled, and its words.
 * @param html The markup the buttons are rendered in.
 */
export const kitButtons = (html: string) =>
  [...html.matchAll(/<button data-slot="button"([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => [
    /\btype="(\w+)"/.exec(m[1])?.[1] ?? '',
    /\bdisabled=""/.test(m[1]),
    /data-slot="button-label"[^>]*>([^<]*)</.exec(m[2])?.[1] ?? '',
  ]) satisfies [string, boolean, string][];

/**
 * Each choice of the ds kit's radios and checkboxes in `html`, in order: its value, its kind, and whether it is chosen; those of the
 * group whose name `name` matches alone, where it is given.
 * @param html The markup the choices are rendered in.
 * @param name What the name of the group read must match.
 */
export const kitChoices = (html: string, name?: RegExp) =>
  [...html.matchAll(/<input [^>]*type="(radio|checkbox)"[^>]*>/g)]
    .filter((m) => name === undefined || name.test(/\bname="([^"]*)"/.exec(m[0])?.[1] ?? ''))
    .map((m) => [/\bvalue="([^"]*)"/.exec(m[0])?.[1] ?? '', m[1] as 'radio' | 'checkbox', /\bchecked=""/.test(m[0])]) satisfies [
    string,
    'radio' | 'checkbox',
    boolean,
  ][];

/**
 * Each of the ds kit's radios in `html`, in order: its value and whether it is chosen.
 * @param html The markup the radios are rendered in.
 * @param name What the name of the group read must match, where only one group is read.
 */
export const kitRadios = (html: string, name?: RegExp) =>
  kitChoices(html, name)
    .filter(([, kind]) => kind === 'radio')
    .map(([value, , checked]) => [value, checked]) satisfies [string, boolean][];

/**
 * Each box to write in of the ds kit's text fields in `html`, in order: the name it is read by, and whether it is closed.
 * @param html The markup the boxes are rendered in.
 */
export const kitBoxes = (html: string) =>
  [...html.matchAll(/<textarea aria-label="([^"]*)"([^>]*)>/g)].map((m) => [unescaped(m[1]), /\bdisabled=""/.test(m[2])]) satisfies [
    string,
    boolean,
  ][];
