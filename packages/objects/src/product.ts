/**
 * A product as an object (`ProductsGroup`, `GET /api/products`): a file a step of a run left in its files folder, with where it came from
 * and whether its bytes are still there. Nemia never removes one by its age, so a person reads them as one list, with what they come to,
 * and removes one. No File (`file.ts`), which is what a person uploads for a start. Plain Schemas of JSON. Pure.
 */
import { Schema } from 'effect';
import { ARTIFACT_KINDS } from './words.ts';
import { API_VERSION, describedNumber, ListMeta, ObjectMeta } from './meta.ts';
import { PRODUCT_STATES } from './product-state.ts';
import { PRODUCT_OWNERS } from './words-deletion.ts';

/** Where a product came from: its run, its step and its path there; and what it is shown as. */
export const ProductSpec = Schema.Struct({
  run: Schema.String.annotate({ description: 'The run whose step left the file, by its name.' }),
  step: Schema.optionalKey(
    Schema.String.annotate({
      description: "The step that left it; absent for what was found beside the run's worktrees as they were removed, which is of no step.",
    }),
  ),
  path: Schema.String.annotate({
    description:
      "Its path from the step's files folder, its folders joined by /. Its bytes are read by nemia download, or over MCP as the resource nemia:///api/namespaces/<factory>/products/<name>/content.",
  }),
  kind: Schema.Literals(ARTIFACT_KINDS).annotate({
    description: 'What the file is shown as, by its name: an image, text, or other, which is only downloaded.',
  }),
  factory: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The factory its run was of, where that factory was deleted since and the file kept; absent otherwise.',
    }),
  ),
}).annotate({ description: 'Where the file came from, and what it is shown as.' });
export type ProductSpec = typeof ProductSpec.Type;

/** What became of a product, and its size. */
export const ProductStatus = Schema.Struct({
  state: Schema.Literals(PRODUCT_STATES).annotate({
    description: 'Whether its bytes are there: kept; removed, by a person or a prune; or lost, gone though Nemia did not remove them.',
  }),
  size: Schema.NullOr(Schema.Finite).annotate({
    description: 'Its size in bytes, as last seen, which one removed or lost keeps; null where it was never seen.',
  }),
  owner: Schema.Literals(PRODUCT_OWNERS).annotate({
    description: 'Whether its run is there: present; or removed, the run deleted and the file kept. No new run takes the file over.',
  }),
}).annotate({ description: 'What became of the file, its size, and whether its run is there.' });
export type ProductStatus = typeof ProductStatus.Type;

/** A file a step of a run left, as an object, in the namespace of its run's factory, or in `default` once that was deleted. */
export const Product = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Product').annotate({ description: 'What the object is: a Product, a file a step of a run left.' }),
  metadata: ObjectMeta,
  spec: ProductSpec,
  status: ProductStatus,
}).annotate({ identifier: 'Product' });
export type Product = typeof Product.Type;

/** What the products of one state come to. */
const ProductTotal = Schema.Struct({
  files: describedNumber('How many files are in the state.'),
  bytes: describedNumber('Their sizes as last seen, summed, in bytes.'),
});

/** What the products a list matches come to, by state. */
export const ProductTotals = Schema.Struct({
  kept: ProductTotal.annotate({ description: 'Those whose bytes are there.' }),
  removed: ProductTotal.annotate({ description: 'Those a person or a prune removed.' }),
  lost: ProductTotal.annotate({ description: 'Those whose bytes went though Nemia did not remove them.' }),
}).annotate({ description: 'What every file the list matches comes to, by state: not this page alone.' });
export type ProductTotals = typeof ProductTotals.Type;

/** A page of the products, the newest folder's first, with what all of them come to. */
export const ProductList = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: `The version the list is served under, ${API_VERSION}.` }),
  kind: Schema.Literal('ProductList').annotate({ description: 'What the object is: ProductList, a page of a list of Product.' }),
  metadata: Schema.Struct({ ...ListMeta.fields, totals: ProductTotals }).annotate({
    description: 'Where the page stands, and what all the files the list matches come to.',
  }),
  items: Schema.Array(Product).annotate({ description: 'The Product objects of this page, none with its bytes.' }),
}).annotate({ identifier: 'ProductList' });
export type ProductList = typeof ProductList.Type;
