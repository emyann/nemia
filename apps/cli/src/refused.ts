import { Option, Schema } from 'effect';
import { Status } from 'objects';
import { stringify } from 'yaml';

/**
 * A refusal this client says and exits with: its words name what to type next, and `code` is the exit code (2, a usage refusal).
 * Where the api refused, `status` is the Status it answered, which `-o json` or `-o yaml` prints as it is.
 */
export class Refused extends Error {
  readonly code: number;
  readonly status: Status | undefined;
  constructor(message: string, code = 2, status?: Status) {
    super(message);
    this.name = 'Refused';
    this.code = code;
    this.status = status;
  }
}

/**
 * A Status said for a person: its message and reason, then a line for each cause, `<CauseCode> <field>`.
 * @param status What the api answered.
 */
export const statusWords = (status: Status) =>
  [
    `${status.message} (${status.reason})`,
    ...(status.details?.causes ?? []).map((cause) => `  ${[cause.reason, cause.field].filter((part) => part !== undefined).join(' ')}`),
  ].join('\n');

/**
 * What a bin prints on stderr for `failed`: the Status itself, as JSON or YAML, where the refusal is the api's and `-o json` or `-o yaml`
 * was typed; else the words.
 * @param failed What the command failed with.
 * @param argv What was typed after the bin's name.
 */
export const refusedIn = (failed: unknown, argv: readonly string[]) => {
  if (!(failed instanceof Error)) return String(failed);
  if (!(failed instanceof Refused) || failed.status === undefined) return failed.message;
  const at = argv.findIndex((word) => word === '-o' || word === '--output');
  const typed = at >= 0 ? argv[at + 1] : argv.find((word) => word.startsWith('--output='))?.slice('--output='.length);
  const json = JSON.stringify(failed.status, null, 2);
  if (typed === 'json') return json;
  if (typed === 'yaml') return stringify(failed.status).trimEnd();
  return failed.message;
};

/**
 * The words of the Status in `text`, a response body, where it is one; else none.
 * @param text The body of a refused response.
 */
export const statusIn = (text: string) =>
  Option.match(Schema.decodeUnknownOption(Schema.fromJsonString(Status))(text), {
    onNone: () => undefined,
    onSome: statusWords,
  });
