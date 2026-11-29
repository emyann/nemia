/**
 * The board's run components (`src/components/run/`), rendered to markup as a server renders them: what a
 * person is shown, without a browser.
 *
 * Node runs a test's TypeScript as it is, and not a component's JSX: `./tsx.ts` registers the hooks that load one. Registered before
 * the components are imported, so every import of one below is dynamic. `npm run e2e` looks at the same components on the pages.
 */
/**
 * The board's components, rendered to markup as a server renders them: what a person is shown, without a browser.
 *
 * Node runs a test's TypeScript as it is, and not a component's JSX: `./tsx.ts` registers the hooks that load one. Registered before
 * the components are imported, so every import of one below is dynamic. `npm run e2e` looks at the same components on the pages.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { behind, coded, detail as detailOf, readsOf, step, unpinned } from './run.fixture.ts';
import './tsx.ts';
import {
  at,
  atGate,
  endingRun,
  LOGIN,
  needing,
  pagedWith,
  routedWith,
  runWith,
  textsOf,
  unescaped,
  UNMEASURED,
  WAIT,
  withClient,
} from './markup.fixture.ts';

const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { ReactFlowProvider } = await import('@xyflow/react');
const { RunGone } = await import('../src/components/run/RunGone.tsx');
const { KindsBehind } = await import('../src/components/run/KindsBehind.tsx');
const { RunClock: RunClockCell, RunCost: RunCostCell } = await import('../src/components/look/RunFigures.tsx');
const { BreakdownRows } = await import('../src/components/look/Breakdown.tsx');
const { clockBreakdown } = await import('../src/lib/breakdown.ts');
const { instantWhole } = await import('../src/lib/instant.ts');
const { timeToTheSecond } = await import('../src/lib/timeOfDay.ts');
type RunDetail = import('../src/lib/runView.ts').RunDetail;
type StepUsed = import('../src/lib/api/usage.ts').StepUsed;
const { Timeline } = await import('../src/components/run/Timeline.tsx');
const { container } = await import('../src/lib/meaning.ts');

/** A person's hold on a run, until they lift it. */
const HELD: NonNullable<RunDetail['holding']> = {
  at,
  runs: [],
  word: 'held until a person lifts it',
  advice: 'lift it',
  waitingOnYou: true,
};

test('a run visited by its address that the store does not have is said gone by its id, and where the runs are listed', () => {
  const html = renderToStaticMarkup(createElement(RunGone, { id: 'r-9z8y' }));
  assert.match(html, /^<p [^>]*data-run-gone="r-9z8y" role="status"/);
  assert.equal(html.replace(/<[^>]*>/g, ''), 'Run r-9z8y is not in this store: removed, or never was. Runs lists the runs the store has.');
});

test("the run page's timeline: a row per try's session and per check, in the api's words — a recheck, a check still running, a task with no record — and the totals", async () => {
  const { Timeline } = await import('../src/components/run/Timeline.tsx');
  type TaskSpan = NonNullable<RunDetail['steps'][number]['timeline'][number]['session']>;
  type TimelineTotal = RunDetail['timeline']['run'];
  const T = (m: number, s = 0) => new Date(Date.UTC(2026, 8, 13, 8, m, s)).toISOString();
  const span = (taskId: string, at: TaskSpan['at'], queued: string, ran: string, times: Partial<TaskSpan> = {}) =>
    ({
      taskId,
      at,
      filedAt: null,
      spawnedAt: null,
      endedAt: null,
      attempts: 1,
      queuedMs: null,
      ranMs: null,
      queued,
      ran,
      ...times,
    }) satisfies TaskSpan;
  const total = (round: number | null, queued: string, ran: string, wall: string, loop: string | null = round === null ? null : 'review') =>
    ({ loop, round, tasks: 0, inFlight: 0, queuedMs: 0, ranMs: 0, wallMs: null, queued, ran, wall, cost: null }) satisfies TimelineTotal;
  const base = runWith(null);
  const used: StepUsed = {
    ...UNMEASURED,
    usage: { responses: 54 },
    used: '54 responses · tool calls not measured · tokens in not measured · tokens out not measured',
  };
  const run: RunDetail = {
    ...base,
    steps: [
      {
        ...base.steps[0],
        name: 'implement',
        timeline: [
          {
            try: 1,
            round: 1,
            sessionOf: null,
            used,
            session: span('t-1', 'ended', '12s', '19m42s', { filedAt: T(0), spawnedAt: T(0, 12), endedAt: T(19, 54) }),
            check: span('c-1', 'ended', '1s', '58s', { filedAt: T(19, 56) }),
          },
          {
            try: 2,
            round: 1,
            sessionOf: 1,
            used: null,
            session: null,
            check: span('c-2', 'running', '1s', 'still running, no end yet', { filedAt: T(30), spawnedAt: T(30, 1) }),
          },
        ],
      },
      {
        ...base.steps[0],
        name: 'review',
        timeline: [
          {
            try: 1,
            round: 1,
            sessionOf: null,
            used: null,
            session: span('t-lost', 'unknown', 'not on the record', 'not on the record'),
            check: null,
          },
        ],
      },
      { ...base.steps[0], name: 'respond', timeline: [] },
    ],
    timeline: { rounds: [total(1, '14s', '20m40s', 'still going')], run: total(null, '14s', '20m40s, 1 still running', 'still going') },
  };
  const html = renderToStaticMarkup(createElement(Timeline, { run }));
  const rows = [...html.matchAll(/<tr data-step="([^"]+)"(?: data-try="\d+")? data-task="(\w+)" data-at="(\w+)"/g)].map((m) => [
    m[1],
    m[2],
    m[3],
  ]);
  assert.deepEqual(
    rows,
    [
      ['implement', 'session', 'ended'],
      ['implement', 'check', 'ended'],
      ['implement', 'session', 'rechecked'],
      ['implement', 'check', 'running'],
      ['review', 'session', 'unknown'],
    ],
    `a recheck has no session of its own, and its check still running\n${html}`,
  );
  const cell = (name: string) => [...html.matchAll(new RegExp(`data-cell="${name}"[^>]*>([^<]*)<`, 'g'))].map((m) => unescaped(m[1]));
  assert.deepEqual(cell('queued'), ['12s', '1s', '1s', '14s']);
  assert.deepEqual(cell('ran'), ['19m42s', '58s', 'still running, no end yet', '20m40s, 1 still running']);
  assert.ok(
    html.includes(`<time dateTime="${T(0, 12)}"`) || html.includes(`datetime="${T(0, 12)}"`),
    'each instant as the engine wrote it, on its <time>',
  );
  const filed = new Date(T(0, 12));
  assert.ok(
    html.includes(`<time dateTime="${T(0, 12)}" title="${instantWhole(filed)}" class="font-mono">${timeToTheSecond(filed)}</time>`),
    "a log's timestamp: the time to the second on a 12-hour clock, the whole instant on hover",
  );
  assert.match(timeToTheSecond(filed), /^\d{1,2}:00:12 [AP]M$/);
  assert.match(unescaped(html), /try 2<\/td><td colSpan="7"[^>]*>its session is try 1's, checked again/i);
  assert.match(html, /no record of t-lost/);
  assert.doesNotMatch(html, /\bengine\b/, 'a person reads no runtime word');
  assert.ok(html.includes('>54 responses · tool calls not measured'), 'what the session used, beside it');
  assert.doesNotMatch(html, /data-step="respond"/, 'a step not filed has no row');
  assert.deepEqual(
    [...html.matchAll(/data-total="([^"]+)"/g)].map((m) => m[1]),
    ['run'],
    "one round: the run's total alone",
  );
  assert.match(html, /data-cell="wall"[^>]*>wall still going</, "its wall in the api's words");

  const looped = {
    ...run,
    timeline: {
      rounds: [total(1, '30s', '13m30s', '15m00s'), total(2, '1m10s', '6m50s', '9m00s')],
      run: total(null, '1m40s', '20m20s', '25m00s'),
    },
  };
  assert.deepEqual(
    [...renderToStaticMarkup(createElement(Timeline, { run: looped })).matchAll(/data-total="([^"]+)"/g)].map((m) => m[1]),
    ['round-1', 'round-2', 'run'],
    "a loop that went round: each round's total, then the run's",
  );
  const twoLoops = {
    ...run,
    timeline: {
      rounds: [
        total(1, '0s', '1m00s', '1m00s'),
        total(2, '0s', '1m00s', '1m00s'),
        total(1, '0s', '2m00s', '2m00s', 'proofread'),
        total(2, '0s', '2m00s', '2m00s', 'proofread'),
        total(1, '0s', '3m00s', '3m00s', 'lint'),
      ],
      run: total(null, '0s', '9m00s', '9m00s'),
    },
  };
  const labels = [
    ...renderToStaticMarkup(createElement(Timeline, { run: twoLoops })).matchAll(/<tr data-total="round-\d+"[^>]*><td[^>]*>([^<]+)</g),
  ].map((m) => m[1]);
  assert.deepEqual(
    labels,
    ['review round 1', 'review round 2', 'proofread round 1', 'proofread round 2'],
    "two loops that went round, and a third that did not: each round of the two, named by its looping step; none of the third's",
  );
  assert.equal(
    renderToStaticMarkup(createElement(Timeline, { run: { ...run, steps: run.steps.map((step) => ({ ...step, timeline: [] })) } })),
    '',
    'nothing filed: no timeline at all',
  );
});

test("the timeline has a cost column: what each session cost, `not measured` where nobody priced it, nothing for a check — and each total its sessions', never $0", () => {
  const span = (taskId: string) => ({
    taskId,
    at: 'ended' as const,
    filedAt: at,
    spawnedAt: at,
    endedAt: at,
    attempts: 1,
    queuedMs: 0,
    ranMs: 0,
    queued: '0s',
    ran: '0s',
  });
  const used = (cost: number | null) =>
    ({
      ...UNMEASURED,
      cost: cost === null ? 'not measured' : `$${cost.toFixed(2)}`,
      costUsd: cost,
    }) satisfies StepUsed;
  const base = runWith(null);
  const total = { ...base.timeline.run, loop: 'review', tasks: 2 };
  const run: RunDetail = {
    ...base,
    steps: [
      {
        ...base.steps[0],
        timeline: [
          { try: 1, round: 1, session: span('t-1'), sessionOf: null, check: span('t-1-check'), used: used(1.75) },
          { try: 2, round: 2, session: span('t-2'), sessionOf: null, check: null, used: used(null) },
        ],
      },
    ],
    timeline: {
      rounds: [
        { ...total, round: 1, cost: { usd: 1.75, measured: 1, unmeasured: 0, said: '$1.75' } },
        { ...total, round: 2, cost: null },
      ],
      run: { ...base.timeline.run, cost: { usd: 1.75, measured: 1, unmeasured: 1, said: '≥$1.75' } },
    },
  };
  const html = renderToStaticMarkup(createElement(Timeline, { run }));
  assert.match(
    html,
    /<th scope="col"[^>]*>ran<\/th><th scope="col"[^>]*>cost<\/th><th scope="col"[^>]*>used<\/th><\/tr><\/thead>/,
    'cost before `used`, which runs long: in view without scrolling the table',
  );
  const rows = [...html.matchAll(/<tr ([^>]*)>([\s\S]*?)<\/tr>/g)].map((m) => [
    /data-task="(\w+)"/.exec(m[1])?.[1] ?? /data-total="([^"]+)"/.exec(m[1])?.[1],
    /<td data-cell="cost"[^>]*>([^<]*)<\/td>/.exec(m[2])?.[1],
  ]);
  assert.deepEqual(rows, [
    ['session', '$1.75'],
    ['check', ''],
    ['session', 'not measured'],
    ['round-1', '$1.75'],
    ['round-2', 'not measured'],
    ['run', '≥$1.75'],
  ]);
  assert.match(
    html,
    /<td data-cell="cost" title="What the run&#x27;s tries cost, as its harness priced each session: 1 session measured; 1 ended session had no cost on it, so it cost at least this. A session still running is priced once it ends."/,
    'what a `≥` leaves out, on hover',
  );
});

/**
 * A card's start form, rendered as a server renders it: the workflow it runs on, and the card's `repo:` when it names one. A folder
 * team's start looks at no repository, and the form says so — before the start, since a start the api takes opens the run's page.
 */
async function startMarkup(folderTeam: boolean, repo?: string) {
  const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
  const { StartRun } = await import('../src/components/run/StartRun.tsx');
  const workflow = {
    name: 'note',
    from: 'user' as const,
    dir: '/home/me/.agent-workflows/workflows/note',
    description: null,
    readme: null,
    steps: [],
    graph: { roots: [], edges: [] },
    schemas: [],
    folderTeam,
    version: '0',
    error: null,
    unfilled: null,
  };
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(StartRun, {
        workflow,
        card: { name: 'a-note-on-the-tides', factory: null, body: 'Why the tides come twice a day.' },
        ...(repo ? { repo } : {}),
      }),
    ),
  );
}

test("REFUSED: a card's start says nothing of a card's repository, retired: the factory places the run, a folder team's included", async () => {
  for (const [inFolders, repo] of [
    [true, '/code/app'],
    [false, '/code/app'],
    [true, undefined],
  ] as const) {
    assert.doesNotMatch(await startMarkup(inFolders, repo), /data-ignored-repo|is not looked at/, `${inFolders} ${repo}`);
  }
  assert.match(await startMarkup(false, '/code/app'), /Runs in <code[^>]*>\/code\/app<\/code>/, 'the repository its factory wires, said');
});

test('a start lists the runs to wait on whatever its repository, a folder team included', async () => {
  for (const [inFolders, repo] of [
    [false, undefined],
    [true, undefined],
    [true, '/code/app'],
    [false, '/code/app'],
  ] as const) {
    const after =
      /<legend[^>]*>After<\/legend>.*?<\/fieldset>/.exec(await startMarkup(inFolders, repo))?.[0] ??
      assert.fail(`no After list ${inFolders} ${repo}`);
    assert.doesNotMatch(after, /data-no-repo/, `${inFolders} ${repo}`);
  }
});

test("a try's run is tagged try and names the agent it tried, linked to its page; any other run names its workflow, linked to its page in the run's place", async () => {
  const { StartedFrom } = await import('../src/components/run/TryTag.tsx');
  const html = await routedWith(
    createElement(StartedFrom, { run: { workflowDir: '/store/tries/scribe', workflowPage: null, try: { agent: 'scribe' } } }),
  );
  assert.match(html, /data-try-tag="scribe"[^>]*>try</);
  assert.match(html, /href="\/agents\/user\/scribe"/);
  assert.doesNotMatch(html, /data-workflow=/, 'its folder is on no page');
  const other = await routedWith(
    createElement(StartedFrom, { run: { workflowDir: '/store/workflows/notes', workflowPage: null, try: null } }),
  );
  assert.match(other, /data-workflow="notes"/);
  assert.match(other, /href="\/workflows"/, 'a workflow the board pages on no address: the Workflows page');
  assert.doesNotMatch(other, /data-try-tag/);
  const paged = await routedWith(
    createElement(StartedFrom, {
      run: {
        workflowDir: '/store/workflows/notes',
        workflowPage: { from: 'user', workflow: 'notes', factory: 'nemia', repo: '/code/app' },
        try: null,
      },
    }),
  );
  assert.match(paged, /href="\/factories\/nemia\/workflows\/user\/notes\?repo=%2Fcode%2Fapp"/, paged);
});

/** A run's card on the floor, inside the router its title links with, as the floor draws it: shown in the bar or not (`inspected`). */
async function cardMarkup(run: RunDetail, inspected: boolean, reads: string[] = [], open = false) {
  const { RunNode } = await import('../src/components/run/RunNode.tsx');
  const data = {
    run,
    among: [],
    reads,
    finished: false,
    open,
    detail: null,
    trouble: null,
    inspected,
    selected: null,
    onToggle() {},
    onStep() {},
  };
  const props = { id: run.id, type: 'run' as const, data, dragging: false, zIndex: 0, isConnectable: false, positionAbsoluteX: 0 };
  return pagedWith(createElement(ReactFlowProvider, null, createElement(RunNode, { ...props, positionAbsoluteY: 0 } as never)));
}

test('the card the bar shows is banded in the cut and marked as inspected, and a card it does not show is not', async () => {
  const shown = await cardMarkup(atGate(), true);
  assert.match(shown, /data-inspected="true"/);
  assert.match(shown, /data-ringed="focus"/);
  const other = await cardMarkup(atGate(), false);
  assert.doesNotMatch(other, /data-inspected/);
  assert.doesNotMatch(other, /data-ringed="focus"/);
});

test('a card that reads runs as context says how many in a chip, each run on hover by its id and title — and a card that reads none has none', async () => {
  const { readsLines } = await import('../src/lib/factory.ts');
  const reader = atGate({}, { context: ['landed-a1', 'gone-b2'] });
  const reads = readsLines(reader, [{ id: 'landed-a1', brief: '# Cache the floor\nand more' }]);
  assert.deepEqual(reads, ['landed-a1 — Cache the floor', 'gone-b2'], 'a run the list does not have is said by its id');
  const html = await cardMarkup(reader, false, reads);
  const chip = /<span[^>]*data-context="true"[^>]*>[\s\S]*?<\/span>/.exec(html)?.[0] ?? '';
  assert.match(chip, /title="landed-a1 — Cache the floor\ngone-b2"/);
  assert.match(chip, />⧉ reads 2 runs</);
  assert.doesNotMatch(await cardMarkup(atGate(), false), /data-context/);
});

test("a ghost's card says it waits on the first run it waits on, by its mark, and opened names every run it waits on, each a link", async () => {
  const base = atGate({}, { waitingOnYou: [], waitingOnYouWords: [] });
  const ghost: RunDetail = {
    ...base,
    toDecide: null,
    steps: base.steps.map((step) => ({ ...step, phase: 'pending', reason: 'Waiting', on: 'run' as const })),
    waiting: {
      runs: [
        { run: 'a-1x2y', missing: false, cancelledAt: null, failed: false },
        { run: 'b-3z', missing: false, cancelledAt: null, failed: false },
      ],
      word: 'after a-1x2y and b-3z land',
      advice: 'it starts once both land',
      waitingOnYou: false,
    },
  };
  const html = await cardMarkup(ghost, false);
  assert.match(html, /data-ghost-run="true"/, 'the card is a ghost');
  const words = /<span[^>]*data-now-words="true"[^>]*>([\s\S]*?)<\/span><\/span>(?=<\/span>)/.exec(html)?.[0] ?? '';
  assert.match(words, /title="[^"]*\nit starts once both land"/, "its words whole, then the api's advice, on hover");
  assert.deepEqual(
    [...words.matchAll(/data-run-mark="([^"]+)"/g)].map((m) => m[1]),
    ['a-1x2y'],
    'the run it waits on is its mark',
  );
  const opened = await cardMarkup(ghost, false, [], true);
  const waitsOn = /data-runs="Waits on"[\s\S]*?(?=data-runs="Waited on by")/.exec(opened)?.[0] ?? '';
  assert.deepEqual(
    [...waitsOn.matchAll(/href="\/runs\/([^"]+)"/g)].map((m) => m[1]),
    ['a-1x2y', 'b-3z'],
    'opened, each run it waits on is a link to its page',
  );
});

test("the run bar: the run's title and id, what it asks of a person (`AsksOfYou`), its steps each a button with its status, and its brief", async () => {
  const { RunBar } = await import('../src/components/run/RunBar.tsx');
  const { titleOf: runTitle } = await import('../src/lib/factory.ts');
  const theme = { ...atGate().steps[0], name: 'theme', ...coded('failed ✗ check (exit 1)'), approve: null, gate: null };
  const base = atGate(
    {},
    { waitingOnYou: ['review', 'theme'], waitingOnYouWords: ['approve review', 'theme'], brief: 'Make the **floor** clear.' },
  );
  const run = { ...base, steps: [base.steps[0], theme] };
  const html = await pagedWith(createElement(RunBar, { run: run.id }), readsOf(run));
  assert.ok(html.includes(`>${runTitle(run)}</h2>`), html);
  assert.ok(textsOf(html).includes(run.id), `the bar says the run's id\n${html}`);
  assert.match(html, /<section aria-label="Asks of you"/);
  assert.match(html, /<button [^>]*data-ask-link="review"/, "a step a line names opens that step's bar");
  assert.doesNotMatch(html, /data-fold="decide"/, "what there is to decide is the page's, not the bar's");
  const steps = /<section aria-label="Steps"[\s\S]*?<\/section>/.exec(html)![0];
  assert.deepEqual(
    [...steps.matchAll(/<button [^>]*data-step="([^"]+)"[\s\S]*?data-state="([^"]+)"/g)].map((m) => [m[1], m[2]]),
    [
      ['review', 'awaiting-approval'],
      ['theme', 'failed-check'],
    ],
  );
  assert.match(/<section aria-label="Brief"[\s\S]*?<\/section>/.exec(html)![0], /<strong>floor<\/strong>/);

  const decide = await pagedWith(createElement(RunBar, { run: 'r-1' }), readsOf(endingRun()));
  assert.match(decide, /<li data-ask="decide" data-step="ship"[^>]*><button [^>]*data-ask-link="ship"/);
});

test('the run bar says a run not read yet, a read that failed, and a run gone from the store, and draws nothing of it under them', async () => {
  const { RunBody } = await import('../src/components/run/RunBar.tsx');
  const { ReadRefusal } = await import('../src/lib/api/read.ts');
  const run = atGate();
  const body = (props: { run: RunDetail | undefined; error: unknown }) => pagedWith(createElement(RunBody, { id: run.id, ...props }));
  assert.match(await body({ run: undefined, error: null }), />Reading the run…</);
  const down = await body({ run: undefined, error: new Error('the api is down') });
  assert.match(down, /data-read-trouble="unanswered"/);
  assert.match(down, /the run r-1/);
  assert.match(down, /the api is down/);
  const gone = await body({ run, error: new ReadRefusal('gone', 404) });
  assert.match(gone, /data-run-gone="r-1"/);
  assert.doesNotMatch(gone, /aria-label="Steps"/);
});

test('the run page draws one tag per kind the run is behind on, and the verb to type; nothing at all for a run with none', () => {
  const drawn = renderToStaticMarkup(createElement(KindsBehind, { run: behind() }));
  assert.match(drawn, /agent coder: rev 5, files at rev 6/, 'what a filing after this would take, as the files hold it now');
  assert.match(drawn, /skill look: implement ran on rev 1, files at rev 2/, 'and what a step that already ran ran on');
  assert.match(drawn, /nemia refresh r-1/, 'the verb to type, as the api said it');
  assert.match(drawn, /data-kinds-behind="2"/);

  assert.equal(renderToStaticMarkup(createElement(KindsBehind, { run: detailOf({ kinds: [] }) })), '', 'a run on the newest draws none');
  assert.equal(renderToStaticMarkup(createElement(KindsBehind, { run: unpinned() })), '', 'and so does one the api pinned nothing for');
});

/** Where a run's wall time went: an hour of wall, ten minutes of it at work. */
const CLOCK = { wallMs: 3_600_000, sessionsMs: 600_000, checksMs: 0, personMs: 3_000_000, slotMs: 0, restMs: 0 };

/** A row of either runs table as its Clock cell reads it: an hour old, ten minutes at work, with `more` over it. */
const clocked = (more: object = {}) => ({
  createdAt: '2026-10-12T10:00:00.000Z',
  startedAt: '2026-10-12T10:05:00.000Z',
  cancelledAt: null,
  waiting: null,
  waitingOnYou: [],
  holding: null,
  atWork: { ms: 600_000, since: null, endedAt: '2026-10-12T10:15:00.000Z' },
  clock: CLOCK,
  ...more,
});

/** The Clock cell of `run` drawn at eleven, an hour after the fixture was created. */
const clockCell = (run: object, finished = false) =>
  renderToStaticMarkup(createElement(RunClockCell, { run: run as never, asOf: new Date('2026-10-12T11:00:00.000Z'), finished }));

test("REFUSED: a Clock cell that says the run's wall time — it says the time at work, and `not started` for a run nothing of which is filed", () => {
  const working = clockCell(clocked());
  assert.match(working, />10m</, 'ten minutes at work');
  assert.doesNotMatch(working, />1h</, 'REFUSED: the hour of wall time the column used to show');
  assert.match(working, /<button[^>]*data-clock-words/, 'the words are a button, which the keyboard reaches to open the preview');
  const done = clockCell(clocked({ atWork: { ms: 600_000, since: null, endedAt: null } }), true);
  assert.match(done, />10m</, 'a finished row says the figure alone');
  assert.doesNotMatch(done, /took/, "REFUSED: the card's sentence in a row's cell");

  const unstarted = clockCell(clocked({ startedAt: null, atWork: null }));
  assert.match(unstarted, />not started</);
  assert.doesNotMatch(unstarted, />1h</, 'REFUSED: the minutes since it was filed, which are no time at work');
  assert.match(clockCell(clocked({ startedAt: null, atWork: null, cancelledAt: '2026-10-12T10:30:00.000Z' }), true), />not started</);
  assert.match(clockCell(clocked({ atWork: null })), />not judged</, 'a run the api gives no time at work of');
});

test('a Clock cell whose row carries no clock draws the words as a plain span with the times in full, and takes no focus', () => {
  const unbroken = clockCell(clocked({ clock: null }));
  assert.match(unbroken, /<span[^>]*data-clock-words/);
  assert.doesNotMatch(unbroken, /<button/, 'nothing to break down, so nothing for the keyboard to open');
  assert.match(unbroken, /title="At work 10m 00s\. Started [^"]+"/, 'the times in full stay on the title');
});

test("a breakdown's rows are terms with their amounts, each named by what it counts, and the foot says the wall time they add up to", () => {
  const html = renderToStaticMarkup(createElement(BreakdownRows, { breakdown: clockBreakdown(CLOCK, '10m', '11 Oct 1:11 PM') }));
  for (const what of ['Sessions at work', 'Checks running', 'Waiting on you', 'Queued for a slot'])
    assert.match(html, new RegExp(`data-breakdown-row="${what}"`), what);
  assert.doesNotMatch(html, /Everything else/, 'the last line is absent where the four parts cover the wall');
  assert.match(html, /<dd[^>]*>10m<\/dd>/, "the sessions' ten minutes");
  assert.match(html, /data-breakdown-foot[^>]*>Wall time 1h 00m, from 11 Oct 1:11 PM\.</);
});

/** The Cost cell of a row with `cost` and `tokens`. */
const costCell = (cost: object | null, tokens: object | null) =>
  renderToStaticMarkup(createElement(RunCostCell, { run: { cost, tokens } as never }));

const COST = { usd: 5.63, measured: 3, unmeasured: 0, said: '$5.63' };

const TOKENS = {
  total: 900,
  input: 600,
  output: 300,
  cacheRead: 400,
  cacheWrite: 100,
  uncached: 100,
  measured: 3,
  unmeasured: 0,
  said: '',
  split: '',
};

test('REFUSED: a Cost cell the keyboard cannot reach to open its tokens: a row with tokens draws its cost as a button', () => {
  const priced = costCell(COST, TOKENS);
  assert.match(
    priced,
    /<button[^>]*data-cost-words[^>]*><span[^>]*>\$5\.63<\/span><\/button>/,
    'the cost words are a button that opens the preview',
  );
  const untokened = costCell(COST, null);
  assert.match(untokened, /<span[^>]*data-cost-words[^>]*>\$5\.63<\/span>/);
  assert.doesNotMatch(untokened, /<button/, 'no tokens to break down, so nothing for the keyboard to open');
  assert.equal(costCell(null, TOKENS), '', 'a row with no cost says nothing');
});

test("runAsksOf: a line per ask, each of its kind and step — the result to decide first, then each step whose part asks, in the run's order", async () => {
  const { runAsksOf } = await import('../src/lib/runAsks.ts');
  const kinds = (run: RunDetail) => runAsksOf(run).map((a) => [a.kind, a.step]);
  assert.deepEqual(kinds(atGate()), [['gate', 'review']], 'a step at its gate');
  assert.deepEqual(kinds(needing('needs-human', { waitingFor: WAIT, lastLine: LOGIN }, { waitingOnYou: [] })), [['harness', 'review']]);
  assert.deepEqual(kinds(needing('succeeded · BLOCKED', { needs: 'Which?' }, { waitingOnYou: ['review'] })), [['needs', 'review']]);
  assert.deepEqual(
    kinds(needing('denied', { denied: { words: 'denied Bash(pytest)', calls: ['Bash(pytest)'] } }, { waitingOnYou: ['review'] })),
    [['denied', 'review']],
  );
  assert.deepEqual(kinds(needing('waiting', { waitingFor: { words: 'a slot', advice: 'wait' } }, { waitingOnYou: [] })), [
    ['waiting', 'review'],
  ]);
  const exhausted = needing('rounds exhausted', {}, { waitingOnYou: ['review'] });
  assert.deepEqual(
    kinds(exhausted),
    [['offer', 'review']],
    'a loop out of rounds asks, though none of the five says what: its part answers it',
  );
  assert.ok(runAsksOf(exhausted)[0].line.length > 0, 'and says it in words');
  const asked = needing('failed ✗ check (exit 1)', {}, { waitingOnYou: [] });
  const tried = {
    ...asked,
    steps: [
      { ...asked.steps[0], note: 'try 2 asked', asked: { try: 2, mode: 'fresh' as const, model: null, message: null, stopFirst: false } },
    ],
  };
  assert.deepEqual(
    runAsksOf(tried).map((a) => [a.kind, a.line]),
    [['asked', 'try 2 asked']],
    'a try asked is noted until the tick files it',
  );
  assert.deepEqual(kinds(endingRun()), [['decide', 'ship']], "the ending's approval is the result to decide, and is not asked for twice");
  assert.deepEqual(kinds(needing('running (working)', {}, { waitingOnYou: [] })), [], 'a step at work asks nothing');
  assert.deepEqual(kinds({ ...atGate(), cancelledAt: at }), [], 'a run called off asks nothing');
});

test("AsksOfYou lists each ask as one line linked to its step's part on the page, its try the current one; in the bar, a button that shows the step", async () => {
  const { AsksOfYou } = await import('../src/components/run/AsksOfYou.tsx');
  const theme = { ...atGate().steps[0], name: 'theme', ...coded('failed ✗ check (exit 1)'), approve: null, gate: null };
  const base = atGate({}, { waitingOnYou: ['review', 'theme'], waitingOnYouWords: ['approve review', 'theme'] });
  const run = { ...base, steps: [base.steps[0], theme] };
  const page = await routedWith(createElement(AsksOfYou, { run }));
  assert.match(page, /^<div data-asks="2"/);
  assert.deepEqual(
    [...page.matchAll(/<li data-ask="(\w+)" data-step="(\w+)"[^>]*><a [^>]*href="([^"]+)"/g)].map((m) => [m[1], m[2], m[3]]),
    [
      ['gate', 'review', '/runs/r-1#step-review'],
      ['offer', 'theme', '/runs/r-1#step-theme'],
    ],
    "each line links to its step's part",
  );
  assert.doesNotMatch(page, /<form|<textarea/, 'it lists and points: the answers are in each part');
  assert.match(page, /data-fold="decide"/, 'what there is to decide, folded under the asks');
  const section = /<section aria-label="Asks of you"[^>]*class="([^"]*)"/.exec(page)![1];
  assert.ok(section.includes(container.yours), `drawn yours: ${section}`);

  const bar = withClient(createElement(AsksOfYou, { run, onStep: () => {} }));
  assert.doesNotMatch(bar, /href=/, 'in the bar a hash would point nowhere');
  assert.match(bar, /<button [^>]*data-ask-link="review"/);

  const quiet = needing('running (working)', {}, { waitingOnYou: [] });
  assert.equal(await routedWith(createElement(AsksOfYou, { run: { ...quiet, status: 'running' } })), '', 'nothing for a run at work');
  assert.equal(
    await routedWith(createElement(AsksOfYou, { run: { ...quiet, status: 'succeeded' } })),
    '',
    'nor for a finished run that asks nothing, until the api says there is something to decide',
  );
});

test("the run's menu holds its actions behind one button, each its own question: Remove for a try, Lift while held, else Hold, and Prune", async () => {
  const { RunMenu, RunQuestion } = await import('../src/components/run/RunMenu.tsx');
  const { runActionsOf } = await import('../src/lib/runActions.ts');
  const run = atGate();
  const kept = { onDisk: { worktrees: false, files: false } };
  const keys = (r: Parameters<typeof runActionsOf>[0]) => runActionsOf(r).map((action) => action.key);
  assert.deepEqual(keys({ ...run, ...kept, try: null, status: 'running', moving: true }), ['hold']);
  assert.deepEqual(keys({ ...run, ...kept, try: { agent: 'coder' }, holding: HELD }), ['remove', 'lift']);
  const over = { ...run, status: 'failed' as const, moving: false, place: 'git' as const };
  assert.deepEqual(
    runActionsOf({ ...over, holding: HELD, onDisk: { worktrees: false, files: true } }).map((action) => action.label),
    ['Lift…', 'Prune its files…'],
    'a prune with its worktrees gone says what it takes',
  );
  assert.deepEqual(
    runActionsOf({ ...over, holding: HELD, onDisk: { worktrees: true, files: true } }).map((action) => action.label),
    ['Lift…', 'Prune…'],
  );
  const asked = withClient(createElement(RunQuestion, { run: { ...run, holding: HELD }, action: 'lift', onClose: () => {} }));
  assert.match(asked, /data-lift/);
  assert.doesNotMatch(asked, />Lift…</, "asked from a listed run's menu, whose press was the first, it asks at once");
  const html = withClient(createElement(RunMenu, { run: { ...run, ...kept, try: null, status: 'running', moving: true } }));
  assert.equal([...html.matchAll(/<button /g)].length, 1, 'one button');
  assert.match(html, /data-run-menu="hold"/);
  assert.doesNotMatch(html, /role="menu"|data-remove-run|data-lift/, 'its actions are drawn once it is opened');
});

test('the receipts are five folds, closed at first, in their order — and opened, the timeline, the checks, the specs, the tokens and where it ran', async () => {
  const { Receipts, RECEIPTS } = await import('../src/components/run/Receipts.tsx');
  const run = atGate();
  const closed = await routedWith(createElement(Receipts, { run }));
  assert.deepEqual(
    [...closed.matchAll(/data-fold="(\w+)"/g)].map((m) => m[1]),
    [...RECEIPTS],
  );
  assert.doesNotMatch(closed, /data-started|data-receipt=/, 'a closed fold draws nothing it holds');
  const open = await routedWith(createElement(Receipts, { run, open: true }));
  assert.match(open, /data-fact="repo"/, 'where it ran: its repository');
  assert.match(open, /data-started/, 'and when it started');
  assert.match(open, /data-receipt="tokens" data-step="review"/, "each step's tokens");
});

test("the result: until the graph's final steps have given, where the run stands, linked to the step that says it — beside the ask", async () => {
  const { RunResult } = await import('../src/components/run/RunResult.tsx');
  const html = await routedWith(createElement(RunResult, { run: atGate({}, { brief: 'Make the **floor** clear.' }) }));
  assert.match(html, /<section aria-label="The ask" data-run-ask="true"[\s\S]*<strong>floor<\/strong>/, 'the ask is the brief');
  assert.match(html, /<section aria-label="The result" data-run-result="stands"/);
  assert.match(html, /<p [^>]*data-result-stands="yours"[\s\S]*?<a [^>]*href="\/runs\/r-1#step-review"/, 'waiting on you, at review');
});

test('the result of a run called off, or ended, before its final steps gave says its end, never what is to come', async () => {
  const { RunResult } = await import('../src/components/run/RunResult.tsx');
  const toCome = {
    graph: { roots: ['review'], edges: [] },
    holding: null,
    steps: [step({ name: 'review', ...coded('waiting'), closeout: null })],
  };
  const off = await routedWith(createElement(RunResult, { run: detailOf({ ...toCome, cancelledAt: '2026-09-30T06:00:00.000Z' }) }));
  assert.match(off, /<p [^>]*data-result-ended="calledOff"/);
  assert.doesNotMatch(off, /data-result-stands/, 'not to come');
  assert.ok(
    textsOf(off).some((t) => t.includes('cancelled')),
    'in the words a person reads',
  );
  const ended = await routedWith(createElement(RunResult, { run: detailOf({ ...toCome, status: 'succeeded' }) }));
  assert.match(ended, /<p [^>]*data-result-ended="ended"/);
});

test('the result of a routed run that ended on its workflow node is the run it started, linked, and never that the run ended before', async () => {
  const { RunResult } = await import('../src/components/run/RunResult.tsx');
  const handoff = step({ name: 'handoff', phase: 'succeeded', reason: 'Sent', on: null, via: null, verdict: null, closeout: null });
  const run = detailOf({
    status: 'succeeded',
    holding: null,
    graph: { roots: ['handoff'], edges: [], nodes: [{ name: 'handoff', kind: 'workflow', workflow: 'dev' }] },
    steps: [{ ...handoff, message: 'sent → r-2-dev', sent: { run: 'r-2-dev', at: '2026-11-19T00:00:00Z' } }],
  });
  const html = await routedWith(createElement(RunResult, { run }));
  assert.match(html, /data-run-result="gave"/);
  assert.match(html, /<p [^>]*data-result-sent="r-2-dev"[\s\S]*?<a [^>]*href="\/runs\/r-2-dev"/, 'the run it started, linked');
  assert.doesNotMatch(html, /data-result-ended/);
});

test('the result of a run whose node started a run for each part counts them and links each by its part', async () => {
  const { RunResult } = await import('../src/components/run/RunResult.tsx');
  const cut = step({ name: 'cut', phase: 'succeeded', reason: 'Sent', on: null, via: null, verdict: null, closeout: null });
  const at = '2026-11-19T00:00:00Z';
  const run = detailOf({
    status: 'succeeded',
    holding: null,
    graph: { roots: ['cut'], edges: [], nodes: [{ name: 'cut', kind: 'workflow', workflow: 'build' }] },
    steps: [
      {
        ...cut,
        message: 'sent → r-2-api, r-3-board',
        sent: {
          runs: [
            { part: 'api', run: 'r-2-api', at },
            { part: 'board', run: 'r-3-board', at },
          ],
        },
      },
    ],
  });
  const html = await routedWith(createElement(RunResult, { run }));
  assert.match(html, /data-result-sent="r-2-api r-3-board"/);
  assert.deepEqual(
    [...html.matchAll(/data-result-part="([^"]+)"/g)].map((m) => m[1]),
    ['api', 'board'],
  );
  assert.match(html, /<a [^>]*href="\/runs\/r-3-board"/, 'each run, linked');
});

test("the ask of a run started for a part of a node's list names the part", async () => {
  const { RunResult } = await import('../src/components/run/RunResult.tsx');
  const html = await routedWith(
    createElement(RunResult, { run: detailOf({ startedBy: { run: 'r-1-parent', node: 'cut', part: 'api' } }) }),
  );
  assert.match(html, /data-started-part="api"/);
});

test("the ask of a run a workflow node started links the run that started it and the node's name; a run started any other way says none", async () => {
  const { RunResult } = await import('../src/components/run/RunResult.tsx');
  const child = await routedWith(createElement(RunResult, { run: detailOf({ startedBy: { run: 'r-1-parent', node: 'handoff' } }) }));
  assert.match(child, /<p [^>]*data-started-by="r-1-parent"[\s\S]*?<a [^>]*href="\/runs\/r-1-parent"/, 'the parent run, linked');
  assert.ok(
    textsOf(child).some((t) => t.includes('handoff')),
    'and the node of it that started this run',
  );
  const loose = await routedWith(createElement(RunResult, { run: detailOf({}) }));
  assert.doesNotMatch(loose, /data-started-by/);
});

test('the result of a run that ended with its final steps done and nothing given says they finished, not that they never gave', async () => {
  const { RunResult } = await import('../src/components/run/RunResult.tsx');
  const done = step({
    name: 'review',
    ...coded('verified ✓'),
    closeout: { ...step().closeout!, summary: '', output: {}, artifacts: [], values: [] },
  });
  const run = detailOf({ status: 'succeeded', holding: null, graph: { roots: ['review'], edges: [] }, steps: [done] });
  const html = await routedWith(createElement(RunResult, { run }));
  assert.match(html, /<p [^>]*data-result-ended="ended"/);
  assert.ok(
    textsOf(html).some((t) => t.includes('finished')),
    'its last steps finished',
  );
});

test("the header: the brief's first line for a title, where the run stands, its id to copy, and three tiles — took, cost, rounds", async () => {
  const { RunHeader } = await import('../src/components/run/RunHeader.tsx');
  const html = await routedWith(createElement(RunHeader, { run: atGate({}, { brief: '# Make the floor clear\n\nMore.' }) }));
  assert.match(html, /<h1 [^>]*data-run-title="true"[^>]*>Make the floor clear<\/h1>/);
  assert.match(html, /data-run-state="waiting"/);
  assert.deepEqual(
    [...html.matchAll(/data-stat-tile="(\w+)"/g)].map((m) => m[1]),
    ['took', 'cost', 'rounds'],
  );
  assert.ok(textsOf(html).includes('r-1'), 'its id');
});
