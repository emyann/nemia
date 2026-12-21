/**
 * What Add asks of a catalog's item: the upgrade the Add sheet sends to the api's dry run and files with the digest of the plan it
 * answered. Pure; proved by `contracts/catalog-add.contract.ts`.
 */
import type { CatalogAddAskOf } from '../../contracts/catalog-add.contract';

/** The item's address in the catalog, as an upgrade attaches it. */
const addressOf = (item: { readonly kind: string; readonly name: string }, catalog: string) =>
  item.kind === 'add-on' ? item.name + '@' + catalog : item.kind + '/' + item.name + '@' + catalog;

/**
 * The upgrade that adds `item` of the catalog `catalog`, or null where a factory takes nothing of the kind from it.
 * @param shape The catalog's shape.
 * @param catalog The catalog's name.
 * @param item The item's kind and name in the catalog.
 * @param choice The name the workflow takes (without the spaces around it) and the starts ticked.
 */
export const catalogAddAsk: CatalogAddAskOf = (shape, catalog, item, choice) => {
  if (shape !== 'packages' || item.kind === 'template' || item.kind === 'plugin') return null;
  const block = addressOf(item, catalog);
  const given = choice.name;
  const renamed = item.kind === 'workflow' && given !== '' && given !== item.name;
  if (renamed && choice.accepted.length > 0)
    return { addOns: [{ name: block }], renames: [{ block, name: given }], accept: [...choice.accepted] };
  if (renamed) return { addOns: [{ name: block }], renames: [{ block, name: given }] };
  if (choice.accepted.length > 0) return { addOns: [{ name: block }], accept: [...choice.accepted] };
  return { addOns: [{ name: block }] };
};
