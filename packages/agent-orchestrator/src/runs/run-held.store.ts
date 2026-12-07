/**
 * What a watch resumed from a revision asks of a run removed since: the namespace and labels its status record held, as a card's record
 * says its own (`cardHeld`).
 */
import { Option, Schema } from 'effect';

/** A run's status record as its value reads, its metadata's namespace and labels alone. */
const metadataIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      metadata: Schema.Struct({ namespace: Schema.String, labels: Schema.Record(Schema.String, Schema.String) }),
    }),
  ),
);

/**
 * The namespace and labels of the run as its status record's value held them, or null where the value is no record that reads: what a
 * watch resumed from a revision asks of a run removed since, to know whether the watcher held it.
 * @param value The value of the run's status record (`/registry/runstatus/<id>`) as of the revision asked.
 */
export const runHeld = (value: string) => {
  const record = metadataIn(value);
  return Option.isNone(record) ? null : record.value.metadata;
};
