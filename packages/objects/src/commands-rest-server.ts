/**
 * The words of the reads of the server and the store that the board makes and no other verb linked, `server`, and of the scan of what is
 * beside the store, `server scan`. Each prints the api's answer as YAML, or as JSON with `--json`, and links the
 * endpoints it calls, so the MCP port has its tools and Nemia's shell its allow. Pure.
 */
import type { CommandWords } from './command.ts';
import { answerSpec } from './commands-flags.ts';

/** `nemia server`: the server's version, upgrades, store, milestones, storage and scan, each part asked by `--include`. */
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
    '(milestones), what the store takes on the disk, each part with what',
    'becomes of it (storage), and the last scan of what is beside the store',
    '(scan: nemia server scan). --include <parts>: only those, comma-separated, all six',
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
          '--include takes the parts to read, comma-separated: version, upgrades, store, milestones, storage, scan: nemia server --include version,store',
        twice: 'nemia server takes --include once: list the parts comma-separated.',
      },
    ],
  ),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** `nemia server scan`: a scan of what Nemia fills outside the store, started, or with `--stop` the one that runs stopped. */
export const SERVER_SCAN_WORDS = {
  name: 'server scan',
  served: [{ endpoint: 'server.startScan' }, { endpoint: 'server.stopScan', as: 'server_scan_stop' }],
  usage: '[--stop] [--json]',
  help: [
    "size, in the background, what Nemia's work fills outside the store: each",
    "factory's volumes there, the runtime's own store where it is apart, and the",
    "command line's cache. It reads names and sizes, and writes nothing there. Your",
    "home folder is never walked whole, and a harness's own folder (~/.claude) only",
    'where a factory mounts it. One runs at a time, and typed again it says where',
    'that one is; nemia server --include scan follows it, and says what the last',
    'whole one found. --stop: stop the one that runs, and keep what the last whole',
    'one found; as YAML, --json: as JSON',
  ],
  spec: answerSpec(
    'server scan',
    '[--stop] [--json]',
    [],
    [{ flag: '--stop', kind: 'switch', key: 'stop', port: { tool: 'server_scan_stop' } }],
  ),
  writes: true,
  class: 'act',
} as const satisfies CommandWords;

/** The group's words, in the order the help lists them. */
export const SERVER_REST_WORDS = [SERVER_WORDS, SERVER_SCAN_WORDS] as const satisfies readonly CommandWords[];
