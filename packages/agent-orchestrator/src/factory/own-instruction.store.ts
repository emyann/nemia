/**
 * The instruction a factory made from no template has of its own, which its tree holds once it takes one: a takeover by a template, and
 * its first add-on.
 */
import { Effect } from 'effect';
import { FactoryDoor } from './door/factories.store.ts';
import { workedOn, type Factory } from './factory.ts';
import { FactoryName } from './factory.model.ts';

/**
 * The instruction `factory` has, read where its file says it is kept: its words, null for none, and why what is there does not read, else
 * null. A factory that names no place and works on no repository has none.
 * @param factory The factory, made from no template.
 */
export const ownInstruction = Effect.fn('ownInstruction')(function* (factory: Factory) {
  if (factory.instruction === undefined && workedOn(factory).length === 0) return { words: null, error: null };
  const { words, error } = yield* (yield* FactoryDoor).instruction.read(FactoryName.read(factory.name));
  return { words, error };
});
