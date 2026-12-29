import { Option, Schema } from 'effect';
import { ACT_WORDS, fixLines, Status, type StatusReason, suggestionLine, type Typed } from 'objects';
import { stringify } from 'yaml';

/** The reasons this client gives a refusal of its own, which the api never answers: a read's bound passed, no daemon, two releases. */
const CLIENT_REASONS = ['Timeout', 'Unserved', 'ReleaseDiffers'] as const;

/**
 * One of `CLIENT_REASONS`.
 * @public
 */
export type ClientReason = (typeof CLIENT_REASONS)[number];

/** Why a refusal: the api's Status reason where it refused, or the client's own. */
type RefusedReason = StatusReason | ClientReason;

/**
 * A refusal this client says and exits with: its words name what to type next, and `code` is the exit code (2, a usage refusal).
 * Where the api refused, `status` is the Status it answered, which `-o json` or `-o yaml` prints as it is.
 */
export class Refused extends Error {
  readonly code: number;
  readonly status: Status | undefined;
  readonly reason: RefusedReason | undefined;
  /**
   * @param message What a person reads: what went wrong and what to type next.
   * @param code The exit code.
   * @param status The Status the api answered, where it refused.
   * @param reason Why, as a closed word: the Status's where one is given, else the client's own, else none.
   */
  constructor(message: string, code = 2, status?: Status, reason: RefusedReason | undefined = status?.reason) {
    super(message);
    this.name = 'Refused';
    this.code = code;
    this.status = status;
    this.reason = reason;
  }
}

/**
 * A Status said for a person: its message and reason, then a line for each cause, `<CauseCode> <field>`, what it suggests under it
 * (`suggestionLine`), then its ways out, each under its name with the commands to run (`fixLines`).
 * @param status What the api answered.
 * @param typed The command that was refused as it was typed, which a way out makes again whole; undefined where the caller holds none.
 */
export const statusWords = (status: Status, typed?: Typed) =>
  [
    `${status.message} (${status.reason})`,
    ...(status.details?.causes ?? []).flatMap((cause) => {
      const suggested = suggestionLine(cause);
      return [
        `  ${[cause.reason, cause.field].filter((part) => part !== undefined).join(' ')}`,
        ...(suggested === undefined ? [] : [`    ${suggested}`]),
      ];
    }),
    ...fixLines(ACT_WORDS, status.details?.remedies ?? [], typed),
  ].join('\n');

/**
 * What `run` answers, a refusal of the api it throws said again with the command as it was typed, so a way out that makes it again keeps
 * every argument given.
 * @param typed The command as it was typed.
 * @param run What asks the api.
 */
export async function refusedAsTyped<A>(typed: Typed, run: () => Promise<A>) {
  try {
    return await run();
  } catch (err) {
    if (!(err instanceof Refused) || err.status?.details?.remedies === undefined) throw err;
    const { status } = err;
    throw new Refused(
      err.message.replace(statusWords(status), () => statusWords(status, typed)),
      err.code,
      status,
      err.reason,
    );
  }
}

/**
 * `refused` said as `-o json` or `-o yaml` asks: the Status the api answered, whole, as its words; as it is where it holds none or
 * the output is another.
 * @param refused What the command refused with.
 * @param output How the command was asked to print: `json`, `yaml`, or another word.
 */
export const refusedAs = (refused: Refused, output: string) => {
  if (refused.status === undefined || (output !== 'json' && output !== 'yaml')) return refused;
  const said = output === 'json' ? JSON.stringify(refused.status, null, 2) : stringify(refused.status).trimEnd();
  return new Refused(said, refused.code, refused.status, refused.reason);
};

/**
 * The words of the Status in `text`, a response body, where it is one; else none.
 * @param text The body of a refused response.
 */
export const statusIn = (text: string) =>
  Option.match(Schema.decodeUnknownOption(Schema.fromJsonString(Status))(text), {
    onNone: () => undefined,
    onSome: (status) => statusWords(status),
  });
