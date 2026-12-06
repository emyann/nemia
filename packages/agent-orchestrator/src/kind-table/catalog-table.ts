/**
 * A page of catalogs as a table (`catalogTable`), Kubernetes' server-side printing of a list (objects' `Table`): the columns
 * `nemia get catalogs` prints, a row per catalog of the page in its order. Pure.
 */
import type { Catalog, ObjectMeta, Table, TableColumnDefinition } from 'objects';
import { column, tableOf } from './table-of.ts';

/** A page of catalogs, as a list answers it. */
type Page<Item> = { readonly metadata: { readonly continue?: string; readonly resourceVersion?: string }; readonly items: readonly Item[] };

/** The columns of a catalog's row, in the order its cells are. */
const CATALOG_COLUMNS: readonly TableColumnDefinition[] = [
  column('Name', "The catalog's name.", 0),
  column('Trust', "The person's trust label: official, trusted or unreviewed.", 0),
  column('Shape', 'A plugin marketplace or a skill repository.', 0),
  column('Items', 'How many items it lists.', 0, 'integer'),
  column('Source', 'Where it is read from.', 1),
];

/**
 * `list` as a table: `CATALOG_COLUMNS`, and a row per catalog of the page.
 * @param list The page of catalogs, as the list answers it.
 */
export const catalogTable = <
  Item extends { readonly metadata: ObjectMeta; readonly spec: Catalog['spec']; readonly status: Catalog['status'] },
>(
  list: Page<Item>,
) =>
  tableOf(list, CATALOG_COLUMNS, ({ metadata, spec, status }: Item) => [
    metadata.name,
    spec.trust,
    status.shape,
    status.items.length,
    spec.source,
  ]) satisfies Table;
