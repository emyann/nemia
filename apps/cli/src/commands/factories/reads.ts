/**
 * The runners of a factory's reads that print the api's answer as it is: `factory commands` (`factories.commands`), `factory
 * permissions` (`factories.permissions`), `factory settings` (`factories.get`, its settings included) and `factory server sign-in`
 * (`mcpservers.signInState`), each as YAML, or JSON with `--json` (`answered`).
 */
import { Effect } from 'effect';
import type { Args } from 'objects';
import { answered } from '../answer.ts';
import { textArg } from '../requests.ts';

/**
 * `nemia factory commands <factory>`' runner: the commands the factory's steps run.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const factoryCommands = (args: Args) =>
  answered('factory commands', args, (c) => c.factories.commands({ params: { name: textArg(args, 'factory') ?? '' } }));

/**
 * `nemia factory permissions <factory>`' runner: the permission rules of the factory's settings files and what each step can reach.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const factoryPermissions = (args: Args) =>
  answered('factory permissions', args, (c) => c.factories.permissions({ params: { name: textArg(args, 'factory') ?? '' } }));

/**
 * `nemia factory settings <factory>`' runner: the settings the factory declares, their values and what reads each.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const factorySettings = (args: Args) =>
  answered('factory settings', args, (c) =>
    c.factories
      .get({ params: { name: textArg(args, 'factory') ?? '' }, query: { include: 'settings' } })
      .pipe(Effect.map(({ status }) => status.settings)),
  );

/**
 * `nemia factory server sign-in <factory> <server>`'s runner: where the sign-in of the factory's MCP server stands.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export const factoryServerSignIn = (args: Args) =>
  answered('factory server sign-in', args, (c) =>
    c.mcpservers.signInState({ params: { namespace: textArg(args, 'factory') ?? '', name: textArg(args, 'server') ?? '' } }),
  );
