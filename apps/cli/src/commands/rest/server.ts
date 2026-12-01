/**
 * The runners of the server's and the store's own reads (`objects`' `SERVER_READ_WORDS`): `server` and `capabilities`, each the api's
 * answer printed as YAML, or JSON with `--json` (`answered`).
 */
import type { Args } from 'objects';
import { answered } from '../answer.ts';
import { textArg } from '../requests.ts';

/** The place `args` name, as the endpoint's query takes it: the factory and the repository, each where given. */
const placeOf = (args: Args) => {
  const factory = textArg(args, 'factory');
  const repo = textArg(args, 'repo');
  return { ...(factory === undefined ? {} : { factory }), ...(repo === undefined ? {} : { repo }) };
};

/**
 * `nemia server [--include <parts>]`'s runner: the server's version, upgrades, store and milestones, the parts named or all four.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const server = (args: Args) => {
  const include = textArg(args, 'include');
  return answered('server', args, (c) => c.server.server({ query: include === undefined ? {} : { include } }));
};

/**
 * `nemia capabilities`' runner: what a step may be given, in the place named.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const capabilities = (args: Args) => answered('capabilities', args, (c) => c.server.capabilities({ query: placeOf(args) }));
