/**
 * The client's own verb lists, spelled once, read by the route (`src/route.ts`) and its contract (`contracts/route.contract.ts`):
 * no file of `src` imports a value of a contract, which ships the verifier (`tools/guards/test/no-contract-values.test.ts`).
 */
import type {
  APPLY_WORDS,
  ClientCommand,
  COPY_WORDS,
  DECIDE_WORDS,
  DELETE_WORDS,
  EXPLAIN_WORDS,
  GET_WORDS,
  LABEL_WORDS,
  PROPOSE_WORDS,
} from 'objects';

/** A verb this client runs by a runner of its own, by the words `objects` declares: one with no words there does not compile below. */
type Declared =
  | ClientCommand
  | (
      | typeof GET_WORDS
      | typeof APPLY_WORDS
      | typeof DELETE_WORDS
      | typeof LABEL_WORDS
      | typeof COPY_WORDS
      | typeof EXPLAIN_WORDS
      | typeof PROPOSE_WORDS
      | typeof DECIDE_WORDS
    )['name'];

/**
 * The reads this client asks the api for whose help the orchestrator's CLI still holds: `doctor`, whose `fix` starts a fix on the server
 * the context names and follows it (`src/doctor.ts`), and `daemon`, where the store's daemon stands (`src/reads/daemon.ts`), which that CLI
 * keeps as the starter this client spawns on demand. The other reads' words are the client's (`MOVED_COMMANDS`).
 */
export const READ_VERBS = ['doctor', 'daemon'] as const;

/** A read this client asks the api for. */
export type ReadVerb = (typeof READ_VERBS)[number];

/**
 * The verbs this client alone has, generic over every kind the api serves, `channel`, the feed pushed into a Claude Code session
 * (`src/watch/channel.ts`): no process answers it. `nemia server upgrade` (`src/server/upgrade.ts`), which upgrades the daemon a context
 * names through its api, is a subcommand of the moved command `server` (`MOVED_COMMANDS`), never `service`, this machine's login unit.
 */
export const CLIENT_VERBS = [
  'get',
  'apply',
  'delete',
  'label',
  'copy',
  'edit',
  'explain',
  'propose',
  'decide',
  'channel',
] as const satisfies readonly Declared[];

/** One of `CLIENT_VERBS`. */
export type ClientVerb = (typeof CLIENT_VERBS)[number];

/** The verbs answered before any context or route is read, about the client's own config (`src/context.ts`, `src/pair.ts`). */
export const FIRST_VERBS = ['config', 'pair'] as const satisfies readonly Declared[];

/** One of `FIRST_VERBS`. */
export type FirstVerb = (typeof FIRST_VERBS)[number];

/** The subcommand of the moved command `server` that this client runs itself (`src/server/upgrade.ts`), before that command. */
export const SERVER_UPGRADE = 'server upgrade' as const satisfies Declared;
