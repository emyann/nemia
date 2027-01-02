/**
 * The words of the reads of the server and the store that the board makes and no other verb linked: `server`. It
 * prints the api's answer as YAML, or as JSON with `--json`, and links the
 * one endpoint it reads, so the MCP port has its tool and Nemia's shell its allow. Pure.
 */
import type { CommandWords } from './command.ts';
import { answerSpec } from './commands-flags.ts';

/** `nemia server`: the server's version, upgrades, store, milestones and storage, each part asked by `--include`. */
export const SERVER_WORDS = {
  name: 'server',
  served: [{ endpoint: 'server.server' }],
  usage: '[--include <parts>] [--json]',
  help: [
    "the server's release, folders and progress: the release it runs and the",
    'newest it knows of (version),',
    "the release going back goes to and its last upgrade (upgrades), the store's",
    'folders of definitions and the lines that file a factory and turn Nemia on',
    '(store), how far the store is towards its first run that succeeded',
    '(milestones), and what the store takes on the disk, each part with what',
    'becomes of it (storage). --include <parts>: only those, comma-separated, all five',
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
          '--include takes the parts to read, comma-separated: version, upgrades, store, milestones, storage: nemia server --include version,store',
        twice: 'nemia server takes --include once: list the parts comma-separated.',
      },
    ],
  ),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** The group's words, in the order the help lists them. */
export const SERVER_READ_WORDS = [SERVER_WORDS] as const satisfies readonly CommandWords[];
