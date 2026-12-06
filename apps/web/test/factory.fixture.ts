/**
 * The Factory's and the inbox's reads as the api answers them, every key the board reads: an inbox entry (`inboxEntry`), the Card it is
 * made of (`cardObject`, in a `CardList` by `cardList`), a card's page
 * (`cardPage`), the quota (`quota`), the cap and the last pass
 * (`ceilings`) and the daemon (`daemon`); a factory and its parts as objects — the `Factory` (`factoryObject`, in a `FactoryList` by
 * `factoryList`), its lines (`factoryCommands`), a `Schedule`, an `McpServer` and a `Hire`. Each takes keys to put over its own.
 */
import type {
  Card,
  CardList,
  Factory,
  FactoryCommands,
  FactoryList,
  Hire,
  McpServer,
  McpServerList,
  Schedule,
  ScheduleList,
} from 'objects';
import type { Ceilings, PassCost } from '../src/lib/api/ceilings.ts';
import type { Daemon } from '../src/lib/api/daemon.ts';
import type { InboxEntry } from '../src/lib/api/inbox.ts';
import type { Quota, QuotaWindow } from '../src/lib/api/quota.ts';

/**
 * A queued card whose start the tick tried and did not make, `queued` and `tried` both set, and which a record names: its state its run's
 * phase, `succeeded`.
 */
export const inboxEntry = (extra: Partial<InboxEntry> = {}) =>
  ({
    labels: {},
    name: 'decode-the-reads',
    file: 'decode-the-reads.md',
    title: 'Decode the reads',
    workflow: 'build',
    repo: '/work/repo',
    factory: 'nemia',
    from: [],
    startedAs: ['r-0'],
    state: 'succeeded',
    phase: 'done',
    followedBy: [],
    chained: false,
    error: null,
    filedAt: '2026-09-30T05:00:00.000Z',
    queued: { at: '2026-09-30T05:01:00.000Z', place: 1 },
    tried: { at: '2026-09-30T05:02:00.000Z', repo: '/work/repo', why: 'the workflow is gone', refused: true },
    factoryRepo: null,
    ...extra,
  }) satisfies InboxEntry;

/** What a Card may put over `cardObject`'s, part by part. */
type CardOver = { metadata?: Partial<Card['metadata']>; spec?: Partial<Card['spec']>; status?: Partial<Card['status']> };

/**
 * The Card `inboxEntry` is made of (`entryOf`): the same card, as the objects' list answers it — but its queued place, which is null, the
 * card being started.
 */
export const cardObject = (over: CardOver = {}) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Card',
    metadata: {
      name: 'decode-the-reads',
      namespace: 'nemia',
      creationTimestamp: '2026-09-30T05:00:00.000Z',
      resourceVersion: '0123456789abcdef',
      ...over.metadata,
    },
    spec: { workflow: 'build', repo: '/work/repo', queued: '2026-09-30T05:01:00.000Z', body: 'Decode the reads\n', ...over.spec },
    status: {
      state: 'succeeded',
      runs: ['r-0'],
      lastStart: { at: '2026-09-30T05:02:00.000Z', repo: '/work/repo', why: 'the workflow is gone', refused: true },
      title: 'Decode the reads',
      phase: 'done',
      followedBy: [],
      chained: false,
      ...over.status,
      inPlay: over.status?.inPlay ?? false,
    },
  }) satisfies Card;

/** A page of the inbox's cards holding `items`, the last. */
export const cardList = (...items: Card[]) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'CardList',
    metadata: { counts: { notStarted: 0, blocked: 0, waiting: 0, working: 0, done: 0, failed: 0, cancelled: 0 }, labelsInUse: [] },
    items,
  }) satisfies CardList;

/** A window of the plan, used past its mark. */
const window = (extra: Partial<QuotaWindow> = {}) =>
  ({
    key: 'five_hour',
    label: '5-hour',
    usedPercentage: 82,
    resetsAt: '2026-09-30T08:00:00.000Z',
    reset: false,
    marked: true,
    ...extra,
  }) satisfies QuotaWindow;

/** The quota, fresh; `asking` with the last answer is `quota({ state: 'asking', last: … })`. */
export const quota = (extra: Partial<Quota> = {}) =>
  ({
    state: 'fresh',
    askedAt: '2026-09-30T05:00:00.000Z',
    ageMs: 1_000,
    againAt: '2026-09-30T05:05:00.000Z',
    subscription: 'max',
    windows: [window(), window({ key: 'seven_day', label: 'week', resetsAt: null, marked: false })],
    last: null,
    keepMs: 300_000,
    markAt: 80,
    said: null,
    ...extra,
  }) satisfies Quota;

/** One phase's count. */
const phase = (ms: number) => ({ ms, calls: 2, bytes: 100, reads: 3, spawned: 1 });

/** A pass's cost, every phase counted, one harness observed. */
export const passCost = (extra: Partial<PassCost> = {}) =>
  ({
    at: '2026-09-30T05:00:00.000Z',
    ms: 120,
    phases: {
      records: phase(10),
      asks: phase(1),
      journals: phase(20),
      revisions: phase(3),
      observe: phase(40),
      runtime: phase(5),
      place: phase(30),
      assess: phase(4),
      act: phase(10),
    },
    harnesses: { claude: { calls: 1, ms: 40, listed: 3, spawned: 1 } },
    records: 12,
    bytes: 800,
    spawned: 8,
    overheadMs: 2,
    rested: 4,
    ...extra,
  }) satisfies PassCost;

/** The cap and the runs it counts and holds, after a pass. */
export const ceilings = (extra: Partial<Ceilings> = {}) =>
  ({
    last: { sessions: 4, runs: 2 },
    cap: 2,
    inFlight: ['r-1', 'r-2'],
    held: [{ run: 'r-3', inFlight: 2, cap: 2, word: 'held by the cap' }],
    pass: passCost(),
    ...extra,
  }) satisfies Ceilings;

/** A daemon that ticks the store. */
export const daemon = (extra: Partial<Daemon> = {}) =>
  ({
    kind: 'ticking',
    by: 'api',
    url: 'http://127.0.0.1:8787',
    start: 'npm start in apps/api',
    ticking: true,
    pid: 4242,
    cwd: '/work/repo',
    every: 5,
    startedAt: '2026-09-30T04:00:00.000Z',
    passedAt: '2026-09-30T05:00:00.000Z',
    lastHeardAt: '2026-09-30T05:00:00.000Z',
    stoppedAt: null,
    staleAfterMs: 60_000,
    identity: 'same',
    line: 'nemia up: ticking, pid 4242',
    unobserved: [],
    ...extra,
  }) satisfies Daemon;

/** An object's metadata: `name`, in `namespace` where it has one. */
const meta = (name: string, namespace?: string) => ({
  name,
  ...(namespace === undefined ? {} : { namespace }),
  creationTimestamp: '2026-09-30T05:00:00.000Z',
  resourceVersion: '0123456789abcdef',
});

/** What a Factory may put over `factoryObject`'s, part by part. */
type FactoryOver = { metadata?: Partial<Factory['metadata']>; spec?: Partial<Factory['spec']>; status?: Partial<Factory['status']> };

/** The factory `mill`, as the objects answer it: one repository, one workflow, one hire, one volume, made from no template. */
export const factoryObject = (over: FactoryOver = {}) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Factory',
    metadata: { ...meta('mill'), generation: 2, ...over.metadata },
    spec: {
      workflows: ['build'],
      hires: { 'build/implement': 'implementer' },
      volumes: [
        { name: 'notes', path: '/home/me/notes', readOnly: true },
        { name: 'mill', path: '/work/mill', readOnly: false },
      ],
      ...over.spec,
    },
    status: { observedGeneration: 2, conditions: [], untrusted: [], ...over.status },
  }) satisfies Factory;

/** `items` as the factories' list answers them. */
export const factoryList = (...items: Factory[]) =>
  ({ apiVersion: 'nemia/v1', kind: 'FactoryList', metadata: {}, items }) satisfies FactoryList;

/** The answer of `/api/factorycommands` for the factories `names`: each one's lines, by name. */
export const allFactoryCommands = (...names: string[]) => ({ items: names.map((name) => ({ name, commands: factoryCommands(name) })) });

/** The lines a person types for `name`, as `/api/factories/<name>/commands` answers them. */
export const factoryCommands = (name = 'mill', over: Partial<FactoryCommands> = {}) =>
  ({
    attach: `nemia edit factories/${name}`,
    rm: `nemia delete factories/${name}`,
    add: `nemia factory add ${name} <repo>`,
    schedule: `nemia apply -f schedule.yaml -n ${name}`,
    trust: `nemia factory trust ${name}`,
    volume: `nemia apply -f volume.yaml -n ${name}`,
    trigger: `nemia apply -f trigger.yaml -n ${name}=<value> --to <workflow>`,
    unschedule: { build: `nemia delete schedules/build -n ${name}` },
    volumeRm: { notes: `nemia delete volumes/notes -n ${name}`, mill: `nemia delete volumes/mill -n ${name}` },
    ...over,
  }) satisfies FactoryCommands;

/** The schedule of `build` in `mill`: fired once, its next fire known. */
export const scheduleObject = (over: Partial<Schedule['status']> = {}) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Schedule',
    metadata: meta('build', 'mill'),
    spec: { cron: '0 9 * * 1', brief: 'The weekly build' },
    status: {
      since: '2026-09-30T05:00:00.000Z',
      next: '2026-10-05T09:00:00.000Z',
      last: { run: 'r-1', at: '2026-09-28T09:00:00.000Z' },
      ...over,
    },
  }) satisfies Schedule;

/** `items` as a factory's schedules answer them. */
export const scheduleList = (...items: Schedule[]) =>
  ({ apiVersion: 'nemia/v1', kind: 'ScheduleList', metadata: {}, items }) satisfies ScheduleList;

/** The server `github` of `mill`, its header served masked, signing in through an OAuth client; `status` its state, where read. */
export const mcpServerObject = (status?: McpServer['status']) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'McpServer',
    metadata: meta('github', 'mill'),
    spec: {
      type: 'http',
      url: 'https://api.githubcopilot.com/mcp/',
      headers: { 'X-MCP-Toolsets': '********' },
      oauth: { clientId: 'Iv23li', callbackPort: 8791 },
    },
    ...(status === undefined ? {} : { status }),
  }) satisfies McpServer;

/** `items` as a factory's servers, or Nemia's builtin ones, answer them. */
export const mcpServerList = (...items: McpServer[]) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'McpServerList',
    metadata: {},
    items,
  }) satisfies McpServerList;

/** The hire of `mill` into `build`'s `implement`, `implementer` hired there by the factory. */
export const hireObject = (agent: string | undefined = 'implementer') => {
  const set = { from: 'default' as const };
  return {
    apiVersion: 'nemia/v1',
    kind: 'Hire',
    metadata: meta('build.implement', 'mill'),
    spec: { workflow: 'build', step: 'implement', ...(agent === undefined ? {} : { agent }) },
    status: {
      filled: agent === undefined ? 'unfilled' : 'factory',
      ...(agent === undefined ? {} : { agent }),
      settings: {
        model: set,
        effort: set,
        context: set,
        harness: set,
        permissionMode: set,
        allowedTools: set,
        disallowedTools: set,
        skills: set,
        mcp: set,
      },
    },
  } satisfies Hire;
};
