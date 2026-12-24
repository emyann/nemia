/**
 * The factory ledger: what each file of a factory's definitions held when Nemia last wrote them or last looked, kept beside the audit
 * entries in `db/audit.db`, so an entry and the ledger it is read from change in one transaction and no object's revision moves. It is how
 * an edit made outside Nemia is told from Nemia's own write: every write Nemia makes to those files runs in `nemiaWrites`, which opens a
 * write in the ledger before and takes the files as they stand after; a look (`factoryLooked`, the daemon's) that finds a difference with
 * no write open records it as made outside (`ledgerTurn`, `ledger.ts`).
 *
 * The files are those a factory's definitions are read from in its own folder of the store: its `tree/`, but `.git` and `node_modules`,
 * and the rules and the instruction the store keeps beside it. A new writer of one of them runs in `nemiaWrites`, or its write is reported
 * as made outside.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Clock, Effect } from 'effect';
import { DEFAULT_INSTRUCTION } from '../factory/factory.ts';
import { FACTORY_RULES_FILE } from '../factory/rules/rules.ts';
import { keyspaceAt, type KeyTxn } from '../keyspace/keyspace.store.ts';
import { auditFile, entryInserted } from './audit.store.ts';
import { fileChange, ledgerTurn, outsideEditsOf, type ChangedFile, type LedgerFile } from './ledger.ts';

/** The folders of a tree no definition is read from: a repository's history and a package's dependencies. */
const SKIPPED = ['.git', 'node_modules'];

/** The largest file whose text the ledger keeps, in bytes: a larger one is known by its digest alone. */
const TEXT_MOST = 256 * 1024;

/** How long a write may stay open, in milliseconds: one older was cut off, its process having died. */
const WRITE_LASTS_MS = 5 * 60_000;

/** A definition file as the disk says it, unread. */
type FileStat = { readonly path: string; readonly at: string; readonly stat: fs.Stats };

/** The folder the store `home` keeps the factory `factory` in. */
const folderOf = (home: string, factory: string) => path.join(home, 'factories', factory);

/**
 * What `read` answers, or undefined where the disk refuses it.
 * @param read A read of the disk.
 */
function readable<A>(read: () => A) {
  try {
    return { is: read() };
  } catch {
    return undefined;
  }
}

/**
 * The files a factory's definitions are read from, unread, by path; when each of them and of their folders last changed; and the paths the
 * disk refuses to say (`refused`), a folder standing for all under it. A link is skipped.
 */
function definitionStats(home: string, factory: string) {
  const top = folderOf(home, factory);
  const files: FileStat[] = [];
  const changedAt: number[] = [];
  const refused: string[] = [];
  const walk = (under: string) => {
    const at = path.join(top, under);
    const found = readable(() => fs.lstatSync(at, { throwIfNoEntry: false }));
    if (found === undefined) refused.push(under);
    const stat = found?.is;
    if (stat === undefined) return;
    if (stat.isFile()) files.push({ path: under, at, stat });
    if (stat.isFile() || stat.isDirectory()) changedAt.push(stat.ctimeMs);
    if (!stat.isDirectory()) return;
    const names = readable(() => fs.readdirSync(at));
    if (names === undefined) refused.push(under);
    for (const name of names?.is ?? []) if (!SKIPPED.includes(name)) walk(`${under}/${name}`);
  };
  const folder = fs.lstatSync(top, { throwIfNoEntry: false });
  if (folder?.isDirectory()) {
    changedAt.push(folder.ctimeMs);
    for (const name of [FACTORY_RULES_FILE, DEFAULT_INSTRUCTION, 'tree']) walk(name);
  }
  return { files, changedAt, refused };
}

/** The files of `stats` told by path, size and times: what does not change while no file does. */
const printOf = (files: readonly FileStat[]) =>
  JSON.stringify(files.map(({ path: at, stat }) => [at, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs]));

/** How long the files have been still at `now`; a time ahead of the clock says nothing, so it is left out. */
const stillFor = (changedAt: readonly number[], now: number) =>
  now - Math.max(...changedAt.map((at) => Math.floor(at)).filter((at) => at <= now), Number.NEGATIVE_INFINITY);

/** The text `bytes` hold, or null where they are no text or too large. */
function textOf(bytes: Buffer) {
  if (bytes.length > TEXT_MOST || bytes.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** A definition file read. */
function fileRead({ path: at, at: file }: FileStat) {
  const bytes = fs.readFileSync(file);
  return { path: at, digest: crypto.createHash('sha256').update(bytes).digest('hex'), text: textOf(bytes) } satisfies LedgerFile;
}

/** The definition files of `factory` read, beside what `definitionStats` says of them: one that cannot be read is among `refused`. */
function definitionsRead(home: string, factory: string) {
  const { files: stats, changedAt, refused } = definitionStats(home, factory);
  const read = stats.map((file) => ({ path: file.path, read: readable(() => fileRead(file)) }));
  return {
    stats,
    changedAt,
    files: read.flatMap((file) => (file.read === undefined ? [] : [file.read.is])),
    refused: [...refused, ...read.flatMap((file) => (file.read === undefined ? [file.path] : []))],
  };
}

/** The files of a factory as a look read them, and the paths it could not. */
type Read = Pick<ReturnType<typeof definitionsRead>, 'files' | 'refused'>;

/**
 * What the ledger holds of `factory` against `files`: whether it holds the factory, every path either has, and the files that differ. A
 * path the disk refused does not differ: what it holds is not known, so the ledger keeps what it has.
 */
const compared = (tx: KeyTxn, factory: string, { files, refused }: Read) =>
  Effect.gen(function* () {
    const known = (yield* tx.rows.all('SELECT factory FROM factory_ledgers WHERE factory = ?', [factory])).length > 0;
    const rows = yield* tx.rows.all<{ readonly path: string; readonly digest: string }>(
      'SELECT path, digest FROM factory_ledger_files WHERE factory = ?',
      [factory],
    );
    const held = new Map(rows.map((row) => [row.path, row.digest]));
    const now = new Map(files.map((file) => [file.path, file]));
    const all = [...new Set([...held.keys(), ...now.keys()])];
    const changed: ChangedFile[] = [];
    for (const at of all) {
      const change = fileChange(held.get(at) ?? null, now.get(at)?.digest ?? null);
      if (change === null || refused.some((under) => at === under || at.startsWith(`${under}/`))) continue;
      const [was] = yield* tx.rows.all<{ readonly text: string | null }>(
        'SELECT text FROM factory_ledger_files WHERE factory = ? AND path = ?',
        [factory, at],
      );
      changed.push({ path: at, change, was: was?.text ?? null, now: now.get(at)?.text ?? null });
    }
    return { known, all, changed };
  });

/** The files that differ taken into the ledger of `factory` as they stand. */
const taken = (tx: KeyTxn, factory: string, files: readonly LedgerFile[], changed: readonly ChangedFile[]) =>
  Effect.gen(function* () {
    yield* tx.rows.run('INSERT OR IGNORE INTO factory_ledgers (factory) VALUES (?)', [factory]);
    const differ = new Set(changed.map((file) => file.path));
    for (const at of differ) yield* tx.rows.run('DELETE FROM factory_ledger_files WHERE factory = ? AND path = ?', [factory, at]);
    for (const file of files)
      if (differ.has(file.path))
        yield* tx.rows.run('INSERT INTO factory_ledger_files (factory, path, digest, text) VALUES (?, ?, ?, ?)', [
          factory,
          file.path,
          file.digest,
          file.text,
        ]);
  });

/** The writes open on `factory` at `now`: whether one is under way, and whether one was cut off. */
const writesOpen = (tx: Pick<KeyTxn, 'rows'>, factory: string, now: number) =>
  Effect.map(
    tx.rows.all<{ readonly opened_at: number }>('SELECT opened_at FROM factory_ledger_writes WHERE factory = ?', [factory]),
    (rows) => ({
      writing: rows.some((row) => now - row.opened_at <= WRITE_LASTS_MS),
      abandoned: rows.some((row) => now - row.opened_at > WRITE_LASTS_MS),
    }),
  );

/** The writes of `factory` cut off before `now`, deleted. */
const cutOffDropped = (tx: KeyTxn, factory: string, now: number) =>
  tx.rows.run('DELETE FROM factory_ledger_writes WHERE factory = ? AND opened_at < ?', [factory, now - WRITE_LASTS_MS]);

/** Who looks at a factory's files, at what time, and how long a sweep asks them to have been still. */
type Looking = { readonly by: 'sweep' | 'writer'; readonly now: number; readonly stillAsked: number };

/**
 * One look at the files of `factory` in the transaction `tx`, as `ledgerTurn` decides: how many entries it recorded, whether it settled
 * (false where files that may differ were left for a later look), whether it took what a write cut off left, the files' print, and the
 * paths the disk refused.
 */
const lookedIn = (tx: KeyTxn, home: string, factory: string, { by, now, stillAsked }: Looking) =>
  Effect.gen(function* () {
    const { stats, changedAt, files, refused } = definitionsRead(home, factory);
    const { writing, abandoned } = yield* writesOpen(tx, factory, now);
    const { known, all, changed } = yield* compared(tx, factory, { files, refused });
    const differs = changed.length > 0;
    const turn = ledgerTurn({ by, known, writing, abandoned, differs, stillFor: stillFor(changedAt, now), stillAsked });
    const edits =
      turn === 'report' ? outsideEditsOf({ factory, changed, all, at: new Date(now).toISOString(), id: () => crypto.randomUUID() }) : [];
    for (const edit of edits) yield* entryInserted(tx, edit);
    if (turn !== 'leave') {
      yield* taken(tx, factory, files, changed);
      yield* cutOffDropped(tx, factory, now);
    }
    return {
      recorded: edits.length,
      settled: turn !== 'leave' || (!writing && !differs),
      cutOff: turn === 'take' && abandoned,
      print: printOf(stats),
      refused,
    };
  });

/** Says that a write of Nemia's on `factory` was cut off: an edit made outside since then is not told from it. */
const cutOffSaid = (factory: string) =>
  Effect.logWarning(
    `a write of the factory ${factory}'s files was cut off, so what they hold now is taken as Nemia's: an edit made outside Nemia since then has no entry in the audit log`,
  );

/** The keyspace the ledger of the store `home` is held in: the audit entries' own. */
const ledgerAt = (home: string) => keyspaceAt(auditFile(home));

/** A write opened on `factory`: what was edited outside before it is recorded first, since the write would hide it. */
const opened = (home: string, factory: string, id: string) =>
  Effect.gen(function* () {
    const keyspace = yield* ledgerAt(home);
    const now = yield* Clock.currentTimeMillis;
    const { cutOff } = yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        const looked = yield* lookedIn(tx, home, factory, { by: 'writer', now, stillAsked: 0 });
        yield* tx.rows.run('INSERT INTO factory_ledger_writes (id, factory, opened_at) VALUES (?, ?, ?)', [id, factory, now]);
        return looked;
      }),
    );
    if (cutOff) yield* cutOffSaid(factory);
  });

/**
 * The write `id` of `factory` closed: what the files now hold is taken, unless another write is still open, which takes it as it closes.
 */
const closed = (home: string, factory: string, id: string) =>
  Effect.gen(function* () {
    const keyspace = yield* ledgerAt(home);
    const now = yield* Clock.currentTimeMillis;
    yield* keyspace.within((tx) =>
      Effect.gen(function* () {
        yield* tx.rows.run('DELETE FROM factory_ledger_writes WHERE id = ?', [id]);
        if ((yield* writesOpen(tx, factory, now)).writing) return;
        const read = definitionsRead(home, factory);
        yield* taken(tx, factory, read.files, (yield* compared(tx, factory, read)).changed);
        yield* cutOffDropped(tx, factory, now);
      }),
    );
  });

/** `step` of the ledger, its failure logged and never the write's: a write is not lost for a ledger that cannot be written. */
const orLogged = <E>(step: Effect.Effect<void, E>, factory: string) =>
  Effect.catchCause(step, (cause) =>
    Effect.logWarning(
      `the ledger of the factory ${factory}'s files could not be written, so the audit log may say a change of Nemia's was made outside it`,
      cause,
    ),
  );

/**
 * `act` as a write Nemia makes to the files of a factory's definitions: opened in the ledger before it, closed after it however it ends, so
 * no look takes what it writes for an edit made outside. Never run inside a transaction of the audit database.
 * @param home The store's root.
 * @param factory The factory whose files are written.
 * @param act The write.
 */
export const nemiaWrites = <A, E, R>(home: string, factory: string, act: Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.suspend(() => {
      const id = crypto.randomUUID();
      return Effect.as(orLogged(opened(home, factory, id), factory), id);
    }),
    () => act,
    (id) => orLogged(closed(home, factory, id), factory),
  );

/**
 * The factories of the store `home` whose folder holds one of `folders`, or is in one, by name.
 * @param home The store's root.
 * @param folders The folders written.
 */
export function factoriesAt(home: string, folders: readonly string[]) {
  const holder = path.resolve(home, 'factories');
  const within = (inner: string, outer: string) => inner === outer || inner.startsWith(outer + path.sep);
  const written = folders.map((folder) => path.resolve(folder));
  const holding = written.flatMap((folder) =>
    within(folder, holder) && folder !== holder ? [path.relative(holder, folder).split(path.sep)[0] ?? ''] : [],
  );
  const held =
    written.some((folder) => within(holder, folder)) && fs.existsSync(holder)
      ? fs.readdirSync(holder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? [entry.name] : []))
      : [];
  return [...new Set([...holding, ...held])].sort();
}

/**
 * `act` as `nemiaWrites` runs it, on the factory whose folder holds `folder`; bare where no factory does (the library, a repository).
 * @param home The store's root.
 * @param folder The folder written, or one in it.
 * @param act The write.
 */
export const nemiaWritesAt = <A, E, R>(home: string, folder: string, act: Effect.Effect<A, E, R>) =>
  Effect.suspend(() => {
    const [factory] = factoriesAt(home, [folder]);
    return factory === undefined ? act : nemiaWrites(home, factory, act);
  });

/**
 * The daemon's look at the files of `factory`: what was edited outside is recorded once the files have been still for `stillAsked`. No file
 * is read where the files' print is `was`, the one the last settled look left, and no write is open. Answers how many entries it
 * recorded, and the print to hand the next look, undefined where it left files for it.
 * @param home The store's root.
 * @param factory The factory looked at.
 * @param asked How long the files are to have been still, in milliseconds, and the print of the last settled look.
 */
export const factoryLooked = (home: string, factory: string, asked: { readonly stillAsked: number; readonly was: string | undefined }) =>
  Effect.gen(function* () {
    const keyspace = yield* ledgerAt(home);
    if (asked.was !== undefined && asked.was === printOf(definitionStats(home, factory).files)) {
      const open = yield* keyspace.rows.all('SELECT id FROM factory_ledger_writes WHERE factory = ?', [factory]);
      if (open.length === 0) return { recorded: 0, print: asked.was };
    }
    const now = yield* Clock.currentTimeMillis;
    const looked = yield* keyspace.within((tx) => lookedIn(tx, home, factory, { by: 'sweep', now, stillAsked: asked.stillAsked }));
    if (looked.cutOff) yield* cutOffSaid(factory);
    if (looked.refused.length > 0)
      yield* Effect.logWarning(
        `files of the factory ${factory} cannot be read, so an edit made to them outside Nemia is not in the audit log until the daemon's user can read them: ${looked.refused.join(', ')}`,
      );
    return { recorded: looked.recorded, print: looked.settled ? looked.print : undefined };
  });

/**
 * The ledgers of the factories not among `factories` deleted: a factory removed, then made again under its name, starts afresh.
 * @param home The store's root.
 * @param factories Every factory the store holds, by name.
 */
export const ledgersForgotten = (home: string, factories: readonly string[]) =>
  Effect.gen(function* () {
    const keyspace = yield* ledgerAt(home);
    const rows = yield* keyspace.rows.all<{ readonly factory: string }>('SELECT factory FROM factory_ledgers', []);
    const gone = rows.map((row) => row.factory).filter((factory) => !factories.includes(factory));
    if (gone.length === 0) return;
    yield* keyspace.within((tx) =>
      Effect.forEach(
        gone,
        (factory) =>
          Effect.andThen(
            tx.rows.run('DELETE FROM factory_ledger_files WHERE factory = ?', [factory]),
            tx.rows.run('DELETE FROM factory_ledgers WHERE factory = ?', [factory]),
          ),
        { discard: true },
      ),
    );
  });
