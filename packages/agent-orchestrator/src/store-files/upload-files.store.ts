/**
 * The bytes of the uploads: `files/<namespace>/<id>` under the store's root, which no record holds. Bytes are written first as
 * `<id>.part`, as they come, hashed as they are written (`partBegun`), then renamed to the upload's own name (`partKept`), so no reader
 * finds half of them. It reads no row: `uploads.store.ts` writes the row after the bytes and removes it before them. Each function takes
 * the store's root and the upload's names, but the reads of one already held (`uploadBytes`, `uploadText`), which take what the read
 * answered.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { FILE_ID_PREFIX } from 'objects';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import { inboxDir, uploadFile, uploadsDir } from './paths.store.ts';
import { UPLOAD_IDS, type UploadBegun, type UploadHeld } from './uploads.ts';

/** The part an upload's bytes are written to first. */
const partFile = (home: string, namespace: string, id: string) => `${uploadFile(home, namespace, id)}.part`;

/** An id no upload has. */
const freshId = () => `${FILE_ID_PREFIX}${crypto.randomBytes(16).toString('hex')}`;

/** The names of the entries of `dir`, none where it is not there. */
const entriesOf = (dir: string) => {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
};

/**
 * Every upload's id written in any entry of the store's inbox not yet taken up as a card's record, a card that does not read included, so
 * a card nobody can parse loses none of its uploads; read afresh on each prune, nothing carried between them. The cards' records are read
 * beside it, and each points to the uploads its text names, which the keyspace keeps while it stands.
 * @param home The store's root folder.
 */
export function namedInInbox(home: string) {
  const inbox = inboxDir(home);
  const named = new Set<string>();
  for (const entry of entriesOf(inbox)) {
    const at = path.join(inbox, entry);
    if (!fs.statSync(at, { throwIfNoEntry: false })?.isFile()) continue;
    for (const id of fs.readFileSync(at, 'utf8').match(UPLOAD_IDS) ?? []) named.add(id);
  }
  return named;
}

/**
 * A new upload's part, open for its bytes, which are hashed as they are written.
 * @param home The store's root folder.
 * @param namespace The upload's namespace.
 */
export function partBegun(home: string, namespace: string) {
  fs.mkdirSync(uploadsDir(home, namespace), { recursive: true });
  const id = freshId();
  const fd = fs.openSync(partFile(home, namespace, id), 'wx');
  const hash = crypto.createHash('sha256');
  let open = true;
  let digest: string | undefined;
  return {
    id,
    write: (chunk) => {
      fs.writeSync(fd, chunk);
      hash.update(chunk);
    },
    close: () => {
      if (open) fs.closeSync(fd);
      open = false;
    },
    digest: () => {
      digest ??= `sha256:${hash.digest('hex')}`;
      return digest;
    },
  } satisfies UploadBegun;
}

/**
 * An upload's part renamed to its bytes: whether there was one.
 * @param home The store's root folder.
 * @param namespace The upload's namespace.
 * @param id The upload's id.
 */
export function partKept(home: string, namespace: string, id: string) {
  const part = partFile(home, namespace, id);
  if (!fs.existsSync(part)) return false;
  fs.renameSync(part, uploadFile(home, namespace, id));
  return true;
}

/**
 * Bytes already whole written as a new upload's, through its part: the upload's id.
 * @param home The store's root folder.
 * @param namespace The upload's namespace.
 * @param bytes The upload's content.
 */
export function bytesWritten(home: string, namespace: string, bytes: Uint8Array) {
  const id = freshId();
  fs.mkdirSync(uploadsDir(home, namespace), { recursive: true });
  fs.writeFileSync(partFile(home, namespace, id), bytes);
  fs.renameSync(partFile(home, namespace, id), uploadFile(home, namespace, id));
  return id;
}

/**
 * Where an upload's bytes are, undefined where they are not there.
 * @param home The store's root folder.
 * @param namespace The upload's namespace.
 * @param id The upload's id.
 */
export function bytesAt(home: string, namespace: string, id: string) {
  const at = uploadFile(home, namespace, id);
  return fileReads.statSync(at, { throwIfNoEntry: false })?.isFile() ? at : undefined;
}

/**
 * An upload's bytes, whole.
 * @param home The store's root folder.
 * @param namespace The upload's namespace.
 * @param id The upload's id.
 */
export const bytesWhole = (home: string, namespace: string, id: string) => new Uint8Array(fs.readFileSync(uploadFile(home, namespace, id)));

/**
 * An upload's bytes removed, there or not.
 * @param home The store's root folder.
 * @param namespace The upload's namespace.
 * @param id The upload's id.
 */
export const bytesRemoved = (home: string, namespace: string, id: string) => fs.rmSync(uploadFile(home, namespace, id), { force: true });

/**
 * An upload's part removed, there or not.
 * @param home The store's root folder.
 * @param namespace The upload's namespace.
 * @param id The upload's id.
 */
export const partRemoved = (home: string, namespace: string, id: string) => fs.rmSync(partFile(home, namespace, id), { force: true });

/**
 * The bytes of a held upload, read from disk as they are asked for, never held whole: what the api streams of an upload's content.
 * @param held The upload, as the service's `read` answers it.
 */
export const uploadBytes = (held: UploadHeld) => fs.createReadStream(held.path) as AsyncIterable<Uint8Array>;

/**
 * The text of a held upload, whole: what a program that reads a document handed over as an upload decodes.
 * @param held The upload, as the service's `read` answers it.
 */
export const uploadText = (held: UploadHeld) => fs.readFileSync(held.path, 'utf8');

/**
 * An upload's text and the mode of its file, as they stand; undefined where its bytes are not there.
 * @param home The store's root folder.
 * @param namespace The upload's namespace.
 * @param id The upload's id.
 */
export const keptText = (home: string, namespace: string, id: string) => {
  const file = uploadFile(home, namespace, id);
  if (!fs.existsSync(file)) return undefined;
  return { text: fs.readFileSync(file, 'utf8'), mode: fs.statSync(file).mode & 0o777 };
};

/**
 * An upload's bytes replaced whole by `text`, under the id it has.
 * @param home The store's root folder.
 * @param namespace The upload's namespace.
 * @param id The upload's id.
 * @param text What it holds from now on.
 * @param mode The mode its file keeps.
 */
export const textRewritten = (home: string, namespace: string, id: string, text: string, mode: number) =>
  writeWhole(uploadFile(home, namespace, id), text, { mode });
