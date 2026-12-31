/**
 * What a run is let have of the daemon's own environment, and what is said of the rest — pure, and by names alone: no value is read, so
 * none can be in an answer. Beside what the runtime gives any process (`inheritedEnv`), a run gets a few names of Nemia's and those a
 * person lists in `NEMIA_PASS_ENV` (`namesPassed`); the doctor says which of the daemon's variables stay with it (`leftBehind`). The two
 * decisions are proved by `contracts/pass-env.contract.ts`.
 */
import { HARNESS_DECLARATIONS, inheritedEnv, withoutTelemetry } from 'agent-runtime/vocabulary';
import type { LeftVariableOf, PassRefusal, PassRefusalOf } from '../../contracts/pass-env.contract.ts';
import { DEMAND_OFF } from '../demand/demand.ts';
import { ON_INSTALLED } from '../release/index.ts';

/** The setting a person lists the names in. */
export const PASS_ENV = 'NEMIA_PASS_ENV';

/**
 * Nemia's own variables a run is given: the store, whether a command starts the daemon, whether a checkout may act on an installed store,
 * and where the tools a builtin place installs keep themselves, which the daemon sets as it starts (`toolsEnv`, `toolsOnPath`): without it
 * a repository's own `node` is not found.
 */
const ownPassed = () => ['WF_ROOT', DEMAND_OFF, ON_INSTALLED, 'MISE_DATA_DIR'];

/** The prefixes of Nemia's own variables. */
const OWN_PREFIXES: readonly string[] = ['WF_', 'NEMIA_', 'AE_'];

/** A variable's name: a letter or `_`, then letters, digits and `_`. */
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** What a credential's name ends with. */
const CREDENTIAL_ENDINGS: readonly string[] = [
  'TOKEN',
  'SECRET',
  'PASSWORD',
  'PASSWD',
  'PASSPHRASE',
  'CREDENTIAL',
  'CREDENTIALS',
  'APIKEY',
  '_KEY',
  '_PAT',
  '_AUTH',
];

/** What the system, a login shell or a terminal sets on whatever it starts, and the port the api listens on: none is a person's to move. */
const SET_BY_THE_SYSTEM: readonly string[] = [
  'INVOCATION_ID',
  'JOURNAL_STREAM',
  'SYSTEMD_EXEC_PID',
  'MANAGERPID',
  'MANAGERPIDFDID',
  'NOTIFY_SOCKET',
  'LISTEN_FDS',
  'LISTEN_FDNAMES',
  'LISTEN_PID',
  'MEMORY_PRESSURE_WATCH',
  'MEMORY_PRESSURE_WRITE',
  'PWD',
  'OLDPWD',
  'SHLVL',
  '_',
  'MAIL',
  'TERM',
  'COLORTERM',
  'LS_COLORS',
  'DISPLAY',
  'WAYLAND_DISPLAY',
  'SSH_CLIENT',
  'SSH_CONNECTION',
  'SSH_TTY',
  'XDG_SESSION_ID',
  'XDG_SESSION_TYPE',
  'XDG_SESSION_CLASS',
  'XDG_SEAT',
  'XDG_VTNR',
  'PORT',
];

/**
 * Why a name of `NEMIA_PASS_ENV` is left out, or null where it is let through (`contracts/pass-env.contract.ts`).
 * @param asked The name as written, and what is Nemia's.
 * @public
 */
export const passRefusalOf: PassRefusalOf = (asked) => {
  if (!asked.wellFormed) return 'Malformed';
  if (asked.own.some((prefix) => asked.variable.startsWith(prefix))) return 'Own';
  return asked.telemetry ? 'Telemetry' : null;
};

/**
 * What is said of one variable of the daemon's: that it reads as a credential, that it is another, or null where there is nothing to say
 * (`contracts/pass-env.contract.ts`).
 * @param asked The variable's name in capitals, whether a run inherits it, and whether it is the person's to move.
 * @public
 */
export const leftVariableOf: LeftVariableOf = (asked) => {
  if (asked.inherited || asked.expected) return null;
  return asked.credentialEndings.some((ending) => asked.variable.endsWith(ending)) ? 'Credential' : 'Other';
};

/** Whether `variable` is of the daemon's telemetry, as the runtime says. */
const isTelemetry = (variable: string) => !(variable in withoutTelemetry({ [variable]: '' }));

/** What to do about a name left out, by why; one that is no variable's name is told by its place, since it may hold a value. */
const REFUSED_WORDS = {
  Malformed: (_name, place) =>
    `entry ${place} of ${PASS_ENV} is not a variable's name, so no run gets it: list names alone, separated by commas, like ${PASS_ENV}=JAVA_HOME,DOCKER_HOST.`,
  Own: (name) => `${name} is one of Nemia's own variables, which gives a run those it needs itself: take ${name} out of ${PASS_ENV}.`,
  Telemetry: (name) =>
    `${name} is of the server's own telemetry, which no run gets, and each session is told where to export: take ${name} out of ${PASS_ENV}.`,
} as const satisfies Record<PassRefusal, (name: string, place: number) => string>;

/**
 * The names of the daemon's environment every run is let have beside what the runtime gives any process: Nemia's own, and those a
 * person listed that may pass, each once and in order; and, for each listed one left out, a sentence saying why and what to do.
 * @param listed The names a person listed (`Settings.passEnv`), as written.
 */
export const namesPassed = (listed: readonly string[]) => {
  const judged = listed.map((variable, i) => {
    const why = passRefusalOf({
      variable,
      wellFormed: NAME.test(variable),
      own: OWN_PREFIXES,
      telemetry: isTelemetry(variable),
    });
    return { variable, said: why === null ? undefined : REFUSED_WORDS[why](variable, i + 1) };
  });
  const person = judged.flatMap(({ variable, said }) => (said === undefined ? [variable] : []));
  return {
    person: [...new Set(person)].sort(),
    passed: [...new Set([...ownPassed(), ...person])].sort(),
    refused: judged.flatMap(({ said }) => (said === undefined ? [] : [said])),
  };
};

/** Every name some process of a run inherits from `env`: a session on any harness, a check, or a program on the host. */
const inheritedNames = (env: Readonly<Record<string, string | undefined>>, passed: readonly string[]) =>
  new Set(
    Object.values(HARNESS_DECLARATIONS).flatMap((of) =>
      Object.keys(inheritedEnv(env, { harness: of.inherits, allowed: passed, onHost: true })),
    ),
  );

/**
 * The names of the daemon's variables that no run gets and that are a person's to move: those that read as credentials, and the others,
 * each in order. One that is set to nothing is not said.
 * @param env The daemon's environment, whose names are read.
 * @param passed The names let through (`namesPassed`).
 */
export const leftBehind = (env: Readonly<Record<string, string | undefined>>, passed: readonly string[]) => {
  const inherited = inheritedNames(env, passed);
  const said = Object.keys(env)
    .filter((name) => Boolean(env[name]))
    .sort()
    .map((name) => ({
      name,
      as: leftVariableOf({
        variable: name.toUpperCase(),
        inherited: inherited.has(name),
        expected: OWN_PREFIXES.some((prefix) => name.startsWith(prefix)) || isTelemetry(name) || SET_BY_THE_SYSTEM.includes(name),
        credentialEndings: CREDENTIAL_ENDINGS,
      }),
    }));
  const named = (kind: 'Credential' | 'Other') => said.flatMap(({ name, as }) => (as === kind ? [name] : []));
  return { credentials: named('Credential'), others: named('Other') };
};
