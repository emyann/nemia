/**
 * The words of a factory's parts in its namespace that stay commands of their own: where the sign-in of a factory's MCP server stands
 * (`nemia factory server sign-in`). The parts are objects of the `Api`, read with `nemia get`, written with `nemia apply` and taken
 * back with `nemia delete`: a Hire, a Schedule, a Trigger, an McpServer. Pure.
 */
import { type CommandWords } from './command.ts';
import { answerSpec } from './commands-flags.ts';

/** What `factory server sign-in` takes. */
const SIGN_IN_USAGE = '<factory> <server> [--json]';

/** `nemia factory server sign-in <factory> <server>`: where the sign-in of a factory's MCP server stands. */
export const FACTORY_SERVER_SIGN_IN_WORDS = {
  name: 'factory server sign-in',
  served: [{ endpoint: 'mcpservers.signInState' }],
  usage: SIGN_IN_USAGE,
  help: ["where the sign-in of a factory's MCP server stands, as YAML;", '--json: as JSON'],
  spec: answerSpec('factory server sign-in', SIGN_IN_USAGE, ['factory', 'server'], [], {
    factory: { keys: ['namespace'] },
    server: { keys: ['name'] },
  }),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;
