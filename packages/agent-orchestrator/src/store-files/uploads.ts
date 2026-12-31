/**
 * The words of an upload, a File a person sends or a proposal holds: its id's shape, the namespaces the store keeps uploads under, its key
 * in the keyspace, the columns of its row, and what one begun, held or pointed to is. Pure.
 */
import { FILE_ID_PREFIX, type FileObject, type FilePointer } from 'objects';
import { FACTORY_NAME } from '../factory/factory.ts';

/** An upload's id: the prefix, then 32 hexadecimal digits of a random number, so no id is guessed from another. */
export const UPLOAD_ID = new RegExp(`^${FILE_ID_PREFIX}[0-9a-f]{32}$`);

/** Every upload's id written anywhere in a text, as the prune finds a card's: the prefix, then 32 hexadecimal digits. */
export const UPLOAD_IDS = new RegExp(`${FILE_ID_PREFIX}[0-9a-f]{32}`, 'g');

/**
 * The namespace's name as the store keeps it: `default`, or a factory's.
 * @param namespace The name asked.
 */
export const namespaceKept = (namespace: string) => namespace === 'default' || FACTORY_NAME.test(namespace);

/**
 * The key of an upload in the keyspace, what a record that points to it names in its write's `points`.
 * @param namespace The upload's namespace, a factory's name or `default`.
 * @param id The upload's id.
 */
export const uploadKey = (namespace: string, id: string) => `/registry/files/${namespace}/${id}`;

/**
 * An upload's columns in the `files` table, other than its place: what a write of its row sets.
 * @param file The upload's file object.
 */
export const uploadColumns = (file: FileObject) => ({
  digest: file.digest,
  size: file.size,
  created_at: file.createdAt,
  doc: JSON.stringify(file),
});

/**
 * An upload begun: its id, the bytes written to its part as they come (`write`), its part closed once they have all come (`close`), and
 * the digest of what was written (`digest`), read once it is closed.
 */
export type UploadBegun = {
  readonly id: string;
  readonly write: (chunk: Uint8Array) => void;
  readonly close: () => void;
  readonly digest: () => string;
};

/** An upload kept, and the path of its bytes. */
export type UploadHeld = { readonly file: FileObject; readonly path: string };

/** An upload as a record names it: its key in the keyspace, and its pointer. */
export type UploadPointed = { readonly key: string; readonly pointer: FilePointer };
