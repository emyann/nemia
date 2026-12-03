/**
 * A factory's rules, the words told to every agent hired into it: read, written or removed through the Factory door (`FactoryDoor`)
 * for `nemia factory words` (`words.verb.ts`); `factoryRules(home, name)` reads the files at the root it is handed, for the package's
 * callers not yet on it.
 */
import { doorAt, FactoryDoor } from '../door/factories.store.ts';
import { Effect } from 'effect';
import { FactoryName } from '../factory.model.ts';

/**
 * A factory's rules as they read: its factory's `name`; `file`, the file they are kept in; `words`, null where there are none; and `error`,
 * why the file there cannot be told to a step, else null. `removed`, on a clear alone: whether there were rules to remove.
 */
export type FactoryRules = { name: string; file: string; words: string | null; error: string | null; removed?: boolean };

/**
 * The rules of the factory `name` in the store `home`, read afresh where they are kept, through the Factory door. Refused as the
 * door refuses the read: the default factory, which keeps none (`Conflict`), a name that is no slug or whose file does not read
 * (`Invalid`), a name with no file (`Missing`).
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
 * undefined. Refused, writing nothing: the default factory (`Conflict`); a factory that is not there (`Missing`) or does not read; blank
 * words and a frontmatter block (`Invalid`); and a templated factory whose tree is not rendered yet (`Conflict`).
 * @param name The factory's name.
 * @param words The words to write, null to remove the rules, undefined to read them.
 */
export const ruled = (name: string, words: string | null | undefined) =>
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
