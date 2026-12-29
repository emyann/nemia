/**
 * The folder a program keeps its own files in across a restart and an upgrade (`factories/<factory>/state/<program>`), which its task is
 * handed as `STATE_DIRECTORY`, systemd's name for a service's. It is found by the factory and the program, never by the task, whose id
 * changes at each upgrade, and it goes with its factory's folder alone: a program stopped, upgraded or no longer declared leaves its own.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { writeWhole } from '../whole-file/whole-file.store.ts';

/** The variable a program reads its state folder's path from. */
export const STATE_DIRECTORY = 'STATE_DIRECTORY';

/**
 * The state folder of a program.
 * @param home The store's root.
 * @param factory The factory's name.
 * @param program The program's name.
 */
export const programStateDir = (home: string, factory: string, program: string) => path.join(home, 'factories', factory, 'state', program);

/** The names in `dir`, or none where it is absent. */
const namesIn = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);

/** The programs an upgrade renames, each old name with its new one. */
const Renames = Schema.Array(Schema.Struct({ from: Schema.String, to: Schema.String }));

/** The file that says which renames an upgrade has begun and their state not yet followed: a dot no program's name opens on. */
const renamingFile = (home: string, factory: string) => programStateDir(home, factory, '.renames.json');

/** The renames begun and not ended in a factory, or none. */
const renaming = (home: string, factory: string) => {
  const file = renamingFile(home, factory);
  return fs.existsSync(file) ? Schema.decodeUnknownSync(Schema.fromJsonString(Renames))(fs.readFileSync(file, 'utf8')) : [];
};

/**
 * Moves one renamed program's state to its new name: only where the old name has a folder, and the new one none or an empty one, so a
 * move done is not done again and no state is written over.
 */
const followed = (home: string, factory: string, { from, to }: (typeof Renames.Type)[number]) => {
  const [old, now] = [programStateDir(home, factory, from), programStateDir(home, factory, to)];
  if (fs.existsSync(old) && namesIn(now).length === 0) fs.renameSync(old, now);
};

/**
 * The state folder of a program, made where it is absent, for its owner alone (0700). Where an upgrade that renames the program to this
 * name was cut before its state followed, the state follows first, so the program never starts on an empty folder beside its own.
 * @param home The store's root.
 * @param factory The factory's name.
 * @param program The program's name.
 */
export const programStateMade = (home: string, factory: string, program: string) => {
  for (const one of renaming(home, factory)) if (one.to === program) followed(home, factory, one);
  fs.mkdirSync(programStateDir(home, factory, program), { recursive: true, mode: 0o700 });
};

/**
 * Makes an upgrade's change of a factory's tree with the state of each program it renames: the renames are written down before `swap`,
 * and the state follows after it, so one cut between the two is ended by whichever comes first, the program's filing
 * (`programStateMade`) or the upgrade's next pass. Answers what `swap` did.
 * @param home The store's root.
 * @param factory The factory's name.
 * @param renames The programs renamed, each old name with its new one.
 * @param swap Puts the new tree in place, and answers whether it did.
 */
export const programStateFollowing = (home: string, factory: string, renames: typeof Renames.Type, swap: () => boolean) => {
  if (renames.length === 0) return swap();
  fs.mkdirSync(path.dirname(renamingFile(home, factory)), { recursive: true, mode: 0o700 });
  writeWhole(renamingFile(home, factory), JSON.stringify(renames));
  const done = swap();
  if (done) for (const one of renames) followed(home, factory, one);
  fs.rmSync(renamingFile(home, factory), { force: true });
  return done;
};
