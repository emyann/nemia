/**
 * What a watch resumed from a revision asks of a run removed since: the namespace and labels its status record held, as a card's record
 * says its own (`cardHeld`). The change log keeps these two of a run and nothing else (`WAS_OF`, `src/keyspace/tables.store.ts`).
 */
import { Option, Schema } from 'effect';

/** What the change log keeps of a run: the namespace and labels of its status record's metadata. */
const metadataIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      metadata: Schema.Struct({ namespace: Schema.String, labels: Schema.Record(Schema.String, Schema.String) }),
    }),
  ),
);

/**
 * The namespace and labels of the run as its row's status held them, or null where the run had no status that read: what a
 * watch resumed from a revision asks of a run removed since, to know whether the watcher held it.
 * @param value What the change log kept of the run as of the revision asked.
 */
export const runHeld = (value: string) => {
  const record = metadataIn(value);
  return Option.isNone(record) ? null : record.value.metadata;
};
