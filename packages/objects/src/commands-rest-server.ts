/**
 * The words of the reads of the server and the store that the board makes and no other verb linked: `server` and `capabilities`. Each
 * prints the api's answer as YAML, or as JSON with `--json`, and links the
 * one endpoint it reads, so the MCP port has its tool and Nemia's shell its allow. Pure.
 */
import { CLI, type CommandWords, type Flag } from './command.ts';
import { answerSpec } from './commands-flags.ts';

/** `--factory` and `--repo`, the place a read is answered in, as the endpoint's query takes them. */
const placeFlags = (verb: string) =>
  [
    {
      flag: '--factory',
      kind: 'name',
      key: 'factory',
      takes: `--factory takes the factory the read is answered in: ${CLI} ${verb} --factory <factory>`,
      twice: `${CLI} ${verb} takes --factory once: one factory at a time.`,
    },
    {
      flag: '--repo',
      kind: 'text',
      key: 'repo',
      takes: `--repo takes the repository of that factory the read is answered in: ${CLI} ${verb} --repo <path>`,
      twice: `${CLI} ${verb} takes --repo once: one repository at a time.`,
    },
  ] as const satisfies readonly Flag[];

/** The usage of a read answered in a place. */
const PLACE_USAGE = '[--factory <factory>] [--repo <path>] [--json]';

/** The words of a read answered in a place: `--factory`, `--repo` and `--json`. */
const placeSpec = (verb: string) => answerSpec(verb, PLACE_USAGE, [], placeFlags(verb));

/** `nemia capabilities`: what a factory's steps may be given, in a place. */
export const CAPABILITIES_WORDS = {
  name: 'capabilities',
  served: [{ endpoint: 'server.capabilities' }],
  usage: PLACE_USAGE,
  help: ['the harnesses, models, skills and servers a step may be given, as', 'YAML, in a factory or a repository of it; --json: as JSON'],
  spec: placeSpec('capabilities'),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** `nemia server`: the server's version, upgrades, store and milestones, each part asked by `--include`. */
export const SERVER_WORDS = {
  name: 'server',
  served: [{ endpoint: 'server.server' }],
  usage: '[--include <parts>] [--json]',
  help: [
    'the server: the release it runs and the newest it knows of (version),',
    "the release going back goes to and its last upgrade (upgrades), the store's",
    'folders of definitions and the lines that file a factory and turn Nemia on',
    '(store), and how far the store is towards its first run that succeeded',
    '(milestones). --include <parts>: only those, comma-separated, all four',
    "where none; as YAML, --json: as JSON. nemia version is this machine's",
  ],
  spec: answerSpec(
    'server',
    '[--include <parts>] [--json]',
    [],
    [
      {
        flag: '--include',
        kind: 'text',
        key: 'include',
        takes:
          '--include takes the parts to read, comma-separated: version, upgrades, store, milestones: nemia server --include version,store',
        twice: 'nemia server takes --include once: list the parts comma-separated.',
      },
    ],
  ),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** The group's words, in the order the help lists them. */
export const SERVER_READ_WORDS = [SERVER_WORDS, CAPABILITIES_WORDS] as const satisfies readonly CommandWords[];
