/**
 * The runners of the server's and the store's own reads (`objects`' `SERVER_READ_WORDS`): `server`, the api's
 * answer printed as YAML, or JSON with `--json` (`answered`).
 */
import type { Args } from 'objects';
import { answered } from '../answer.ts';
import { textArg } from '../requests.ts';

/**
 * `nemia server [--include <parts>]`'s runner: the server's version, upgrades, store, milestones and storage, the parts named or all five.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const server = (args: Args) => {
  const include = textArg(args, 'include');
  return answered('server', args, (c) => c.server.server({ query: include === undefined ? {} : { include } }));
};
