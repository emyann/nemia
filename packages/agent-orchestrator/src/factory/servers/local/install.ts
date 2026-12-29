/**
 * The decisions of a local server's package (`contracts/server-install.contract.ts`): what the keeper does about one on a pass, what a
 * person is told of it, and which of its programs a server starts. Pure; the folder is `install.store.ts`'s and the loop `keep.verb.ts`'s.
 */
import type { PackageProgramOf, ServerInstallMoveOf, ServerInstallPhaseOf } from '../../../../contracts/server-install.contract.ts';

/**
 * What the keeper does about one package on a pass.
 * @param seen What the pass read of the package: the records, the disk and the engine.
 */
export const serverInstallMove: ServerInstallMoveOf = (seen) => {
  if (seen.task === 'atWork') return 'wait';
  if (!seen.named) return seen.disk !== 'none' && seen.unnamedLong && !seen.inUse ? 'remove' : 'rest';
  if (seen.disk === 'installed') return 'rest';
  if (seen.disk === 'staged' && seen.task === 'succeeded') return 'place';
  return seen.task === 'failed' && !seen.retryDue ? 'rest' : 'install';
};

/**
 * Where a recorded server's package stands, as a person is told it.
 * @param read What was read of the package, and whether it has the program the server starts.
 */
export const serverInstallPhase: ServerInstallPhaseOf = (read) => {
  if (read.disk === 'installed') return read.program ? 'installed' : 'failed';
  return read.task === 'failed' ? 'failed' : 'installing';
};

/**
 * The program a server starts, as `npm exec` chooses one: the one asked, else the package's only one, else the one named as the package.
 * @param given The package's programs and what the record asks.
 */
export const packageProgram: PackageProgramOf = (given) => {
  const { programs, aliases, unscoped, asked } = given;
  const first = programs.at(0);
  if (first === undefined) return { refused: 'NoProgram' };
  if (asked !== null) return programs.includes(asked) ? { program: asked } : { refused: 'NotThere' };
  if (programs.length === 1 || aliases) return { program: first };
  return programs.includes(unscoped) ? { program: unscoped } : { refused: 'Several' };
};
