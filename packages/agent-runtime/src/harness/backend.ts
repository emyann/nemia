/**
 * Where a session runs, as a seam (`docs/backends.md`): a backend is what a local spawn is asked of before it writes a run file. The
 * detached worker's spawn (`startable`) and the attached holder's (`startSession`) each ask `place`, which answers the argv the
 * session is put behind, or the words that say what to install or change where the backend cannot give a word the request asks
 * (fail closed). The runtime alone builds one (`runnersOf`); no task names it, nor any layer above.
 *
 * The decision is pure and proved (`contracts/backend.contract.ts`): `placementOf` and `wallsOf`. `askedOf` reads the words a request asks.
 */
import type { Asked, AskedWord, Holds, NetworkWord, PlacementOf, WallsOf } from '../../contracts/backend.contract.ts';
import type { SpawnRequest } from './seam.ts';

export type { AskedWord, Holds } from '../../contracts/backend.contract.ts';

/** @public The words a glossary row names (`Hold`, `NetworkWord`): where a reader of the glossary finds them from the seam. */
export type { Hold, NetworkWord } from '../../contracts/backend.contract.ts';

/** The words a request can ask, in the order a refusal names the first of them. */
const WORDS = [
  'memoryLimit',
  'readOnlyMount',
  'writableMount',
  'secretEnv',
  'credentials',
  'networkOpen',
  'networkNone',
] as const satisfies readonly AskedWord[];

/**
 * @public What a backend declares of itself (the glossary row `Backend`): its name, how it holds each word, whether it walls its
 * sessions, and the words it refuses each with.
 * - `holds`: how it holds each word it can be asked, read now;
 * - `walls`: the machine need "this machine walls its sessions" (`wallsOf`): whether the system holds every word it gives;
 * - `refusals`: what to install or change for a word it refuses, as the words of the refusal.
 */
export type BackendDeclaration = {
  readonly name: string;
  readonly holds: Holds;
  readonly walls: boolean;
  readonly processes: Processes;
  readonly need: Need;
  readonly refusals: (word: AskedWord) => string;
};

/**
 * @public Which processes a walled session can see and signal: `own`, only its own (a pid namespace of its own, bubblewrap), or `shared`,
 * the host's too (Seatbelt has no pid namespace, and the host backend has no wall).
 */
export type Processes = 'own' | 'shared';

/**
 * @public What the machine must have for a backend to give what it declares: `met`, or the `words` that say what to install or change,
 * the exact commands, the one that needs root included.
 */
export type Need = { readonly met: true } | { readonly met: false; readonly words: string };

/**
 * One file or folder a session's harness reads or writes at a path the runner named, which the wall must give back: `write` where it
 * writes it. Each is there already, made by the runner, and the start is refused otherwise.
 */
export type WrapFile = { readonly path: string; readonly write?: true };

/**
 * @public What a backend puts in front of the harness's own command (not the worker's): the harness's command and arguments and the
 * files the runner named for it, answered as the command and arguments to spawn instead, and the variables the wall adds (`env`), which
 * the runner lays over the command's own: a backend leaves out the one its task names itself. `temp` is the session's own temp folder
 * where the backend made one, absent where its wall has a private `/tmp`: the runner asks the harness which variables of its own name it
 * (`HarnessSpec.tempEnv`). Throws the words of a refusal.
 */
export type Wrap = (p: { cmd: string; args: string[]; files?: readonly WrapFile[] }) => {
  cmd: string;
  args: string[];
  env?: Record<string, string>;
  temp?: string;
};

/**
 * @public What a backend places a request as: the argv of its scope (empty for none) and a memory limit's bytes, the wrap of the harness's
 * command where it walls, or its refusal's words, or no scope.
 */
export type Placed = { argv: string[]; memoryLimit?: number; wrap?: Wrap } | { refused: string } | undefined;

/**
 * A backend: what it declares, and its answer to one request, asked at each local session's start with what the harness writes of its own
 * (`own`) and what the task has it read outside the session's folder (`reads`).
 */
export type Backend = {
  readonly declared: BackendDeclaration;
  readonly place: (r: SpawnRequest, own?: readonly string[], reads?: readonly string[]) => Placed;
};

/**
 * The words `r` asks of where it runs.
 * @param r The spawn asked for: its memory limit, mounts, secrets, credentials and network.
 */
export const askedOf = (r: SpawnRequest) => {
  const mounts = r.config?.mounts ?? [];
  const network: NetworkWord = (r.network ?? 'open') === 'open' ? 'open' : 'none';
  return {
    memoryLimit: r.resources?.limits?.memory !== undefined,
    readOnlyMount: mounts.some((m) => m.readOnly),
    writableMount: mounts.some((m) => !m.readOnly),
    secretEnv: Object.keys({ ...r.secretEnv, ...r.mcpSecretEnv }).length > 0,
    credentials:
      Object.keys(r.mcpTokenFiles ?? {}).length > 0 || r.credentialsFolder !== undefined || r.config?.harnessFolder !== undefined,
    networkOpen: network === 'open',
    networkNone: network === 'none',
  } satisfies Asked;
};

/**
 * Whether a request is placed on a backend that holds `holds`, or refused on the first word it asks that the backend refuses.
 * Proved: `contracts/backend.contract.ts`.
 * @param asked The words the request asks.
 * @param holds How the backend holds each word.
 */
export const placementOf: PlacementOf = (asked, holds) => {
  const word = WORDS.find((w) => asked[w] && holds[w] === 'refused');
  return word === undefined ? { kind: 'placed' } : { kind: 'refused', word };
};

/**
 * Whether a backend walls its sessions: it leaves no word to the harness alone. Proved: `contracts/backend.contract.ts`.
 * @param holds How the backend holds each word.
 */
export const wallsOf: WallsOf = (holds) => WORDS.every((w) => holds[w] !== 'unwalled');
