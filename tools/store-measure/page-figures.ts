/**
 * The page measure's report (`page.ts`): what one visit to a run's page saw, folded into figures, and the report of the visits as `--json`
 * writes it, `--compare` reads it and the markdown says it. Pure: the browser is `page.ts`'s.
 */
import fs from 'node:fs';
import { spreadOf, type Spread } from './loop.ts';
import { countsSaid, type ReadsByKind } from './paths.ts';
import type { machineNow } from './report.ts';

/** One request the browser made, as the visit saw it: its sizes only once it finished. */
export type Observed = {
  url: string;
  resourceType: string;
  finished: boolean;
  failed: boolean;
  sizes: { responseHeadersSize: number; responseBodySize: number } | null;
};

/** Where a request went: the board's own files, the api, a step's file (a picture), an event stream, or another origin. */
const CLASSES = ['board', 'api', 'picture', 'stream', 'other'] as const;
type RequestClass = (typeof CLASSES)[number];

/** The times of one visit, in ms from the navigation: the first contentful paint, the run's title in the page, and quiet. */
export type Times = { firstDrawMs: number | null; readyMs: number; settledMs: number | null };

/** What one visit counted. */
export type VisitFigures = {
  requests: Record<RequestClass, number>;
  bytes: Record<RequestClass, number>;
  open: number;
  failed: number;
} & Times;

/** One read of the api, asked alone with no page open, and what the server read to answer it. */
export type ServedRead = { route: string; bytes: number; read: ReadsByKind };

/**
 * What the api's process read of the store, counted in it by the fence: during each visit, the first over a server that has answered
 * nothing yet; in `quietSeconds` with no page open; for each address of the api the last visit asked, then for the run list, each asked
 * alone and several times for the list.
 */
export type Served = {
  visits: ReadsByKind[];
  quietSeconds: number;
  quiet: ReadsByKind;
  routes: ServedRead[];
  lists: ServedRead[];
};

/** An api or picture route and what it cost over every visit's first. */
type RouteFigures = { route: string; count: number; bytes: number };

/** What the page measure reports. */
export type PageMeasure = {
  machine: ReturnType<typeof machineNow>;
  commit: string;
  date: string;
  board: { indexDigest: string };
  /** The run the seed wrote, or null where the page was a run of a store copied (`of`). */
  seed: { run: string; rounds: number; pictures: { count: number; bytes: number } } | null;
  /** The store copied and the run opened, where the page is not the seed's. */
  of?: { from: string; run: string; steps: number };
  viewport: { width: number; height: number };
  visits: VisitFigures[];
  figures: {
    requests: Record<RequestClass, Spread>;
    bytes: Record<RequestClass, Spread>;
    firstDrawMs: Spread;
    readyMs: Spread;
    settledMs: Spread;
  };
  routes: RouteFigures[];
  /** What the server read; absent from a report written before it was counted. */
  served?: Served;
};

const STEP_FILE = /^\/api\/runs\/[^/]+\/steps\/[^/]+\/files\//;

/**
 * Where a request went.
 * @param url The request's address.
 * @param resourceType The browser's resource type of it.
 * @param origin The board's origin.
 */
export function classOf(url: string, resourceType: string, origin: string) {
  const at = new URL(url);
  if (resourceType === 'eventsource') return 'stream';
  if (at.origin !== origin) return 'other';
  if (STEP_FILE.test(at.pathname)) return 'picture';
  return at.pathname.startsWith('/api/') ? 'api' : 'board';
}

/**
 * A request's route: its path and query, with the run, the step and the file named by what they are.
 * @param url The request's address.
 * @param run The run the page is of.
 */
export function routeOf(url: string, run: string) {
  const at = new URL(url);
  const path = at.pathname
    .split('/')
    .map((part, i, parts) => {
      if (part === encodeURIComponent(run)) return ':run';
      if (parts[i - 1] === 'steps') return ':step';
      if (parts[i - 1] === 'files') return ':file';
      return part;
    })
    .join('/');
  return `${path}${at.search}`;
}

const zero = () => ({ board: 0, api: 0, picture: 0, stream: 0, other: 0 }) satisfies Record<RequestClass, number>;

/**
 * What one visit counted: each class's requests and bytes on the wire (response headers and the encoded body of a finished request), the
 * requests still open and the failed ones apart.
 * @param observed Every request the visit made.
 * @param origin The board's origin.
 * @param times The visit's times.
 */
export function visitFiguresOf(observed: readonly Observed[], origin: string, times: Times) {
  const requests = zero();
  const bytes = zero();
  let open = 0;
  let failed = 0;
  for (const one of observed) {
    const kind = classOf(one.url, one.resourceType, origin);
    requests[kind]++;
    if (one.failed) failed++;
    else if (!one.finished || one.sizes === null) open++;
    else bytes[kind] += one.sizes.responseHeadersSize + one.sizes.responseBodySize;
  }
  return { requests, bytes, open, failed, ...times } satisfies VisitFigures;
}

/**
 * The api and picture routes of every visit, each with its count and bytes, the dearest first.
 * @param visits Each visit's requests.
 * @param origin The board's origin.
 * @param run The run the page is of.
 */
export function routesOf(visits: readonly (readonly Observed[])[], origin: string, run: string) {
  const routes = new Map<string, RouteFigures>();
  for (const one of visits.flat()) {
    const kind = classOf(one.url, one.resourceType, origin);
    if (kind !== 'api' && kind !== 'picture') continue;
    const route = routeOf(one.url, run);
    const at = routes.get(route) ?? { route, count: 0, bytes: 0 };
    at.count++;
    if (one.sizes) at.bytes += one.sizes.responseHeadersSize + one.sizes.responseBodySize;
    routes.set(route, at);
  }
  return [...routes.values()].sort((a, b) => b.bytes - a.bytes || a.route.localeCompare(b.route));
}

/**
 * The figures of every visit, as spreads.
 * @param visits Each visit's figures.
 */
export function spreadsOf(visits: readonly VisitFigures[]) {
  const by = (pick: (v: VisitFigures) => number | null) => spreadOf(visits.map(pick).filter((n): n is number => n !== null));
  const per = (field: 'requests' | 'bytes') =>
    Object.fromEntries(CLASSES.map((kind) => [kind, by((v) => v[field][kind])])) as Record<RequestClass, Spread>;
  return {
    requests: per('requests'),
    bytes: per('bytes'),
    firstDrawMs: by((v) => v.firstDrawMs),
    readyMs: by((v) => v.readyMs),
    settledMs: by((v) => v.settledMs),
  } satisfies PageMeasure['figures'];
}

const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
const ms = (n: number) => `${n.toFixed(0)} ms`;

/** Each row of the report: its name, its figure in words and the number a ratio is read from; a figure the report lacks is left out. */
function rowsOf(m: PageMeasure) {
  const rows: [string, string, number][] = [];
  const total = (field: 'requests' | 'bytes') => spreadOf(m.visits.map((v) => CLASSES.reduce((sum, kind) => sum + v[field][kind], 0))).p50;
  rows.push(['requests, all', String(total('requests')), total('requests')]);
  for (const kind of CLASSES) {
    const spread = m.figures.requests[kind];
    if (spread) rows.push([`requests, ${kind}`, String(spread.p50), spread.p50]);
  }
  rows.push(['bytes on the wire, all', kb(total('bytes')), total('bytes')]);
  for (const kind of CLASSES) {
    const spread = m.figures.bytes[kind];
    if (spread) rows.push([`bytes, ${kind}`, kb(spread.p50), spread.p50]);
  }
  for (const [name, spread] of [
    ['first draw', m.figures.firstDrawMs],
    ['title in the page', m.figures.readyMs],
    ['settled', m.figures.settledMs],
  ] as const)
    if (spread.count > 0) rows.push([`${name}, p50`, ms(spread.p50), spread.p50]);
  return rows satisfies [string, string, number][];
}

const opened = (m: PageMeasure) =>
  m.seed === null
    ? `${m.of?.run} of ${m.of?.from} (${m.of?.steps} steps)`
    : `${m.seed.run} (${m.seed.rounds} rounds, ${m.seed.pictures.count} pictures, ${kb(m.seed.pictures.bytes)})`;

const header = (m: PageMeasure) =>
  [
    `Opening the page of run ${opened(m)} in Chromium ${m.viewport.width}x${m.viewport.height}, ${m.visits.length} cold visits, on ${m.commit.slice(0, 9)}.`,
    `Machine: ${m.machine.cpu}, ${m.machine.cores} cores, load ${m.machine.load}. Times are read beside the load; requests and bytes are the figures.`,
  ].join('\n');

const routesRendered = (m: PageMeasure) =>
  m.routes.length === 0
    ? ''
    : `\n\nRoutes of the api and its pictures, over every visit:\n\n| route | requests | bytes |\n| --- | ---: | ---: |\n${m.routes.map((r) => `| ${r.route} | ${r.count} | ${kb(r.bytes)} |`).join('\n')}`;

const readRow = (name: string, read: ReadsByKind) =>
  `| ${name} | ${read.reads}: ${countsSaid(read.byKind, 5)} | ${read.byCall === undefined ? '—' : countsSaid(read.byCall, 4)} | ${read.repeated?.paths ?? '—'} | ${read.looks}: ${countsSaid(read.looksByKind, 3)} | ${read.rows}: ${countsSaid(read.byTable, 5)} |`;

const servedRendered = ({ served }: PageMeasure) => {
  if (served === undefined) return '';
  const rows = [
    ...served.visits.map((read, i) => readRow(`visit ${i + 1}`, read)),
    readRow(`${served.quietSeconds} s with no page open`, served.quiet),
    ...[...served.routes, ...served.lists].map((one) => readRow(`${one.route}, alone`, one.read)),
  ];
  return `\n\nWhat the server read of the disk and the database:\n\n| when | files and folders read | by call | calls asked of one path twice or more | existence checks | database rows |\n| --- | --- | --- | ---: | --- | --- |\n${rows.join('\n')}`;
};

const varied = (m: PageMeasure) => {
  const counts = new Set(m.visits.map((v) => CLASSES.map((kind) => v.requests[kind]).join(',')));
  return counts.size > 1 ? '\n\nThe request count varies between visits: read each visit in the JSON.' : '';
};

/**
 * The report as a person reads it.
 * @param m The measure.
 */
export function rendered(m: PageMeasure) {
  const rows = rowsOf(m).map(([name, value]) => `| ${name} | ${value} |`);
  return `${header(m)}\n\n| figure | p50 |\n| --- | ---: |\n${rows.join('\n')}${varied(m)}${routesRendered(m)}${servedRendered(m)}\n`;
}

/** Each address the server was asked alone: the files and folders read for it now, in the baseline, and their ratio. */
const servedCompared = (now: PageMeasure, baseline: PageMeasure) => {
  if (now.served === undefined || baseline.served === undefined) return '';
  const named = ({ visits, routes }: Served) => [
    ...visits.map((read, i) => [`visit ${i + 1}`, read.reads] as const),
    ...routes.map((one) => [one.route, one.read.reads] as const),
  ];
  const before = new Map(named(baseline.served));
  const rows = named(now.served).map(([name, n]) => {
    const was = before.get(name);
    return `| ${name} | ${n} | ${was ?? '—'} | ${was ? `${(n / was).toFixed(2)}x` : '—'} |`;
  });
  return `\n\nFiles and folders the server read, beside the baseline:\n\n| when | now | baseline | ratio |\n| --- | ---: | ---: | ---: |\n${rows.join('\n')}`;
};

/**
 * The report beside an earlier one: each figure now, before, and their ratio, `—` where the earlier has none.
 * @param now The measure now.
 * @param baseline An earlier measure, read from `--compare`.
 */
export function comparedWith(now: PageMeasure, baseline: PageMeasure) {
  const before = new Map(rowsOf(baseline).map(([name, value, n]) => [name, { value, n }]));
  const rows = rowsOf(now).map(([name, value, n]) => {
    const was = before.get(name);
    const ratio = was === undefined || was.n === 0 ? '—' : `${(n / was.n).toFixed(2)}x`;
    return `| ${name} | ${value} | ${was?.value ?? '—'} | ${ratio} |`;
  });
  return `${header(now)}\n\nBeside the baseline taken on ${baseline.commit.slice(0, 9)}:\n\n| figure | now | baseline | ratio |\n| --- | ---: | ---: | ---: |\n${rows.join('\n')}${varied(now)}${servedCompared(now, baseline)}${routesRendered(now)}${servedRendered(now)}\n`;
}

/**
 * A page measure read from the file `--json` wrote.
 * @param file The file to read.
 */
export function pageMeasureRead(file: string) {
  let read: Partial<PageMeasure> | undefined;
  try {
    read = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<PageMeasure>;
  } catch {
    read = undefined;
  }
  if (!read?.figures || !Array.isArray(read.visits) || read.seed === undefined || !read.machine)
    throw new Error(`${file} is not a page measure: take one with node tools/store-measure/page.ts --json <file>`);
  return read as PageMeasure;
}
