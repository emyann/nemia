/**
 * A factory's access mode is a row of the `access` table, named for the factory (`accessKey`), whose value is the text of what the person's
 * `nemia access` wrote: `{"mode":"refuse"}`, read by `accessOf` and written by `accessText`; a factory at `record` has no record. The
 * Factory door's records layer holds the record.
 *
 * Beneath the verbs, beside `record.store.ts`, the one store file it imports.
 */
import { Option, Result, Schema } from 'effect';
import { ACCESS_MODES, type AccessMode } from 'objects';
import { firstRefusal } from '../../record/record.store.ts';
import { Invalid } from '../../refusal/refusal.ts';
import { accessKey } from './factory-keys.ts';

/** A factory's access record: the mode it names; a key it does not name is read past. */
const AccessSchema = Schema.StructWithRest(Schema.Struct({ mode: Schema.Literals(ACCESS_MODES) }), [
  Schema.Record(Schema.String, Schema.Unknown),
]);

/**
 * The mode a factory's record `text` holds: `record` where there is none. Refused (`Invalid`), naming the record, its first wrong field and
 * the command that writes it again, where it does not read.
 * @param text What the factory's access record holds, or undefined where there is none.
 * @param name The factory's name.
 */
export function accessOf(text: string | undefined, name: string) {
  if (text === undefined) return 'record' satisfies AccessMode;
  const where = accessKey(name);
  const fix = `set its mode again with nemia access ${name} record`;
  const json = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text);
  if (Option.isNone(json)) throw new Invalid({ message: `${where} is not JSON: ${fix}.`, details: { kind: 'Factory', name } });
  const read = Schema.decodeUnknownResult(AccessSchema)(json.value);
  if (Result.isFailure(read)) {
    const { path: at, words } = firstRefusal(AccessSchema, json.value);
    throw new Invalid({
      message: `${where}: ${at.length ? `its ${at.join('.')} ` : ''}${words}: ${fix}.`,
      details: {
        kind: 'Factory',
        name,
        ...(at.length ? { causes: [{ reason: 'FieldValueInvalid', field: at.join('.') }] } : {}),
      },
    });
  }
  return read.success.mode;
}

/**
 * The text of an access record, or undefined where the mode is `record`, which has no record.
 * @param mode The mode to write.
 */
export const accessText = (mode: AccessMode) => (mode === 'record' ? undefined : `${JSON.stringify({ mode })}\n`);
