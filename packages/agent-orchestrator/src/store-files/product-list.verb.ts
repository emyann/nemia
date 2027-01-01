/**
 * The files steps left as one list a person reads and removes from: a page of it with what the whole comes to (`productsListed`), one
 * (`productGet`), its bytes (`productBytes`) and its removal (`productRemoved`). A list and a read of one are answered off the rows and
 * open no file; the bytes are opened as a step's own file is (`productOpened`), so one found gone is said so there and in the list alike.
 */
import { Effect } from 'effect';
import { API_VERSION, LIST_PAGE, type Product, type ProductList } from 'objects';
import { noProductFixes } from '../fixes/index.ts';
import { badLimit, badToken, continueToken, continuedAfter, pageSizeOf } from '../object/page.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { typeOf } from '../resource/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { BESIDE_STEP } from './paths.store.ts';
import { productSelected } from './product-field.ts';
import { productName, type ProductListed, type ProductPlace } from './product-list.store.ts';
import { productOpened } from './read.verb.ts';

/** What a request asks of the list: its page, and what it keeps. */
export type ProductsQuery = {
  readonly limit?: number | undefined;
  readonly continue?: string | undefined;
  readonly fieldSelector?: string | undefined;
};

/** When a product was made, as its object says it: when its file was last written, else when it was first listed. */
const madeAt = ({ writtenMs, listedAt }: ProductListed) => (writtenMs === null ? (listedAt ?? '') : new Date(writtenMs).toISOString());

/** The product a row is, as the api serves it. */
const objectOf = (row: ProductListed) =>
  ({
    apiVersion: API_VERSION,
    kind: 'Product',
    metadata: {
      name: productName(row),
      namespace: row.factory,
      creationTimestamp: madeAt(row),
      resourceVersion: String(row.version),
    },
    spec: {
      run: row.run,
      ...(row.step === BESIDE_STEP ? {} : { step: row.step }),
      path: row.path,
      kind: typeOf(row.path).kind,
      ...(row.formerFactory === null ? {} : { factory: row.formerFactory }),
    },
    status: { state: row.state, size: row.size, owner: row.runGone === 1 ? 'removed' : 'present' },
  }) satisfies Product as Product;

/** The place of the list the `continue` token `token` was made of, or its refusal. */
const placeOf = (token: string) => {
  const said = continuedAfter(token);
  if (said instanceof Invalid) return said;
  const [, folder, path] = /^([1-9]\d*) (.+)$/s.exec(said) ?? [];
  return folder === undefined || path === undefined ? badToken(token) : ({ folder: Number(folder), path } satisfies ProductPlace);
};

/**
 * A page of the products of a factory's runs, or of every run's, that the query keeps, the newest folder's first, and what all of them come
 * to by state. `Invalid` for a limit, a token or a selector the list does not take.
 * @param namespace The factory whose runs left them, or null for every one.
 * @param query The page asked, and what it keeps.
 */
export const productsListed = Effect.fn('productsListed')(function* (namespace: string | null, query: ProductsQuery) {
  const limit = query.limit ?? null;
  const size = pageSizeOf(limit, LIST_PAGE);
  if (size === undefined) return yield* badLimit(limit);
  const selected = productSelected(query.fieldSelector);
  if (selected instanceof Invalid) return yield* selected;
  const after = query.continue === undefined ? null : placeOf(query.continue);
  if (after instanceof Invalid) return yield* after;
  const { products } = yield* RunDoor;
  const asked = { factory: namespace, selected };
  const rows = yield* products.paged(asked, after, size + 1);
  const page = rows.slice(0, size);
  const last = page.at(-1) ?? null;
  const { totals, remaining } = yield* products.summed(asked, last);
  return {
    apiVersion: API_VERSION,
    kind: 'ProductList',
    metadata: {
      ...(rows.length > size && last !== null ? { continue: continueToken(`${last.folder} ${last.path}`) } : {}),
      remainingItemCount: remaining,
      totals,
    },
    items: page.map(objectOf),
  } satisfies ProductList;
});

/** No product of the factory has the name. */
const noProduct = (namespace: string | null, name: string) =>
  new NotFound({
    details: { kind: 'Product', name, remedies: noProductFixes() },
    message: `no file a step left is named ${name}${namespace === null ? '' : ` in ${namespace}`}.`,
  });

/** The row of the product named `name` of a run of `namespace`, any for null; `NotFound` where there is none. */
const rowOf = Effect.fnUntraced(function* (namespace: string | null, name: string) {
  const row = yield* (yield* RunDoor).products.called(name);
  if (row === undefined || (namespace !== null && row.factory !== namespace)) return yield* noProduct(namespace, name);
  return row;
});

/**
 * The product named `name`; `NotFound`, naming the list, where there is none.
 * @param namespace The factory of its run, or null for any.
 * @param name The name the list gave it.
 */
export const productGet = (namespace: string | null, name: string) => Effect.map(rowOf(namespace, name), objectOf);

/**
 * The bytes of the product named `name`, or why there are none, with the product; its row is made to say so where they are found gone.
 * @param namespace The factory of its run.
 * @param name The name the list gave it.
 */
export const productBytes = Effect.fn('productBytes')(function* (namespace: string, name: string) {
  const row = yield* rowOf(namespace, name);
  return { product: objectOf(row), opened: yield* productOpened(row.run, row.step, row.path) };
});

/**
 * The bytes of the product named `name` removed for good: the product as it is after. `Conflict` while its run is in play, or where its
 * file changed meanwhile; one already gone is answered as it is, and where its run is gone too it leaves the list.
 * @param namespace The factory of its run.
 * @param name The name the list gave it.
 */
export const productRemoved = Effect.fn('productRemoved')(function* (namespace: string, name: string) {
  yield* rowOf(namespace, name);
  return objectOf(yield* (yield* RunDoor).products.remove(name));
});
