/**
 * What a watch writes on its stream (`watch.ts`): each event as its frame, the JSON of its Schema's encoding (`watchEventOf`, `objects`).
 * A watch of a list's objects writes the object. One asked as a `Table` writes, as Kubernetes does, a `Table` of one row: the object's
 * cells and metadata, the columns on the first event that has them and none after, and, of an object whose record is gone, its metadata
 * with no cells. A BOOKMARK is the same in both, and so is the ERROR a watch that failed ends with, a Status. One framer (`framer`) is
 * made for each stream, since what was sent once is the stream's.
 */
import { Schema } from 'effect';
import { feedCursorText } from 'agent-orchestrator';
import { API_VERSION, type PartialObjectMetadata, type Status, type Table, type WatchedObject, watchEventOf } from 'objects';
import type { RowSeen, Seen } from './pages.ts';

/** One event of a watch, encoded by the package's Schema. */
const WatchEvent = watchEventOf(Schema.Unknown);

/** What happened to an object: an event's type but BOOKMARK and ERROR, which are of no object. */
type Change = Exclude<(typeof WatchEvent.Type)['type'], 'BOOKMARK' | 'ERROR'>;

/** The frames of one stream. */
export type Framer = ReturnType<typeof framer>;

/**
 * An event as its frame: the JSON of its Schema's encoding, an unnamed message with no id, as HttpApi's `StreamSse` writes it.
 * @param event The watch's event.
 */
export const frameOf = (event: typeof WatchEvent.Type) => ({ data: JSON.stringify(Schema.encodeSync(WatchEvent)(event)) });

/**
 * The BOOKMARK of a list of `kind` read at `version`.
 * @param kind The kind of the list's objects.
 * @param version A revision of the keyspace, or the cursor of a row of the feed.
 */
export const bookmarkOf = (kind: string, version: string) =>
  frameOf({ type: 'BOOKMARK', object: { apiVersion: API_VERSION, kind, metadata: { resourceVersion: version } } });

/**
 * The BOOKMARK of a list of `kind` read at the feed's row `id`.
 * @param kind The kind of the list's objects.
 * @param id The id of the row.
 */
export const feedBookmarkOf = (kind: string, id: number) => bookmarkOf(kind, feedCursorText(id));

/**
 * The ERROR a watch that failed ends with, whatever form it was asked in.
 * @param status The Status of what it failed with.
 */
export const errorFrameOf = (status: Status) => frameOf({ type: 'ERROR', object: status });

/** A `Table` of the one row `row`. */
const tableOf = (columnDefinitions: Table['columnDefinitions'], row: Table['rows'][number]) =>
  ({ kind: 'Table', apiVersion: 'meta.k8s.io/v1', metadata: {}, columnDefinitions, rows: [row] }) satisfies Table;

/**
 * The frames of one stream, written in the order they are made: `changed`, an object the list holds, or held, as the object or, where it
 * was read with its row, as that row; `gone`, an object removed with its record, known by its metadata alone; and `unnamed`, a row of no
 * object (a run that could not be judged), which only a `Table` holds.
 * @param table Whether the watch is asked as a `Table`.
 */
export const framer = (table: boolean) => {
  let columned = false;
  const columnsOnce = ({ columns }: RowSeen) => {
    if (columned) return [];
    columned = columns.length > 0;
    return columns;
  };
  return {
    changed: (type: Change, { object, row }: Seen) =>
      frameOf({ type, object: row === undefined ? object : tableOf(columnsOnce(row), { cells: row.cells, object }) }),
    gone: (object: WatchedObject) => {
      const partial = {
        kind: 'PartialObjectMetadata',
        apiVersion: 'meta.k8s.io/v1',
        metadata: object.metadata,
      } satisfies PartialObjectMetadata;
      return frameOf({ type: 'DELETED', object: table ? tableOf([], { cells: [], object: partial }) : object });
    },
    unnamed: (row: RowSeen) => frameOf({ type: 'ADDED', object: tableOf(columnsOnce(row), { cells: row.cells }) }),
  };
};
