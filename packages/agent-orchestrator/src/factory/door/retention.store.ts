/**
 * How long a factory's finished runs keep their folders, where it does not follow the server: a row of the `retention` table, named for
 * the factory (`retentionKey`), whose value is the text of the days a person set, `{"succeeded":1}`, read by `ownDaysOf` and written by
 * `ownDaysText`; a factory that set none has no row. The Factory door's records layer holds it.
 */
import { Option, Schema } from 'effect';
import { NEVER_DAYS } from 'objects';
import { followServerFixes } from '../../fixes/index.ts';
import { Invalid } from '../../refusal/refusal.ts';
import { retentionKey } from './factory-keys.ts';

const Days = Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: NEVER_DAYS })));

/** The days a factory set, by clock: one left out follows the server's. */
const OwnDaysSchema = Schema.Struct({ succeeded: Days, failed: Days, transcripts: Days });
export type OwnDays = typeof OwnDaysSchema.Type;

/**
 * The days a factory's row `text` holds, none where there is no row. Refused (`Invalid`), naming the command that writes it again, where it
 * does not read: a value taken for none would remove what it keeps.
 * @param text What the factory's row holds, or undefined where there is none.
 * @param name The factory's name.
 */
export function ownDaysOf(text: string | undefined, name: string) {
  if (text === undefined) return {} satisfies OwnDays as OwnDays;
  const read = Schema.decodeUnknownOption(Schema.fromJsonString(OwnDaysSchema))(text);
  if (Option.isSome(read)) return read.value;
  throw new Invalid({
    message: `${retentionKey(name)} does not read as days from 0: nothing its runs left is removed until they are set again.`,
    details: {
      kind: 'Factory',
      name,
      causes: [{ reason: 'FieldValueInvalid', field: 'retention' }],
      remedies: followServerFixes(name),
    },
  });
}

/**
 * The text of a factory's row, or undefined where it sets no day, which has none.
 * @param days The days it sets, by clock.
 */
export const ownDaysText = (days: OwnDays) => (Object.keys(days).length === 0 ? undefined : `${JSON.stringify(days)}\n`);
