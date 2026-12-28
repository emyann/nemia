/**
 * What a watch of a list sends (`?watch=true`), one event per server-sent `message`, its data the JSON of `watchEventOf(item)`: an
 * object ADDED, MODIFIED or DELETED, or a BOOKMARK whose object is the list's kind carrying a `resourceVersion` alone, as Kubernetes'
 * watch says them. A watch keeps nothing between connections: a reconnect is sent the state whole again, each object ADDED, then a
 * BOOKMARK, so a reader takes ADDED as an upsert and the first BOOKMARK as the end of the initial state; one cut before that BOOKMARK
 * holds part of the state, and opens the watch again without `resourceVersion`. A watch asked a
 * `resourceVersion` (the last event's, a BOOKMARK's, or a list's `metadata`) is sent no state, only each change after it, so a reader
 * resumes where it stopped and loses no change: of a list of a kind the store watches, the objects that changed after that revision,
 * refused 410 where compaction removed it and 400 past the latest or for no version; of the Event lists, each line after that byte of
 * the feed.
 *
 * A watch that fails once its stream has begun sends one ERROR, whose object is the refusal's `Status`, and closes: nothing follows it. A
 * reader takes it as it takes the same refusal of the request, by its `code` and `reason`. A stream that closes with none was cut, by the
 * network or an api that stopped.
 *
 * A watch asked as a `Table` (`TABLE_ACCEPT`) sends `watchEventOf(Table)`, as Kubernetes does: each event's object is a `Table` of one row,
 * its object the metadata of what changed. The columns come with the first event that has them, and `columnDefinitions` is empty after, so
 * a reader keeps them. A row DELETED whose object is gone has its metadata and no cells, so a reader that prints it keeps the row it last
 * had. A run that could not be judged is a row with no object, sent in the first state alone. A BOOKMARK is the same, and
 * so is an ERROR: its Status, never a `Table`.
 */
import { Schema } from 'effect';
import { Status } from './api-errors.ts';
import { API_VERSION, ObjectMeta } from './meta.ts';

/** Any object of the package as a watch reads it: its `apiVersion`, `kind` and `metadata`, the rest of its keys kept as they are. */
export const WatchedObject = Schema.StructWithRest(
  Schema.Struct({ apiVersion: Schema.String, kind: Schema.String, metadata: ObjectMeta }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);
export type WatchedObject = typeof WatchedObject.Type;

/** A list of any kind as a watch reads it: its items, each a `WatchedObject`, the rest of its keys kept. */
export const AnyObjectList = Schema.StructWithRest(
  Schema.Struct({ apiVersion: Schema.String, kind: Schema.String, items: Schema.Array(WatchedObject) }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);
export type AnyObjectList = typeof AnyObjectList.Type;

/** A BOOKMARK's object: the list's kind and the `resourceVersion` every change up to which was sent. */
export const BookmarkObject = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION),
  kind: Schema.String,
  metadata: Schema.Struct({ resourceVersion: Schema.String }),
});

/**
 * One event of a watch whose objects are `item`: what happened to an object, a BOOKMARK, or the ERROR it ends with where it failed.
 * @param item The schema of the objects the watch is of.
 */
export const watchEventOf = <Item extends Schema.Constraint>(item: Item) =>
  Schema.Union([
    Schema.Struct({ type: Schema.Literals(['ADDED', 'MODIFIED', 'DELETED']), object: item }),
    Schema.Struct({ type: Schema.Literal('BOOKMARK'), object: BookmarkObject }),
    Schema.Struct({ type: Schema.Literal('ERROR'), object: Status }),
  ]);
