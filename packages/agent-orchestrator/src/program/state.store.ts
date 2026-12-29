/**
 * The folder a program keeps its own files in across a restart and an upgrade (`factories/<factory>/state/<program>`), which its task is
 * handed as `STATE_DIRECTORY`, systemd's name for a service's. It is found by the factory and the program, never by the task, whose id
 * changes at each upgrade, and it goes with its factory's folder alone: a program stopped, upgraded or no longer declared leaves its own.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The variable a program reads its state folder's path from. */
export const STATE_DIRECTORY = 'STATE_DIRECTORY';

/**
 * The state folder of a program.
 * @param home The store's root.
 * @param factory The factory's name.
 * @param program The program's name.
 */
export const programStateDir = (home: string, factory: string, program: string) => path.join(home, 'factories', factory, 'state', program);

/**
 * The state folder of a program, made where it is absent, for its owner alone (0700).
 * @param home The store's root.
 * @param factory The factory's name.
 * @param program The program's name.
 */
export const programStateMade = (home: string, factory: string, program: string) => {
  fs.mkdirSync(programStateDir(home, factory, program), { recursive: true, mode: 0o700 });
};

/** The names in `dir`, or none where it is absent. */
const namesIn = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);

/**
 * Moves the state of each program an upgrade renamed to its new name: only where the old name has a folder, and the new one none or an
 * empty one, so a move done is not done again and no state is written over.
 * @param home The store's root.
 * @param factory The factory's name.
 * @param renames The programs renamed, each old name with its new one.
 */
export const programStateMoved = (home: string, factory: string, renames: readonly { readonly from: string; readonly to: string }[]) => {
  for (const { from, to } of renames) {
    const [old, now] = [programStateDir(home, factory, from), programStateDir(home, factory, to)];
    if (fs.existsSync(old) && namesIn(now).length === 0) fs.renameSync(old, now);
  }
};
