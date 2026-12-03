/**
 * `nemia factory words`, an entry of the command table: a factory's rules and instruction — read bare, and written or cleared one part
 * at a time: its rules, the text the store keeps for its instruction, or where its instruction is kept. The api's Factory `words` and
 * `putWords` (`objects`' Api) call its handler by its `input`, a body's part handed on as the flag that says it. Each part is written
 * by the verb that always wrote it (`rules/rules.verb.ts`, `instruction.verb.ts`), so the stores and their refusals are as before.
 */
import { Effect, Schema } from 'effect';
import { FACTORY_WORDS_WORDS } from 'objects';
import { checked, type Served } from '../command/entry.verb.ts';
import { instructed, placed, type FactoryInstruction } from './instruction.verb.ts';
import { ruled, type FactoryRules } from './rules/rules.verb.ts';

/**
 * What `nemia factory words` takes: the factory, and at most one part to write, as the flag that says it: `rules` or `instruction` the
 * words (the command line's runner reads them from `--rules` or `--instruction`), `clearRules` or `clearInstruction`, or where the
 * instruction is kept, `path`, `store` or `clearPlace`; none, a read. `put` is the api's own put, which names a part.
 */
export const WordsInput = Schema.Struct({
  factory: Schema.String,
  rules: Schema.optionalKey(Schema.String),
  clearRules: Schema.optionalKey(Schema.Boolean),
  instruction: Schema.optionalKey(Schema.String),
  clearInstruction: Schema.optionalKey(Schema.Boolean),
  path: Schema.optionalKey(Schema.String),
  store: Schema.optionalKey(Schema.Boolean),
  clearPlace: Schema.optionalKey(Schema.Boolean),
  put: Schema.optionalKey(Schema.Boolean),
});
export type WordsInput = typeof WordsInput.Type;

/** A factory's rules and instruction as they read, and, on a part a clear took off, whether it had anything to remove. */
type Words = { name: string; rules: FactoryRules; instruction: FactoryInstruction & { removed?: boolean } };

/** A factory's rules and instruction, as they read after the part named was written. */
const wordsOf = ({ factory, rules, clearRules, instruction, clearInstruction, path, store, clearPlace }: WordsInput) =>
  Effect.gen(function* () {
    const wroteRules = rules === undefined && clearRules !== true ? undefined : yield* ruled(factory, clearRules === true ? null : rules);
    const wroteInstruction =
      instruction === undefined && clearInstruction !== true
        ? undefined
        : yield* instructed(factory, clearInstruction === true ? null : (instruction ?? ''));
    const at = clearPlace === true ? null : store === true ? { store: true as const } : path === undefined ? undefined : { path };
    const wrotePlace = at === undefined ? undefined : yield* placed(factory, at);
    return {
      name: factory,
      rules: wroteRules ?? (yield* ruled(factory, undefined)),
      instruction: wroteInstruction ?? wrotePlace ?? (yield* placed(factory, undefined)),
    };
  });

/**
 * `nemia factory words`: the rules and the instruction of the factory `factory`, read bare; or the one part named written or cleared,
 * and both read after. Refused, writing nothing: more than one part named, and a put that names none (`Invalid`); the default factory
 * (`Conflict`); a factory that is not there (`Missing`) or does not read; blank words and a rules frontmatter block (`Invalid`); a
 * path that is not one; an instruction its file keeps in a folder when the store's text is asked for (`Conflict`); and a templated
 * factory whose tree is not rendered yet.
 */
export const FACTORY_WORDS: Served<Words, WordsInput> = {
  ...FACTORY_WORDS_WORDS,
  input: WordsInput,
  handler: (args) => Effect.andThen(checked(FACTORY_WORDS_WORDS.check(args)), wordsOf(args)),
};
