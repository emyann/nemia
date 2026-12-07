/**
 * What the conversion of a store's records costs at open: `node --max-old-space-size=8192 tools/store-measure/convert.ts --from <seed>
 * --out <dir> [--json <file>]`, where `<seed>` is a folder `seed.ts` wrote. It copies the seed's `wf` to `<dir>/wf`, writes its records
 * back as the release before wrote them (`formerStore`: steps inline, no digest, the file compacted and rebuilt), then, in a child
 * process of its own, opens that store through the Run door, which converts it, and reads every run. It reports the seconds the open took,
 * the first child's peak resident memory, and the size of the database (`db/state.db`, the write-ahead log with it) before the open, after
 * it, and after the shrink the compaction asks for once it has passed the conversion.
 * The shrink runs in a second child, through the daemon's own sweep (`shrunkOnce`), so its seconds and its peak are its own.
 *
 * It copies, never converts the seed in place, and refuses an `--out` inside a live store, the checkout, the seed, or one that already
 * holds files, exit 2, before it writes anything; exit 1 where the child fails or a record is left unconverted.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Schema } from 'effect';

/** What the command was asked. */
type ConvertAsked = { from: string; out: string; json: string | undefined };

/** What the child saw, in the order it saw it. */
type ConvertSeen = {
  runs: number;
  openSeconds: number;
  peakKb: number;
  dbBytesAfterConversion: number;
};

/** What the second child saw, which only compacts and shrinks the converted store, so its memory is the shrink's own. */
type ShrinkSeen = {
  unconverted: number;
  shrinkSeconds: number;
  shrunk: boolean;
  peakAfterShrinkKb: number;
};

/** What the measure reports. */
export type ConvertReport = ConvertSeen &
  ShrinkSeen & {
    dbBytesBefore: number;
    dbBytesAfterConversion: number;
    dbBytesAfterShrink: number;
    copyBytes: number;
  };

const USAGE = 'usage: node tools/store-measure/convert.ts --from <seed folder> --out <folder> [--json <file>]';

/** The checkout this file is in. */
const CHECKOUT = path.resolve(import.meta.dirname, '..', '..');

const under = (inner: string, outer: string) => {
  const rel = path.relative(path.resolve(outer), path.resolve(inner));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

/**
 * The arguments, or the words that say how to call the measure.
 * @param args The command's arguments.
 * @param env The environment the live stores default from (`WF_ROOT`, `AE_ROOT`, `HOME`).
 */
export function convertArgsOf(args: readonly string[], env: NodeJS.ProcessEnv) {
  const given: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i] ?? '';
    if (!['--from', '--out', '--json'].includes(flag)) return `${flag} is not a flag of the measure. ${USAGE}`;
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) return `${flag} takes a value. ${USAGE}`;
    given[flag] = value;
  }
  const [from, out] = [given['--from'], given['--out']];
  if (from === undefined || out === undefined) return `--from names the seed and --out where the copy is made. ${USAGE}`;
  if (!fs.existsSync(path.join(from, 'wf', 'db', 'state.db'))) return `${from} holds no seed: run seed.ts first. ${USAGE}`;
  const home = env.HOME ?? os.homedir();
  const live = [
    path.resolve(env.WF_ROOT ?? path.join(home, '.agent-workflows')),
    path.resolve(env.AE_ROOT ?? path.join(home, '.agent-engine')),
  ];
  const inside = [...live, CHECKOUT, path.resolve(from)].find((place) => under(out, place));
  if (inside)
    return `--out ${path.resolve(out)} is inside ${inside}: name a folder outside the stores, the checkout and the seed. ${USAGE}`;
  if (fs.existsSync(out) && fs.readdirSync(out).length > 0)
    return `--out ${path.resolve(out)} already holds files: name a folder that is empty or not there. ${USAGE}`;
  return { from: path.resolve(from), out: path.resolve(out), json: given['--json'] } satisfies ConvertAsked;
}

/** The bytes of the database file of the store `wf`, once its write-ahead log is written into it: what the file keeps at rest. */
const dbBytes = (wf: string) => {
  const file = path.join(wf, 'db', 'state.db');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  db.close();
  return fs.statSync(file).size;
};

const fromJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

/**
 * The first child: opens the store `wf` through the Run door, which converts it, and reads every run; it prints what it saw as one line
 * of JSON.
 * @param wf The store's root folder.
 */
async function seeing(wf: string) {
  const { runsNow } = await import('./test/store.ts');
  const opened = performance.now();
  const runs = runsNow(wf).runs.list().length;
  const openSeconds = (performance.now() - opened) / 1000;
  const peakKb = process.resourceUsage().maxRSS;
  const dbBytesAfterConversion = dbBytes(wf);
  return { runs, openSeconds, peakKb, dbBytesAfterConversion } satisfies ConvertSeen;
}

/**
 * The second child, a process of its own so that its peak is the shrink's alone: lets the compaction pass the conversion and the
 * daemon's own sweep (`shrunkOnce`) rebuild the file, and prints what it saw as one line of JSON.
 * @param wf The store's root folder.
 */
async function shrinking(wf: string) {
  const { compactedStore } = await import('./test/store.ts');
  const shrinkingAt = performance.now();
  const { shrunk, inline } = compactedStore(wf);
  return {
    unconverted: inline,
    shrinkSeconds: (performance.now() - shrinkingAt) / 1000,
    shrunk,
    peakAfterShrinkKb: process.resourceUsage().maxRSS,
  } satisfies ShrinkSeen;
}

/**
 * Run the measure asked.
 * @param asked What was asked.
 */
export async function converted(asked: ConvertAsked) {
  const wf = path.join(asked.out, 'wf');
  fs.mkdirSync(asked.out, { recursive: true });
  fs.cpSync(path.join(asked.from, 'wf'), wf, { recursive: true });
  const { formerStore } = await import('./test/store.ts');
  formerStore(wf);
  const dbBytesBefore = dbBytes(wf);
  const child = (mode: '--child' | '--shrink-child') => {
    const ran = spawnSync(process.execPath, [...process.execArgv, import.meta.filename, mode, wf], {
      encoding: 'utf8',
      maxBuffer: 1 << 26,
    });
    if (ran.status !== 0) throw new Error(`the child failed: ${ran.stderr.slice(-2000)}`);
    return fromJson(ran.stdout.trim().split('\n').at(-1) ?? '');
  };
  const seen = { ...(child('--child') as ConvertSeen), ...(child('--shrink-child') as ShrinkSeen) };
  const copy = path.join(wf, 'db', 'state.db.before-steps');
  const report = {
    ...seen,
    dbBytesBefore,
    dbBytesAfterShrink: dbBytes(wf),
    copyBytes: fs.statSync(copy, { throwIfNoEntry: false })?.size ?? 0,
  } satisfies ConvertReport;
  return report;
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  if (args[0] === '--child' || args[0] === '--shrink-child') {
    const seen = args[0] === '--child' ? await seeing(args[1] ?? '') : await shrinking(args[1] ?? '');
    process.stdout.write(`${JSON.stringify(seen)}\n`);
    return 0;
  }
  const asked = convertArgsOf(args, process.env);
  if (typeof asked === 'string') {
    process.stderr.write(`store-measure convert: ${asked}\n`);
    return 2;
  }
  try {
    const report = await converted(asked);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (asked.json !== undefined) fs.writeFileSync(asked.json, `${JSON.stringify(report, null, 2)}\n`);
    return report.unconverted === 0 ? 0 : 1;
  } catch (err) {
    process.stderr.write(`store-measure convert: ${(err as Error).message}\n`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
