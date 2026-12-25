/**
 * A run's asks read beside its row (`ASKS_OF`), laid on the steps of its observed status (`stepsAsked`, pending-ask.ts).
 */
import { Option, Schema } from 'effect';
import type { Run as RunObject } from 'objects';
import { asksLaid } from './pending-ask.ts';

/** One ask as the JSON an `AskRead` decodes from: of its text only what says where it is laid. */
const ASK_JSON = `json_object('name', a.name, 'spent', a.spent, 'at', json_extract(a.doc, '$.at'),
  'loop', CASE WHEN json_type(a.doc, '$.merge') IS NOT NULL THEN json_extract(a.doc, '$.step') END,
  'gate', json_extract(a.doc, '$.merge.files.gate'))`;

/** What a run's record has filed of each step after its first try, as the JSON `AsksRead.filed` decodes from. */
const FILED_JSON = `(SELECT json_group_object(s.key, json_object('tries', COALESCE(json_array_length(s.value, '$.tries'), 0),
  'rounds', (SELECT COUNT(*) FROM json_each(s.value, '$.tries') AS t WHERE json_extract(t.value, '$.cause') = 'round')))
  FROM json_each(runs.doc, '$.steps') AS s)`;

/** The asks of the run at `runs` a read lays on its steps. */
const ASKS = `FROM run_asks AS a WHERE a.run = runs.name AND json_valid(a.doc)`;

/** The asks of a run going, with what its record has filed, as one text beside its row (`runs`): null for a run at rest or called off. */
export const ASKS_OF = `(CASE WHEN runs.open = 1 AND runs.cancelled IS NULL AND json_valid(runs.doc) AND EXISTS (SELECT 1 ${ASKS})
  THEN json_object('asks', json((SELECT json_group_array(${ASK_JSON}) ${ASKS})), 'filed', json(COALESCE(${FILED_JSON}, '{}'))) END) AS asks`;

const asksIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      asks: Schema.Array(
        Schema.Struct({
          name: Schema.String,
          spent: Schema.Finite,
          at: Schema.NullOr(Schema.String),
          loop: Schema.NullOr(Schema.String),
          gate: Schema.NullOr(Schema.String),
        }),
      ),
      filed: Schema.Record(Schema.String, Schema.Struct({ tries: Schema.Finite, rounds: Schema.Finite })),
    }),
  ),
);

/**
 * `steps` with each ask that still waits laid on its step: the steps themselves where the run holds none, or its asks do not read.
 * @param steps The steps as the run's observed status says them.
 * @param text What `ASKS_OF` answered beside the run's row.
 */
export const stepsAsked = (steps: RunObject['status']['steps'], text: string | null) => {
  const read = text === null ? Option.none() : asksIn(text);
  return Option.isNone(read) ? steps : asksLaid(steps, read.value);
};
