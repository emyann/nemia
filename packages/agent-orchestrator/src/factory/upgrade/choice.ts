/**
 * The person's choice for one conflict of an upgrade, as `nemia factory resolve` is given it (`choiceOf`): a side, both sides where the
 * merge offers them, or a text of their own, which the caller reads a `--file` for. Both is kept as the text it composes, so what is
 * recorded, merged and proposed is a text like any other. Refused, each with its ways out, where it is no choice the conflict takes. Pure.
 */
import type { Args } from '../../command/command.ts';
import { chooseFixes } from '../../fixes/index.ts';
import { Invalid } from '../../refusal/refusal.ts';
import { bothText, type Choice, type Conflict } from './merge.ts';
import { textOf } from './words-given.ts';

/** The ways `nemia factory resolve` may settle `conflict`, by their flags: `both` only where the merge offers it. */
const waysOf = (conflict: Conflict) =>
  (conflict.both === undefined ? ['ours', 'theirs', 'file'] : ['ours', 'theirs', 'both', 'file']) satisfies Parameters<
    typeof chooseFixes
  >[2];

/** The text that takes both sides of `conflict`, refused where the merge offers none (`Invalid`, naming the choices there are). */
function bothOf(factory: string, conflict: Conflict) {
  const text = bothText(conflict);
  if (text !== undefined) return text;
  const ways = waysOf(conflict);
  throw new Invalid({
    message: `${conflict.at} does not take --both, which needs a side that reworded the base's lines and another that still holds them once. Choose one of ${ways.map((way) => (way === 'file' ? '--file <path>' : `--${way}`)).join(', ')}. Nothing was resolved.`,
    details: {
      kind: 'Factory',
      name: factory,
      causes: [{ reason: 'FieldValueInvalid', field: 'both' }],
      remedies: chooseFixes(factory, [conflict.at], ways),
    },
  });
}

/**
 * The person's choice the resolve `args` give for `conflict`: ours, theirs, both as the text they compose (`bothOf`), the words of
 * `text` — what the api is sent — or the text of `--file`, as `read` reads it; none of them refused as the command line
 * refuses it (`Invalid`).
 * @param args The words the choice was asked with.
 * @param conflict The conflict it is for, its three sides whole.
 * @param read What reads the file `--file` names, or refuses it.
 */
export function choiceOf(args: Args, conflict: Conflict, read: (file: string) => string) {
  if (args.ours === true) return 'ours' satisfies Choice as Choice;
  if (args.theirs === true) return 'theirs' satisfies Choice as Choice;
  if (args.both === true) return { text: bothOf(textOf(args, 'factory') ?? '', conflict) } satisfies Choice as Choice;
  const text = textOf(args, 'text');
  if (text !== undefined) return { text } satisfies Choice as Choice;
  const file = textOf(args, 'file');
  if (file === undefined) {
    const name = textOf(args, 'factory') ?? '';
    throw new Invalid({
      message:
        "A choice is your side, the template's, both where the preview offers it, or a text, and this gives none. Nothing was resolved.",
      details: {
        kind: 'Factory',
        name,
        causes: [{ reason: 'FieldValueRequired', field: 'choice' }],
        remedies: chooseFixes(name, [conflict.at], waysOf(conflict)),
      },
    });
  }
  return { text: read(file) } satisfies Choice as Choice;
}
