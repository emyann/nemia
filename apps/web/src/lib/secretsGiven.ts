import type { Program } from 'objects';

/**
 * Each key of a Secret a program is given, as a person reads it: `github/token as GITHUB_TOKEN`.
 * @param env The program's variables, as it declares them.
 */
export const secretsGiven = (env: Program['spec']['env']) =>
  Object.entries(env ?? {}).flatMap(([as, value]) =>
    typeof value === 'string' ? [] : [`${value.valueFrom.secretKeyRef.name}/${value.valueFrom.secretKeyRef.key} as ${as}`],
  );
