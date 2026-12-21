/**
 * A process's resident memory by kind, read from `/proc/<pid>/smaps`: `node tools/store-measure/smaps.ts <pid> [--json <file>]`. It
 * copies no store and sends the process no signal, so it reads a running daemon (its pid is `pid` in `daemon.json`). The kinds are a
 * split by each mapping's header and size, not an exact attribution: `v8` is anonymous mappings of 1 MiB or less (V8's pages are 256 KiB,
 * and small native arenas fall in with them), `malloc` the `[heap]` of the C library, `anonymous` the larger anonymous mappings (glibc
 * arenas, thread stacks, V8's large-object pages), `files` the mappings of a path (the binary, its libraries, mapped files) and
 * `other` the rest (`[stack]`, `[vdso]`, `[vvar]`). Exit 2 for what it cannot be called with or a pid it cannot read, 0 otherwise.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The kinds a mapping falls in, in the order they are printed. */
export const RESIDENT_KINDS = ['v8', 'malloc', 'anonymous', 'files', 'other'] as const;

/** One of `RESIDENT_KINDS`. */
export type ResidentKind = (typeof RESIDENT_KINDS)[number];

/** A process's resident memory in MB, in all and by kind, with how many mappings each kind holds. */
export type Resident = { totalMb: number; kinds: Record<ResidentKind, { mb: number; mappings: number }> };

const V8_PAGE_MAX_KB = 1024;

const kindOf = (name: string, sizeKb: number) => {
  if (name === '[heap]') return 'malloc' satisfies ResidentKind;
  if (name === '' || name.startsWith('[anon'))
    return sizeKb <= V8_PAGE_MAX_KB ? ('v8' satisfies ResidentKind) : ('anonymous' satisfies ResidentKind);
  return name.startsWith('/') ? ('files' satisfies ResidentKind) : ('other' satisfies ResidentKind);
};

/**
 * The resident memory of an smaps text, by kind.
 * @param text What `/proc/<pid>/smaps` holds: each mapping's header line, then its `Size:` and `Rss:` lines in kB.
 */
export function residentOf(text: string) {
  const kb = Object.fromEntries(RESIDENT_KINDS.map((k) => [k, { kb: 0, mappings: 0 }])) as Record<
    ResidentKind,
    { kb: number; mappings: number }
  >;
  let name = '';
  let size = 0;
  for (const line of text.split('\n')) {
    const header = /^[0-9a-f]+-[0-9a-f]+ \S+ \S+ \S+ \S+ ?(.*)$/.exec(line);
    if (header) {
      name = (header[1] ?? '').trim();
      size = 0;
      continue;
    }
    const field = /^(Size|Rss):\s+(\d+) kB/.exec(line);
    if (!field) continue;
    if (field[1] === 'Size') size = Number(field[2]);
    else {
      const slot = kb[kindOf(name, size)];
      slot.kb += Number(field[2]);
      slot.mappings += 1;
    }
  }
  const mb = (n: number) => n / 1000;
  const kinds = Object.fromEntries(RESIDENT_KINDS.map((k) => [k, { mb: mb(kb[k].kb), mappings: kb[k].mappings }])) as Resident['kinds'];
  return { totalMb: mb(RESIDENT_KINDS.reduce((sum, k) => sum + kb[k].kb, 0)), kinds } satisfies Resident;
}

/**
 * The reading as a table, beside an earlier one where given.
 * @param resident The reading now.
 * @param before An earlier reading, each figure then written `before → now`.
 */
export function residentRendered(resident: Resident, before?: Resident | null) {
  const fmt = (n: number) => n.toFixed(1);
  const beside = (earlier: number | undefined, now: number) =>
    before ? `${earlier === undefined ? '—' : fmt(earlier)} → ${fmt(now)}` : fmt(now);
  const rows = RESIDENT_KINDS.map(
    (k) => `| ${k} | ${beside(before?.kinds[k]?.mb, resident.kinds[k].mb)} | ${resident.kinds[k].mappings} |`,
  );
  return ['| resident | MB | mappings |', '|---|---|---|', ...rows, `| total | ${beside(before?.totalMb, resident.totalMb)} | |`].join(
    '\n',
  );
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments: a pid, and `--json <file>`.
 */
export async function main(args: readonly string[]) {
  const usage = 'usage: node tools/store-measure/smaps.ts <pid> [--json <file>]';
  const json = args[1] === '--json' ? args[2] : undefined;
  if (!args[0] || !/^\d+$/.test(args[0]) || (args.length > 1 && (json === undefined || args.length > 3))) {
    process.stderr.write(`store-measure smaps: ${usage}\n`);
    return 2;
  }
  let text: string;
  try {
    text = fs.readFileSync(`/proc/${args[0]}/smaps`, 'utf8');
  } catch (err) {
    process.stderr.write(
      `store-measure smaps: /proc/${args[0]}/smaps does not read (${(err as Error).message}): name a running process of yours, the daemon's is \`pid\` in daemon.json. ${usage}\n`,
    );
    return 2;
  }
  const resident = residentOf(text);
  if (json !== undefined) fs.writeFileSync(json, `${JSON.stringify(resident, null, 2)}\n`);
  process.stdout.write(`${residentRendered(resident)}\n`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
