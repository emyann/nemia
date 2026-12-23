/**
 * `nemia catalogs add`, `nemia catalogs update` and `nemia catalogs trust`, asked of the api's Catalog group: a catalog added from its
 * source, read again, and given a trust label; and the lines each prints of what the api answers.
 */
import { CATALOGS_ADD_WORDS, CATALOGS_TRUST_WORDS, CATALOGS_UPDATE_WORDS, CATALOG_SHAPE_WORDS, CATALOG_TRUSTS, type Args } from 'objects';
import { asked } from '../../objects.ts';
import { pathSent, said, textArg } from '../requests.ts';

/** A commit as a person reads it: its first seven characters. */
const short = (commit: string) => commit.slice(0, 7);

/** A source that names a folder of this machine by a path, to be sent as the daemon reads it. */
const sourceSent = (typed: string) => (typed.startsWith('.') || typed.startsWith('/') ? pathSent(typed) : typed);

/**
 * `nemia catalogs add <source>`'s runner: the catalog added, its shape, how many items it lists and its trust label.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function catalogsAdd(args: Args) {
  const source = textArg(args, 'source') ?? '';
  const ref = textArg(args, 'ref');
  const name = textArg(args, 'name');
  const trust = CATALOG_TRUSTS.find((word) => word === textArg(args, 'trust'));
  const made = await asked(CATALOGS_ADD_WORDS.name, (c) =>
    c.catalogs.add({
      payload: {
        source: sourceSent(source),
        ...(ref !== undefined && { ref }),
        ...(name !== undefined && { name }),
        ...(trust !== undefined && { trust }),
      },
    }),
  );
  const { shape, items, ref: read, commit } = made.status;
  said([
    `${made.metadata.name}  ${CATALOG_SHAPE_WORDS[shape]}  ${items.length} items  ${read}@${short(commit)}  trust: ${made.spec.trust}`,
    `list its items: nemia get catalog ${made.metadata.name} -o yaml`,
  ]);
  return 0;
}

/**
 * `nemia catalogs update <name>`'s runner: the catalog read again, and the items it gained and lost.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function catalogsUpdate(args: Args) {
  const name = textArg(args, 'name') ?? '';
  const before = await asked(CATALOGS_UPDATE_WORDS.name, (c) => c.catalogs.get({ params: { name } }));
  const after = await asked(CATALOGS_UPDATE_WORDS.name, (c) => c.catalogs.update({ params: { name } }));
  const had = new Set(before.status.items.map((item) => item.name));
  const has = new Set(after.status.items.map((item) => item.name));
  const added = after.status.items.filter((item) => !had.has(item.name)).map((item) => `  added    ${item.name}`);
  const removed = before.status.items.filter((item) => !has.has(item.name)).map((item) => `  removed  ${item.name}`);
  said([
    `${name}  ${short(before.status.commit)} -> ${short(after.status.commit)}  ${after.status.items.length} items  trust: ${after.spec.trust}`,
    ...added,
    ...removed,
  ]);
  return 0;
}

/**
 * `nemia catalogs trust <name> <trust>`'s runner: the catalog read, then written with its new label at the resourceVersion read.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function catalogsTrust(args: Args) {
  const name = textArg(args, 'name') ?? '';
  const trust = CATALOG_TRUSTS.find((word) => word === textArg(args, 'trust'));
  if (trust === undefined) return 2;
  const read = await asked(CATALOGS_TRUST_WORDS.name, (c) => c.catalogs.get({ params: { name } }));
  const done = await asked(CATALOGS_TRUST_WORDS.name, (c) =>
    c.catalogs.put({
      params: { name },
      query: {},
      payload: { metadata: { name, resourceVersion: read.metadata.resourceVersion }, spec: { ...read.spec, trust } },
    }),
  );
  said([
    `${name}  trust: ${read.spec.trust} -> ${done.spec.trust}  (it is shown, and a factory upgrade that runs code from an unreviewed catalog is a person's to file)`,
  ]);
  return 0;
}
