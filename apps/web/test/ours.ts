/**
 * Which of the board's files its guards read: those `.gitattributes` does not mark another project's or a tool's output (the route
 * tree). Git says it (`ours` of `test-kit/repo`), so no guard over the board's source keeps a folder of its own to skip, and a vendored
 * folder the board takes in is one line of `.gitattributes`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ours as oursInRepo, REPO } from 'test-kit/repo';

/** The board's folder, from the repository's root. */
const BOARD = path
  .relative(REPO, path.join(import.meta.dirname, '..'))
  .split(path.sep)
  .join('/');

/**
 * Whether `file`, a path from a board's root — this board's, or a copy a test plants under a scratch root — is ours: judged as git would
 * judge it at the same place in this board, so a planted kit file is left out as the real one is.
 */
export const ours = (file: string) => oursInRepo(`${BOARD}/${file}`);

/** The folders of the parts every surface draws and of what they decide by, from a board's root. */
const PARTS = ['../../packages/ui/src/parts', '../../packages/ui/src/facts'];

/** The folder of the stylesheets the package `ui` writes by hand for every surface, from a board's root. */
export const SHEETS = '../../packages/ui/styles';

/**
 * The files the rules of the look are read over: every `.ts`, `.tsx` and `.css` of a board's `src` that is ours, every one of the parts
 * `ui` holds and of their facts, and each stylesheet it writes, which the board draws with as with its own, by path from the board's
 * root, sorted.
 * @param root The board's root, the real one or a scratch copy, whose `packages/ui` stands two folders up.
 */
export function boardSources(root: string) {
  const sheets = path.join(root, SHEETS);
  const shared = fs.existsSync(sheets) ? fs.readdirSync(sheets).map((name) => `${SHEETS}/${name}`) : [];
  const own = fs
    .readdirSync(path.join(root, 'src'), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(ts|tsx|css)$/.test(e.name))
    .map((e) => path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .filter(ours);
  const parts = PARTS.filter((dir) => fs.existsSync(path.join(root, dir))).flatMap((dir) =>
    fs
      .readdirSync(path.join(root, dir), { withFileTypes: true, recursive: true })
      .filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name))
      .map((e) => path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join('/')),
  );
  return [...own, ...parts, ...shared].sort();
}
