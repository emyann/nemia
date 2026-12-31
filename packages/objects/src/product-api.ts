/**
 * The products over HTTP (`ProductsGroup`): listed across every factory or in one, read by name, opened, and removed. The list is a page at
 * a time and cannot be watched: its query declares no `watch`, since a watch reads its whole list again at each change, and this one holds
 * every file every run left.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from 'effect/http-api';
import { BadRequest, Gone, listQuery, NotFound, objectErrors } from './api-errors.ts';
import { namespaceParams } from './api-params.ts';
import { Product, ProductList } from './product.ts';
import { SERVED_FILE_HEADERS, servedAs } from './served-file.ts';
import { Table } from './table.ts';

/** The name of a product, as its list answers it. */
const productName = { name: Schema.String.annotate({ description: 'The name of the file, as the list of products answered it.' }) };

/** A product by its factory and its name. */
const productParams = {
  namespace: Schema.String.annotate({ description: "The namespace the file is in: its run's factory." }),
  ...productName,
};

/** What a list of products is narrowed by, and its page. */
const productListQuery = {
  limit: listQuery.limit,
  continue: listQuery.continue,
  fieldSelector: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'What the list is narrowed to, its terms joined by commas, all of which a file must match: spec.run=<run>, spec.step=<step>, spec.factory=<the deleted factory it came from>, status.state=kept, removed or lost, and status.owner=present or removed, whether its run is there, each with = or ==, each given once.',
    }),
  ),
};

/** A product's bytes, under the headers that serve an agent's file safely, and its name. */
const ProductContent = HttpApiSchema.WithHeaders(Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()), {
  ...SERVED_FILE_HEADERS,
  'content-disposition': Schema.String,
});

/** The files steps of runs left: listed, read, opened and removed. */
export class ProductsGroup extends HttpApiGroup.make('products').add(
  HttpApiEndpoint.get('listAll', '/api/products', {
    query: productListQuery,
    success: [ProductList, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the files the steps of every run left, in any factory, a page at a time, the newest first, with how many files and bytes the whole list comes to by state. Answers a ProductList, or the same page as a Table where the request asks for one. It cannot be watched: ask it again.',
  ),
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/products', {
    params: namespaceParams,
    query: productListQuery,
    success: [ProductList, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the files the steps of the runs of one factory left, a page at a time, the newest first, with how many files and bytes the whole list comes to by state. Answers a ProductList, or the same page as a Table where the request asks for one. It cannot be watched: ask it again.',
  ),
  HttpApiEndpoint.get('getAll', '/api/products/:name', {
    params: productName,
    success: Product,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one file a step left, by the name the list gave it, whichever factory its run is of: its run, step, path, size and state. Answers the Product, without its bytes.',
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/products/:name', {
    params: productParams,
    success: Product,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one file a step of a run of the factory left, by the name the list gave it: its run, step, path, size and state. Answers the Product, without its bytes.',
  ),
  HttpApiEndpoint.get('content', '/api/namespaces/:namespace/products/:name/content', {
    params: productParams,
    query: servedAs,
    success: ProductContent,
    error: [BadRequest, NotFound, Gone],
  }).annotate(
    OpenApi.Description,
    "Reads the bytes of one file a step left, with the headers that serve an agent's file safely, or a small picture of it where as asks one (thumbnail or preview). Answers Gone where the file was removed or lost, its details.state saying which.",
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/products/:name', {
    params: productParams,
    success: Product,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Removes the bytes of one file a step left, for good; the file stays listed as removed for as long as its run is kept, and leaves the list where its run is gone. Allowed to whoever may delete the run. Answers the Product as it is after; one already removed or lost is answered as it is. Conflict while the run is still in play, or where the file changed as it was being removed: nothing is removed then.',
  ),
) {}
