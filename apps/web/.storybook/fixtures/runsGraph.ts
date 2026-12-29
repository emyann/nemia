/**
 * The runs in flight of a made-up library, linked as a graph draws them, for the stories of the runs graph and its tests: its open runs as
 * the list answers them, and the finished runs they need as each is read by name. Typed by `objects`, so a key the api renames fails here.
 */
import { http, HttpResponse } from 'msw';
import type { Run, RunStepStatus } from 'objects';
import { refusal } from './refusal';
import { asksFinished, before, listOf, run, spent, step } from './runs';
import { conditionCheck } from './steps';

/** The factory whose runs these are. */
export const LIBRARY = 'library';

/** The steps of an issue of the library's magazine. */
const STEPS = ['plan', 'write', 'print'] as const;

/** A run of the graph: its id and title, what each step not yet done is at, the runs it names and its status over them. */
type Issue = {
  name: string;
  brief: string;
  now?: Partial<Record<(typeof STEPS)[number], RunStepStatus>>;
  minutes?: number;
  after?: string[];
  startedBy?: string;
  parts?: number;
  status?: Partial<Run['status']>;
};

const working = (name: string) => step(name, 'running', 'Running', 'running', 'running');
const toCome = (name: string) => ({ ...step(name, 'pending', 'Pending', 'pending', 'pending'), current: null });
const queued = (name: string, on: string) => ({ ...step(name, 'pending', 'Waiting', 'pending', `waiting on ${on}`), on: 'run' as const, current: null });
const asking = (name: string) => step(name, 'waiting', 'AwaitingApproval', 'awaiting approval', 'awaiting approval');
const broken = (name: string) => ({
  ...step(name, 'failed', 'CheckFailed', 'failed', 'failed ✗ check (exit 1)'),
  verdict: { result: 'failed' as const, exit: 1 },
});

/** The step at a check that waits on a condition. */
const printing = {
  ...step('write', 'running', 'Checking', 'running', 'checking'),
  checking: 'condition' as const,
  check: conditionCheck('proofs', 'Unknown', { reason: 'AtThePrinter', subject: 'sheet 12', message: 'the proofs are at the printer' }),
};

const FLYING = { status: 'running', phase: 'running', reason: 'Running', moving: true, state: 'inFlight' } as const;
const OVER = { status: 'succeeded', phase: 'succeeded', reason: 'Succeeded', moving: false, state: 'finished', outcome: 'succeeded' } as const;

/** What a run that waits on `runs` says of its wait. */
const waitsOn = (...runs: string[]) => ({
  runs: runs.map((name) => ({ run: name, missing: false, cancelledAt: null, failed: false })),
  word: `waiting on ${runs.join(', ')}`,
  message: null,
  blockers: [],
  waitingOnYou: false,
});

/** A run of the library, at work unless `status` says otherwise, with `parts` it is still to start where given. */
const issue = ({ name, brief, now = {}, minutes, after = [], startedBy, parts, status = {} }: Issue) => {
  const base = run({
    name,
    brief,
    createdAt: before(240),
    steps: STEPS.map((one) => now[one] ?? step(one, 'succeeded', 'CheckPassed', 'verified', 'verified')),
    status: {
      ...FLYING,
      startedAt: minutes === undefined ? null : before(200),
      atWork: minutes === undefined ? null : { ms: minutes * 60_000, since: null, endedAt: before(1) },
      cost: minutes === undefined ? null : spent(minutes / 8),
      ...status,
    },
  });
  const { graph } = base.status;
  const split = {
    ...graph,
    nodes: [...graph.nodes, { name: 'articles', kind: 'workflow' as const, workflow: 'article', forEach: 'plan.articles' }],
    edges: [...graph.edges, { from: 'write', to: 'articles', kind: 'after' as const, count: parts }],
  };
  return {
    ...base,
    metadata: { ...base.metadata, namespace: LIBRARY, labels: { factory: LIBRARY, workflow: 'issue' } },
    spec: {
      ...base.spec,
      workflowDir: '/code/library/workflows/issue',
      after,
      startedBy: startedBy === undefined ? null : { run: startedBy, node: 'articles' },
    },
    status: { ...base.status, graph: parts === undefined ? graph : split },
  } satisfies Run;
};

const PLAN = 'guides-the-summer-plan-3n28';
const PHOTOS = 'guides-photographs-for-the-coast-4ewu';
const TRAILS = 'guides-the-coast-trails-csan';
const INDEX = 'guides-one-index-yobs';
const MAPS = 'maps-the-new-legend-gc6p';
const WALKS = 'guides-walks-for-a-day-f821';
const COVER = 'guides-the-cover-kuru';

const ended = (name: string, brief: string, minutes: number, status: Partial<Run['status']> = {}) =>
  issue({ name, brief, minutes, status: { ...OVER, finishedAt: before(20), ...status } });

/** Every finished run an open one needs, as each is read by name. */
const ENDED_RUNS = [
  ended(PLAN, 'guides: The summer plan, one page a week', 18),
  ended(PHOTOS, 'guides: Photographs for the coast, cleared for print', 50),
  ended(MAPS, 'maps: The new legend, tried on two sheets', 4),
];

/** The run that waits on a person, which the index and the cover wait behind. */
const trails = issue({
  name: TRAILS,
  brief: 'guides: The coast trails, checked on foot and told in the order a walker meets them, with the two ferries',
  now: { write: asking('write'), print: toCome('print') },
  minutes: 21,
  after: [PLAN],
  status: { moving: false, state: 'waiting', waitingOnYou: ['write'], waitingOnYouWords: ['approve write'], waitingSince: before(6) },
});

const index = issue({
  name: INDEX,
  brief: 'guides: One index for the three volumes',
  now: { plan: queued('plan', TRAILS), write: toCome('write'), print: toCome('print') },
  after: [TRAILS, PHOTOS],
  status: { moving: false, waiting: waitsOn(TRAILS) },
});

const walks = (parts?: number) =>
  issue({
    name: WALKS,
    brief: 'guides: Walks for a day, one a town',
    now: { write: working('write'), print: toCome('print') },
    minutes: 7,
    startedBy: MAPS,
    parts,
    status: { holdUntil: [INDEX] },
  });

const cover = issue({
  name: COVER,
  brief: 'guides: The cover, drawn from the index',
  now: { plan: queued('plan', INDEX), write: toCome('write'), print: toCome('print') },
  after: [INDEX, TRAILS],
  status: { moving: false, waiting: waitsOn(INDEX) },
});

const alone = (name: string, brief: string, minutes: number) =>
  issue({ name, brief, now: { write: working('write'), print: toCome('print') }, minutes });

const ALONE = [
  alone('shop-opening-hours-vce8', 'shop: Opening hours by season', 20),
  alone('site-the-home-page-hui5', 'site: The home page names the newest guide', 13),
];

/** Handlers for `open` and the runs read by name: `named`, any other gone, and each of `unread` refused. */
const answering = (open: Run[], named: Run[] = ENDED_RUNS, unread: string[] = []) => {
  const waiting = open.filter((one) => one.status.state === 'waiting').length;
  const counts = { waiting, inFlight: open.length - waiting, onParts: 0, finished: 12 };
  return [
    http.get(`/api/namespaces/${LIBRARY}/runs`, ({ request }) =>
      HttpResponse.json(listOf(asksFinished(request) ? named : open, counts)),
    ),
    http.get('/api/runs/:name', ({ params }) => {
      const name = String(params['name']);
      if (unread.includes(name)) return HttpResponse.json(refusal(500, 'its record could not be read'), { status: 500 });
      const found = named.find((one) => one.metadata.name === name);
      return found ? HttpResponse.json(found) : HttpResponse.json(refusal(404, `no run ${name}`), { status: 404 });
    }),
  ];
};

/** The open runs of the graph at rest. */
export const LINKED = [trails, index, walks(), cover, ...ALONE];

/** The finished runs they need. */
export const NEEDED = ENDED_RUNS;

/** Six open runs, four of them linked, and the three finished ones they need. */
export const linkedRuns = answering(LINKED);

/** The same, one of them as tall as a card gets: a title on two lines, a condition it waits on, and a graph on two lanes. */
export const tallestRuns = answering([
  trails,
  index,
  {
    ...walks(9),
    spec: { ...walks(9).spec, brief: 'guides: Walks for a day, one a town, each tried in the rain and in the sun and drawn on a map of its own' },
    status: { ...walks(9).status, steps: walks(9).status.steps.map((one) => (one.name === 'write' ? printing : one)) },
  },
  cover,
  ...ALONE,
]);

/** The same, one of them with nine parts still to start. */
export const withParts = answering([trails, index, walks(9), cover, ...ALONE]);

/** One run that failed and one that failed before it, each with a run behind it. */
export const failedRuns = answering(
  [
    trails,
    issue({
      name: INDEX,
      brief: 'guides: One index for the three volumes',
      now: { print: broken('print') },
      minutes: 40,
      after: [TRAILS],
      status: { moving: false },
    }),
    issue({ name: WALKS, brief: 'guides: Walks for a day, one a town', now: { plan: queued('plan', MAPS), write: toCome('write'), print: toCome('print') }, after: [MAPS], status: { moving: false } }),
    cover,
  ],
  [ENDED_RUNS[0], ended(MAPS, 'maps: The new legend, tried on two sheets', 4, { status: 'failed', phase: 'failed', reason: 'Failed', outcome: 'failed' })],
);

/** Runs that name no other. */
export const nothingLinked = answering([...ALONE, alone('shop-gift-cards-p2dd', 'shop: Gift cards by post', 31)]);

/** A finished run that is gone and one that cannot be read. */
export const unreadRuns = answering([trails, index], [], [PHOTOS]);
