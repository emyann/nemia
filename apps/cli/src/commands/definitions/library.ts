/**
 * `nemia agents run`, a try of an agent of the user library on a short brief, whose run the daemon's next pass files. The place typed is
 * `user`, the library, in no namespace: any other is refused, exit 2, naming the command.
 */
import { AGENTS_RUN_WORDS, type Args } from 'objects';
import { asked } from '../../objects.ts';
import { Refused } from '../../refused.ts';
import { said, textArg } from '../requests.ts';

/** The name `args` names in the user library; refused, naming `command` typed with `user`, for any other place. */
const libraryNamed = (args: Args, command: string) => {
  const from = textArg(args, 'from');
  const name = textArg(args, 'name') ?? '';
  if (from === 'user') return name;
  throw new Refused(`nemia ${command} reaches the user library alone, not ${from ?? 'nothing'}: nemia ${command} user ${name || '<name>'}`);
};

/**
 * `nemia agents run user <name> --brief <words>`'s runner: the try started, and where to follow it.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function agentsRun(args: Args) {
  const name = libraryNamed(args, AGENTS_RUN_WORDS.name);
  const brief = textArg(args, 'brief') ?? '';
  const { id } = await asked(AGENTS_RUN_WORDS.name, (c) => c.agents.tryLibrary({ params: { name }, payload: { brief } }));
  said([`${id}  a try of ${name} started: nemia get runs shows how it goes, and its page on the board`]);
  return 0;
}
