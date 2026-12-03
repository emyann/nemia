/**
 * A factory's instruction, what Nemia is to know of the factory and no step is told (its agents are told its rules, `nemia factory
 * words <name> --rules`): where it is kept, set or cleared in the factory's spec, and the text the store keeps, written or cleared,
 * each through the Factory door, for `nemia factory words` (`words.verb.ts`).
 */
import path from 'node:path';
import { Effect } from 'effect';
import { defaultFactoryRefusal, DEFAULT_INSTRUCTION, instructionPathRefusal, type InstructionAt } from './factory.ts';
import type { FactoryInstruction } from './instruction.store.ts';
import { doorAt, FactoryDoor, filedFactory } from './door/factories.store.ts';
import { FactoryName } from './factory.model.ts';
import { Conflict, Invalid } from '../refusal/refusal.ts';
import { DEFAULT_NAMESPACE } from 'objects';

export type { FactoryInstruction };

/**
 * The instruction of the factory `name` in the store `home`, read afresh where its file says it is kept (`instructionAt`), through the
 * Factory door: the spelling the package's entry exports, for a caller that names its root. Refused as the door refuses its read.
 * @param home The store's root.
 * @param name The factory's name.
 */
export const factoryInstruction = (home: string, name: string) =>
  name === DEFAULT_NAMESPACE
    ? Effect.fail(new Conflict({ message: defaultFactoryRefusal('instruction') }))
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
      if (bad) return yield* Effect.fail(new Invalid({ message: `${bad} Nothing was changed.` }));
    }
    const factory = yield* filedFactory(name, 'instruction');
    if (factory.tree !== undefined)
      return yield* Effect.fail(
        new Invalid({
          message: `${name} is made from a template, and its instruction is its tree's NEMIA.md, at ${path.join(factory.tree, DEFAULT_INSTRUCTION)}: write it with nemia factory words ${name} --instruction <path>. Nothing was changed.`,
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
export const placed = (name: string, at: InstructionAt | null | undefined) =>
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
export const instructed = (name: string, words: string | null) =>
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
