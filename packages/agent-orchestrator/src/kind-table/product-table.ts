/**
 * A page of the files steps left as a table (`productTable`), Kubernetes' server-side printing of a list (objects' `Table`): the columns
 * `nemia get products` prints, a row per file of the page, and under them what the whole list comes to. Pure.
 */
import { PRODUCT_STATES, type ProductList, type Table, type TableColumnDefinition } from 'objects';
import { sizeOf } from '../artifacts/artifacts.ts';
import { column, tableOf } from './table-of.ts';

/** The columns of a product's row, in the order its cells are. */
const PRODUCT_COLUMNS: readonly TableColumnDefinition[] = [
  column('Name', "The file's name, which `nemia get`, `nemia download` and `nemia delete` take.", 0),
  column('Run', 'The run whose step left it.', 0),
  column('Step', "The step that left it; empty for what was found beside the run's worktrees.", 0),
  column('Path', "Its path in the step's files folder.", 0),
  column('State', 'Whether it is kept, removed or lost.', 0),
  column('Size', 'Its size, as last seen; empty where it was never seen.', 0),
  column('Written', 'When it was last written, or first listed where that is not known.', 1),
];

/** What the whole list comes to, a state with no file left out: `12 kept, 3.4 MB; 1 lost, 20 B`. */
const summaryOf = ({ metadata: { totals } }: ProductList) => {
  const said = PRODUCT_STATES.flatMap((state) => {
    const { files, bytes } = totals[state];
    return files === 0 ? [] : [`${files} ${state}, ${sizeOf(bytes)}`];
  });
  return said.length === 0 ? {} : { summary: `In all: ${said.join('; ')}` };
};

/**
 * `list` as a table: `PRODUCT_COLUMNS`, a row per product of the page, and what the whole list comes to.
 * @param list The page of products, as the list answers it.
 */
export const productTable = (list: ProductList) => {
  const table = tableOf(list, PRODUCT_COLUMNS, ({ metadata, spec, status }) => [
    metadata.name,
    spec.run,
    spec.step ?? '',
    spec.path,
    status.state,
    status.size === null ? '' : sizeOf(status.size),
    metadata.creationTimestamp,
  ]);
  return { ...table, metadata: { ...table.metadata, ...summaryOf(list) } } satisfies Table as Table;
};
