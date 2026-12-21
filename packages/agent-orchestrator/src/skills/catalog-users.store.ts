/**
 * What each factory takes from a catalog's repository, read for the Catalog's `factories`: the folders it pinned from there, and the
 * blocks its tree holds (`FactoryUses`), which `catalogUsersOf` weighs. Read once for a request.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { FactoryUses } from '../../contracts/catalog-users.contract.ts';
import { AGENTS_FOLDER, SKILLS_FOLDER, WORKFLOWS_FOLDER } from '../step/step.ts';
import { listedAt } from '../factory/door/factories.store.ts';
import { sameRepository } from './catalog/index.ts';

/** The names of the folders in `dir`; none where it is not there. */
const foldersIn = (dir: string) =>
  fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? [e.name] : [])) : [];

/** The names of the agent files in `dir` (`<name>.md`); none where it is not there. */
const agentsIn = (dir: string) =>
  fs.existsSync(dir) ? fs.readdirSync(dir).flatMap((file) => (file.endsWith('.md') ? [file.slice(0, -'.md'.length)] : [])) : [];

/**
 * The blocks a tree holds, as a factory's tree is laid out: a workflow is a folder of `workflows/`, beside `workflows/agents/` (a file
 * `<name>.md` for each agent) and `workflows/skills/` (a folder for each skill).
 * @param tree The factory's tree.
 */
const blocksIn = (tree: string) => {
  const holder = path.join(tree, WORKFLOWS_FOLDER);
  return [
    ...foldersIn(holder)
      .filter((name) => name !== AGENTS_FOLDER && name !== SKILLS_FOLDER)
      .map((name) => ({ kind: 'workflow' as const, name })),
    ...agentsIn(path.join(holder, AGENTS_FOLDER)).map((name) => ({ kind: 'agent' as const, name })),
    ...foldersIn(path.join(holder, SKILLS_FOLDER)).map((name) => ({ kind: 'skill' as const, name })),
  ] satisfies FactoryUses['holds'];
};

/**
 * Each factory of the store that reads, as the count of a catalog of the repository `repository` reads it: the folder of each package
 * it pinned from that repository (its template's and each add-on's), and the blocks its tree holds by kind and folder name.
 * @param home The store's root.
 * @param repository The catalog's repository, as the catalog reads it.
 */
export const factoryUsesOf = Effect.fn('factoryUsesOf')(function* (home: string, repository: string) {
  const listing = yield* listedAt(home);
  return [...listing]
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((f) => {
      if ('error' in f) return [];
      const pins = [f.template?.from, ...(f.template?.addOns ?? []).map((one) => one.from)];
      const pinned = pins.flatMap((from) =>
        from !== undefined && sameRepository(from.repository) === sameRepository(repository) ? [from.path] : [],
      );
      const tree = f.tree;
      const holds = pinned.length && tree !== undefined ? blocksIn(tree) : [];
      return [{ name: f.name, pinned, holds } satisfies FactoryUses];
    });
});
