/**
 * What a watch of every run costs, measured on a copy of the store: `node tools/store-measure/watch.ts [--from <wf-root>] [--engine
 * <ae-root>] [--changes N] [--longer N] [--table] [--json <file>] [--compare <watch.json>]`.
 *
 * It copies both stores as `report.ts` does (`copyStore`, fenced by `installFence`), builds the api's serving layer over the copy
 * (`serving`) and runs one pass, so each run has its status. It labels `--changes` finished runs and as many open ones through the api
 * with no watch open, which is what the write alone costs. Then it opens `/api/runs?watch=true`: the time and the bytes to the first
 * BOOKMARK, the runs sent and the highest heap meanwhile; or the status and the reason of a watch the api refuses, which is reported and
 * is no failure of the measure. With the watch open it writes the same labels again, one at a time, each waited for on the stream: the
 * rows of runs read (the fence's count), the processor time and the bytes sent, each from the write to its event, the write's own cost
 * included. A watch looks for a change on a beat, so the time to an event is mostly that beat.
 *
 * With `--longer N` the brief of each run's recorded status is made N characters longer on the copy before anything is read: a seed's runs
 * are shorter than a real store's, so its page of 500 fits the api's answer bound where a real one does not.
 *
 * With `--table` the watch is asked as a `Table`, as `nemia get runs -A -w` asks it, and an event's run is read off its row.
 *
 * The rows are classed by the seed's ids (`readClassOf`): on a copy of a real store only the times and the bytes mean anything. It
 * refuses itself, exit 1, where the fence refused anything; exit 2 for what it cannot be called with.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { TABLE_ACCEPT } from 'objects';
import { removedStore } from './clean.ts';
import { totalsOf, totalsSince, type Totals } from './daemon.ts';
import { AE_LEFT_OUT, copyStore, destinationRefusal, installFence, type Fence } from './fence.ts';
import { spreadOf, type Spread } from './loop.ts';
import { commitHere, FINISHED, machineNow, rootAsWritten } from './report.ts';
import { inClaudeConfig, inTempDir, listedWithin, passOf, serving, type Item, type Served } from './served.ts';

/** What the watch measure was asked. */
export type WatchAsked = { from: string; engine: string; changes: number; longer: number; table: boolean; json?: string; compare?: string };

const USAGE =
  'usage: node tools/store-measure/watch.ts [--from <wf-root>] [--engine <ae-root>] [--changes N] [--longer N] [--table] [--json <file>] [--compare <watch.json>]';

const FLAGS = ['--from', '--engine', '--changes', '--longer', '--json', '--compare'];

/** How long the first state, or one change, may take to arrive. */
const ARRIVES_MS = 120_000;

/** How often the heap is read while a watch opens. */
const HEAP_EVERY_MS = 5;

/** The label each write sets. */
const LABEL = 'measure-watch';

/** What some writes cost, one at a time: the rows of runs read, processor time, time and bytes sent on the watch, each a spread. */
export type Cost = { rows: Spread; cpuMs: Spread; ms: Spread; bytes: Spread };

/** The costs of the writes to finished runs and to open ones, null where the store has none. */
export type Costs = { finished: Cost | null; open: Cost | null };

/** How a watch of every run opened, or how the api refused it. */
export type WatchOpened =
  | { refused: { status: number; reason: string } }
  | { ms: number; sent: number; bytes: number; cpuMs: number; heapPeakMb: number };

/** What the watch measure reports. */
export type WatchMeasure = {
  machine: ReturnType<typeof machineNow>;
  commit: string;
  date: string;
  from: string;
  engine: string;
  counts: { finished: number; open: number };
  /** The largest page of the run list the api answered, of those `listedWithin` asks. */
  listLimit: number;
  changes: number;
  /** How many characters longer each run's brief was made on the copy. */
  longer: number;
  /** Whether the watch was asked as a `Table`; absent from a report taken before it could be. */
  table?: boolean;
  write: Costs;
  opened: WatchOpened;
  change: Costs | null;
  refusals: Fence['refusals'];
};

/**
 * The arguments, each store an existing folder, or the words that say how to call it.
 * @param args The command's arguments.
 * @param env The environment its stores default from (`WF_ROOT`, `AE_ROOT`, `HOME`).
 */
export function watchArgsOf(args: readonly string[], env: NodeJS.ProcessEnv) {
  const given: Record<string, string> = {};
  const pairs = args.filter((arg) => arg !== '--table');
  for (let i = 0; i < pairs.length; i += 2) {
    const flag = pairs[i] ?? '';
    if (!FLAGS.includes(flag)) return `${flag} is not a flag of the watch measure. ${USAGE}`;
    const value = pairs[i + 1];
    if (value === undefined || value.startsWith('--')) return `${flag} takes a value. ${USAGE}`;
    given[flag] = value;
  }
  const home = env.HOME ?? os.homedir();
  const from = path.resolve(given['--from'] ?? env.WF_ROOT ?? path.join(home, '.agent-workflows'));
  const engine = path.resolve(given['--engine'] ?? env.AE_ROOT ?? path.join(home, '.agent-engine'));
  for (const [flag, dir] of [
    ['--from', from],
    ['--engine', engine],
  ] as const)
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory())
      return `${dir} is no folder: name the store with ${flag} <folder>. ${USAGE}`;
  const changes = given['--changes'] ?? '10';
  if (!/^\d+$/.test(changes) || Number(changes) < 1) return `--changes ${changes} is not a whole number from 1: --changes 10. ${USAGE}`;
  const longer = given['--longer'] ?? '0';
  if (!/^\d+$/.test(longer)) return `--longer ${longer} is not a whole number from 0: --longer 12000. ${USAGE}`;
  const at = (flag: string) => (given[flag] === undefined ? undefined : path.resolve(given[flag]));
  return {
    from,
    engine,
    changes: Number(changes),
    longer: Number(longer),
    table: args.includes('--table'),
    json: at('--json'),
    compare: at('--compare'),
  } satisfies WatchAsked;
}

/** The rows of runs the fence counted in `totals`: their statuses and records, and the rows that name a run alone. */
const runRows = (totals: Totals) => totals.finished.rows + totals.status.rows + totals.keys.rows + totals.open.rows;

/** Processor time this process used since `was`, in ms. */
const cpuSince = (was: NodeJS.CpuUsage) => {
  const used = process.cpuUsage(was);
  return (used.user + used.system) / 1000;
};

/** An object of an event as the measure reads it. */
type Named = { metadata: { name?: string } };

/** An event of the watch as the measure reads it: of an object, or of the one row of a `Table`. */
type Sent = { type: string; object: Named | { rows: { object?: Named }[] } };

/** The event a watch that failed ends with, its object the Status that says why. */
type Failed = { type: 'ERROR'; object: { message: string } };

/** Whether `event` says that the watch failed. */
const isFailed = (event: Sent | Failed): event is Failed => event.type === 'ERROR';

/** The name of the run an event is of, none for a row of no object. */
const nameIn = ({ object }: Sent) => ('rows' in object ? object.rows[0]?.object : object)?.metadata.name;

/** A watch as it is read: the bytes and the runs sent so far, and the wait for the next event that `is` one. */
type Reading = {
  readonly counted: { bytes: number; runs: number };
  readonly next: (is: (event: Sent) => boolean, what: string) => Promise<void>;
  readonly stop: () => Promise<void>;
};

/** The events of the stream `body` read as they arrive, `gone` its request's abort. */
function readingOf(body: ReadableStream<Uint8Array>, gone: AbortController) {
  const counted = { bytes: 0, runs: 0 };
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let waiting: { is: (event: Sent) => boolean; arrived: () => void; ended: (err: Error) => void } | undefined;
  let held = '';
  const taken = (frame: string) => {
    const data = frame.startsWith('data:') ? frame.slice('data:'.length) : '';
    if (data === '') return;
    const event = JSON.parse(data) as Sent | Failed;
    if (isFailed(event)) return void waiting?.ended(new Error(`the watch failed before the event came: ${event.object.message}`));
    if (event.type !== 'BOOKMARK') counted.runs++;
    if (waiting?.is(event)) waiting.arrived();
  };
  const read = (async () => {
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done || value === undefined) break;
      counted.bytes += value.byteLength;
      const frames = (held + decoder.decode(value, { stream: true })).split('\n\n');
      held = frames.pop() ?? '';
      for (const frame of frames) taken(frame);
    }
    waiting?.ended(new Error('the watch ended before the event came: read what the api said, and run it again'));
  })();
  return {
    counted,
    next: (is, what) =>
      new Promise<void>((resolve, reject) => {
        const late = setTimeout(() => reject(new Error(`${what} did not come within ${ARRIVES_MS / 1000} s`)), ARRIVES_MS);
        waiting = {
          is,
          arrived: () => {
            clearTimeout(late);
            waiting = undefined;
            resolve();
          },
          ended: (err) => {
            clearTimeout(late);
            reject(err);
          },
        };
      }),
    stop: async () => {
      gone.abort();
      await reader.cancel().catch(() => undefined);
      await read;
    },
  } satisfies Reading;
}

/** The label of the run `item` set to `value` through the api. */
async function labelled(s: Served, item: Item, value: string) {
  const { name, namespace = 'default' } = item.metadata;
  const res = await s.built.app.request(`/api/namespaces/${namespace}/runs/${name}/labels`, {
    method: 'POST',
    headers: { authorization: `Bearer ${s.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ labels: [`${LABEL}=${value}`], overwrite: true }),
  });
  const said = await res.text();
  if (!res.ok) throw new Error(`labelling ${name} answered ${res.status} on the copy: ${said.slice(0, 300)}`);
}

/** What a write to each of `items` costs, one after another, each until its event came on `watch` where one is open. */
async function costOf(s: Served, fence: Fence, items: readonly Item[], value: string, watch: Reading | undefined) {
  if (items.length === 0) return null;
  const rows: number[] = [];
  const cpu: number[] = [];
  const times: number[] = [];
  const bytes: number[] = [];
  for (const item of items) {
    const before = totalsOf(fence);
    const sent = watch?.counted.bytes ?? 0;
    const cpuWas = process.cpuUsage();
    const t0 = performance.now();
    const came = watch?.next((event) => nameIn(event) === item.metadata.name, `the change of ${item.metadata.name}`);
    await Promise.all([labelled(s, item, value), came]);
    times.push(performance.now() - t0);
    cpu.push(cpuSince(cpuWas));
    rows.push(runRows(totalsSince(totalsOf(fence), before)));
    bytes.push((watch?.counted.bytes ?? 0) - sent);
  }
  return { rows: spreadOf(rows), cpuMs: spreadOf(cpu), ms: spreadOf(times), bytes: spreadOf(bytes) } satisfies Cost;
}

/** A watch of every run opened, as a `Table` where `table`, and read to its first BOOKMARK, or its refusal. */
async function openedOn(s: Served, table: boolean) {
  const gone = new AbortController();
  let peak = process.memoryUsage().heapUsed;
  const sampled = setInterval(() => {
    peak = Math.max(peak, process.memoryUsage().heapUsed);
  }, HEAP_EVERY_MS);
  const cpuWas = process.cpuUsage();
  const t0 = performance.now();
  try {
    const res = await s.built.app.request('/api/runs?watch=true', {
      headers: { authorization: `Bearer ${s.token}`, ...(table ? { accept: TABLE_ACCEPT } : {}) },
      signal: gone.signal,
    });
    if (res.status !== 200 || res.body === null) {
      const { reason = '' } = (await res.json()) as { reason?: string };
      return { opened: { refused: { status: res.status, reason } } satisfies WatchOpened, reading: undefined };
    }
    const reading = readingOf(res.body, gone);
    await reading.next((event) => event.type === 'BOOKMARK', 'the first BOOKMARK');
    peak = Math.max(peak, process.memoryUsage().heapUsed);
    const { bytes, runs } = reading.counted;
    const opened: WatchOpened = { ms: performance.now() - t0, sent: runs, bytes, cpuMs: cpuSince(cpuWas), heapPeakMb: peak / 1e6 };
    return { opened, reading };
  } finally {
    clearInterval(sampled);
  }
}

/**
 * The brief of each run's recorded status made `by` characters longer, in the copy's database alone.
 * @param wf The copy's workflows' store.
 * @param by How many characters are added.
 */
function lengthened(wf: string, by: number) {
  const db = new DatabaseSync(path.join(wf, 'db', 'state.db'));
  try {
    db.prepare(
      "UPDATE runs SET status = json_set(status, '$.spec.brief', json_extract(status, '$.spec.brief') || ?) WHERE status IS NOT NULL",
    ).run('x'.repeat(by));
  } finally {
    db.close();
  }
}

/** The writes with no watch, the watch opened, and the same writes with it open, on the copy at `root`. */
async function measured(asked: WatchAsked, root: string, fence: Fence) {
  const s = await serving(root, fence);
  try {
    await passOf(s, fence)();
    const { listed, listLimit } = await listedWithin(s);
    const finished = listed.items.filter((run) => FINISHED.has(run.status.status));
    const open = listed.items.filter((run) => !FINISHED.has(run.status.status));
    const picked = { finished: finished.slice(0, asked.changes), open: open.slice(0, asked.changes) };
    const costs = async (value: string, watch?: Reading) => ({
      finished: await costOf(s, fence, picked.finished, value, watch),
      open: await costOf(s, fence, picked.open, value, watch),
    });
    await costs('warm');
    const write: Costs = await costs('alone');
    const { opened, reading } = await openedOn(s, asked.table);
    let change: Costs | null = null;
    if (reading !== undefined)
      try {
        change = await costs('watched', reading);
      } finally {
        await reading.stop();
      }
    return { counts: { finished: finished.length, open: open.length }, listLimit, write, opened, change };
  } finally {
    await s.built.runtime.dispose();
  }
}

/** A spread as a cell: its p50 and its most, with `unit`. */
const said = (spread: Spread | undefined, unit: string, digits: number) =>
  spread === undefined ? '—' : `p50 ${spread.p50.toFixed(digits)}${unit}, max ${spread.max.toFixed(digits)}${unit}`;

/** The figure `of` a watch that opened, or a dash. */
const whenOpen = (m: WatchMeasure, of: (opened: Exclude<WatchOpened, { refused: unknown }>) => string) =>
  'refused' in m.opened ? '—' : of(m.opened);

/** One row of the report's table: what it says, and how it is read off a measure. */
type Row = readonly [string, (m: WatchMeasure) => string];

/** The rows of the report's table: what each says, and how it is read off a measure. */
const ROWS: readonly Row[] = [
  ['finished runs, open runs', (m) => `${m.counts.finished}, ${m.counts.open}`],
  ['each run made longer by', (m) => `${m.longer} characters`],
  ['the watch sends', (m) => (m.table === true ? 'rows (Table)' : 'objects')],
  ['largest page of the list answered', (m) => String(m.listLimit)],
  ['watch of every run', (m) => ('refused' in m.opened ? `refused ${m.opened.refused.status} ${m.opened.refused.reason}` : 'opened')],
  ['open: time to the BOOKMARK', (m) => whenOpen(m, (o) => `${o.ms.toFixed(0)} ms`)],
  ['open: processor time', (m) => whenOpen(m, (o) => `${o.cpuMs.toFixed(0)} ms`)],
  ['open: runs sent', (m) => whenOpen(m, (o) => String(o.sent))],
  ['open: sent', (m) => whenOpen(m, (o) => `${(o.bytes / 1e6).toFixed(1)} MB`)],
  ['open: heap at its peak', (m) => whenOpen(m, (o) => `${o.heapPeakMb.toFixed(0)} MB`)],
  ...(['finished', 'open'] as const).flatMap(
    (of) =>
      [
        [`a write to a run ${of}, no watch: rows of runs read`, (m) => said(m.write[of]?.rows, '', 0)],
        [`a write to a run ${of}, no watch: processor time`, (m) => said(m.write[of]?.cpuMs, ' ms', 1)],
        [`the same, watched: rows of runs read`, (m) => said(m.change?.[of]?.rows, '', 0)],
        [`the same, watched: processor time`, (m) => said(m.change?.[of]?.cpuMs, ' ms', 1)],
        [`the same, watched: time to its event`, (m) => said(m.change?.[of]?.ms, ' ms', 0)],
        [`the same, watched: sent`, (m) => said(m.change?.[of]?.bytes, ' bytes', 0)],
      ] satisfies Row[],
  ),
];

/**
 * The report as a table, beside an earlier one where one is given.
 * @param report The measure just taken.
 * @param before The earlier measure `--compare` names.
 */
export function watchRendered(report: WatchMeasure, before?: WatchMeasure) {
  const head = before ? '| | before | now |\n|---|---|---|' : '| | now |\n|---|---|';
  return [head, ...ROWS.map(([name, of]) => `| ${name} | ${before ? `${of(before)} | ` : ''}${of(report)} |`)].join('\n');
}

/** The report `--compare` names, or the words that say it is none. */
function watchReportRead(file: string) {
  try {
    const read = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<WatchMeasure>;
    if (!read.opened || !read.write || !read.counts) throw new Error('it has no opened, write or counts');
    return read as WatchMeasure;
  } catch (err) {
    return `--compare ${file} does not read as a watch report: ${(err as Error).message}; name a file --json wrote`;
  }
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  const asked = watchArgsOf(args, process.env);
  const refused = (words: string, code: number) => {
    process.stderr.write(`store-measure watch: ${words}\n`);
    return code;
  };
  if (typeof asked === 'string') return refused(asked, 2);
  const tmp = os.tmpdir();
  const inside = destinationRefusal(tmp, [asked.from, asked.engine]);
  if (inside) return refused(inside, 2);
  const before = asked.compare === undefined ? undefined : watchReportRead(asked.compare);
  if (typeof before === 'string') return refused(before, 2);
  const commit = commitHere();
  const root = fs.mkdtempSync(path.join(tmp, 'store-measure-watch-'));
  try {
    copyStore(asked.from, path.join(root, 'wf'));
    copyStore(asked.engine, path.join(root, 'ae'), AE_LEFT_OUT);
    if (asked.longer > 0) lengthened(path.join(root, 'wf'), asked.longer);
    const fence = installFence([root]);
    let numbers: Awaited<ReturnType<typeof measured>>;
    try {
      numbers = await inTempDir(path.join(root, 'tmp'), () =>
        inClaudeConfig(path.join(root, 'claude'), () => measured(asked, root, fence)),
      );
    } finally {
      fence.uninstall();
    }
    const report: WatchMeasure = {
      machine: machineNow(),
      commit,
      date: new Date().toISOString(),
      from: rootAsWritten(asked.from),
      engine: rootAsWritten(asked.engine),
      changes: asked.changes,
      longer: asked.longer,
      table: asked.table,
      ...numbers,
      refusals: fence.refusals,
    };
    process.stdout.write(`${watchRendered(report, before)}\n`);
    if (report.refusals.length) {
      for (const r of report.refusals) process.stderr.write(`store-measure watch: refused on a ${r.on}: ${r.kind} ${r.what}\n`);
      return refused('the measure refused itself: a read reached past the copy, as above. Find what asked it, and run it again', 1);
    }
    if (asked.json !== undefined) {
      fs.mkdirSync(path.dirname(asked.json), { recursive: true });
      fs.writeFileSync(asked.json, `${JSON.stringify(report, null, 2)}\n`);
    }
    return 0;
  } finally {
    removedStore(root);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
