/**
 * What a process the engine starts for a task inherits of the engine's own environment (`inheritedEnv`): the basics any program needs to
 * run on this machine, what its harness signs in by (`HarnessDeclaration.inherits`), the names the engine was told to let through
 * (`EngineOptions.inherits`) and, on the host alone, where the machine's own sign-ins answer. Nothing else: a token exported to the
 * engine reaches no task by being there. The basics are written here and nowhere else.
 *
 * Pure: `agent-runtime/vocabulary` carries it, so a layer above that runs a command of its own gives it the same environment.
 */
import type { Inherits, VariableNames } from '../../contracts/inherited-env.contract.ts';
import { TELEMETRY_PREFIXES, TELEMETRY_VARIABLES } from './telemetry.ts';

export type { VariableNames } from '../../contracts/inherited-env.contract.ts';

/**
 * What any program needs to run on this machine: where programs, the home, its folders and temp files are, who runs it, its locale and
 * time zone, the way out through a proxy, and the certificates it trusts. A proxy's address may hold a user and a password, which a
 * process behind it cannot work without.
 */
const BASICS: VariableNames = {
  names: [
    'PATH',
    'HOME',
    'USER',
    'LOGNAME',
    'SHELL',
    'LANG',
    'LANGUAGE',
    'TZ',
    'TMPDIR',
    'XDG_CONFIG_HOME',
    'XDG_DATA_HOME',
    'XDG_STATE_HOME',
    'XDG_CACHE_HOME',
    'XDG_RUNTIME_DIR',
    'XDG_DATA_DIRS',
    'XDG_CONFIG_DIRS',
    'HTTP_PROXY',
    'HTTPS_PROXY',
    'ALL_PROXY',
    'NO_PROXY',
    'http_proxy',
    'https_proxy',
    'all_proxy',
    'no_proxy',
    'SSL_CERT_FILE',
    'SSL_CERT_DIR',
    'NODE_EXTRA_CA_CERTS',
    'REQUESTS_CA_BUNDLE',
    'CURL_CA_BUNDLE',
    'GIT_SSL_CAINFO',
  ],
  families: ['LC_'],
};

/** Where this machine's own sign-ins answer: the ssh agent, and the login's message bus, which a keychain answers on. */
const MACHINE_SIGN_INS: readonly string[] = ['SSH_AUTH_SOCK', 'DBUS_SESSION_BUS_ADDRESS'];

/** The engine's own telemetry, which a runner hands a session itself. */
const TELEMETRY: VariableNames = { names: TELEMETRY_VARIABLES, families: TELEMETRY_PREFIXES };

/** The names of a harness that signs in by no variable. */
const NONE: VariableNames = { names: [], families: [] };

/** Whether `variable` is one of `of`, by its name or by its family's prefix. */
const among = (variable: string, of: VariableNames) =>
  of.names.includes(variable) || of.families.some((family) => variable.startsWith(family));

/**
 * Whether a process is started with one variable of the engine's environment (`contracts/inherited-env.contract.ts`).
 * @param asked The variable's name, the lists that may name it, and whether the process runs on the host.
 * @public
 */
export const inherits: Inherits = ({ variable, basics, harness, allowed, signIns, onHost, telemetry }) => {
  if (among(variable, telemetry)) return false;
  return among(variable, basics) || among(variable, harness) || allowed.includes(variable) || (onHost && signIns.includes(variable));
};

/** What a process inherits beside the basics, as whoever starts it says. */
export type Inheriting = {
  /** What its harness signs in by and is found by (`HarnessDeclaration.inherits`); absent for a process that is no harness's. */
  readonly harness?: VariableNames | undefined;
  /** The names the engine's caller let through to every task (`EngineOptions.inherits`); none where absent. */
  readonly allowed?: readonly string[] | undefined;
  /** Whether it runs on the host by its harness's word (`Privileged`), where the machine's own sign-ins are told to it. */
  readonly onHost?: boolean | undefined;
};

/**
 * `env` cut to what a process started for a task inherits of it. What the task itself gives (`config.env`, `config.secretEnv`) is laid
 * over this by whoever starts the process.
 * @param env The environment of the process that starts it, as `process.env` holds it.
 * @param inheriting What it inherits beside the basics: its harness's names, those let through, and whether it runs on the host.
 */
export const inheritedEnv = (env: NodeJS.ProcessEnv, { harness = NONE, allowed = [], onHost = false }: Inheriting = {}) =>
  Object.fromEntries(
    Object.entries(env).filter(([variable]) =>
      inherits({ variable, basics: BASICS, harness, allowed, signIns: MACHINE_SIGN_INS, onHost, telemetry: TELEMETRY }),
    ),
  ) satisfies NodeJS.ProcessEnv;
