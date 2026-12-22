/**
 * The harness every api test runs against, and never this machine's: a fake `claude` first on PATH that notes every call, and a scratch
 * directory where Claude Code keeps its sessions and transcripts (`CLAUDE_CONFIG_DIR`). The api reads through the package's `engine()`,
 * whose `claude` harness is the engine's own — every session on the Agent SDK, a job or an attached one, and the Agent SDK's query the
 * quota is asked through — and that harness runs the Claude Code `AE_CLAUDE_EXECUTABLE` names, set here to the fake (and `claude` from
 * PATH, the fake too, where a verb of Claude Code's own is spawned by name): the harness a test hands the api is that `claude`, as the
 * engine's own tests hand theirs. What it is called with as a flag it hands to `fixtures/stand-in-claude.ts`, which answers the Agent SDK
 * as Claude Code does. So the runner itself — the run files it reads, the transcripts it reads, the flags it spawns with — is what the
 * api's tests exercise, and not a stand-in for it. It sets `WF_VERIFY_REST=1`: every answer the informer of each run's judgement gives
 * (`Informer`) is judged afresh too, and a difference fails the request. And the store is a scratch folder too (`root`, `WF_ROOT`), never
 * this machine's. It sets the daemon's two ceilings, `WF_MAX_RUNS` and `WF_MAX_CONCURRENT`, to `set-it-in-the-test`, which the package
 * refuses by name: a run's check inherits the daemon's environment, so a test that reads a ceiling sets or deletes it itself. It sets
 * `WF_DEFAULT_FACTORY_STARTS=1`, so a start made in a scratch repository no factory holds, or of a card that names no factory, goes to the
 * default factory: a test of the refusal those starts meet by default deletes it first. And it sets `NEMIA_DAEMON_START=off`, so a `nemia`
 * a test spawns, or a command that ticks it types, starts no daemon of this checkout. And it deletes `OTEL_EXPORTER_OTLP_ENDPOINT`: the api
 * is the daemon, and one a test starts would post its spans to the collector the shell names; a test that exports sets the address of a
 * collector it made itself. And it deletes the daemon's per-session variables (`SESSION_VARIABLES`, the package's one list):
 * `WF_SESSION_TOKEN`, minted for each session, which a `nemia` a test spawns would send to an api that never minted it, and
 * `WF_MEMORY_LIMIT` and `WF_CGROUP_PARENT`, the daemon unit's, which a test that files through the real engine would inherit; CI sets none,
 * and a test that means one sets it in its own scope. And neither store is the person's and neither is their home: it points `WF_ROOT`,
 * `AE_ROOT` and `HOME` each at a scratch folder (`root`, `engineRoot`, `away`), so a module that pins a root as it loads pins a throwaway
 * one and `os.homedir()` answers a throwaway too — the engine's store and `~/.claude.json` with it. A test that needs something of the
 * person's own `$HOME` reads it from `realHome`. And every request a test makes through `app.request` presents the person's token
 * (`PERSON_TOKEN`, kept in `root`; `seatPerson` keeps it in a store of a test's own) unless it presents one of its own or says
 * `NO_TOKEN`: no route the api answers takes a request with none.
 *
 * Installed as this module loads. The api's Vitest config names it first among its setup files, which Vitest loads in each test file's
 * process before the file and not in its own; each test file imports it first as well, by its path from the file, so a file run by hand
 * under another config observes no more of this machine. The api, the package and the engine read all three as they load and run;
 * `harness.test.ts` refuses a config without it first (`configUnharnessed`), a test file whose first import is not this
 * (`unharnessed`), and one that loads a module with `import()`: ESM evaluates a file's static imports in their order, so the api and the
 * package, imported after this, load over its store.
 */
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { Effect } from 'effect';

/** Where the fake `claude` is, first on PATH. */
export const bin = scratch('nemia-api-harness-');
/**
 * Every call the fake answered, a line each: its arguments. An ask for the quota adds a line for each usage request it answered, with
 * the request's id, and one when it ended, with its pid.
 */
export const calls = path.join(bin, 'calls');
/**
 * What the fake answers a usage control request with (`get_usage`, as the engine's `quota` asks it through the Agent SDK): the whole
 * control response, `@ID@` in it replaced by the request's own id. Claude Code 2.1.278's answer as recorded until a test writes
 * another (`usageAnswer`).
 */
export const answer = path.join(bin, 'usage-answer');
/** How the fake takes a usage control request: `answer` (the default), or `exit`, 3 before it reads anything. */
const mode = path.join(bin, 'usage-mode');

/** Claude Code 2.1.278's answers to `get_usage`, recorded by hand (`fixtures/get-usage-*.json`), their request id made `@ID@`. */
export const recorded = (name: 'plan' | 'no-plan' | 'unsupported' | 'unanswered') =>
  fs
    .readFileSync(path.join(import.meta.dirname, 'fixtures', `get-usage-${name === 'plan' ? '' : `${name}-`}2.1.278.json`), 'utf8')
    .replace('"request_id":"usage-1"', '"request_id":"@ID@"');

process.env.WF_VERIFY_REST = '1';
process.env.WF_MAX_RUNS = 'set-it-in-the-test';
process.env.WF_MAX_CONCURRENT = 'set-it-in-the-test';
process.env.WF_DEFAULT_FACTORY_STARTS = '1';
process.env.NEMIA_DAEMON_START = 'off';
delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

fs.writeFileSync(calls, '');
fs.writeFileSync(answer, recorded('plan'));
fs.writeFileSync(mode, 'answer');
/**
 * The fake `claude`: it notes its arguments, and hands anything whose first argument is a flag or nothing at all to the stand-in Claude
 * Code, which speaks the Agent SDK's protocol. The SDK's own argv begins with a flag and is the SDK's to change, so nothing here matches
 * one; a bare word, a verb of Claude Code's own, ends well having said nothing.
 */
const standIn = path.join(import.meta.dirname, 'fixtures', 'stand-in-claude.ts');
fs.writeFileSync(
  path.join(bin, 'claude'),
  [
    '#!/bin/sh',
    `echo "$*" >> '${calls}'`,
    'case "$1" in',
    `  -*|'') STANDIN_ANSWER='${answer}' STANDIN_MODE='${mode}' STANDIN_CALLS='${calls}' exec node '${standIn}' "$@" ;;`,
    'esac',
    'exit 0',
    '',
  ].join('\n'),
  { mode: 0o755 },
);
process.env.PATH = `${bin}${path.delimiter}${process.env.PATH}`;
/**
 * The fake, which is the Claude Code the engine's sessions run, named as the engine's environment names one (`AE_CLAUDE_EXECUTABLE`): a
 * job inherits it, and the quota asks the Claude Code a job runs, never a `claude` on PATH, so without it the Agent SDK's own would answer.
 */
export const claude = path.join(bin, 'claude');
process.env.AE_CLAUDE_EXECUTABLE = claude;
/** Where Claude Code keeps its sessions and transcripts: `CLAUDE_CONFIG_DIR`, which the Claude runner reads as its module loads. */
export const config = scratch('nemia-api-harness-claude-');
process.env.CLAUDE_CONFIG_DIR = config;
/** The person's own home, read before this file moved it: what a test that truly needs it asks for, by name. */
export const realHome = os.homedir();

/** The store's root, `WF_ROOT`: a scratch folder, never this machine's store, whose sessions may run bare. */
export const root = allowBare(scratch('nemia-api-store-'));
process.env.WF_ROOT = root;

/** The engine's store, `AE_ROOT`: a throwaway too, so a runner that still reads it writes nowhere near `~/.agent-engine`. */
export const engineRoot = scratch('nemia-api-engine-store-');
process.env.AE_ROOT = engineRoot;

/** What `os.homedir()` answers in an api test: a throwaway, so a root that still falls back to home falls into scratch. */
export const away = scratch('nemia-api-home-');
process.env.HOME = away;

/**
 * No api test starts with a per-session variable of the daemon's (`SESSION_VARIABLES`), nor a serving one (`SERVING_VARIABLES`: the
 * address its api listens on, the store marked exposed): a test that means one sets it itself. The package is imported here, after
 * every variable above is set, since its modules read some as they load (`CLAUDE_CONFIG_DIR`).
 */
const { RoleDoor, SERVING_VARIABLES, SESSION_VARIABLES, StoreRoot, TokenDoor, tokenDigest, tokenDoorAt } =
  await import('agent-orchestrator');
for (const name of [...SESSION_VARIABLES, ...SERVING_VARIABLES]) delete process.env[name];

/**
 * The person's token every request a test makes presents where it presents none of its own: no route the api answers takes a request
 * with no token, so a test of a route reads as the person on their own device unless it says otherwise. Kept in a store by `seatPerson`
 * — in `root` as this module loads — under the name `harness`, as a standing token the person minted. A test that means a request with
 * no token sends `NO_TOKEN` among its headers; one that presents a token of its own (`authorization`, or the board's cookie) presents it.
 */
export const PERSON_TOKEN = 'harness-person-token-0123456789abcdefghijklmnopq';

/** Who a request that presents `PERSON_TOKEN` is, as a write the api takes records it: the person, under the token's name. */
export const SEATED = { kind: 'user', user: 'owner', token: 'harness' } as const;

/** The header a request sends that means to present no token at all: the harness takes it off, and adds none. */
export const NO_TOKEN = { 'x-harness-token': 'none' } as const;

/**
 * `PERSON_TOKEN` kept in the store `home`, as the record a standing token the person minted is kept by
 * (a row of `standing_tokens`), so an app over a store of a test's own takes it too: dropped as the file of before
 * (`person-tokens/<digest>.json`) and read once through the Token door, whose import takes it up now rather than in a test. Idempotent.
 * @param home The store's root folder.
 */
export function seatPerson(home: string) {
  const digest = tokenDigest(PERSON_TOKEN);
  const read = () =>
    Effect.runSync(
      Effect.gen(function* () {
        const door = yield* TokenDoor;
        return yield* door.standing.read(digest);
      }).pipe(Effect.provide(tokenDoorAt(home))),
    );
  if (read() !== null) return;
  const dir = path.join(home, 'person-tokens');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(
    path.join(dir, `${digest}.json`),
    `${JSON.stringify({ name: 'harness', createdAt: '2026-01-01T00:00:00.000Z', user: 'owner', mintedBy: 'owner' })}\n`,
    {
      mode: 0o600,
    },
  );
  read();
}
seatPerson(root);

/** Where `app.request` addresses a path it is handed (Hono's own base): an address no server of a test listens on. */
const IN_PROCESS = 'http://localhost/';

/**
 * Every request a test makes in process (`app.request`, which builds a `Request` at Hono's own base, `IN_PROCESS`): one that presents no
 * token of its own presents `PERSON_TOKEN`; one that sends `NO_TOKEN` presents none. `Request` is subclassed as this module loads, since
 * Hono's `request` is a field of each app, not of its prototype; a request to a server a test started, at its own port, goes as it is.
 */
class Tokened extends Request {
  constructor(input: ConstructorParameters<typeof Request>[0], init?: RequestInit) {
    super(input, init);
    if (!this.url.startsWith(IN_PROCESS)) return;
    if (this.headers.get('x-harness-token') === 'none') this.headers.delete('x-harness-token');
    else if (!this.headers.has('authorization') && !this.headers.has('cookie')) this.headers.set('authorization', `Bearer ${PERSON_TOKEN}`);
  }
}
globalThis.Request = Tokened;

/** How many calls of `verb` the fake has answered. */
const callsOf = (verb: string) =>
  fs
    .readFileSync(calls, 'utf8')
    .split('\n')
    .filter((line) => line === verb || line.startsWith(`${verb} `)).length;

/**
 * How many times the quota has been asked of the fake: one usage control request the stand-in answered each, never a shape of the
 * SDK's argv, which is the SDK's and changes with it.
 */
export const asks = () => callsOf('usage');

/**
 * Whether the ask whose process is `pid` ended once its stdin was closed. By pid, not by a count: an ask an earlier test started may end
 * after a later test has read a count, and move it by two.
 */
export const askEnded = (pid: number) => fs.readFileSync(calls, 'utf8').split('\n').includes(`usage-ended pid=${pid}`);

/** What the fake answers the next usage control requests with, and how it takes them. */
export function usageAnswer(text: string, how: 'answer' | 'exit' = 'answer') {
  fs.writeFileSync(answer, text);
  fs.writeFileSync(mode, how);
}

/**
 * Why a test file's text may observe this machine, or null when it may not: its first import is not this harness, named `harness` as the
 * file reaches it (`./harness.ts` from `test/`, `../../test/harness.ts` from a folder of `src/`) — a node builtin, the api, the package —
 * or it has none, or it imports something with `import()` before it.
 */
export function unharnessed(text: string, harness = './harness.ts') {
  const fix = `Make \`import '${harness}'\` first`;
  const first = /^\s*import\b[^;]*?['"]([^'"]+)['"]/m.exec(text);
  const dynamic = /\bimport\s*\(\s*['"`]/.exec(text);
  if (!first) return `it imports no harness. ${fix}.` satisfies string | null;
  if (dynamic && dynamic.index < first.index)
    return `it imports a module with import() before any static import. ${fix}, above it.` satisfies string | null;
  if (first[1] !== harness) return `its first import is ${first[1]}. ${fix}, above it.` satisfies string | null;
  return null satisfies string | null;
}

/**
 * Why the api's Vitest config may run a test file before this harness is installed, or null when it may not: its `setupFiles` names
 * `./test/harness.ts` first, before any other setup file, so it is loaded before each test file.
 *
 * @param config the text of the api's `vitest.config.ts`
 */
export function configUnharnessed(config: string) {
  const files = /\bsetupFiles:\s*\[([^\]]*)\]/.exec(config)?.[1];
  const first = files === undefined ? undefined : /^\s*['"]([^'"]+)['"]/.exec(files)?.[1];
  if (first === './test/harness.ts') return null satisfies string | null;
  return "the Vitest config runs its test files without the harness first. Make its `setupFiles` begin with './test/harness.ts'." as const satisfies
    | string
    | null;
}

/**
 * A standing token of `user` named `name` in the store `home`, minted through the Token door; where `role` is given, the built-in
 * ClusterRole of that name is bound to the user by a ClusterRoleBinding of its own, so the user holds what the role grants and nothing
 * else.
 * @param name The name the token is kept under.
 * @param user The user the token signs in.
 * @param role A built-in ClusterRole to bind to the user, or none.
 * @param home The store's root folder.
 */
export const userToken = (name: string, user: string, role?: string, home: string = root) =>
  Effect.runSync(
    Effect.gen(function* () {
      const token = yield* (yield* TokenDoor).standing.mint(name, user, 'owner');
      if (role !== undefined)
        yield* (yield* RoleDoor).clusterBindings.write({
          namespace: null,
          name: `test-${name}`,
          since: '2026-12-01T00:00:00.000Z',
          spec: { roleRef: { kind: 'ClusterRole', name: role }, subjects: [{ kind: 'User', name: user }] },
          origin: 'user',
        });
      return token;
    }).pipe(Effect.provide(tokenDoorAt(home)), Effect.provideService(StoreRoot, home)),
  );

/** What a refusal's `Status` says beside its message (`details`), read off a JSON body of any type. */
export const detailsOf = (body: unknown) =>
  (body as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean; pruned?: string } } | null)
    ?.details;

/** The first cause of a refusal's `Status`, the one a caller switches on, read off a JSON body of any type. */
export const causeOf = (body: unknown) => detailsOf(body)?.causes?.[0];
