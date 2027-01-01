/** The files the runs of made-up factories left, one factory of them deleted, as the api lists them and removes them. */
import { http, HttpResponse } from 'msw';
import type { Product, ProductList, ProductState } from 'objects';
import { FLAG_PNG } from './flag';

/** The deleted factory some of the files came from. */
export const DELETED = 'old-mill';

/** A file as the api lists it, the `at`th of its run's folder: of a run that is there, unless `gone` says it was deleted. */
const product = (at: number, spec: Product['spec'], state: ProductState, size: number, namespace: string, gone = false) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Product',
    metadata: {
      name: `${spec.run}.${at}.${String(at).padStart(16, '0')}`,
      namespace,
      creationTimestamp: '2026-12-05T11:30:00.000Z',
      resourceVersion: String(at),
    },
    spec,
    status: { state, size, owner: gone ? 'removed' : 'present' },
  }) satisfies Product;

const HERE = 'weigh-each-order-k2p4';
const KEPT = 'the-totals-of-a-basket-read-once-and-kept-for-the-day-z7t1';

/** A picture, a text, one that is only downloaded, of runs that are there. */
export const CHART = product(9, { run: HERE, step: 'draw', path: 'charts/order-weights.png', kind: 'image' }, 'kept', 48_200, 'mill');
export const NOTES = product(8, { run: HERE, step: 'write', path: 'notes.md', kind: 'text' }, 'kept', 212, 'mill');
const ARCHIVE = product(7, { run: HERE, step: 'pack', path: 'orders.zip', kind: 'other' }, 'kept', 7_340_032, 'mill');

/** One whose bytes went missing, and one a person removed, of the same run. */
export const LOST = product(6, { run: HERE, step: 'write', path: 'draft.md', kind: 'text' }, 'lost', 1_024, 'mill');
const REMOVED = product(5, { run: HERE, step: 'write', path: 'scratch.txt', kind: 'text' }, 'removed', 640, 'mill');

/** Two kept from the deleted factory, the first under a long name in nested folders. */
export const LONG = product(
  4,
  {
    run: KEPT,
    step: 'check',
    path: 'reports/december/week-52/every-basket-of-the-week-with-its-total-and-what-it-weighs.csv',
    kind: 'text',
    factory: DELETED,
  },
  'kept',
  92_160,
  'default',
  true,
);
export const TOTALS = product(3, { run: KEPT, step: 'check', path: 'totals.json', kind: 'text', factory: DELETED }, 'kept', 2_048, 'default', true);

/** Every file, the newest first. */
export const PRODUCTS = [CHART, NOTES, ARCHIVE, LOST, REMOVED, LONG, TOTALS];

/** The bytes of every picture. */
const picture = () => Uint8Array.from(atob(FLAG_PNG.slice(FLAG_PNG.indexOf(',') + 1)), (char) => char.charCodeAt(0)).buffer;

/** The text of every file that is read as one. */
export const TEXT = '# What each order weighs\n\nThe heaviest is **4.2 kg**.\n';

/** Whether `one` is kept by the term `term` of a selector. */
const keeps = (one: Product, term: string) => {
  const [field, value] = term.split('=');
  const said = { 'spec.run': one.spec.run, 'spec.factory': one.spec.factory, 'status.state': one.status.state, 'status.owner': one.status.owner };
  return Object.entries(said).some(([name, is]) => name === field && is === value);
};

/**
 * The page of the list that answers `items`, of `of` files in all.
 * @param items The files of the page.
 * @param of Every file the list matches.
 */
export const productList = (items: readonly Product[], of: readonly Product[] = items) => {
  const total = (state: ProductState) => {
    const those = of.filter(({ status }) => status.state === state);
    return { files: those.length, bytes: those.reduce((sum, { status }) => sum + (status.size ?? 0), 0) };
  };
  const totals = { kept: total('kept'), removed: total('removed'), lost: total('lost') };
  const more = items.length < of.length ? { continue: String(items.length) } : {};
  return {
    apiVersion: 'nemia/v1',
    kind: 'ProductList',
    metadata: { ...more, remainingItemCount: of.length - items.length, totals },
    items,
  } satisfies ProductList;
};

/** The headers the api gives a text it serves, each of which the board's client reads. */
const SERVED_TEXT = {
  'content-type': 'text/plain; charset=utf-8',
  'cache-control': 'private, no-cache',
  'x-content-type-options': 'nosniff',
  'content-security-policy': 'sandbox',
  'content-disposition': 'attachment',
};

/** The files a story's api holds, and each list it was asked, by its path and its selector. */
export type Held = { files: Product[]; asked: string[] };

/**
 * The api over `held`: the list, by its selector and its namespace, `page` files at a time; one file; its bytes; and its removal, after
 * which a file whose run is gone leaves the list.
 * @param held What the api holds, which a removal changes.
 * @param page How many files a page of the list holds.
 */
export const productHandlers = (held: Held, page = 50) => {
  const listed = (request: Request, namespace?: string) => {
    const { pathname, searchParams } = new URL(request.url);
    const selector = searchParams.get('fieldSelector') ?? '';
    held.asked.push(`${pathname} ${selector}`);
    const of = held.files.filter(
      (one) =>
        (namespace === undefined || one.metadata.namespace === namespace) &&
        selector.split(',').every((term) => term === '' || keeps(one, term)),
    );
    const from = Number(searchParams.get('continue') ?? 0);
    return HttpResponse.json({ ...productList(of.slice(from, from + page), of), metadata: metadataOf(of, from + page) });
  };
  const metadataOf = (of: readonly Product[], to: number) => productList(of.slice(0, to), of).metadata;
  const named = (name: unknown) => held.files.find((one) => one.metadata.name === name);
  const none = () =>
    HttpResponse.json(
      { apiVersion: 'nemia/v1', kind: 'Status', status: 'Failure', code: 404, reason: 'NotFound', message: 'no file a step left has that name.' },
      { status: 404 },
    );
  return [
    http.get('/api/products', ({ request }) => listed(request)),
    http.get('/api/namespaces/:namespace/products', ({ request, params }) => listed(request, String(params.namespace))),
    http.get('/api/products/:name', ({ params }) => {
      const found = named(params.name);
      return found ? HttpResponse.json(found) : none();
    }),
    http.get('/api/namespaces/:namespace/products/:name/content', ({ params }) =>
      named(params.name)?.spec.kind === 'image'
        ? HttpResponse.arrayBuffer(picture(), { headers: { 'content-type': 'image/png' } })
        : HttpResponse.arrayBuffer(new TextEncoder().encode(TEXT).buffer, { headers: SERVED_TEXT }),
    ),
    http.delete('/api/namespaces/:namespace/products/:name', ({ params }) => {
      const found = named(params.name);
      if (!found) return none();
      const after: Product = { ...found, status: { ...found.status, state: 'removed' } };
      held.files = held.files.flatMap((one) => (one !== found ? [one] : found.status.owner === 'removed' ? [] : [after]));
      return HttpResponse.json(after);
    }),
  ];
};
