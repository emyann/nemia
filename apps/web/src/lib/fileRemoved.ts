/** What the removal of a file changes on the board, so every place that lists it agrees at once. */
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import type { Product, ProductList } from 'objects';
import { productQuery, PRODUCTS_KEY } from './api/products.ts';
import { runsMoved } from './runWrites.ts';

/**
 * The lists the board holds written with a file that was removed, then read again: a file whose run is gone leaves them, any other stays as
 * it is now; and its run's own page, where there is one, is read again too.
 * @param client The board's query client.
 * @param after The file, as the api answered its removal.
 */
export const fileRemoved = async (client: QueryClient, after: Product) => {
  const { name } = after.metadata;
  const present = after.status.owner === 'present';
  const written = present ? [after] : [];
  client.setQueryData(productQuery(name).queryKey, after);
  client.setQueriesData<InfiniteData<ProductList>>(
    { queryKey: PRODUCTS_KEY },
    (held) =>
      held && {
        ...held,
        pages: held.pages.map((page) => ({ ...page, items: page.items.flatMap((one) => (one.metadata.name === name ? written : [one])) })),
      },
  );
  await Promise.all([client.invalidateQueries({ queryKey: PRODUCTS_KEY }), ...(present ? [runsMoved(client, after.spec.run)] : [])]);
};
