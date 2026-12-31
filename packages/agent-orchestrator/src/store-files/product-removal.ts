/**
 * The removal of one product a person asks for: what the ask does (`productRemovalAsked`), and what is done of a removal already asked
 * (`productRemovalDue`), each proved law by law (contracts/product-removal.contract.ts). `products.store.ts` asks both. Pure.
 */
import type { ProductRemovalAsked, ProductRemovalDue } from '../../contracts/product-removal.contract.ts';

/**
 * What an ask to remove a product does (contracts/product-removal.contract.ts): one already gone is answered as it is, whatever its
 * run does, but its row goes where the run was removed since.
 * @param asked Whether the product's run is at rest, whether it is gone, and the state the product's row says.
 */
export const productRemovalAsked: ProductRemovalAsked = (asked) => {
  if (asked.state !== 'kept') return asked.runGone ? 'drop' : 'already';
  return asked.atRest || asked.runGone ? 'remove' : 'inPlay';
};

/**
 * What is done of a removal already asked (contracts/product-removal.contract.ts).
 * @param seen Whether the run is at rest, and the file as its row says it and as the folder shows it now.
 */
export const productRemovalDue: ProductRemovalDue = (seen) => {
  const { atRest, row, file } = seen;
  if (file === null) return 'say';
  return atRest && file.size === row.size && file.writtenMs === row.writtenMs ? 'unlink' : 'letGo';
};
