/**
 * The files the steps of every run left (`GET /api/products`, or a factory's alone), read through the objects' client as `objects` says
 * them (`ProductList`, `Product`): a page at a time with what all of them come to, one by its name, where its bytes are read, and its
 * removal. A text's bytes are read by that address in steps.ts, as every file's are.
 */
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE, Product, ProductList } from 'objects';
import { call, listed, read, write } from './objects.ts';

/** What the list is asked: the factory whose runs left the files, null for every one, and the api's own selector, none for all. */
export type ProductsAsked = { readonly namespace: string | null; readonly fieldSelector?: string };

/** The most files a page of the list holds. */
const PAGE = '50';

/** What every read of the list is kept under, whatever it asked. */
export const PRODUCTS_KEY = ['products', 'list'] as const;

/**
 * The files, a page after another, the newest first: read on each visit and never polled, since the api's list cannot be watched, what was
 * asked before kept while another ask is read.
 * @param asked The factory and the selector asked.
 */
export const productsQuery = (asked: ProductsAsked) =>
  infiniteQueryOptions({
    queryKey: [...PRODUCTS_KEY, asked] as const,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const query = {
        limit: PAGE,
        ...(asked.fieldSelector === undefined ? {} : { fieldSelector: asked.fieldSelector }),
        ...(pageParam === undefined ? {} : { continue: pageParam }),
      };
      const { namespace } = asked;
      return namespace === null
        ? call((c) => c.products.listAll({ query }).pipe(Effect.flatMap(listed)), read(ProductList))
        : call((c) => c.products.list({ params: { namespace }, query }).pipe(Effect.flatMap(listed)), read(ProductList));
    },
    getNextPageParam: (last) => last.metadata.continue,
    placeholderData: keepPreviousData,
    retry: false,
  });

/**
 * One file by the name the list gave it, whichever factory it is of: a name no file has any more is refused (404).
 * @param name The file's name in the list.
 */
export const productQuery = (name: string) =>
  queryOptions({
    queryKey: ['products', 'one', name] as const,
    queryFn: () => call((c) => c.products.getAll({ params: { name } }), read(Product)),
    retry: false,
  });

/**
 * Where the api serves the bytes of the file.
 * @param product The file, as the list has it.
 */
export const productFileUrl = ({ metadata: { name, namespace = DEFAULT_NAMESPACE } }: Pick<Product, 'metadata'>) =>
  `/api/namespaces/${encodeURIComponent(namespace)}/products/${encodeURIComponent(name)}/content`;

/**
 * Removes the file's bytes for good. Answers it as it is after; rejects with the api's refusal in full: its run still in play (409), or a
 * caller who may not delete that run (403).
 * @param product The file, as the list has it.
 */
export const removeProduct = ({ metadata: { name, namespace = DEFAULT_NAMESPACE } }: Pick<Product, 'metadata'>) =>
  call(
    (c) => c.products.delete({ params: { namespace, name } }),
    write(Product, 'The file may be removed: read the list again before removing it again.'),
  );
