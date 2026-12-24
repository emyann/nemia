/**
 * The runner of `nemia bare`: whether the store's sessions may run with no wall, read (`server.wall`), allowed (`server.allowBare`) and
 * taken back (`server.disallowBare`), each answering how the machine stands then.
 */
import { type Args, BARE_WORDS, type Wall } from 'objects';
import { asked } from '../../objects.ts';
import { said, textArg } from '../requests.ts';

/** Who allowed bare and since when, and why where they said. */
const allowedWords = ({ at, by, why }: NonNullable<Wall['bare']>) => `${by} allowed it ${at}${why ? `: ${why}` : ''}`;

/**
 * Each command that mends a machine that cannot wall, with what it does, one of several lines from the margin, so it pastes as it is.
 * @param fixes The commands, as the api answers them.
 */
export const wallFixLines = (fixes: Wall['fixes']) =>
  fixes.map((f) => (f.command.includes('\n') ? `   ${f.message}:\n${f.command}` : `   ${f.message}: ${f.command}`));

/**
 * What `nemia bare` prints of the api's answer: how the machine stands and what follows for its sessions, then why it cannot wall and each
 * command that mends it (`wallFixLines`).
 */
export const bareLines = ({ state, message, fixes, bare }: Wall) => {
  if (state === 'walls')
    return [
      'this machine walls its sessions: each reads and writes its own folders alone',
      ...(bare === null
        ? []
        : [`${allowedWords(bare)}; it changes nothing here, since the wall is always used: nemia bare off takes it back`]),
    ];
  return [
    bare === null
      ? 'no session starts: this machine cannot wall one, and nobody allowed them to run with no wall'
      : `sessions run with no wall: ${allowedWords(bare)}; nemia bare off takes it back`,
    `   ${message}`,
    ...wallFixLines(fixes),
    ...(bare === null ? ['   or let every session of this store run with no wall: nemia bare allow'] : []),
  ];
};

/**
 * `nemia bare [allow [--why "<words>"] | off]`.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function bare(args: Args) {
  const set = textArg(args, 'set');
  const why = textArg(args, 'why');
  const { name } = BARE_WORDS;
  const wall =
    set === 'allow'
      ? await asked(name, (c) => c.server.allowBare({ payload: why === undefined ? {} : { why } }))
      : set === 'off'
        ? await asked(name, (c) => c.server.disallowBare())
        : await asked(name, (c) => c.server.wall());
  said(bareLines(wall));
  return 0;
}
