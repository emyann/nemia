/**
 * A JSON file of the store read and judged by a Schema, the one reader of the library's files and of a factory's skill list.
 */
import fs from 'node:fs';
import { Option, Result, Schema } from 'effect';
import { firstRefusal } from '../record/record.store.ts';
import { Invalid } from '../refusal/refusal.ts';

/**
 * The JSON of `file` decoded by `schema`, or undefined where the file is not there. Refused (`Invalid`), naming the file, its first wrong
 * field and `fix`, where it does not read.
 */
export function readJson<S extends Schema.ConstraintDecoder<unknown>>(file: string, schema: S, fix: string) {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  const json = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text);
  if (Option.isNone(json)) throw new Invalid({ message: `${file} is not JSON: ${fix}.` });
  const raw = json.value;
  const read = Schema.decodeUnknownResult(schema)(raw);
  if (Result.isFailure(read)) {
    const { path: at, words } = firstRefusal(schema, raw);
    throw new Invalid({ message: `${file}: ${at.length ? `its ${at.join('.')} ` : ''}${words}: ${fix}.` });
  }
  return read.success;
}
