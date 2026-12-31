/**
 * Where a path really is: at the bottom of the store's tree, since the layer reads a run's folder of worktrees by it
 * (`store-files/run-files.store.ts`) and forgetting and pruning a run read by it the workspaces its record names.
 */
import fs from 'node:fs';
import path from 'node:path';

/**
 * A path as git names a worktree: every link on the way followed, as far as the path exists, and the rest as written. A store under a
 * link — a home directory on another disk, or macOS's `/var` in `/private/var` — would otherwise hold no worktree git lists.
 * @param p The path, absolute or relative to the working folder.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
export function resolved(p: string): string {
  try {
    return fs.realpathSync(p);
  } catch {
    const parent = path.dirname(p);
    return parent === p ? p : path.join(resolved(parent), path.basename(p));
  }
}
