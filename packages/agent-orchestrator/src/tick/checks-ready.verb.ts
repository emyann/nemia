/**
 * Which checks of a step a pass leaves unfiled because a key of a Secret they name has no value (`checksReady`), and the one wait both
 * they and the steps ask (`keysWaited`, which `secretsReady` asks for the sessions and the commands).
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { awaitsSaid, stepUses } from '../secret/index.ts';
import { secretsStanding } from '../secret/standing.verb.ts';
import type { CheckSpec } from '../step/step.ts';
import { stepNamed } from './told.verb.ts';

/** What the wait reads of a pass's filing, and where it notes what waits. */
type Waited = Parameters<typeof stepNamed>[0] & { readonly notes: string[] };

/**
 * What each of `asked` waits for, by the uses `of` finds of it: nothing is read of the store where none names a key. Each is noted once on
 * `f`.
 * @param f The pass's filing.
 * @param asked What would be filed, each of a step.
 * @param of The uses one of them makes of a key.
 */
export const keysWaited = Effect.fnUntraced(function* <A extends { readonly step: string }>(
  f: Waited,
  asked: readonly A[],
  of: (one: A) => ReturnType<typeof stepUses>,
) {
  const naming = asked.map((one) => ({ one, uses: of(one) })).filter(({ uses }) => uses.length > 0);
  if (naming.length === 0) return new Set<A>();
  const factory = f.run.factory ?? DEFAULT_NAMESPACE;
  const standing = yield* secretsStanding(factory);
  const held = naming.map(({ one, uses }) => ({ one, said: awaitsSaid(factory, standing, uses) })).filter(({ said }) => said.length > 0);
  f.notes.push(...new Set(held.flatMap(({ one, said }) => said.map((why) => `${one.step}: ${why}`))));
  return new Set(held.map(({ one }) => one));
});

/**
 * The uses of the checks of step `name`, or of the one named.
 * @param f The pass's filing.
 * @param name The step.
 * @param check The check; undefined for every one of the step's.
 */
export const checkUses = (f: Waited, name: string, check: string | undefined) =>
  stepUses(name, stepNamed(f, name)).filter(({ by }) => by.kind === 'Check' && (check === undefined || by.name === `${name}/${check}`));

/**
 * Those of the checks `checks` of step `name` that wait for no key, each other noted on `f`.
 * @param f The pass's filing.
 * @param name The step.
 * @param checks Its checks due to be filed.
 */
export const checksReady = Effect.fnUntraced(function* (f: Waited, name: string, checks: readonly CheckSpec[]) {
  const asked = checks.map((check) => ({ step: name, check }));
  const held = yield* keysWaited(f, asked, ({ check }) => checkUses(f, name, check.name));
  return asked.filter((one) => !held.has(one)).map(({ check }) => check);
});
