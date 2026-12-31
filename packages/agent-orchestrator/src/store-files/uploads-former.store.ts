/**
 * The import of the File records of before the keyspace (`files/<namespace>/<id>.json`): the first time a process opens the store's
 * keyspace through the uploads, each is made a row with the digest of its bytes, then moved aside to
 * `imported/files/<namespace>/<id>.json`, never deleted; a record whose bytes are gone, or that does not read, stays where it is, said in
 * the log. Its bytes stay where they are.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Option, Schema, Semaphore } from 'effect';
import { FileObject } from 'objects';
import { fromThrow } from '../door/door.store.ts';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { keyspaceAt, keyspaceFile, type Keyspace } from '../keyspace/keyspace.store.ts';
import { Conflict } from '../refusal/refusal.ts';
import { uploadFile, uploadsDir } from './paths.store.ts';
import { namespaceKept, UPLOAD_ID, uploadColumns } from './uploads.ts';

/** A File's record of before the keyspace, decoded: a file object that may carry no digest, which the import hashes again. */
const formerFileIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ ...FileObject.fields, digest: Schema.optionalKey(Schema.String) })),
);

/** The names of the entries of `dir`, none where it is not there. */
const entriesOf = (dir: string) => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};

/** sha256 of the bytes at `at`, as a digest, read a chunk at a time and never held whole. */
function digestOf(at: string) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(at, 'r');
  try {
    const chunk = Buffer.alloc(1 << 20);
    for (let read = fs.readSync(fd, chunk); read > 0; read = fs.readSync(fd, chunk)) hash.update(chunk.subarray(0, read));
  } finally {
    fs.closeSync(fd);
  }
  return `sha256:${hash.digest('hex')}`;
}

/** Each File record of before the keyspace in the store `home`, by its namespace and id: every one the import reads. */
const formerFilesOf = (home: string) =>
  entriesOf(uploadsDir(home))
    .filter(namespaceKept)
    .sort()
    .flatMap((namespace) =>
      entriesOf(uploadsDir(home, namespace))
        .filter((n) => n.endsWith('.json') && UPLOAD_ID.test(n.slice(0, -'.json'.length)))
        .sort()
        .map((n) => ({ namespace, id: n.slice(0, -'.json'.length), file: path.join(uploadsDir(home, namespace), n) })),
    );

/** Where the import moves the record of the File `id` of `namespace`, under the store `home`. */
const importedFile = (home: string, namespace: string, id: string) => path.join(home, 'imported', 'files', namespace, `${id}.json`);

/**
 * The store `home`'s File records of before the keyspace imported into `keyspace`: each one whose bytes are there made a record with
 * the digest of its bytes, where the keyspace holds none at its key, then moved aside under `imported/files/`; one whose bytes are gone,
 * or that does not read, stays, said in the log. Safe to run again: what was moved is not read again, and a key held is not written.
 * @param home The store's root folder.
 * @param keyspace The store's keyspace.
 */
export const uploadsImported = Effect.fnUntraced(function* (home: string, keyspace: Keyspace) {
  let made = 0;
  for (const former of formerFilesOf(home)) {
    const bytes = uploadFile(home, former.namespace, former.id);
    const read = yield* fromThrow(() => Option.getOrUndefined(formerFileIn(fs.readFileSync(former.file, 'utf8'))));
    if (read === undefined || read.id !== former.id) {
      yield* Effect.logWarning(`${former.file} was not imported: it does not read as a File. Move it aside, and upload the file again.`);
      continue;
    }
    if (!fs.statSync(bytes, { throwIfNoEntry: false })?.isFile()) {
      yield* Effect.logWarning(`${former.file} was not imported: its bytes, ${bytes}, are gone. Upload the file again.`);
      continue;
    }
    const held = yield* keyspace.rows.all<{ readonly one: number }>('SELECT 1 AS one FROM files WHERE namespace = ? AND name = ?', [
      former.namespace,
      former.id,
    ]);
    if (held.length === 0) {
      const file = { ...read, digest: yield* fromThrow(() => digestOf(bytes)) } satisfies FileObject;
      yield* keyspace
        .within((tx) =>
          tx.put('files', {
            verb: 'create',
            namespace: former.namespace,
            name: former.id,
            expected: null,
            columns: uploadColumns(file),
            files: [],
          }),
        )
        .pipe(
          Effect.mapError(
            (err) =>
              new Conflict({
                details: { kind: 'Factory', name: former.namespace, causes: [{ reason: 'Raced', field: `files[${former.id}]` }] },
                message: `${err.key} was written while it was imported: run again.`,
              }),
          ),
        );
      made += 1;
    }
    yield* fromThrow(() => {
      const to = importedFile(home, former.namespace, former.id);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.renameSync(former.file, to);
    });
  }
  return made;
});

/** The stores whose File records this process has imported, by root. */
const IMPORTED = new Set<string>();

/** One import at a time, so two fibers opening one store import it once. */
const IMPORTING = Semaphore.makeUnsafe(1);

/**
 * The keyspace of the store `home`, its File records of before it imported the first time this process opens it (`uploadsImported`); a
 * failed import is not kept, so the next open imports again.
 * @param home The store's root folder.
 */
export const uploadsKeyspace = (home: string) =>
  Effect.flatMap(keyspaceAt(keyspaceFile(home)), (keyspace) =>
    IMPORTED.has(home)
      ? Effect.succeed(keyspace)
      : IMPORTING.withPermits(1)(
          Effect.suspend(() =>
            IMPORTED.has(home)
              ? Effect.succeed(keyspace)
              : Effect.map(uploadsImported(home, keyspace), () => {
                  IMPORTED.add(home);
                  return keyspace;
                }),
          ),
        ),
  );

/**
 * The keyspace of the store `home` a read reads: undefined where the store has no keyspace file and no File record to import, so a read
 * makes no file; else `uploadsKeyspace`'s.
 * @param home The store's root folder.
 */
export const uploadsKeyspaceHeld = (home: string) =>
  Effect.suspend(() =>
    !fileReads.existsSync(keyspaceFile(home)) && formerFilesOf(home).length === 0 ? Effect.succeed(undefined) : uploadsKeyspace(home),
  );
