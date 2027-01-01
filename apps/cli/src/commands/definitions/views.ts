/**
 * `nemia views preview`: the files it is given, each read here and sent as its JSON, never as a path; what the api answers of them printed,
 * each refusal on a line with its place, and exit 1 where there is one.
 */
import { Option, Schema } from 'effect';
import type { Args, ViewPreview } from 'objects';
import { asked } from '../../objects.ts';
import { Refused } from '../../refused.ts';
import { answerLines } from '../answer.ts';
import { said, switchArg, textArg } from '../requests.ts';
import { wordsRead } from './sent.ts';

const NAME = 'views preview';

const objectIn = Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.Unknown));

/** The JSON object the file typed as `--<key>` holds, undefined where none was typed; refused, exit 2, where it holds none. */
function objectRead(args: Args, key: 'schema' | 'view' | 'output') {
  const file = textArg(args, key);
  if (file === undefined) return undefined;
  const words = wordsRead(file, NAME);
  const from = file === '-' ? 'stdin' : file;
  let held: unknown;
  try {
    held = JSON.parse(words);
  } catch (err) {
    throw new Refused(`nemia ${NAME} --${key}: ${from} is not JSON: ${err instanceof Error ? err.message : String(err)}. Mend it.`);
  }
  return Option.getOrThrowWith(
    objectIn(held),
    () => new Refused(`nemia ${NAME} --${key}: ${from} holds no JSON object. Write one: { … }.`),
  );
}

/** A refusal as a line: the part it is of, its place in it, and what to change. */
const refusalLine = ({ of, node, message }: ViewPreview['refusals'][number]) => `${of}${node === null ? '' : ` ${node}`}: ${message}`;

/**
 * `nemia views preview --schema <file> [--view <file>] [--gate] [--output <file>] [--json]`.
 * @param args The words typed after the command's name, parsed against its words.
 */
export async function viewsPreview(args: Args) {
  const schema = objectRead(args, 'schema') ?? {};
  const view = objectRead(args, 'view');
  const output = objectRead(args, 'output');
  const payload = {
    schema,
    use: switchArg(args, 'gate') ? ('gate' as const) : ('closeout' as const),
    ...(view === undefined ? {} : { view }),
    ...(output === undefined ? {} : { output }),
  };
  const answer = await asked(NAME, (c) => c.views.preview({ payload }));
  const refused = answer.refusals.length > 0;
  const json = switchArg(args, 'json');
  said(refused && !json ? answer.refusals.map(refusalLine) : answerLines(answer, json));
  return refused ? 1 : 0;
}
