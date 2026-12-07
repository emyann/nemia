/**
 * The run files an older store kept beside the keyspace, listed for the import (`runsImported`, `records.store.ts`): each
 * `runs/<id>.json`, each ask of `runs/<id>.asks/` and its `done/`, each claim of `started/`, with the key each goes to.
 */
import fs from 'node:fs';
import path from 'node:path';
import { asksDir, runFile, runsDir } from '../record/record.store.ts';
import { askDoneKey, askKeyOf, claimKey, runKey } from './run-keys.ts';

/** The file names of `dir`, sorted; none where it cannot be listed. */
const filesIn = (dir: string) => {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isFile() && !d.name.startsWith('.'))
      .map((d) => d.name)
      .sort();
  } catch {
    return [];
  }
};

/**
 * Where the claims of the cards started were kept as files, `<card>.json` each.
 * @param home The store's root folder.
 */
export const startedDir = (home: string) => path.join(home, 'started');

/** A file to import: where it is, the key it goes to, and where it is moved once imported. */
export type Planted = { readonly file: string; readonly key: string; readonly aside: string };

/**
 * The run files a store keeps, by run: each `runs/<id>.json` and each file of `runs/<id>.asks/` and its `done/`, and each claim of
 * `started/`, with the key each goes to and where it is moved aside.
 * @param home The store's root folder.
 */
export function runFilesOf(home: string) {
  const imported = path.join(home, 'imported');
  const runs = filesIn(runsDir(home))
    .filter((n) => n.endsWith('.json'))
    .map((n) => n.slice(0, -'.json'.length));
  const asksAt = (id: string) => asksDir(home, id);
  const ids = [
    ...new Set([
      ...runs,
      ...(() => {
        try {
          return fs
            .readdirSync(runsDir(home))
            .filter((n) => n.endsWith('.asks'))
            .map((n) => n.slice(0, -'.asks'.length));
        } catch {
          return [];
        }
      })(),
    ]),
  ].sort();
  const byRun = ids.map((id) => ({
    id,
    record: runs.includes(id)
      ? ({ file: runFile(home, id), key: runKey(id), aside: path.join(imported, 'runs', `${id}.json`) } satisfies Planted)
      : undefined,
    asks: [
      ...filesIn(asksAt(id)).map(
        (n) =>
          ({ file: path.join(asksAt(id), n), key: askKeyOf(id, n), aside: path.join(imported, 'runs', `${id}.asks`, n) }) satisfies Planted,
      ),
      ...filesIn(path.join(asksAt(id), 'done')).map(
        (n) =>
          ({
            file: path.join(asksAt(id), 'done', n),
            key: askDoneKey(id, n),
            aside: path.join(imported, 'runs', `${id}.asks`, 'done', n),
          }) satisfies Planted,
      ),
    ],
  }));
  const claims = filesIn(startedDir(home))
    .filter((n) => n.endsWith('.json'))
    .map(
      (n) =>
        ({
          card: n.slice(0, -'.json'.length),
          file: path.join(startedDir(home), n),
          key: claimKey(n.slice(0, -'.json'.length)),
          aside: path.join(imported, 'started', n),
        }) as const,
    );
  return { runs: byRun, claims };
}
