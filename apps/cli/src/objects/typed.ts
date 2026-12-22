/**
 * What a general verb or a verb on proposals was typed, read by its words in `objects` (`GET_WORDS`, `DELETE_WORDS` and the rest): the
 * same spec the help, the MCP port's rule and an agent's skill read, so an option it does not declare is refused here.
 */
import type { Args, CommandWords } from 'objects';
import { parsed } from '../commands/commanded.ts';
import { Refused } from '../refused.ts';

/**
 * The arguments `args` say, parsed by the spec of `words` and passed by its `check`; undefined where they ask for help, its `manual`
 * then given to `print`. Throws the refusal of what the verb does not take, exit 2.
 * @param words The verb's words, whose spec, `check` and `manual` are read.
 * @param args The words typed after the verb.
 * @param print Where the manual is written: this process's stdout where it is left out.
 */
export function typedOf(
  words: Pick<CommandWords, 'spec' | 'check'> & { readonly manual: string },
  args: readonly string[],
  print: (text: string) => unknown = (text) => process.stdout.write(text),
) {
  const typed = args.includes('--help') || args.includes('-h') ? undefined : parsed(words.spec, args);
  if (typed === undefined) {
    print(`${words.manual}\n`);
    return undefined;
  }
  const wrong = words.check?.(typed);
  if (wrong) throw new Refused(wrong);
  return typed satisfies Args;
}
