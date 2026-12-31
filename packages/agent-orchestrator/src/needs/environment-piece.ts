/**
 * The doctor's `environment` piece: what of the server's own environment no run gets, by name and never a value, and the two ways to give
 * a run one of them. The read runs in the daemon, so `nemia upgrade` says it once the server is on the new release.
 */
import type { ReadinessFix, ReadinessPiece } from 'objects';
import { leftBehind, namesPassed, PASS_ENV } from '../pass-env/pass-env.ts';

/** A token kept as a Secret, which a step, a check or a program then names. */
const IN_A_SECRET = {
  message:
    "keep each token in a Secret of the factory that needs it, name it in the step, check or program, and take it out of the server's environment",
  command: 'nemia factory secret set <factory> <secret> <key>',
  startable: false,
  kind: 'typed',
} as const satisfies ReadinessFix;

/** The names `person` lists already and those to add, let through by the service's setting. */
const letThrough = (person: readonly string[]) =>
  ({
    message: "or let a variable that is no token reach every run of every factory, giving the service's other settings again",
    command: `nemia service install --env ${PASS_ENV}=${[...person, '<names>'].join(',')}`,
    startable: false,
    kind: 'typed',
  }) satisfies ReadinessFix;

/**
 * What of the server's environment stays with it: missing where one reads as a credential, which a run that relied on it now goes without,
 * or where a name of `NEMIA_PASS_ENV` may not pass; else met, naming what else stays. No run waits on it.
 * @param env The server's environment, whose names are read.
 * @param listed The names a person listed in `NEMIA_PASS_ENV` (`Settings.passEnv`).
 */
export const environmentPiece = (env: Readonly<Record<string, string | undefined>>, listed: readonly string[]) => {
  const { person, passed, refused } = namesPassed(listed);
  const { credentials, others } = leftBehind(env, passed);
  const said = [
    ...(credentials.length > 0 ? [`no run gets ${credentials.join(', ')} from the server's environment`] : []),
    ...refused,
    ...(others.length > 0 ? [`these stay with the server too: ${others.join(', ')}`] : []),
  ];
  return {
    name: 'environment',
    area: 'service',
    cost: 'server',
    state: credentials.length > 0 || refused.length > 0 ? 'missing' : 'met',
    message: said.length > 0 ? said.join('; ') : "a run gets nothing of the server's environment but what it needs",
    fixes: [...(credentials.length > 0 ? [IN_A_SECRET] : []), ...(said.length > 0 ? [letThrough(person)] : [])],
  } satisfies ReadinessPiece as ReadinessPiece;
};
