/**
 * What keeps the store's measure (`report.ts`) off the real world: the copy it measures on and what the copy leaves out
 * (`copyStore`, `LEFT_OUT`), the refusal of a copy inside the store it copies (`destinationRefusal`), the place it reads through,
 * which answers a read and refuses every write (`readOnlyPlace`), and the fence around its reads (`installFence`): every child
 * process and every write to the disk this process makes, judged as it is made.
 *
 * A pass on a copy of the store acts on the real repositories its records name (`packages/agent-orchestrator/CLAUDE.md`, *The tick*):
 * the place refuses its writes, and the fence refuses a git that writes, a write outside the copy and a signal to a process this one
 * did not start, on every read; on a pass (`arm('pass')`) it refuses any child but a read of git besides. Each refusal is kept
 * (`refusals`), and the report refuses itself while one is there.
 */
import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { Effect } from 'effect';
import type { Place } from 'agent-orchestrator';

/** What a copy of the workflows' store (`WF_ROOT`) leaves out, by its path from the store's root, and why. */
export const LEFT_OUT: readonly { path: string; why: string }[] = [
  { path: 'worktrees', why: "the runs' checkouts: gigabytes no read of the five opens, and a git repository each" },
  { path: 'api.log', why: "the api's log, which no read opens" },
  { path: 'wf-up.log', why: "the daemon's log, which no read opens" },
  {
    path: 'daemon.json',
    why: 'the live daemon, named as the holder of the store: a copy holding it would follow its sessions through the live process',
  },
  { path: 'engine/a2a', why: "the holder's token, a secret no read needs" },
  {
    path: 'engine/runs/program',
    why: "the factories' programs at work, each named by its live worker's pid: a daemon on the copy would stop them",
  },
];

/** What a copy of the runtime's own store (`AE_ROOT`) leaves out: the holder's token. */
export const AE_LEFT_OUT: readonly { path: string; why: string }[] = [{ path: 'a2a', why: "the holder's token, a secret no read needs" }];

/** The keyspace's file, by its path from the store's root: copied whole by SQLite, never file by file, its log and index beside it left. */
const KEYSPACE = 'db/state.db';

/** What a copy holds: its files and their bytes, and each path of `LEFT_OUT` that was there to leave out. */
export type Copied = { files: number; bytes: number; leftOut: string[] };

/**
 * `from` copied into `to`, a folder not there yet, but each path of `leftOut` under `from`: its folders, files and links, a link kept as
 * a link. A store being written while it is copied is copied as it is read: a file gone before it is copied is passed over, and a line
 * torn in the middle is the copy's. Anything but a folder, a file or a link (a socket, a fifo) is passed over. The keyspace
 * (`db/state.db`), a SQLite file in write-ahead-log mode that a copy file by file could tear, is copied by SQLite as one snapshot
 * (`VACUUM INTO`, which reads it in one transaction and writes nothing to it), its `-wal` and `-shm` files left.
 */
export function copyStore(from: string, to: string, leftOut: readonly { path: string }[] = LEFT_OUT) {
  const out = new Set(leftOut.map((l) => l.path));
  const copied: Copied = { files: 0, bytes: 0, leftOut: [] };
  const walk = (at: string) => {
    fs.mkdirSync(path.join(to, at), { recursive: true });
    for (const entry of entriesOf(path.join(from, at))) {
      const here = at === '' ? entry.name : `${at}/${entry.name}`;
      if (out.has(here)) copied.leftOut.push(here);
      else if (here === `${KEYSPACE}-wal` || here === `${KEYSPACE}-shm`) continue;
      else if (here === KEYSPACE) keyspaceCopied(path.join(from, here), path.join(to, here), copied);
      else if (entry.isDirectory()) walk(here);
      else passingGone(() => copyOne(path.join(from, here), path.join(to, here), entry, copied));
    }
  };
  walk('');
  return copied;
}

/** The entries of the folder `dir`, none where it went before it was read. */
const entriesOf = (dir: string) => passingGone(() => fs.readdirSync(dir, { withFileTypes: true })) ?? [];

/** What `act` answers, or undefined where what it reads went before it was read (`ENOENT`); any other failure thrown. */
function passingGone<T>(act: () => T) {
  try {
    return act();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    return undefined;
  }
}

/** How much of a file with no block on the disk is read to tell a hollow one, in bytes. */
const HOLLOW_READ = 4096;

/** Whether `source` is hollow: a size, no block on the disk, and nothing but zeros where it starts. */
function isHollow(source: string, stat: fs.Stats) {
  if (stat.size === 0 || stat.blocks > 0) return false;
  const start = Buffer.alloc(Math.min(stat.size, HOLLOW_READ));
  const file = fs.openSync(source, 'r');
  try {
    fs.readSync(file, start, 0, start.length, 0);
  } finally {
    fs.closeSync(file);
  }
  return start.every((byte) => byte === 0);
}

/**
 * One entry copied from `source` to `dest`: a link as a link, a file counted into `copied`, anything else passed over. A hollow file
 * (`isHollow`), as a store copied with only the names and sizes of its bulk holds, is made hollow again and takes no room. The owner may
 * write what is copied, whatever the source says: a copy read off a read-only volume is still written by the daemon measured on it.
 */
function copyOne(source: string, dest: string, entry: fs.Dirent, copied: Copied) {
  if (entry.isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(source), dest);
  else if (entry.isFile()) {
    const stat = fs.statSync(source);
    if (isHollow(source, stat)) {
      fs.writeFileSync(dest, '');
      fs.truncateSync(dest, stat.size);
    } else fs.copyFileSync(source, dest);
    fs.chmodSync(dest, stat.mode | 0o200);
    copied.files++;
    copied.bytes += fs.statSync(dest).size;
  }
}

/** The keyspace at `source` copied to `dest` as one snapshot SQLite takes, counted into `copied`. */
function keyspaceCopied(source: string, dest: string, copied: Copied) {
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    db.prepare('VACUUM INTO ?').run(dest);
  } finally {
    db.close();
  }
  copied.files++;
  copied.bytes += fs.statSync(dest).size;
}

/** Whether `inner` is `outer` or under it, each resolved. */
const within = (inner: string, outer: string) => {
  const rel = path.relative(path.resolve(outer), path.resolve(inner));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

/** The real path of `p`, or `p` resolved where it is not there. */
const real = (p: string) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};

/**
 * Why a copy made under `dest` would be inside one of the stores it copies, which a walk of that store would then copy into itself and
 * whose files the measure would read as the store's; or undefined.
 */
export function destinationRefusal(dest: string, sources: readonly string[]) {
  const inside = sources.find((source) => within(real(dest), real(source)));
  return inside === undefined
    ? undefined
    : `the copy would be made in ${dest}, inside ${inside}, the store it copies: point TMPDIR at a folder outside both stores ` +
        '(TMPDIR=/tmp), or name another store with --from or --engine';
}

/** The place's verbs that change a repository or a checkout: each refused by `readOnlyPlace`. */
const PLACE_WRITES = ['open', 'follow', 'fetch', 'make', 'handoff', 'land', 'remove', 'export', 'seal'] as const;

const isWrite = (verb: string) => (PLACE_WRITES as readonly string[]).includes(verb);

/** The words of a refused write, as the place's own refusal. */
const refusedWrite = (verb: string) => ({
  refused: `${verb} is a write, and the store's measure reads a copy of the store through a place that answers reads alone`,
});

/** How many writes each place `readOnlyPlace` made has refused, by verb. */
export const placeRefused: Record<string, number> = {};

/** `place`, answering its reads as it does and refusing every write (`PLACE_WRITES`) in its own words, never asking `place` of it. */
export function readOnlyPlace(place: Place) {
  const refuse = (verb: string) => {
    placeRefused[verb] = (placeRefused[verb] ?? 0) + 1;
    return refusedWrite(verb) as never;
  };
  return {
    declared: place.declared,
    ask: (verb, request, options) => (isWrite(verb) ? Effect.sync(() => refuse(verb)) : place.ask(verb, request, options)),
    askNow: (verb, request, options) => (isWrite(verb) ? refuse(verb) : place.askNow(verb, request, options)),
  } satisfies Place as Place;
}

/** git's options before its verb that take the word after them. */
const GIT_VALUED = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--config-env', '--exec-path']);

/** git's verbs that read and never write a ref, the index of a checkout aside, as the team's read-only set holds them (root CLAUDE.md). */
const GIT_READS = new Set([
  'rev-parse',
  'for-each-ref',
  'merge-base',
  'merge-tree',
  'cat-file',
  'show',
  'log',
  'diff',
  'diff-tree',
  'diff-index',
  'diff-files',
  'rev-list',
  'status',
  'ls-files',
  'ls-tree',
  'show-ref',
  'describe',
  'blame',
  'shortlog',
  'name-rev',
  'check-ignore',
  'check-attr',
  'var',
  'version',
  'count-objects',
  'grep',
  '--version',
]);

/** What `git branch` takes that changes a branch. */
const BRANCH_WRITES = /^(-[dDmMcCfut]|--delete|--move|--copy|--force|--track|--set-upstream-to.*|--unset-upstream|--edit-description)$/;

/** What `git branch` takes with a word after it, which is no branch's name. */
const BRANCH_VALUED = new Set(['--contains', '--no-contains', '--merged', '--no-merged', '--points-at', '--format', '--sort']);

/** Whether `git branch` with `args` lists, and makes, moves or deletes nothing. */
const branchReads = (args: readonly string[]) => {
  if (args.some((a) => BRANCH_WRITES.test(a))) return false;
  if (args.some((a) => a === '--list' || a === '-l' || a === '--show-current')) return true;
  const named = args.filter((a, i) => !a.startsWith('-') && !BRANCH_VALUED.has(args[i - 1] ?? ''));
  return named.length === 0;
};

/**
 * Whether git run with `args` reads (`read`) or may write (`write`): a verb of `GIT_READS`, or one of `worktree`, `branch`, `config`,
 * `remote`, `tag`, `stash`, `symbolic-ref` and `notes` in a form that lists, is a read; any other verb, any `--output`, and git with no
 * verb is a write.
 */
export function gitVerdict(args: readonly string[]) {
  let i = 0;
  while (i < args.length && args[i].startsWith('-') && args[i] !== '--version') i += GIT_VALUED.has(args[i]) ? 2 : 1;
  const verb = args[i];
  const rest = args.slice(i + 1);
  if (verb === undefined || rest.some((a) => a.startsWith('--output'))) return 'write';
  if (GIT_READS.has(verb)) return 'read';
  const sub = rest.find((a) => !a.startsWith('-'));
  const reads: Record<string, () => boolean> = {
    worktree: () => sub === 'list',
    branch: () => branchReads(rest),
    config: () => sub === 'get' || sub === 'list' || rest.some((a) => /^(--get|--get-all|--get-regexp|--get-urlmatch|--list|-l)$/.test(a)),
    remote: () => sub === undefined || sub === 'get-url' || sub === 'show',
    tag: () => rest.length === 0 || rest.some((a) => a === '-l' || a === '--list'),
    stash: () => sub === 'list' || sub === 'show',
    'symbolic-ref': () => !rest.some((a) => a === '-d' || a === '--delete') && rest.filter((a) => !a.startsWith('-')).length <= 1,
    notes: () => sub === 'list' || sub === 'show',
  };
  return reads[verb]?.() ? 'read' : 'write';
}

/** What the fence is armed for: a read of the api, or a pass of the tick, which may spawn git's reads alone. */
type FenceMode = 'read' | 'pass';

/** A child process the fence saw: what ran, its verdict, and what the fence was armed for. */
type Spawned = { command: string; verdict: 'git read' | 'git write' | 'other'; on: FenceMode };

/** What the fence refused: a child process, a write to the disk, or a signal, with what it was and what the fence was armed for. */
export type Refusal = { kind: 'spawn' | 'write' | 'signal' | 'engine'; what: string; on: FenceMode };

/** The fence over this process, installed: arm it for a read or a pass, disarm it, read what it saw and refused, and take it off. */
export type Fence = {
  arm: (mode: FenceMode) => void;
  disarm: () => void;
  /** Keep a refusal the fence did not make itself: a verb of the engine a pass may not call (`report.ts`, `passEngine`). */
  refuse: (kind: Refusal['kind'], what: string) => Error;
  readonly refusals: Refusal[];
  readonly spawned: Spawned[];
  /** How many times each read of the disk was made while armed, by `<call> <path>` (`READS`). */
  readonly reads: Map<string, number>;
  /** How many times a path was asked whether it is there or where it leads while armed, by `<call> <path>` (`LOOKS`): not in `reads`. */
  readonly looks: Map<string, number>;
  /** How many rows each table answered while armed, by the first table each statement names. */
  readonly tables: Map<string, number>;
  /** How many rows of the keyspace each key was read in while armed, by the row's `name` (`node:sqlite`'s statements). */
  readonly rows: Map<string, number>;
  /** The reads and rows of each class so far: a read counts only where its path is under the folders the fence guards, a row always. */
  readonly totals: ClassTotals;
  uninstall: () => void;
};

/** The paths a call of `fs`'s `name` writes, from its arguments: none for a read. */
type WrittenBy = (args: unknown[]) => unknown[];

const first: WrittenBy = (args) => [args[0]];
const second: WrittenBy = (args) => [args[1]];
const both: WrittenBy = (args) => [args[0], args[1]];

/** Whether an `open` with `flags` may write. */
const opensToWrite = (flags: unknown) =>
  typeof flags === 'string'
    ? /[wa+]/.test(flags)
    : typeof flags === 'number'
      ? (flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_TRUNC | fs.constants.O_APPEND)) !== 0
      : false;

/** Each of `fs`'s writes, by name, with the paths it writes: its sync, its callback and its promise forms share the name. */
const FS_WRITES: Record<string, WrittenBy> = {
  writeFile: first,
  appendFile: first,
  mkdir: first,
  mkdtemp: first,
  rm: first,
  rmdir: first,
  unlink: first,
  rename: both,
  copyFile: second,
  cp: second,
  symlink: second,
  link: second,
  truncate: first,
  utimes: first,
  lutimes: first,
  chmod: first,
  lchmod: first,
  chown: first,
  lchown: first,
  open: (args) => (opensToWrite(args[1]) ? [args[0]] : []),
  createWriteStream: first,
};

/** A path an `fs` call was handed, as a string, or undefined for a descriptor. */
const pathOf = (p: unknown) =>
  typeof p === 'string' ? p : p instanceof URL ? fileURLToPath(p) : Buffer.isBuffer(p) ? p.toString() : undefined;

/** What a call of one of `child_process`'s functions runs: the program and its words. */
const commandOf = (name: string, args: unknown[]) => {
  if (name === 'exec' || name === 'execSync') {
    const [file = '', ...words] = String(args[0]).trim().split(/\s+/);
    return { file, words };
  }
  if (name === 'fork') return { file: process.execPath, words: [String(args[0])] };
  const words = Array.isArray(args[1]) ? args[1].map(String) : [];
  const options = (Array.isArray(args[1]) ? args[2] : args[1]) as { shell?: unknown } | undefined;
  if (options?.shell) {
    const [file = '', ...rest] = [String(args[0]), ...words].join(' ').trim().split(/\s+/);
    return { file, words: rest };
  }
  return { file: String(args[0]), words };
};

/** The calls of `fs` that read the disk's names and sizes, counted by the fence while it is armed: what a pass costs the disk. */
export const READS = ['readdirSync', 'lstatSync', 'statSync'] as const;

/** The calls of `fs.promises` that read what `READS` reads, off the loop, counted with them. */
const READS_LATER = ['readdir', 'lstat', 'stat'] as const;

/** The calls of `fs` that ask whether a path is there or where it leads, and read nothing of it. */
const LOOKS = ['existsSync', 'accessSync', 'realpathSync', 'readlinkSync'] as const;

/** What a fence holds while it is installed: what it is armed for, what it saw and refused, the processes it saw started. */
type FenceState = {
  mode: FenceMode | undefined;
  refusals: Refusal[];
  spawned: Spawned[];
  reads: Map<string, number>;
  looks: Map<string, number>;
  tables: Map<string, number>;
  rows: Map<string, number>;
  roots: string[];
  totals: ClassTotals;
  started: Set<number>;
  undo: (() => void)[];
};

/** `on[name]` replaced by what `wrap` makes of it, put back by `state.undo`; nothing where `on` has no such function. */
function replace(
  state: FenceState,
  on: object,
  name: string,
  wrap: (original: (...a: unknown[]) => unknown) => (...a: unknown[]) => unknown,
) {
  const held = on as Record<string, unknown>;
  const original = held[name];
  if (typeof original !== 'function') return;
  held[name] = wrap(original as (...a: unknown[]) => unknown);
  state.undo.push(() => {
    held[name] = original;
  });
}

/** A refusal kept in `state`, as the error a refused call of the system throws. */
function refused(state: FenceState, kind: Refusal['kind'], what: string) {
  state.refusals.push({ kind, what, on: state.mode ?? 'read' });
  return Object.assign(new Error(`EACCES: the store's measure refused ${kind === 'write' ? 'a write to' : kind} ${what}`), {
    code: 'EACCES',
  });
}

/** Every function of `child_process` judged as it is called: a git that writes refused, and on a pass anything but git. */
function fenceSpawns(state: FenceState) {
  for (const name of ['spawn', 'spawnSync', 'execFile', 'execFileSync', 'exec', 'execSync', 'fork'])
    replace(
      state,
      childProcess,
      name,
      (original) =>
        function (this: unknown, ...args: unknown[]) {
          if (state.mode !== undefined) {
            const { file, words } = commandOf(name, args);
            const git = path.basename(file) === 'git';
            const verdict: Spawned['verdict'] = git ? (gitVerdict(words) === 'read' ? 'git read' : 'git write') : 'other';
            const command = [path.basename(file), ...words].join(' ');
            state.spawned.push({ command, verdict, on: state.mode });
            if (verdict === 'git write' || (verdict === 'other' && state.mode === 'pass')) throw refused(state, 'spawn', command);
          }
          const child = original.apply(this, args) as { pid?: number } | undefined;
          if (typeof child?.pid === 'number') state.started.add(child.pid);
          return child;
        },
    );
}

/** Every write of `fs`, in its sync, callback and promise forms, refused outside `allowed`. */
function fenceWrites(state: FenceState, allowed: readonly string[]) {
  const written = (name: string, args: unknown[]) => {
    if (state.mode === undefined) return;
    for (const p of FS_WRITES[name](args)) {
      const file = pathOf(p);
      if (file === undefined) continue;
      const at = path.resolve(file);
      if (!allowed.some((root) => within(at, root))) throw refused(state, 'write', at);
    }
  };
  for (const name of Object.keys(FS_WRITES))
    for (const [on, as] of [
      [fs, name],
      [fs, `${name}Sync`],
      [fs.promises, name],
    ] as const)
      replace(
        state,
        on,
        as,
        (original) =>
          function (this: unknown, ...args: unknown[]) {
            written(name, args);
            return original.apply(this, args);
          },
      );
}

/** How many disk reads and keyspace rows were counted for each class of read (`readClassOf`). */
export type ClassTotals = Record<ReadClass, { reads: number; rows: number }>;

/** Totals of no read. */
export const emptyTotals = () =>
  ({
    finished: { reads: 0, rows: 0 },
    journal: { reads: 0, rows: 0 },
    status: { reads: 0, rows: 0 },
    keys: { reads: 0, rows: 0 },
    open: { reads: 0, rows: 0 },
    probe: { reads: 0, rows: 0 },
    store: { reads: 0, rows: 0 },
  }) satisfies ClassTotals;

/** One read of `file` counted under `key`, and into its class's total where `file` is under the folders the fence guards. */
function tallied(state: FenceState, key: string, file: string) {
  state.reads.set(key, (state.reads.get(key) ?? 0) + 1);
  const at = path.resolve(file);
  if (state.roots.some((root) => at === root || at.startsWith(`${root}${path.sep}`))) state.totals[readClassOf(at)].reads += 1;
}

/** `on[name]` made as it was, and `counted` told the path of each call made while the fence is armed. */
const watched = (state: FenceState, on: object, name: string, counted: (file: string) => void) =>
  replace(
    state,
    on,
    name,
    (original) =>
      function (this: unknown, ...args: unknown[]) {
        const file = state.mode === undefined ? undefined : pathOf(args[0]);
        if (file !== undefined) counted(file);
        return original.apply(this, args);
      },
  );

/** Each call of `READS` and `READS_LATER` counted by its path while the fence is armed, and each of `LOOKS` apart. */
function fenceReads(state: FenceState) {
  for (const name of READS) watched(state, fs, name, (file) => tallied(state, `${name.replace('Sync', '')} ${file}`, file));
  for (const name of READS_LATER) watched(state, fs.promises, name, (file) => tallied(state, `${name} ${file}`, file));
  for (const name of LOOKS)
    watched(state, fs, name, (file) => {
      const key = `${name.replace('Sync', '')} ${file}`;
      state.looks.set(key, (state.looks.get(key) ?? 0) + 1);
    });
}

/**
 * What a read of the copy is classed as, by the seed's ids (`readClassOf`): of a finished run, its whole records, asks, marks and files
 * (`finished`), a settled task's journal under the engine's root (`journal`), its status record's value (`status`) and a keyspace row
 * read without its value (`keys`).
 */
export type ReadClass = 'finished' | 'journal' | 'status' | 'keys' | 'open' | 'probe' | 'store';

/** The classes that are reads of a finished run, in the order a report names them. */
export const FINISHED_CLASSES = ['finished', 'journal', 'status', 'keys'] as const satisfies readonly ReadClass[];

/**
 * The prefix of the id of each run the seed writes finished, and of each it leaves in flight; `measure-probe-` begins the id of each run
 * the warm measure starts.
 */
export const SEEDED = { finished: 'measure-done-', open: 'measure-open-', probe: 'measure-probe-' } as const;

/**
 * What a read of `keyOrPath` (a keyspace key or a path) was a read of: a finished run of the seed (its journal and its status
 * apart from the rest; a settled task's run file under the engine's `runs` folder is its journal's too), an open one, one of the
 * measure's probes, or anything else of the store. Task ids embed their run's id (the engine's file names spell its hyphens as
 * underscores), so one prefix classes a run's key, record, journal and files alike.
 * @param keyOrPath The keyspace key, or the path, that was read.
 */
export function readClassOf(keyOrPath: string) {
  const named = keyOrPath.replaceAll('_', '-');
  if (named.includes(SEEDED.finished)) {
    if (keyOrPath.includes('/tasks/') || keyOrPath.includes('/engine/runs/')) return 'journal' satisfies ReadClass;
    if (keyOrPath.includes('/registry/runstatus/')) return 'status';
    return 'finished';
  }
  if (named.includes(SEEDED.open)) return 'open' satisfies ReadClass;
  if (named.includes(SEEDED.probe)) return 'probe';
  return 'store';
}

/**
 * Each read of a file's content (`readFileSync`, `fs.promises.readFile`, `createReadStream`, an `openSync` that reads) counted by its path
 * while armed.
 */
function fenceContent(state: FenceState) {
  const counted = (call: string, file: unknown) => {
    const at = state.mode === undefined ? undefined : pathOf(file);
    if (at === undefined) return;
    tallied(state, `${call} ${at}`, at);
  };
  replace(
    state,
    fs,
    'readFileSync',
    (original) =>
      function (this: unknown, ...args: unknown[]) {
        counted('read', args[0]);
        return original.apply(this, args);
      },
  );
  replace(
    state,
    fs.promises,
    'readFile',
    (original) =>
      function (this: unknown, ...args: unknown[]) {
        counted('read', args[0]);
        return original.apply(this, args);
      },
  );
  watched(state, fs, 'createReadStream', (file) => counted('read', file));
  replace(
    state,
    fs,
    'openSync',
    (original) =>
      function (this: unknown, ...args: unknown[]) {
        if (!opensToWrite(args[1])) counted('open', args[0]);
        return original.apply(this, args);
      },
  );
}

/** The first table the text of a statement reads, in lower case, or `no table` for one that names none (a pragma, a bare value). */
const tableOf = (sql: unknown) =>
  (typeof sql === 'string' ? /\bfrom\s+["`[]?(\w+)/i.exec(sql)?.[1]?.toLowerCase() : undefined) ?? 'no table';

/** Whether a statement's text reads the runtime's tasks (`tasks`, `task_events` and the packs), whose rows have no `name` column. */
const readsTasks = (sql: unknown) => typeof sql === 'string' && /\b(?:tasks|task_events|task_packs|packed_tasks)\b/.test(sql);

/**
 * The class of a row of the tasks: by its `task` or `id` column where it has one, else by the first argument the statement was given
 * that names a seeded run. A task of a run the seed did not write is no read the measure counts.
 * @param row The row answered.
 * @param args What the statement was called with.
 */
const taskRowClass = (row: unknown, args: readonly unknown[]) => {
  const own = row as { task?: unknown; id?: unknown } | undefined;
  const keys = [own?.task, own?.id, ...args.flat()].filter((k): k is string => typeof k === 'string');
  const found = keys.map((key) => readClassOf(key)).find((read) => read !== 'store');
  return found === undefined ? undefined : found === 'finished' || found === 'status' ? ('journal' satisfies ReadClass) : found;
};

/**
 * Each row the keyspace answers (`node:sqlite`'s `all`, `get` and `iterate`) counted by its `name` column while armed, and each row of
 * the runtime's tasks by the seeded run its task belongs to, as a journal's read.
 */
function fenceRows(state: FenceState) {
  const statement = Object.getPrototypeOf(new DatabaseSync(':memory:').prepare('SELECT 1')) as object;
  const counted = (row: unknown, statementOf: unknown, args: readonly unknown[]) => {
    if (state.mode !== undefined && row !== undefined) {
      const table = tableOf((statementOf as { sourceSQL?: unknown } | undefined)?.sourceSQL);
      state.tables.set(table, (state.tables.get(table) ?? 0) + 1);
    }
    const name = state.mode === undefined ? undefined : (row as { name?: unknown } | undefined)?.name;
    if (typeof name !== 'string') {
      const sql = (statementOf as { sourceSQL?: unknown } | undefined)?.sourceSQL;
      const read = state.mode !== undefined && readsTasks(sql) ? taskRowClass(row, args) : undefined;
      if (read !== undefined) state.totals[read].rows += 1;
      return;
    }
    state.rows.set(name, (state.rows.get(name) ?? 0) + 1);
    const read = readClassOf(name);
    const keyOnly = typeof row === 'object' && row !== null && !('value' in row);
    state.totals[keyOnly && (read === 'finished' || read === 'status') ? 'keys' : read].rows += 1;
  };
  for (const call of ['all', 'get'])
    replace(
      state,
      statement,
      call,
      (original) =>
        function (this: unknown, ...args: unknown[]) {
          const answer = original.apply(this, args);
          for (const row of Array.isArray(answer) ? answer : [answer]) counted(row, this, args);
          return answer;
        },
    );
  replace(
    state,
    statement,
    'iterate',
    (original) =>
      function (this: unknown, ...args: unknown[]) {
        const inner = original.apply(this, args) as Iterable<unknown>;
        return ((statementOf: unknown) =>
          (function* () {
            for (const row of inner) {
              counted(row, statementOf, args);
              yield row;
            }
          })())(this);
      },
  );
}

/** `process.kill` refused for any signal but 0 to a process the fence did not see started. */
function fenceSignals(state: FenceState) {
  replace(state, process, 'kill', (original) => (pid: unknown, signal?: unknown) => {
    if (state.mode !== undefined && signal !== 0 && !state.started.has(Math.abs(Number(pid))))
      throw refused(state, 'signal', `${typeof signal === 'string' || typeof signal === 'number' ? signal : 'SIGTERM'} to ${Number(pid)}`);
    return original.call(process, pid, signal);
  });
}

/**
 * The fence, installed over `child_process`, `fs` and `process.kill` and synced into their ESM exports, disarmed: armed, it judges
 * every child process (`gitVerdict`) and refuses a git that writes, and on a pass anything but git; refuses every write to the disk
 * outside `roots` (and `/dev/null`); and refuses a signal but 0 to a process it did not see started. A refusal throws where the call was
 * made, as a refused call of the system would, and is kept in `refusals`.
 */
export function installFence(roots: readonly string[]) {
  const state: FenceState = {
    mode: undefined,
    refusals: [],
    spawned: [],
    reads: new Map(),
    looks: new Map(),
    tables: new Map(),
    rows: new Map(),
    roots: roots.flatMap((r) => [path.resolve(r), real(r)]),
    totals: emptyTotals(),
    started: new Set(),
    undo: [],
  };
  fenceSpawns(state);
  fenceReads(state);
  fenceContent(state);
  fenceRows(state);
  fenceWrites(state, [...roots.flatMap((r) => [path.resolve(r), real(r)]), '/dev/null']);
  fenceSignals(state);
  syncBuiltinESMExports();
  return {
    arm: (m) => {
      state.mode = m;
    },
    disarm: () => {
      state.mode = undefined;
    },
    refuse: (kind, what) => refused(state, kind, what),
    refusals: state.refusals,
    spawned: state.spawned,
    reads: state.reads,
    looks: state.looks,
    tables: state.tables,
    rows: state.rows,
    totals: state.totals,
    uninstall: () => {
      state.mode = undefined;
      for (const put of state.undo.reverse()) put();
      syncBuiltinESMExports();
    },
  } satisfies Fence;
}
