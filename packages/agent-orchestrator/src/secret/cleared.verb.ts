/**
 * What a removed factory left of its Secrets, cleared before another is filed under its name: a removal that died between the factory's
 * record and its Secrets leaves values a new factory must not come to hold.
 */
import { Effect } from 'effect';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { SecretDoor } from './secret.store.ts';

/**
 * The Secrets kept under the name `factory` removed, where no factory has it: asked just before one is filed. Nothing where a factory has
 * the name now, or where that could not be read, which the filing itself refuses.
 * @param factory The name about to be filed.
 */
export const leftSecretsCleared = Effect.fn('leftSecretsCleared')(function* (factory: string) {
  const there = yield* Effect.match(factoryOrNone(factory), {
    onSuccess: () => true,
    onFailure: (refused) => refused._tag !== 'NotFound',
  });
  if (!there) yield* (yield* SecretDoor).secrets.removeAll(factory);
});
