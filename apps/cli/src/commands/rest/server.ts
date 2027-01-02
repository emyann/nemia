/**
 * The runners of the server's and the store's own reads (`objects`' `SERVER_REST_WORDS`): `server`, and `server scan`, which starts the
 * scan of what is beside the store or stops it; each the api's answer printed as YAML, or JSON with `--json` (`answered`).
 */
import type { Args } from 'objects';
import { answered } from '../answer.ts';
import { switchArg, textArg } from '../requests.ts';

/**
 * `nemia server [--include <parts>]`'s runner: the server's version, upgrades, store, milestones, storage and
 * scan, the parts named or all six.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const server = (args: Args) => {
  const include = textArg(args, 'include');
  return answered('server', args, (c) => c.server.server({ query: include === undefined ? {} : { include } }));
};

/**
 * `nemia server scan [--stop]`'s runner: a scan of what Nemia fills outside the store started, or the one that runs stopped.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const serverScan = (args: Args) =>
  answered('server scan', args, (c) => (switchArg(args, 'stop') ? c.server.stopScan() : c.server.startScan()));
