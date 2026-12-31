/**
 * A local MCP server as a factory records it: a package at an exact version, which Nemia installs once on the machine, the program of it
 * to start where it names one, its arguments and its environment. What a record refuses of one (`localServerRefusal`, its reading of what
 * was written in `localServerSeen`), the line a gate shows of one (`localServerRule`), and its two folders filled in as a step is filed
 * (`filledIn`). Pure; the package's install is `install.ts`'s.
 */
import {
  LOCAL_TRANSPORT,
  PACKAGE_REGISTRIES,
  SECRET_NAME,
  serverTarget,
  type EnvValue,
  type McpServerSpec,
  type SecretKeyRef,
} from 'objects';
import type {
  LocalServerRefusal,
  LocalServerRefusalOf,
  LocalServerRuleOf,
  LocalServerSeen,
} from '../../../contracts/local-server.contract.ts';

/** A package a registry names at one version, by the MCP registry's own words. */
export type ServerPackage = {
  readonly registryType: (typeof PACKAGE_REGISTRIES)[number];
  readonly identifier: string;
  readonly version: string;
};

/** A local server as a factory records it. Each of its variables is a plain value, served as written, or names a key of a Secret. */
export type LocalServer = {
  readonly type: typeof LOCAL_TRANSPORT;
  readonly package: ServerPackage;
  /** The program of the package it starts; absent where it leaves the choice to the package (`packageProgram`). */
  readonly command?: string;
  readonly args?: readonly string[];
  readonly env?: Readonly<Record<string, EnvValue>>;
};

/** The keys only a local server has. */
const LOCAL_KEYS = ['package', 'command', 'args', 'env'] as const;

/** The keys only a remote server has. */
const REMOTE_KEYS = ['url', 'headers', 'oauth'] as const;

/** An npm package's name, scoped or not, and nothing after it. */
const NPM_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/i;

/** The longest name npm takes. */
const NPM_NAME_LENGTH = 214;

/**
 * Whether `text` is an npm package's name alone, scoped or not.
 * @param text The text read as a name.
 */
export const isPackageName = (text: string) => text.length <= NPM_NAME_LENGTH && NPM_NAME.test(text);

/** One whole version, as semver writes it. */
const EXACT_VERSION =
  /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[a-z-][0-9a-z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-z-][0-9a-z-]*))*)?(?:\+[0-9a-z-]+(?:\.[0-9a-z-]+)*)?$/i;

/**
 * Whether `text` is one whole version, and no range or tag.
 * @param text The text read as a version.
 */
export const isExactVersion = (text: string) => EXACT_VERSION.test(text);

/** One program's name: a file's, in no folder. */
const PROGRAM_NAME = /^[a-z0-9_](?:\.?[a-z0-9_-])*$/i;

/** An environment variable's name. */
const ENV_NAME = /^[a-z_]\w*$/i;

/** The folders every step has, which a record may name as `${<name>}` or `${<name>:-<default>}`. */
const RECORD_FOLDERS = ['WF_STEP_FILES', 'WF_WORKSPACE'] as const;

/** Each folder a text names, with its default where it gives one. */
const PLACEHOLDER = /\$\{(WF_STEP_FILES|WF_WORKSPACE)(?::-([^}$]*))?\}/g;

const isMap = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether `value` is a text a process can be handed. */
const isText = (value: unknown): value is string => typeof value === 'string' && !value.includes('\0');

/** A server as a write sends it, of any shape. */
type Written = Readonly<Record<string, unknown>>;

/**
 * Whether `server` is written as a local one: it says so by its type, or has a key only a local server has.
 * @param server The server as given, of any shape.
 */
export const isLocalWritten = (server: Written) => server.type === LOCAL_TRANSPORT || LOCAL_KEYS.some((key) => server[key] !== undefined);

/** What `value` holds under `key`, where it is a map of that key alone. */
const alone = (value: unknown, key: string) => (isMap(value) && Object.keys(value).length === 1 ? value[key] : undefined);

/**
 * The key of a Secret a value of an environment names, or undefined for one that names none: `{ valueFrom: { secretKeyRef: { name, key }
 * } }` and nothing beside it, so no key of a write is dropped unread.
 * @param value The value of one variable, of any shape.
 */
export const secretRefOf = (value: unknown) => {
  const ref = alone(alone(value, 'valueFrom'), 'secretKeyRef');
  if (!isMap(ref) || Object.keys(ref).length !== 2) return undefined;
  const { name, key } = ref;
  const named = typeof name === 'string' && SECRET_NAME.test(name) && typeof key === 'string' && SECRET_NAME.test(key);
  return named ? ({ name, key } satisfies SecretKeyRef) : undefined;
};

/** A variable of an environment that is given from a Secret: its name, the Secret's and the key's. */
type SecretVariable = SecretKeyRef & { readonly as: string };

/**
 * Each variable of the environment `env` that names a key of a Secret, by the variable's name.
 * @param env A local server's environment, as its record holds it or as a write sends it; undefined for none.
 */
export const secretsNamed = (env: unknown) =>
  Object.entries(isMap(env) ? env : {})
    .flatMap(([as, value]) => {
      const ref = secretRefOf(value);
      return ref === undefined ? [] : [{ ...ref, as } satisfies SecretVariable];
    })
    .sort((a, b) => (a.as < b.as ? -1 : 1));

/** Every plain text of a server's arguments and environment, or undefined where they are not lists and maps of texts and references. */
const textsOf = (args: unknown, env: unknown) => {
  const listed = args ?? [];
  const given = env ?? {};
  if (!Array.isArray(listed) || !listed.every(isText) || !isMap(given)) return undefined;
  const values = Object.values(given).filter((value) => secretRefOf(value) === undefined);
  if (!values.every(isText) || !Object.keys(given).every((name) => ENV_NAME.test(name))) return undefined;
  return [...listed, ...values];
};

/**
 * What a server written as a local one shows of itself, each part judged by itself (`localServerRefusal` judges the whole).
 * @param server The server as given, of any shape.
 */
export const localServerSeen = (server: Written) => {
  const { package: written, command, args, env, type } = server;
  const { registryType, identifier, version } = isMap(written) ? written : {};
  const texts = textsOf(args, env);
  return {
    package: isMap(written),
    remote: (type !== undefined && type !== LOCAL_TRANSPORT) || REMOTE_KEYS.some((key) => server[key] !== undefined),
    registry: PACKAGE_REGISTRIES.some((registry) => registry === registryType),
    identifier: typeof identifier === 'string' && isPackageName(identifier),
    exact: typeof version === 'string' && isExactVersion(version),
    command: command === undefined || (typeof command === 'string' && PROGRAM_NAME.test(command)),
    values: texts !== undefined,
    placeholders: (texts ?? []).every((text) => !text.replace(PLACEHOLDER, '').includes('${')),
  } satisfies LocalServerSeen;
};

/**
 * Why a server written as a local one is not recorded: the first part of it that is wrong, or null (`local-server.contract.ts`).
 * @param seen What the server shows of itself (`localServerSeen`).
 */
export const localServerRefusal: LocalServerRefusalOf = (seen) => {
  if (!seen.package) return 'NoPackage';
  if (seen.remote) return 'RemotePart';
  if (!seen.registry) return 'UnknownRegistry';
  if (!seen.identifier) return 'BadIdentifier';
  if (!seen.exact) return 'NotExact';
  if (!seen.command) return 'BadCommand';
  if (!seen.values) return 'BadValues';
  return seen.placeholders ? null : 'UnknownPlaceholder';
};

/** What to write in place of each refused part. */
export const LOCAL_REFUSED: Readonly<Record<LocalServerRefusal, string>> = {
  NoPackage:
    'A local server is recorded by its package at an exact version, which Nemia installs once on this machine, never by a bare command. Give "package": { "registryType": "npm", "identifier": "<name>", "version": "1.2.3" }, and keep "command" only to name one of the package\'s programs.',
  RemotePart:
    'A server is remote or local, and this one is both. Keep "url", "headers" and "oauth" for a remote one, or "package", "command", "args" and "env" with "type": "stdio" for a local one.',
  UnknownRegistry: 'A local server\'s package comes from npm. Give "package.registryType": "npm".',
  BadIdentifier:
    '"package.identifier" is the package\'s npm name alone, like some-server or @scope/some-server, with no version, path or address.',
  NotExact: '"package.version" is one exact version, like 1.2.3: no range, no tag such as latest, and no leading v.',
  BadCommand:
    '"command" names one program of the package, like some-server, with no path and no arguments. Leave it out to start the package\'s own.',
  BadValues:
    '"args" is a list of strings, one an argument, and "env" is by name a string, like { "LOG_LEVEL": "debug" }, or a key of a Secret, like { "TOKEN": { "valueFrom": { "secretKeyRef": { "name": "github", "key": "token" } } } }.',
  UnknownPlaceholder:
    '"args" and "env" may name two folders, ${WF_STEP_FILES} and ${WF_WORKSPACE}, each with an optional :-default. Write any other value in full.',
};

/**
 * The line a gate shows of a local server, every part of it whole.
 * @public proved by tsverify
 * @param server The server's parts as texts.
 */
export const localServerRule: LocalServerRuleOf = (server) =>
  'server ' + server.name + ' runs ' + server.program + ' ' + server.args + ' ' + server.env;

/**
 * The line of the local server `name` (`localServerRule`): its package at its version, its program where it names one, and its arguments
 * and environment as JSON, the environment's names sorted, and a key of a Secret in one spelling, whatever order it was written in.
 * @param name The server's name.
 * @param server The server as a change writes it.
 */
export const localServerLine = (name: string, server: Pick<McpServerSpec, 'package' | 'command' | 'args' | 'env'>) => {
  const env = Object.entries(server.env ?? {})
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([as, value]) => {
      const ref = secretRefOf(value);
      return [as, ref === undefined ? value : { valueFrom: { secretKeyRef: { name: ref.name, key: ref.key } } }] as const;
    });
  return localServerRule({
    name,
    program: `${serverTarget(server)}${server.command === undefined ? '' : ` ${server.command}`}`,
    args: JSON.stringify(server.args ?? []),
    env: JSON.stringify(Object.fromEntries(env)),
  });
};

/** The folders of one step, by the names a record says them by. */
export type RecordFolders = Readonly<Record<(typeof RECORD_FOLDERS)[number], string | undefined>>;

/**
 * `text` with each folder it names put in: the step's, else the default the text gives, else nothing.
 * @param text An argument or an environment value of a record.
 * @param folders The step's folders.
 */
export const filledIn = (text: string, folders: RecordFolders) =>
  text.replace(PLACEHOLDER, (_whole, name: keyof RecordFolders, otherwise: string | undefined) => folders[name] ?? otherwise ?? '');
