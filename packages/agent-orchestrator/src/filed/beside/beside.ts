/**
 * What a step's session is mounted of what its workspace needs besides itself: the paths the run's place answered (`beside`), as mounts the
 * backend alone is given.
 */
import type { BesideMounts } from '../../../contracts/beside-mounts.contract.ts';

/**
 * The mounts of what a step's workspace needs besides itself: each path the place named that the session is not mounted already, writable
 * where the workspace's programs write it and the step's fence writes, read-only otherwise, found where the place says this machine has it,
 * and the backend's alone, since the programs a session starts need it and its harness has no rule about it. Pure.
 */
export const besideMounts: BesideMounts = ({ beside, mounted, writes }) =>
  beside
    .filter((b, i) => !mounted.includes(b.path) && beside.findIndex((c) => c.path === b.path) === i)
    .map((b) => {
      const mount = { path: b.path, readOnly: b.access !== 'write' || !writes, backendOnly: true as const };
      return b.from === undefined ? mount : { ...mount, from: b.from };
    });
