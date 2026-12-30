/**
 * The store's files as a reading request reads them: `fs`'s own calls, with its signatures and its results (`fileReads`), answered in three
 * layers so a request asks the disk for each path once.
 *
 * - **A look** (`lookOpened`): what one request has asked, each call of each path answered once, absence and the error thrown among the
 *   answers. The api opens one around each GET and closes it as the request is answered, so nothing is carried from one request to the
 *   next, and what outlives the answer (a stream, a watch) reads the disk.
 * - **The memory** (`FileReadsMemo`): a file's bytes and a folder's entries by the mark of their `stat`, one per app. A look asks one
 *   `stat` of a path and `keptFileOf` (`kept-file.ts`, proved by `contracts/kept-file.contract.ts`) whether what is kept is handed back.
 *   A cache of a read, which a restart empties and never a source of truth: a file edited by hand shows on the next request.
 * - **What comes with the running code** (`BUILTIN`), read once for the process, with no `stat`, in a look or out of one.
 *
 * Outside a look, and in a program given no memory (the CLI, a daemon's pass, a write), every other path is plain `fs`. A write reads
 * `fs` itself for what it judges by. An answer is shared: a Buffer it returns is never written to; a list is the caller's own.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Context, Effect, Fiber, Layer } from 'effect';
import type { KeptMark } from '../../contracts/kept-file.contract.ts';
import { StoreConfig } from '../config/config.store.ts';
import { keptFileOf } from './kept-file.ts';

/** How long after a change a path is read again whatever its mark says, in milliseconds: past the tick of a file system's clock. */
const SETTLING = 2000;

/** The most the memory holds, and the most one answer kept in it may be, in bytes; and what an answer weighs beside its content. */
const HELD_MOST = 16 * 1024 * 1024;
const ONE_MOST = 1024 * 1024;
const ENTRY_WEIGHT = 256;

const PACKAGE = path.join(import.meta.dirname, '..', '..');
const CODE = path.join(PACKAGE, '..', '..');

/**
 * The files and folders that come with the running code, which change with a release, and so with another process: what this package
 * brings, the templates, the client, and the manifests that say which code runs, at each folder they are looked for in.
 */
const BUILTIN = [
  ...['skills', 'servers', 'workflows', 'nemia'].map((name) => path.join(PACKAGE, name)),
  ...[PACKAGE, path.join(PACKAGE, '..'), CODE, path.join(CODE, 'apps', 'api')].map((dir) => path.join(dir, 'package.json')),
  path.join(CODE, 'release.json'),
  path.join(PACKAGE, '..', 'templates'),
  path.join(CODE, 'apps', 'cli'),
];

const isBuiltin = (at: string) => BUILTIN.some((root) => at === root || at.startsWith(`${root}${path.sep}`));

/** What a call answered: its value, or the error it threw. */
type Answer = { readonly value: unknown } | { readonly error: NodeJS.ErrnoException };

/** What the process keeps of one call of a path. */
type Kept = KeptMark & { readonly answer: Answer; readonly weight: number };

/**
 * What an app keeps of the files it read, by call and path, the one read longest ago first; what it weighs, in bytes; and whether each
 * answer kept is read afresh and compared (`WF_VERIFY_REST`).
 */
export type FileReadsMemo = { readonly kept: Map<string, Kept>; weight: number; readonly verify: () => boolean };

/** What one request has asked, by call and path, until it is closed; and whether its memory verifies, asked of the settings once. */
type Look = { readonly answers: Map<string, Answer>; open: boolean; verify?: boolean };

/** The memory a program reads files through, and the look of its request where one is open. */
export type ReadsHeld = { readonly memo: FileReadsMemo; readonly look: Look | undefined };

/** The memory and the look a fiber reads files through; none by default, which reads the disk. */
export const FileReads = Context.Reference<ReadsHeld | undefined>('agent-orchestrator/FileReads', { defaultValue: () => undefined });

/**
 * A memory that holds nothing.
 * @param verify Whether each answer kept is read afresh and compared, a difference thrown.
 */
export const fileReadsMemo = (verify: () => boolean = () => false) =>
  ({ kept: new Map(), weight: 0, verify }) satisfies FileReadsMemo as FileReadsMemo;

/** One memory for an app, made by its layer, which its requests and its daemon's passes share. */
export const fileReadsLayer = () =>
  Layer.effect(
    FileReads,
    Effect.map(StoreConfig, (config) => ({ memo: fileReadsMemo(() => config.verifyRest), look: undefined })),
  );

/**
 * `held` with a look open on it, or none where there is no memory: what one reading request reads files through.
 * @param held The app's memory.
 */
export const lookOpened = (held: ReadsHeld | undefined) =>
  held === undefined ? undefined : ({ memo: held.memo, look: { answers: new Map(), open: true } } satisfies ReadsHeld as ReadsHeld);

/**
 * Closes the look of `held`, where it has one: whatever still runs with it reads the disk.
 * @param held What the request read files through.
 */
export const lookClosed = (held: ReadsHeld | undefined) => {
  if (held?.look === undefined) return;
  held.look.open = false;
  held.look.answers.clear();
};

/** What code that runs on no fiber reads files through: the plain async code of a handler. */
const PLAIN = new AsyncLocalStorage<ReadsHeld | undefined>();

/**
 * `run`, its code that runs on no fiber reading files through `held`. A fiber it starts reads through its own context alone.
 * @param held What the request reads files through.
 * @param run What is run.
 */
export const readingIn = <A>(held: ReadsHeld | undefined, run: () => A) => PLAIN.run(held, run);

/**
 * What the code asking now reads files through. A fiber answers by its own context alone: it can be resumed inside the async context of
 * another request.
 */
const heldNow = () => {
  const fiber = Fiber.getCurrent();
  return fiber === undefined ? PLAIN.getStore() : fiber.getRef(FileReads);
};

const answerOf = (read: () => unknown) => {
  try {
    return { value: read() } satisfies Answer as Answer;
  } catch (err) {
    return { error: err as NodeJS.ErrnoException } satisfies Answer as Answer;
  }
};

const given = (answer: Answer) => {
  if ('error' in answer) throw answer.error;
  return answer.value;
};

/** The error `err` of an `lstat` as the call `syscall` throws it for the same path. */
const errorAs = (err: NodeJS.ErrnoException, syscall: string) =>
  Object.assign(new Error(err.message.replace(`, ${err.syscall} '`, `, ${syscall} '`)), {
    errno: err.errno,
    code: err.code,
    syscall,
    path: err.path,
  });

/** An answer as two reads of the same path are compared by: a `stat`'s access time is left out, which a read moves. */
const comparable = (answer: Answer) => {
  if ('error' in answer) return answer.error.code;
  const { value } = answer;
  if (value instanceof fs.Stats) return [value.ino, value.mode, value.size, value.mtimeMs];
  return Array.isArray(value) ? (value as fs.Dirent[]).map((entry) => [entry.name, entry.isDirectory(), entry.isSymbolicLink()]) : value;
};

const weightOf = (key: string, answer: Answer) => {
  const value = 'value' in answer ? answer.value : undefined;
  if (Buffer.isBuffer(value)) return ENTRY_WEIGHT + key.length + value.length;
  return ENTRY_WEIGHT * (1 + (Array.isArray(value) ? value.length : 0)) + key.length;
};

const dropped = (memo: FileReadsMemo, key: string) => {
  memo.weight -= memo.kept.get(key)?.weight ?? 0;
  memo.kept.delete(key);
};

/** `now` kept under `key`, the answers read longest ago dropped past `HELD_MOST`; one over `ONE_MOST` is not kept. */
const keep = (memo: FileReadsMemo, key: string, now: Omit<Kept, 'weight'>) => {
  dropped(memo, key);
  const weight = weightOf(key, now.answer);
  if (weight > ONE_MOST) return;
  memo.kept.set(key, { ...now, weight });
  memo.weight += weight;
  for (const oldest of memo.kept.keys()) {
    if (memo.weight <= HELD_MOST) break;
    dropped(memo, oldest);
  }
};

type Marked = { readonly mark: string | undefined; readonly changedAt: number };

/** What a builtin path is kept by: no mark, since it is asked no `stat`. */
const NO_MARK: Marked = { mark: undefined, changedAt: 0 };

/**
 * What `read` answers for `key`, through the memory: what is kept of it where `keptFileOf` says so, else the disk's answer, kept. An error
 * is kept of a builtin path alone. `marked` is asked before the read, so a change between the two moves the mark.
 */
const remembered = ({ memo, look }: ReadsHeld, key: string, builtin: boolean, marked: () => Marked, read: () => unknown) => {
  const kept = memo.kept.get(key);
  const readAt = Date.now();
  const now = marked();
  const verify = look === undefined ? memo.verify() : (look.verify ??= memo.verify());
  const served = (verifying: boolean) =>
    keptFileOf({ kept, mark: now.mark, builtin, settling: SETTLING, verify: verifying }) === 'kept' ? kept : undefined;
  const handed = served(verify);
  if (handed !== undefined) {
    memo.kept.delete(key);
    memo.kept.set(key, handed);
    return handed.answer;
  }
  const answer = answerOf(read);
  const trusted = verify ? served(false) : undefined;
  if (trusted !== undefined && !isDeepStrictEqual(comparable(trusted.answer), comparable(answer)) && marked().mark === now.mark)
    throw new Error(
      `what is kept of ${key.replace('\0', ' ')} differs from the disk under the same mark: this is a defect (WF_VERIFY_REST)`,
    );
  if (builtin || 'value' in answer) keep(memo, key, { mark: now.mark ?? '', changedAt: now.changedAt, readAt, answer });
  return answer;
};

type Call = 'lstat' | 'stat' | 'exists' | 'realpath' | 'read' | 'readdir';

const keyOf = (call: Call, file: string) => `${call}\0${path.resolve(file)}`;

/** One request's look, or a builtin path outside one: how each call of `file` is answered where it is not answered yet. */
const reading = (held: ReadsHeld, look: Look | undefined, file: string) => {
  const builtin = isBuiltin(path.resolve(file));
  const lstat = () => answered('lstat', () => answerOf(() => fs.lstatSync(file)));
  const stat = () =>
    answered('stat', () => {
      const own = lstat();
      if ('error' in own) return { error: errorAs(own.error, 'stat') };
      return (own.value as fs.Stats).isSymbolicLink() ? answerOf(() => fs.statSync(file)) : own;
    });
  const answered = (call: Call, now: () => Answer) => {
    const key = keyOf(call, file);
    const had = look?.answers.get(key);
    if (had !== undefined) return had;
    const answer = builtin
      ? remembered(
          held,
          key,
          true,
          () => NO_MARK,
          () => given(now()),
        )
      : now();
    look?.answers.set(key, answer);
    return answer;
  };
  const markedNow = (syscall: string) => {
    const own = answerOf(() => fs.lstatSync(file));
    look?.answers.set(keyOf('lstat', file), own);
    look?.answers.delete(keyOf('stat', file));
    return markOf(syscall);
  };
  const markOf = (syscall: string) => {
    const [own, target] = [lstat(), stat()];
    if ('error' in own) throw errorAs(own.error, syscall);
    if ('error' in target) throw errorAs(target.error, syscall);
    const both = [own.value, target.value] as fs.Stats[];
    return {
      mark: both.map((s) => [s.dev, s.ino, s.size, s.mtimeMs, s.ctimeMs].join(':')).join('/'),
      changedAt: Math.max(0, ...both.flatMap((s) => [Math.ceil(s.mtimeMs), Math.ceil(s.ctimeMs)])),
    } satisfies Marked as Marked;
  };
  const content = (call: 'read' | 'readdir', syscall: string, read: () => unknown) => {
    const key = keyOf(call, file);
    const had = look?.answers.get(key);
    if (had !== undefined) return had;
    let asked = false;
    const marked = () => {
      if (builtin) return NO_MARK;
      if (asked) return markedNow(syscall);
      asked = true;
      return markOf(syscall);
    };
    const answer = answerOf(() => given(remembered(held, key, builtin, marked, read)));
    look?.answers.set(key, answer);
    return answer;
  };
  return {
    lstat,
    stat,
    exists: () =>
      answered('exists', () => {
        const known = look?.answers.has(keyOf('lstat', file)) ? stat() : answerOf(() => fs.existsSync(file));
        return { value: 'value' in known && known.value !== false };
      }),
    realpath: () => answered('realpath', () => answerOf(() => fs.realpathSync(file))),
    bytes: () => content('read', 'open', () => fs.readFileSync(file)),
    entries: () => content('readdir', 'scandir', () => fs.readdirSync(file, { withFileTypes: true })),
  };
};

/** How `file` is read by the code asking now, or none where it is read by plain `fs`. */
const through = (file: string) => {
  const held = heldNow();
  if (held === undefined) return undefined;
  const look = held.look?.open === true ? held.look : undefined;
  return look === undefined && !isBuiltin(path.resolve(file)) ? undefined : reading(held, look, file);
};

type StatOptions = { readonly throwIfNoEntry: false };
type StatRead = { (file: string): fs.Stats; (file: string, options: StatOptions): fs.Stats | undefined };
type FileRead = { (file: string): Buffer; (file: string, encoding: 'utf8'): string };
type FolderRead = { (dir: string): string[]; (dir: string, options: { readonly withFileTypes: true }): fs.Dirent[] };

/** The `stat` or `lstat` answered, where one of the codes `absent` is no entry to a caller that asks not to throw. */
const statGiven = (answer: Answer, options: StatOptions | undefined, absent: readonly string[]) =>
  options !== undefined && 'error' in answer && absent.includes(answer.error.code ?? '') ? undefined : given(answer);

/** `fs`'s calls of the same names, for what a reading request reaches: each with `fs`'s signature, its result and the error it throws. */
export const fileReads = {
  readFileSync: ((file: string, encoding?: 'utf8') => {
    const at = through(file);
    if (at === undefined) return encoding === undefined ? fs.readFileSync(file) : fs.readFileSync(file, encoding);
    const bytes = given(at.bytes()) as Buffer;
    return encoding === undefined ? bytes : bytes.toString(encoding);
  }) as FileRead,
  readdirSync: ((dir: string, options?: { readonly withFileTypes: true }) => {
    const at = through(dir);
    if (at === undefined) return options === undefined ? fs.readdirSync(dir) : fs.readdirSync(dir, options);
    const entries = given(at.entries()) as fs.Dirent[];
    return options === undefined ? entries.map((entry) => entry.name) : [...entries];
  }) as FolderRead,
  statSync: ((file: string, options?: StatOptions) => {
    const at = through(file);
    return at === undefined ? fs.statSync(file, options) : statGiven(at.stat(), options, ['ENOENT', 'ENOTDIR']);
  }) as StatRead,
  lstatSync: ((file: string, options?: StatOptions) => {
    const at = through(file);
    return at === undefined ? fs.lstatSync(file, options) : statGiven(at.lstat(), options, ['ENOENT']);
  }) as StatRead,
  existsSync: (file: string) => {
    const at = through(file);
    return at === undefined ? fs.existsSync(file) : given(at.exists()) === true;
  },
  realpathSync: (file: string) => {
    const at = through(file);
    return at === undefined ? fs.realpathSync(file) : (given(at.realpath()) as string);
  },
};
