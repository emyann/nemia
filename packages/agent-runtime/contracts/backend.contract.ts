/**
 * Where a session runs, judged (agent-runtime, src/harness/backend.ts): what a backend does with each word a session's start asks of it.
 * A backend is the runtime's, never a task's: the engine is built with one (the host's, `hostBackend`), and every local spawn, the
 * detached worker's (Codex, a command, a Claude Code job) and the attached holder's (Claude Code through the SDK's
 * `spawnClaudeCodeProcess`), asks it before it writes a run file.
 *
 * A spawn's request is read as the words it asks (`Asked`, by `askedOf`): a memory limit, a read-only mount, a writable mount, secrets
 * laid in its environment, credentials on disk (a remote MCP server's token file, a harness folder), and one network word, `open` or
 * `none`. A backend says of each word how it holds it (`Holds`):
 *
 * - `walled`: the system enforces it for every process the session starts (a cgroup's memory limit; a wall's read-only bind);
 * - `unwalled`: the session gets it, but nothing below the harness holds it (the host's read-only mount, held by the harness's own
 *   deny rule alone, or its open network);
 * - `refused`: the backend cannot give it, so the session is not started (fail closed), with the words the backend says for that word.
 *
 * - `placementOf`: whether a request is placed, or refused on the first word it asks, in the order `AskedWord` lists them, that its backend refuses.
 * - `wallsOf`: whether a backend walls its sessions — the machine need "this machine walls its sessions" — which holds exactly when it
 *   leaves no word `unwalled`.
 *
 * The words a refusal says are the backend's (`BackendDeclaration.refusals`), never the decision's: the laws speak of which word.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a session may ask of the network: all of it (`open`, today's, the default), or nothing past the machine (`none`). */
export type NetworkWord = 'open' | 'none';

/** One word a session's start asks of where it runs. */
export type AskedWord = 'memoryLimit' | 'readOnlyMount' | 'writableMount' | 'secretEnv' | 'credentials' | 'networkOpen' | 'networkNone';

/** How a backend holds one word: enforced by the system, given with nothing below the harness to hold it, or not given at all. */
export type Hold = 'walled' | 'unwalled' | 'refused';

/** How a backend holds each word it can be asked. */
export type Holds = {
  readonly memoryLimit: Hold;
  readonly readOnlyMount: Hold;
  readonly writableMount: Hold;
  readonly secretEnv: Hold;
  readonly credentials: Hold;
  readonly networkOpen: Hold;
  readonly networkNone: Hold;
};

/** Which words one request asks: exactly one of the two network words. */
export type Asked = {
  readonly memoryLimit: boolean;
  readonly readOnlyMount: boolean;
  readonly writableMount: boolean;
  readonly secretEnv: boolean;
  readonly credentials: boolean;
  readonly networkOpen: boolean;
  readonly networkNone: boolean;
};

/** A request placed on its backend, or refused on one word it asks. */
export type Placement = { readonly kind: 'placed' } | { readonly kind: 'refused'; readonly word: AskedWord };

/** Whether `asked` asks `word` and `holds` refuses it. */
const refusedHere = (asked: Asked, holds: Holds, word: AskedWord) =>
  word === 'memoryLimit'
    ? asked.memoryLimit && holds.memoryLimit === 'refused'
    : word === 'readOnlyMount'
      ? asked.readOnlyMount && holds.readOnlyMount === 'refused'
      : word === 'writableMount'
        ? asked.writableMount && holds.writableMount === 'refused'
        : word === 'secretEnv'
          ? asked.secretEnv && holds.secretEnv === 'refused'
          : word === 'credentials'
            ? asked.credentials && holds.credentials === 'refused'
            : word === 'networkOpen'
              ? asked.networkOpen && holds.networkOpen === 'refused'
              : asked.networkNone && holds.networkNone === 'refused';

/** The first word, in the order `AskedWord` lists them, that `asked` asks and `holds` refuses; undefined where none is. */
const firstRefused = (asked: Asked, holds: Holds): AskedWord | undefined =>
  refusedHere(asked, holds, 'memoryLimit')
    ? 'memoryLimit'
    : refusedHere(asked, holds, 'readOnlyMount')
      ? 'readOnlyMount'
      : refusedHere(asked, holds, 'writableMount')
        ? 'writableMount'
        : refusedHere(asked, holds, 'secretEnv')
          ? 'secretEnv'
          : refusedHere(asked, holds, 'credentials')
            ? 'credentials'
            : refusedHere(asked, holds, 'networkOpen')
              ? 'networkOpen'
              : refusedHere(asked, holds, 'networkNone')
                ? 'networkNone'
                : undefined;

/** Whether `holds` leaves any word to the harness alone. */
const anyUnwalled = (holds: Holds) =>
  holds.memoryLimit === 'unwalled' ||
  holds.readOnlyMount === 'unwalled' ||
  holds.writableMount === 'unwalled' ||
  holds.secretEnv === 'unwalled' ||
  holds.credentials === 'unwalled' ||
  holds.networkOpen === 'unwalled' ||
  holds.networkNone === 'unwalled';

const placementOfSpec = spec<(asked: Asked, holds: Holds) => Placement>({
  requires: ({ input: [asked] }) => asked.networkOpen !== asked.networkNone,
  ensures: {
    refusedWhenAWordAskedIsRefused: {
      description: 'A session that asks a word its backend refuses is not started: nothing runs unwalled in its place (fail closed)',
      condition: ({ input: [asked, holds], output }) => (firstRefused(asked, holds) !== undefined ? output.kind === 'refused' : true),
    },
    placedWhenNothingAskedIsRefused: {
      description: 'A session whose every asked word its backend gives, walled or not, is placed',
      condition: ({ input: [asked, holds], output }) => (firstRefused(asked, holds) === undefined ? output.kind === 'placed' : true),
    },
    refusalNamesAWordAskedAndRefused: {
      description: 'A refusal names a word the session asked and its backend refuses, never one it did not ask',
      condition: ({ input: [asked, holds], output }) => (output.kind === 'refused' ? refusedHere(asked, holds, output.word) : true),
    },
    refusalNamesTheFirstInOrder: {
      description: 'Of several refused words, the refusal names the first in the order `AskedWord` lists them, so the same request is refused in the same words',
      condition: ({ input: [asked, holds], output }) => (output.kind === 'refused' ? output.word === firstRefused(asked, holds) : true),
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type PlacementOf = Implementation<typeof placementOfSpec>;

const wallsOfSpec = spec<(holds: Holds) => boolean>({
  ensures: {
    anUnwalledWordIsNoWall: {
      description: 'A backend that gives any word with nothing below the harness to hold it does not wall its sessions',
      condition: ({ input: [holds], output }) => (anyUnwalled(holds) ? output === false : true),
    },
    everyWordWalledOrRefusedIsAWall: {
      description: 'A backend that walls or refuses every word walls its sessions: what it gives, the system holds',
      condition: ({ input: [holds], output }) => (anyUnwalled(holds) ? true : output === true),
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type WallsOf = Implementation<typeof wallsOfSpec>;
