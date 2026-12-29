/**
 * Where a recorded local MCP server stands on this machine, read now off the disk and the engine and never by starting it
 * (`serverInstallPhase`): what a listing serves as `status.install` and what holds a step that names one. It installs nothing.
 */
import { Effect } from 'effect';
import type { ServerInstallTask } from '../../../contracts/server-install.contract.ts';
import { asked, EngineService } from '../../runtime-client.ts';
import { npmSaid } from '../../workspace/npm-said.verb.ts';
import { serverInstallPhase } from './install.ts';
import { installFiled, packageDisk, packageHash, serverProgram } from './install.store.ts';
import type { LocalServer } from './local.ts';

/**
 * Where the last install of a package stands, off the engine: its id, how many were filed since the package was last in place, and when it
 * ended. One the engine does not hold, never filed or forgotten, is none.
 * @param home The store's root.
 * @param hash The package's name on the disk (`packageHash`).
 */
export const installStanding = Effect.fnUntraced(function* (home: string, hash: string) {
  const none = { task: 'none' satisfies ServerInstallTask as ServerInstallTask, id: null, tries: 0, endedAt: 0 };
  const filed = installFiled(home, hash);
  if (filed === undefined) return none;
  const e = yield* EngineService;
  const { state } = yield* asked('view', e.view(filed.task));
  if (!state.brief) return { ...none, tries: Math.max(0, filed.tries - 1) };
  const task: ServerInstallTask = !state.settled ? 'atWork' : state.settled === 'succeeded' ? 'succeeded' : 'failed';
  const endedAt = Date.parse(state.attempts.at(-1)?.endedAt ?? state.filedAt ?? '') || 0;
  return { task, id: filed.task, tries: filed.tries, endedAt };
});

/**
 * Where the local server `server` stands: its phase, and why where it failed, which says whether Nemia tries again (its package did not
 * install) or its record is to be corrected (its package has no such program).
 * @param home The store's root.
 * @param server The server as its record holds it.
 */
export const serverInstall = Effect.fnUntraced(function* (home: string, server: LocalServer) {
  const hash = packageHash(server.package);
  const disk = packageDisk(home, hash);
  const found = disk === 'installed' ? serverProgram(home, server) : undefined;
  const last = disk === 'installed' ? undefined : yield* installStanding(home, hash);
  const program = found !== undefined && 'program' in found;
  const phase = serverInstallPhase({ disk, task: last?.task ?? 'none', program });
  if (phase !== 'failed') return { phase };
  if (found !== undefined && 'refused' in found) return { phase, message: found.refused };
  const said = last?.id ? `: ${yield* npmSaid(yield* EngineService, last.id)}` : '.';
  return { phase, message: `Its package did not install, and Nemia tries again${said}` };
});
