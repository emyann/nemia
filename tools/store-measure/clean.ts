/**
 * Removes a copy of a store the measures made: its frozen folders are read-only, so write is given back to every directory first.
 */
import fs from 'node:fs';
import path from 'node:path';

/**
 * Removes `root`, a copy of a store, giving write back to every directory under it first.
 * @param root The folder to remove.
 */
export const removedStore = (root: string) => {
  if (fs.existsSync(root)) {
    for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true }))
      if (entry.isDirectory()) fs.chmodSync(path.join(entry.parentPath, entry.name), 0o755);
    fs.chmodSync(root, 0o755);
  }
  fs.rmSync(root, { recursive: true, force: true });
};
