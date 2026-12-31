/**
 * A command that reads all of the disk and writes only the folders it is given: the system's wall around one command of the host's, not a
 * session's. A session's wall (`wall-backend.ts`) hides the home; here the home is read, its sockets answer and the network is open, so
 * a program goes on using the person's configuration, helpers and agents, and a link it follows leads it to no write outside the paths.
 *
 * It takes no pid namespace and does not end with its parent: a SIGTERM to its process group reaches the command itself, which cleans up
 * behind it, and what the command leaves running lives on.
 */
import type { Grant } from '../../contracts/wall.contract.ts';
import { bound, realOf, seatbeltProfileOf } from './wall-backend.ts';

/** `paths` as the disk has them, each once; one given twice is read only where either says so. */
const onDisk = (paths: readonly Grant[]) => {
  const modes = new Map<string, Grant['mode']>();
  for (const { path, mode } of paths) {
    const real = realOf(path);
    modes.set(real, modes.get(real) === 'read' ? 'read' : mode);
  }
  return [...modes].map(([path, mode]) => ({ path, mode }) satisfies Grant);
};

/**
 * The command to start so that `command` writes only the paths given: what is not among them is read, and refused a write by the system.
 * @param program The program that makes the machine's wall (`WallRead`'s).
 * @param paths Each path at its mode, absolute and there: written, or kept from a write inside a folder that is.
 * @param cwd The folder the command is typed in.
 * @param command The command and its arguments.
 */
export const writesOnly = (program: string, paths: readonly Grant[], cwd: string, command: readonly string[]) => {
  const grants = bound(onDisk(paths));
  if (process.platform === 'darwin') return { cmd: program, args: ['-p', seatbeltProfileOf(grants, []), ...command] };
  const binds = grants.flatMap((g) => [g.mode === 'read' ? '--ro-bind' : '--bind', g.path, g.path]);
  return { cmd: program, args: ['--ro-bind', '/', '/', '--dev', '/dev', ...binds, '--chdir', cwd, '--', ...command] };
};
