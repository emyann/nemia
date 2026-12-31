/**
 * The variables a spawn hands its session from the engine's secrets: what the engine's `secrets` answered for each secret a task
 * names in `config.secretEnv` (`secretEnvOf`), the asking that lays the values on a request (`secretsGiven`), and the runner that asks at
 * every spawn (`secreted`). The secrets its MCP servers name (`config.mcp.<name>.secretEnv`, `secretHeaders`) are asked with them, and
 * reach that server alone: carried to a job in its environment, one variable a value (`mcpSecretsHanded`), taken out of it before anything
 * of the session is built (`mcpSecretsTaken`), and laid in the server's own `env` or `headers` (`withServerSecrets`). A holder asks the
 * same way each time it takes a session up (`claude/attached.ts`), and what reads a server's sign-in key outside a session asks them for
 * itself (`serversNow`). The values are never on
 * `config`, which is journalled, and what a session says of one is masked where it is recorded and served (`secret-mask.ts`), by the values
 * its request carries (`secretValuesOf`) or its task's secrets have now (`secretValuesNow`).
 */
import { Effect } from 'effect';
import type { SecretAsked, SecretEnvOf } from '../../contracts/secret-env.contract.ts';
import { TASK_LABEL } from '../core/labels.ts';
import { RunnerError } from './error.ts';
import { mcpServerOf } from './mcp.ts';
import type { McpServer, RunnerOps, SpawnRequest } from './seam.ts';

/**
 * What the engine gives a session's secret: the value of the secret `name` for the task `task`, or `undefined` where it has none.
 * Asked at every spawn and each time a held session is taken up, and kept nowhere. `task` is empty where no task asks: a server's state
 * read, its sign-in and its sign-out.
 */
export type Secrets = ((name: string, task: string) => string | undefined) & {
  /** What a person does where the secret `name` has no value, said in place of the engine's own words. */
  readonly absent?: (name: string) => string | undefined;
  /**
   * Whether a session given the secret `name` exports no input of its tools (`Telemetry.toolDetails`), which its harness sends straight to
   * the collector, where nothing masks a value. Absent: none is kept from it.
   */
  readonly undetailed?: (name: string) => boolean;
};

/**
 * Whether the session starts with every variable its task names, or is refused naming each whose secret was not given.
 * @param asked Each variable the task names, its secret, and the value the engine answered for it.
 */
export const secretEnvOf: SecretEnvOf = (asked) => {
  const unanswered = asked.filter((a) => a.value === undefined).map((a) => a.variable);
  if (unanswered.length > 0) return { kind: 'refused', unanswered };
  return { kind: 'given', env: asked.map((a) => ({ variable: a.variable, value: a.value ?? '' })) };
};

/** Each variable or header a server of `mcp` is given from a secret, in the order the servers and what they name are written. */
const serverSecretsOf = (mcp: Readonly<Record<string, McpServer>> | undefined) =>
  Object.entries(mcp ?? {}).flatMap(([server, given]) =>
    Object.entries(('command' in given ? given.secretEnv : given.secretHeaders) ?? {}).map(([variable, secret]) => ({
      server,
      variable,
      secret,
    })),
  );

/** The values `valued` as a request holds them: by server, then by variable or header. */
const byServer = (valued: readonly { readonly server: string; readonly variable: string; readonly value: string }[]) => {
  const servers: Record<string, Record<string, string>> = {};
  for (const { server, variable, value } of valued) servers[server] = { ...servers[server], [variable]: value };
  return servers;
};

/** The variable a job is handed the `n`th value of its servers in: one a value, since the system bounds each variable's length. */
const handedAs = (n: number) => `AE_MCP_SECRET_${n}`;

/**
 * The values of the request's servers as a job's worker is given them in its environment, one variable each, in the order the
 * request names them; none where no server names a secret.
 * @param r The request about to be spawned.
 */
export const mcpSecretsHanded = (r: SpawnRequest) =>
  Object.fromEntries(
    serverSecretsOf(r.config?.mcp).flatMap(({ server, variable }, n) => {
      const value = r.mcpSecrets?.[server]?.[variable];
      return value === undefined ? [] : [[handedAs(n), value]];
    }),
  );

/**
 * The request with the values its servers name taken back out of `env`, by the order `mcpSecretsHanded` gave them in: each is
 * removed from `env`, so nothing started from it later is handed one. Throws, naming the variable or header and its secret, where one is
 * not there.
 * @param r The request a job read, which holds the names and no value.
 * @param env The job's own environment, changed in place.
 */
export const mcpSecretsTaken = (r: SpawnRequest, env: Record<string, string | undefined>) => {
  const taken = serverSecretsOf(r.config?.mcp).map((named, n) => {
    const value = env[handedAs(n)];
    delete env[handedAs(n)];
    return { ...named, value };
  });
  if (taken.length === 0) return r;
  const valued = taken.map(({ value, ...named }) => {
    if (value === undefined)
      throw new Error(`the MCP server ${named.server} was given no value for \`${named.variable}\`, the secret ${named.secret}.`);
    return { ...named, value };
  });
  return { ...r, mcpSecrets: byServer(valued) } satisfies SpawnRequest;
};

/**
 * The servers with each one's secrets laid in its own `env`, or its own `headers`, and the names it was written with left out: what a
 * harness starts or connects to. A remote one is handed through `mcpServerOf` again, so its bytes, and its sign-in key, are those of the
 * same server with the header in plain text.
 * @param servers The session's servers by name.
 * @param values The values given at this spawn, by server, then variable or header; undefined where none names a secret.
 */
export const withServerSecrets = (servers: Readonly<Record<string, McpServer>>, values: SpawnRequest['mcpSecrets']) =>
  Object.fromEntries(
    Object.entries(servers).map(([name, server]) => {
      if (!('command' in server)) {
        if (server.secretHeaders === undefined) return [name, server];
        const { secretHeaders: _, ...reached } = server;
        return [name, mcpServerOf({ ...reached, headers: { ...reached.headers, ...values?.[name] } })];
      }
      if (server.secretEnv === undefined) return [name, server];
      const { secretEnv: _, ...started } = server;
      return [name, { ...started, env: { ...started.env, ...values?.[name] } }];
    }),
  ) satisfies Record<string, McpServer> as Record<string, McpServer>;

/**
 * The servers of the request `r` as its harness is handed them, its secrets given (`secretsGiven`).
 * @param r The request of a session about to start or to be taken up.
 */
export const serversGiven = (r: Pick<SpawnRequest, 'config' | 'mcpSecrets'>) => withServerSecrets(r.config?.mcp ?? {}, r.mcpSecrets);

/** A variable or header of a server whose secret has no value now. */
type ServerUnanswered = { readonly server: string; readonly variable: string; readonly secret: string };

/**
 * The servers of `mcp` with the values their secrets have now, asked outside a spawn: `servers`, each whose every secret has one, and
 * `unanswered`, what the others name that has none.
 * @param secrets What the engine gives, or none.
 * @param mcp A task's servers by name, or a record's.
 * @param task The task's id, empty where no task asks.
 */
export const serversNow = (secrets: Secrets | undefined, mcp: Readonly<Record<string, McpServer>> | undefined, task = '') => {
  const asked = serverSecretsOf(mcp).map((one) => ({ ...one, value: secrets?.(one.secret, task) }));
  const unanswered = asked.flatMap(({ value, ...one }) => (value === undefined ? [one] : [])) satisfies ServerUnanswered[];
  const valued = asked.flatMap(({ value, ...one }) => (value === undefined ? [] : [{ ...one, value }]));
  const whole = Object.entries(mcp ?? {}).filter(([name]) => !unanswered.some(({ server }) => server === name));
  return { servers: withServerSecrets(Object.fromEntries(whole), byServer(valued)), unanswered };
};

/**
 * What a person does where a server's secrets have no value, in words that name each and never one's value.
 * @param secrets What the engine gives, or none, whose own words are said where it has them (`Secrets.absent`).
 * @param unanswered What has no value (`serversNow`), one at least.
 */
export const unansweredWords = (secrets: Secrets | undefined, unanswered: readonly ServerUnanswered[]) =>
  `${unanswered
    .map(
      (one) =>
        secrets?.absent?.(one.secret) ?? `\`${one.variable}\` of \`${one.server}\` names the secret ${one.secret}, which has no value`,
    )
    .join('; ')}.`;

/**
 * Every value of a secret the request `r` carries, its session's and its servers': what is masked in what its session prints.
 * @param r The request of a session about to start or to be taken up, its secrets given (`secretsGiven`).
 */
export const secretValuesOf = (r: Pick<SpawnRequest, 'secretEnv' | 'mcpSecrets'>) => [
  ...Object.values(r.secretEnv ?? {}),
  ...Object.values(r.mcpSecrets ?? {}).flatMap((given) => Object.values(given)),
];

/** The secrets a config names, its session's then its servers', each with its variable or header. */
const secretsNamed = (config: SpawnRequest['config']) => ({
  own: Object.entries(config?.secretEnv ?? {}).map(([variable, secret]) => ({ variable, secret })),
  servers: serverSecretsOf(config?.mcp),
});

/**
 * Every value the secrets that `config` names have now, for the task `task`: what is masked in what its harness wrote of its session. A
 * secret with no value now gives none, so a value replaced or removed since is not among them.
 * @param secrets What the engine gives, or none.
 * @param config The task's config, which names its secrets.
 * @param task The task's id.
 */
export const secretValuesNow = (secrets: Secrets | undefined, config: SpawnRequest['config'], task: string) => {
  const { own, servers } = secretsNamed(config);
  return [...own, ...servers].flatMap(({ secret }) => secrets?.(secret, task) ?? []);
};

/** `r` with its collector told to ask no details of its tools, where one of the secrets `named` keeps them back (`Secrets.undetailed`). */
const detailsKept = (secrets: Secrets | undefined, r: SpawnRequest, named: readonly { readonly secret: string }[]) => {
  if (r.telemetry?.toolDetails === undefined || !named.some(({ secret }) => secrets?.undetailed?.(secret) === true)) return r;
  const { toolDetails: _, ...telemetry } = r.telemetry;
  return { ...r, telemetry } satisfies SpawnRequest;
};

/** `r` with the values its task's secrets have now, or the words it is refused in, naming what was not given. */
type SecretsGiven = { kind: 'given'; request: SpawnRequest } | { kind: 'refused'; message: string };

/**
 * `r` handed the values of the secrets its task names (`SpawnRequest.secretEnv`) and its servers name (`mcpSecrets`), asked of
 * `secrets` now: a value `r` already carried is dropped, never handed on. One given a secret that is `undetailed` is told to export
 * no input of its tools (`detailsKept`). Refused where `secrets` does not give one, naming each variable and its secret.
 * @param secrets What the engine gives, or none.
 * @param r The request of a session about to start or to be taken up.
 */
export const secretsGiven = (secrets: Secrets | undefined, r: SpawnRequest) => {
  const { secretEnv: _, mcpSecrets: __, ...request } = r;
  const { own, servers } = secretsNamed(r.config);
  const named = [...own, ...servers];
  if (named.length === 0) return { kind: 'given', request } satisfies SecretsGiven;
  const task = r.resource?.[TASK_LABEL];
  if (task === undefined) {
    return {
      kind: 'refused',
      message: `${r.name} carries no task id to ask \`secrets\` for: spawn it through the engine.`,
    } satisfies SecretsGiven;
  }
  const asked: SecretAsked[] = named.map(({ variable, secret }) => ({ variable, secret, value: secrets?.(secret, task) }));
  const decided = secretEnvOf(asked);
  if (decided.kind === 'refused') {
    const absent = asked.filter((a) => a.value === undefined);
    const said = absent.map((a) => secrets?.absent?.(a.secret));
    if (said.every((words) => words !== undefined)) return { kind: 'refused', message: `${said.join('; ')}.` } satisfies SecretsGiven;
    const missing = absent.map((a) => `\`${a.variable}\` names the secret ${a.secret}`);
    return {
      kind: 'refused',
      message: `${missing.join(', ')}, which the engine gave no value for. Give \`Engine.layer\` a \`secrets\` that answers for it, or take the name off the task.`,
    } satisfies SecretsGiven;
  }
  const secretEnv = Object.fromEntries(decided.env.slice(0, own.length).map((g) => [g.variable, g.value]));
  const valued = servers.map((one, n) => ({ ...one, value: decided.env[own.length + n]?.value ?? '' }));
  return {
    kind: 'given',
    request: {
      ...detailsKept(secrets, request, named),
      ...(own.length > 0 && { secretEnv }),
      ...(servers.length > 0 && { mcpSecrets: byServer(valued) }),
    },
  } satisfies SecretsGiven;
};

/**
 * `ops`, with every spawn handed the values of the secrets its task names (`secretsGiven`). A spawn whose secret `secrets` does not give
 * is refused before anything runs.
 * @param ops The runner of a harness.
 * @param secrets What the engine gives, or none.
 */
export const secreted = (ops: RunnerOps, secrets: Secrets | undefined) =>
  ({
    ...ops,
    spawn: (r) => {
      const given = secretsGiven(secrets, r);
      return given.kind === 'given'
        ? ops.spawn(given.request)
        : Effect.fail(new RunnerError({ verb: 'spawn', refused: true, message: given.message }));
    },
  }) satisfies RunnerOps;
