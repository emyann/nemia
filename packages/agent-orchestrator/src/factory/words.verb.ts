/**
 * `nemia factory words`, an entry of the command table: a factory's rules and instruction — read bare, and written or cleared one
 * part at a time: its rules, the text the store keeps for its instruction, or where its instruction is kept. The api's Factory
 * `words` and `putWords` (`objects`' Api) call its handler by its `input`, a body's part handed on as the flag that says it. The
 * stores' own reads and writes stay in `rules/rules.store.ts` and `instruction.store.ts`, through the Factory door.
 */
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { DEFAULT_NAMESPACE, FACTORY_WORDS_WORDS } from 'objects';
import { checked, type Served } from '../command/entry.verb.ts';
import { defaultFactoryRefusal, DEFAULT_INSTRUCTION, instructionPathRefusal, type InstructionAt } from './factory.ts';
import type { FactoryInstruction } from './instruction.store.ts';
import { keptJudged } from '../role/kept.verb.ts';
import { doorAt, FactoryDoor, filedFactory } from './door/factories.store.ts';
import { FactoryName } from './factory.model.ts';
import { Conflict, Invalid } from '../refusal/refusal.ts';

export type { FactoryInstruction };

/**
 * A factory's rules as they read: its factory's `name`; `file`, the file they are kept in; `words`, null where there are none; and `error`,
 * why the file there cannot be told to a step, else null. `removed`, on a clear alone: whether there were rules to remove.
 */
export type FactoryRules = { name: string; file: string; words: string | null; error: string | null; removed?: boolean };

/**
 * The rules of the factory `name` in the store `home`, read afresh where they are kept, through the Factory door. Refused as the
 * door refuses the read: the default factory, which keeps none (`Conflict`), a name that is no slug or whose file does not read
 * (`Invalid`), a name with no file (`NotFound`).
 * @param home The store's root.
 * @param name The factory's name, read as a slug.
 */
export const factoryRules = (home: string, name: string) =>
  Effect.map(
    doorAt(home, (door) => door.rules.read(FactoryName.read(name))),
    (read) => ({ name, ...read }),
  );

/**
 * The rules of the factory `name`, after they are written from `words`, removed where `words` is null, or only read where it is
 * undefined. Refused, writing nothing: the default factory (`Conflict`); a factory that is not there (`NotFound`) or does not read; blank
 * words and a frontmatter block (`Invalid`); and a templated factory whose tree is not rendered yet (`Conflict`).
 * @param name The factory's name.
 * @param words The words to write, null to remove the rules, undefined to read them.
 */
const ruled = (name: string, words: string | null | undefined) =>
  Effect.gen(function* () {
    const door = yield* FactoryDoor;
    const factory = FactoryName.read(name);
    if (words === null) {
      const removed = yield* door.rules.clear(factory);
      return { name, ...(yield* door.rules.read(factory)), removed };
    }
    if (words !== undefined) yield* door.rules.write(factory, words);
    return { name, ...(yield* door.rules.read(factory)) };
  });

/**
 * The instruction of the factory `name` in the store `home`, read afresh where its file says it is kept (`instructionAt`), through the
 * Factory door: the spelling the package's entry exports, for a caller that names its root. Refused as the door refuses its read.
 * @param home The store's root.
 * @param name The factory's name.
 */
export const factoryInstruction = (home: string, name: string) =>
  name === DEFAULT_NAMESPACE
    ? Effect.fail(new Conflict({ message: defaultFactoryRefusal('instruction'), details: { kind: 'Factory', name } }))
    : doorAt(home, (door) => door.instruction.read(FactoryName.read(name)));

/** The instruction of the factory `name`, read through the Factory door. */
const instructionNow = (name: string) =>
  Effect.gen(function* () {
    return yield* (yield* FactoryDoor).instruction.read(FactoryName.read(name));
  });

/**
 * The factory `name`'s spec with its instruction kept at `at`, a path kept as `path.normalize` spells it, or, `at` undefined, the key
 * removed, so it reads `NEMIA.md` in its first folder again; written back through the door. Refused before anything is written: a path
 * that is not one (`instructionPathRefusal`, `Invalid`), the factory (`filedFactory`), and one made from a template, whose instruction
 * is its tree's (`Invalid`).
 * @param name The factory's name.
 * @param at Where its instruction is kept: a path in its first folder, the store, or undefined to remove the key.
 */
export const instructionPlaced = (name: string, at: InstructionAt | undefined) =>
  Effect.gen(function* () {
    if (at !== undefined && 'path' in at) {
      const bad = instructionPathRefusal(at.path);
      if (bad)
        return yield* Effect.fail(
          new Invalid({
            message: `${bad} Nothing was changed.`,
            details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid', field: 'instruction' }] },
          }),
        );
    }
    const factory = yield* filedFactory(name, 'instruction');
    if (factory.tree !== undefined)
      return yield* Effect.fail(
        new Invalid({
          message: `${name} is made from a template, and its instruction is its tree's NEMIA.md, at ${path.join(factory.tree, DEFAULT_INSTRUCTION)}: write it with nemia factory words ${name} --instruction <path>. Nothing was changed.`,
          details: { kind: 'Factory', name },
        }),
      );
    const { instruction: _was, ...rest } = factory;
    const kept = at === undefined ? undefined : 'path' in at ? { path: path.normalize(at.path) } : { store: true as const };
    return yield* (yield* FactoryDoor).factories.rewrite(kept === undefined ? rest : { ...rest, instruction: kept });
  });

/**
 * The instruction of the factory `name`, after its place is set at `at` in its spec (`instructionPlaced`): a path, the store, or null
 * for the key cleared; only read where `at` is undefined. Refused, writing nothing: as `instructionPlaced` says.
 * @param name The factory's name.
 * @param at Where to keep the instruction, null to clear the key, undefined to read.
 */
const placed = (name: string, at: InstructionAt | null | undefined) =>
  Effect.gen(function* () {
    if (at !== undefined) yield* instructionPlaced(name, at ?? undefined);
    return yield* instructionNow(name);
  });

/** A factory's instruction once written or cleared, and, cleared, whether there was text to remove. */
type Instructed = FactoryInstruction & { removed?: boolean };

/**
 * The instruction of the factory `name`, after its text in the store is written from `words` or removed where `words` is null, through
 * the Factory door. Refused, writing nothing: the default factory and the factory as `factoryInstruction` refuses it; an instruction its
 * file keeps in its first folder (`Conflict`, naming the file and the move to the store), and blank words (`Invalid`).
 * @param name The factory's name.
 * @param words The text to keep, or null to remove it.
 */
const instructed = (name: string, words: string | null) =>
  Effect.gen(function* () {
    const door = (yield* FactoryDoor).instruction;
    const factory = FactoryName.read(name);
    if (words === null) {
      const removed = yield* door.clear(factory);
      return { ...(yield* door.read(factory)), removed } satisfies Instructed;
    }
    yield* door.write(factory, words);
    return yield* door.read(factory);
  });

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
export type FactoryWords = { name: string; rules: FactoryRules; instruction: FactoryInstruction & { removed?: boolean } };

/** Whether what is asked writes the factory's instruction, or changes where it is kept, and so which words are its instruction. */
const instructs = ({ instruction, clearInstruction, path, store, clearPlace }: WordsInput) =>
  instruction !== undefined || clearInstruction === true || path !== undefined || store === true || clearPlace === true;

/** Refuses a write of the factory's instruction to a caller who does not hold `factory-instruction` there; asks nothing of any other. */
const instructionJudged = (args: WordsInput) =>
  instructs(args)
    ? keptJudged('factory-instruction', args.factory, {
        object: { kind: 'Factory', name: args.factory },
        field: 'spec.instruction',
        does: "writing the factory's instruction",
        notDone: 'Nothing was written.',
      })
    : Effect.void;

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
 * and both read after. Refused, writing nothing: more than one part named, and a put that names none (`Invalid`); a write of the
 * instruction, or of where it is kept, by a caller who does not hold `factory-instruction` (`Forbidden`, `Ungranted`); the default factory
 * (`Conflict`); a factory that is not there (`NotFound`) or does not read; blank words and a rules frontmatter block (`Invalid`); a
 * path that is not one; an instruction its file keeps in a folder when the store's text is asked for (`Conflict`); and a templated
 * factory whose tree is not rendered yet.
 */
export const FACTORY_WORDS: Served<FactoryWords, WordsInput> = {
  ...FACTORY_WORDS_WORDS,
  input: WordsInput,
  handler: (args) => checked(FACTORY_WORDS_WORDS.check(args)).pipe(Effect.andThen(instructionJudged(args)), Effect.andThen(wordsOf(args))),
};
