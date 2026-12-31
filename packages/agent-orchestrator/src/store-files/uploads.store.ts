/**
 * The uploads: the one way a program reads and writes the files a factory keeps for a start to hand its run's steps (`objects`'
 * `FileObject`, uploaded by `POST /api/namespaces/<namespace>/files`). Each File is a row of the keyspace's `files` table
 * (`src/keyspace/keyspace.store.ts`, written by its shared table write) at its namespace and id, holding its file object, its
 * `digest` sha256 of its bytes; the bytes stay a file (`upload-files.store.ts`). A File is begun, its bytes written to a part (`begin`),
 * then kept (`keep`: the part renamed to its bytes, then its row made) or let go of (`drop`: its row deleted, then its bytes); a start
 * finds one by its id in its own namespace (`read`), and a record that carries one names it by its pointer (`pointer`, objects'
 * `FilePointer`), which the keyspace holds to a live File: a card's by the key `/registry/files/<namespace>/<id>` (`uploadKey`), a
 * proposal's by the columns of its row, which are foreign keys to `files`. A proposal's objects and its result are Files too (`bytesKept`).
 *
 * Every File no inbox card and no proposal names — a card's record, or a card file not yet taken up — is let go of `FILE_KEPT_FOR`
 * after it was uploaded (`pruned`, which each upload and each card's removal asks first, as `fileLetGo` decides, its candidates chosen in
 * SQL): its row deleted through the keyspace, which refuses while a live record points to it (`referenced`, the File kept), then its bytes.
 * Bytes and parts no row names, what a write cut off between its bytes and its row left, are the disk sweep's (`strays.verb.ts`), which
 * asks `names` first. A run copies what it is handed into its own `inputs/`, so a File let go of takes nothing from a run, and a card keeps
 * its Files while its text names their ids.
 *
 * An Effect service, `Uploads`, its default rooted (`rootedDoor`) as the Proposal door's is; a test gives it `uploadsMemory(root)`
 * (`uploads-memory.store.ts`), the same code over an in-memory keyspace, its bytes under the root it is given. Both are built by
 * `uploadRecords`, and the walks of `test/file-walks.ts` hold both to one table. The rooted one opens the store's keyspace with its File
 * records of before it imported (`uploads-former.store.ts`).
 */
import crypto from 'node:crypto';
import { Context, Effect, Option, Schema } from 'effect';
import { FILE_KEPT_FOR, FileObject } from 'objects';
import { checked, fromThrow, rootedDoor } from '../door/door.store.ts';
import { fileLetGo } from '../inbox/index.ts';
import type { KeyTxn, Keyspace } from '../keyspace/keyspace.store.ts';
import { AlreadyExists, Conflict, NotFound, type Refusal } from '../refusal/refusal.ts';
import { bytesAt, bytesRemoved, bytesWhole, bytesWritten, namedInInbox, partBegun, partKept, partRemoved } from './upload-files.store.ts';
import { uploadsKeyspace, uploadsKeyspaceHeld } from './uploads-former.store.ts';
import {
  namespaceKept,
  UPLOAD_ID,
  UPLOAD_IDS,
  uploadColumns,
  uploadKey,
  type UploadBegun,
  type UploadHeld,
  type UploadPointed,
} from './uploads.ts';

/** A File's record decoded: none where it does not read as a file object. */
const fileIn = Schema.decodeUnknownOption(Schema.fromJsonString(FileObject));

/** A File kept: written as objects' `FileObject` decodes it. */
const fileChecked = checked(FileObject, (file: FileObject) => ({ words: `the file ${file.id}`, name: file.id }));

/**
 * The uploads' shape: a File begun, kept, let go of and read; the Files past their day let go of; a File's pointer; and `names`, every File
 * with a row, as `<namespace>/<id>`.
 */
export type UploadsShape = {
  readonly uploads: {
    readonly begin: (namespace: string, now: number) => Effect.Effect<UploadBegun | undefined, Refusal>;
    readonly keep: (namespace: string, file: FileObject) => Effect.Effect<FileObject, Refusal>;
    readonly drop: (namespace: string, id: string) => Effect.Effect<void, Refusal>;
    readonly read: (namespace: string, id: string) => Effect.Effect<UploadHeld | undefined, Refusal>;
    readonly pruned: (now: number) => Effect.Effect<readonly string[], Refusal>;
    readonly pointer: (namespace: string, id: string) => Effect.Effect<UploadPointed | undefined, Refusal>;
    readonly names: () => Effect.Effect<ReadonlySet<string>, Refusal>;
  };
};

/** A row of the `files` table as a prune or a read selects it. */
type FileRow = { readonly namespace: string; readonly name: string; readonly revision: number; readonly doc: string };

/** The keyspace a door's read reads, or undefined where the store holds none yet. */
type Held = Effect.Effect<Keyspace | undefined, Refusal>;

/** The File `id` of `namespace` the keyspace `held` holds, and the path of its bytes under `home`; undefined where it holds none. */
const readIn = (held: Held, home: string, namespace: string, id: string) =>
  Effect.gen(function* () {
    if (!UPLOAD_ID.test(id) || !namespaceKept(namespace)) return undefined;
    const keyspace = yield* held;
    const rows =
      keyspace === undefined
        ? []
        : yield* keyspace.rows.all<FileRow>('SELECT namespace, name, revision, doc FROM files WHERE namespace = ? AND name = ?', [
            namespace,
            id,
          ]);
    const file = rows[0] === undefined ? undefined : Option.getOrUndefined(fileIn(rows[0].doc));
    if (file === undefined) return undefined;
    const at = bytesAt(home, namespace, id);
    return at === undefined ? undefined : ({ file, path: at } satisfies UploadHeld);
  });

/**
 * The row `row` of `keyspace` let go of where `fileLetGo` says, deleted through the keyspace, which refuses while a live record
 * points to it, then its bytes under `home`: the File's name as `<namespace>/<id>` where it was let go of, undefined where it is kept.
 */
const recordPruned = (keyspace: Keyspace, row: FileRow, home: string, named: ReadonlySet<string>, now: number) =>
  Effect.gen(function* () {
    const file = Option.getOrUndefined(fileIn(row.doc));
    if (file === undefined) {
      yield* Effect.logWarning(
        `the row ${row.namespace}/${row.name} does not read as a File, and was kept: say so to whoever keeps this nemia`,
      );
      return undefined;
    }
    const at = Date.parse(file.createdAt);
    const writtenAt = Number.isNaN(at) ? 0 : at;
    if (!fileLetGo({ writtenAt, named: named.has(file.id) }, Math.floor(now), FILE_KEPT_FOR)) return undefined;
    const deleted = yield* Effect.result(
      keyspace.within((tx) =>
        tx.put('files', { verb: 'delete', namespace: row.namespace, name: row.name, expected: row.revision, columns: {}, files: [] }),
      ),
    );
    if (deleted._tag === 'Failure') return undefined;
    bytesRemoved(home, row.namespace, file.id);
    return `${row.namespace}/${file.id}`;
  });

/** Every File of `held` past its day let go of (`recordPruned`): each as `<namespace>/<id>`. */
const prunedIn = (held: Held, home: string, now: number) =>
  Effect.gen(function* () {
    const named = namedInInbox(home);
    const keyspace = yield* held;
    for (const card of keyspace === undefined ? [] : yield* keyspace.rows.all<{ readonly doc: string }>('SELECT doc FROM cards'))
      for (const id of card.doc.match(UPLOAD_IDS) ?? []) named.add(id);
    const cutoff = new Date(Math.floor(now) - FILE_KEPT_FOR).toISOString();
    const candidates =
      keyspace === undefined
        ? []
        : yield* keyspace.rows.all<FileRow>(
            `SELECT f.namespace, f.name, f.revision, f.doc FROM files AS f
              WHERE f.created_at <= ? AND NOT EXISTS (
                SELECT 1 FROM proposals AS p WHERE p.namespace = f.namespace AND (p.objects_file = f.name OR p.result_file = f.name))
              ORDER BY f.namespace, f.name`,
            [cutoff],
          );
    const gone: string[] = [];
    for (const row of candidates) {
      const pruned = keyspace === undefined ? undefined : yield* recordPruned(keyspace, row, home, named, now);
      if (pruned !== undefined) gone.push(pruned);
    }
    return gone;
  });

/**
 * The File `file` begun in `namespace` kept: its part renamed to its bytes under `home`, then its row made in the keyspace `open`
 * opens.
 */
const keptIn = (open: Effect.Effect<Keyspace, Refusal>, home: string, namespace: string, file: FileObject) =>
  Effect.gen(function* () {
    const kept = yield* fileChecked(file);
    yield* fromThrow(() => {
      if (!UPLOAD_ID.test(kept.id) || !namespaceKept(namespace) || !partKept(home, namespace, kept.id))
        throw new NotFound({
          details: { kind: 'Factory', name: namespace, causes: [{ reason: 'FieldValueNotFound', field: `files[${kept.id}]` }] },
          message: `no file ${kept.id} was begun in ${namespace}, or it was let go of on its way: upload it again, POST /api/namespaces/${namespace}/files.`,
        });
    });
    const keyspace = yield* open;
    yield* keyspace
      .within((tx) =>
        tx.put('files', { verb: 'create', namespace, name: kept.id, expected: null, columns: uploadColumns(kept), files: [] }),
      )
      .pipe(
        Effect.mapError(
          (err) =>
            new AlreadyExists({
              details: { kind: 'Factory', name: namespace, causes: [{ reason: 'FieldValueDuplicate', field: `files[${kept.id}]` }] },
              message: `${namespace} keeps a file ${kept.id} already (${err.refusal}): upload it again, under an id of its own.`,
            }),
        ),
      );
    return kept;
  });

/**
 * A File made of `bytes` kept in the transaction `tx` of the caller: its bytes written under `home` first, then its row made, so a
 * transaction rolled back leaves bytes no row names, which the disk sweep finds and removes (`strays.verb.ts`). What a record that holds
 * more than a record should (a proposal's objects, its result) is kept by.
 * @param tx The caller's transaction.
 * @param home The store's root, whose `files/<namespace>/` holds the bytes.
 * @param namespace The File's namespace, a factory's name.
 * @param name The File's own name.
 * @param mediaType The File's media type.
 * @param bytes The File's content.
 * @param now When it is kept, as an ISO 8601 time.
 */
export const bytesKept = Effect.fnUntraced(function* (
  tx: KeyTxn,
  home: string,
  namespace: string,
  name: string,
  mediaType: string,
  bytes: Uint8Array,
  now: string,
) {
  const file = {
    id: yield* fromThrow(() => bytesWritten(home, namespace, bytes)),
    name,
    mediaType,
    size: bytes.byteLength,
    digest: `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`,
    createdAt: now,
  } satisfies FileObject;
  yield* tx.put('files', { verb: 'create', namespace, name: file.id, expected: null, columns: uploadColumns(file), files: [] });
  return file;
});

/**
 * The bytes of the File `id` of `namespace` under `home`, read whole: a proposal's objects and result, which a record holds in a File.
 * @param home The store's root.
 * @param namespace The File's namespace.
 * @param id The File's id.
 */
export const bytesRead = (home: string, namespace: string, id: string) => fromThrow(() => bytesWhole(home, namespace, id));

/**
 * The File `id` of `namespace` let go of: its row deleted from the keyspace `held` holds, refused while a live record points to it,
 * then its part and bytes under `home`.
 */
const droppedIn = (held: Held, home: string, namespace: string, id: string) =>
  Effect.gen(function* () {
    if (!UPLOAD_ID.test(id) || !namespaceKept(namespace)) return;
    const keyspace = yield* held;
    const rows =
      keyspace === undefined
        ? []
        : yield* keyspace.rows.all<{ readonly one: number }>('SELECT 1 AS one FROM files WHERE namespace = ? AND name = ?', [
            namespace,
            id,
          ]);
    if (keyspace !== undefined && rows.length > 0)
      yield* keyspace
        .within((tx) => tx.put('files', { verb: 'delete', namespace, name: id, expected: null, columns: {}, files: [] }))
        .pipe(
          Effect.mapError(
            (err) =>
              new Conflict({
                details: {
                  kind: 'Factory',
                  name: namespace,
                  causes: [{ reason: err.refusal === 'referenced' ? 'InUse' : 'Raced', field: `files[${id}]` }],
                  ...(err.refusal === 'referenced' && typeof err.pointer === 'string' ? { users: [err.pointer] } : {}),
                },
                message:
                  err.refusal === 'referenced'
                    ? `the file ${id} of ${namespace} is named by the record ${err.pointer ?? 'of another key'}, and was kept: remove that first.`
                    : `the file ${id} of ${namespace} changed while it was let go of: let go of it again.`,
              }),
          ),
        );
    yield* fromThrow(() => {
      partRemoved(home, namespace, id);
      bytesRemoved(home, namespace, id);
    });
  });

/** Every File the keyspace `held` holds, as `<namespace>/<id>`. */
const namesIn = (held: Held) =>
  Effect.gen(function* () {
    const keyspace = yield* held;
    const rows =
      keyspace === undefined ? [] : yield* keyspace.rows.all<Pick<FileRow, 'namespace' | 'name'>>('SELECT namespace, name FROM files');
    return new Set(rows.map((row) => `${row.namespace}/${row.name}`)) satisfies ReadonlySet<string>;
  });

/**
 * The Files of the keyspace `open` opens when a method runs, their bytes under `home`, as the door's shape. A read asks `held`, and
 * answers no File where it answers no keyspace, so a store read is not a store made.
 * @param open Opens the keyspace the Files' records are held in, refused as opening it is.
 * @param held The keyspace a read reads, or undefined where the store holds none yet; `open` where every read may make it.
 * @param home The store's root, its Files' bytes under its `files/` and the cards that keep them in its `inbox/`.
 */
export function uploadRecords(open: Effect.Effect<Keyspace, Refusal>, held: Held, home: string) {
  return {
    uploads: {
      begin: (namespace, now) =>
        namespaceKept(namespace)
          ? Effect.flatMap(prunedIn(held, home, now), () => fromThrow(() => partBegun(home, namespace)))
          : Effect.succeed(undefined),
      keep: (namespace, file) => keptIn(open, home, namespace, file),
      drop: (namespace, id) => droppedIn(held, home, namespace, id),
      read: (namespace, id) => readIn(held, home, namespace, id),
      pruned: (now) => prunedIn(held, home, now),
      pointer: (namespace, id) =>
        Effect.map(readIn(held, home, namespace, id), (one) =>
          one === undefined
            ? undefined
            : ({
                key: uploadKey(namespace, id),
                pointer: { file: one.file.id, mediaType: one.file.mediaType, size: one.file.size, digest: one.file.digest },
              } satisfies UploadPointed),
        ),
      names: () => namesIn(held),
    },
  } satisfies UploadsShape;
}

/** The uploads, as the service a program yields: rooted, refused `Invalid` where the program was given no store root. */
export const Uploads = Context.Reference<UploadsShape>('agent-orchestrator/Uploads', {
  defaultValue: () => rootedDoor((root) => uploadRecords(uploadsKeyspace(root), uploadsKeyspaceHeld(root), root), 'door of the uploads'),
});
