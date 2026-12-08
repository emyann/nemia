/**
 * The pass that writes each factory's first list of the skills it uses (`skills.json`), from what it uses today, and takes what an earlier
 * release kept elsewhere into it: the Skill items of `library.json`, which the file is then written again without. Level-triggered: it
 * reads what is on disk and acts on that alone, so a second run changes nothing, and a daemon stopped half way is finished by the next
 * start. The skills a record turned off (`skillOverrides`) are taken in by the Factory door's pass of the records
 * (`moveVolumes`, `skillOverridesFolded`).
 */
import fs from 'node:fs';
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE, type FactoryListing } from '../factory/factory.ts';
import { listedAt } from '../factory/door/factories.store.ts';
import { derivedSkillsIn } from '../library/library.verb.ts';
import { readLibraryAdds, skillAddsLeft, writeLibraryAdds } from '../library/library.store.ts';
import { skillListFile, writeSkillList, readSkillList, type SkillList } from './skill-list.store.ts';

/** The rows of the skills `names`, each only named: what a first list holds of what a factory used. */
const namedRows = (names: readonly string[]) =>
  Object.fromEntries(names.map((skill) => [skill, { gets: 'named' as const }])) satisfies SkillList;

/**
 * The factory `name`'s list written where it has none, and the Skill items of its `library.json` taken into it: a factory with a record of
 * its adds keeps the skills that record held, one with none the library skills its workflows resolve today. Answers whether it wrote.
 * @param listing The store's factories, as the Factory door lists them.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
function listWritten(listing: readonly FactoryListing[], home: string, name: string) {
  const left = skillAddsLeft(home, name);
  const there = fs.existsSync(skillListFile(home, name));
  const recorded = readLibraryAdds(home, name) !== undefined;
  if (there && !left.length) return false;
  const was = there ? readSkillList(home, name) : {};
  const wanted = there || recorded ? left : [...derivedSkillsIn(listing, home, name), ...left];
  const added = wanted.filter((skill) => was[skill] === undefined);
  if (!there || added.length) writeSkillList(home, name, { ...was, ...namedRows(added) });
  if (left.length) writeLibraryAdds(home, name, readLibraryAdds(home, name) ?? []);
  return true;
}

/**
 * The first list of each factory's skills written (`listWritten`), or of the one `only` names: `default` and every factory that reads.
 * A factory whose files do not read is reported with the problem, and the rest still go on.
 * @param home The store's root.
 * @param only The one factory to write for, or none for every factory.
 */
export const skillListsWritten = Effect.fn('skillListsWritten')(function* (home: string, only?: string) {
  const listing = yield* listedAt(home);
  const names = only === undefined ? [DEFAULT_NAMESPACE, ...listing.flatMap((f) => ('error' in f ? [] : [f.name]))] : [only];
  const written: string[] = [];
  const problems: { factory: string; message: string }[] = [];
  for (const name of new Set(names)) {
    try {
      if (listWritten(listing, home, name)) written.push(name);
    } catch (e) {
      problems.push({ factory: name, message: e instanceof Error ? e.message : String(e) });
    }
  }
  return { written, problems };
});
