/**
 * Where a factory's Secrets stand as a run is judged on them (`secretsStanding`), read for one that may wait on a key alone
 * (`mayAwaitSecret`): names and never a value.
 */
import { Effect, Result } from 'effect';
import type { StepSpec } from '../step/step.ts';
import type { SecretsStanding } from './awaited.ts';
import { SecretDoor } from './secret.store.ts';
import { stepUses } from './step-uses.ts';
import { factoryServerUses } from './users.verb.ts';

/**
 * Whether what is said of a run may name a key of a Secret: a step or a check of it is given one, or its sessions load a server, which may
 * be.
 * @param steps The steps the run is judged by.
 */
export const mayAwaitSecret = (steps: readonly StepSpec[]) =>
  steps.some((step) => (step.agent?.mcp ?? []).length > 0 || stepUses(step.name, step).length > 0);

/**
 * Which keys of the factory's Secrets have a value, and what its servers name; a Secret that does not read is said, in the store's words,
 * and servers that do not read name none, since the step that loads one is refused in their record's own words.
 * @param factory The factory's name, `default` among them.
 */
export const secretsStanding = Effect.fnUntraced(function* (factory: string) {
  const servers = yield* Effect.orElseSucceed(factoryServerUses(factory), () => []);
  const keys = yield* Effect.result((yield* SecretDoor).secrets.keys(factory));
  return (
    Result.isFailure(keys)
      ? { set: [], servers, unread: keys.failure.message }
      : { set: keys.success.map(({ name, key }) => ({ name, key })), servers }
  ) satisfies SecretsStanding;
});
