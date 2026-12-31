/**
 * The products group's handlers (`objects`' `ProductsGroup`): the files the steps of runs left, in every factory (`/api/products`) or one
 * (`/api/namespaces/<ns>/products`), a page at a time with what the whole list comes to, off their rows; one by the name the list gave it;
 * its bytes, served as a step's own file is (`servedAs`), `Gone` once they are removed or lost; and its removal, which only whoever may
 * delete its run may ask (`REQUEST_ATTRIBUTES`, `judgedAs`).
 */
import path from 'node:path';
import { HttpApiSchema } from 'effect/http-api';
import { productBytes, productGet, productRemoved, productsListed, productTable } from 'agent-orchestrator';
import { Api, Gone, NotFound, type Product } from 'objects';
import { readsBounded } from '../objects/answer-bound.ts';
import { answered, answeredIn, answeredWriteIn } from '../objects/refused.ts';
import { attachedAs } from '../objects/attached.ts';
import { type PictureAsked, servedAs } from '../objects/served-as.ts';
import { listOrTable } from '../objects/table.ts';

/** Why a product has no bytes to answer, as the refusal that says so. */
const without = ({ metadata: { name }, spec }: Product, said: 'removed' | 'lost' | 'absent') => {
  const where = `nemia get products --field-selector spec.run=${spec.run} lists the files its run still has`;
  if (said === 'absent')
    return new NotFound({
      details: { kind: 'Product', name },
      message: `${name} cannot be read as a file: a link or a folder stands at ${spec.path}. ${where}.`,
    });
  const why = said === 'removed' ? 'was removed' : 'is lost: its bytes are no longer in the store, and Nemia did not remove them';
  return new Gone({ message: `${name} ${why}. ${where}.`, details: { state: said } });
};

/** The bytes of a product, as the request asked them, under its own file name. */
const content = (namespace: string, name: string, asked: PictureAsked) =>
  answeredIn(namespace, async (s) => {
    const { product, opened } = await s.inRequest(productBytes(namespace, name));
    if (opened.said !== 'served') throw without(product, opened.said);
    const file = path.posix.basename(product.spec.path);
    const served = await servedAs(s, file, opened.bytes, asked, 'private, no-cache');
    return HttpApiSchema.withHeaders({ body: served.body, headers: { ...served.headers, 'content-disposition': attachedAs(file) } });
  });

/** The list's query as the package reads it, its limit a number. */
const askedOf = ({ limit, ...query }: { readonly limit?: string; readonly continue?: string; readonly fieldSelector?: string }) => ({
  ...query,
  ...(limit === undefined ? {} : { limit: Number(limit) }),
});

export const productsHandlers = readsBounded(Api, 'products', (handlers) =>
  handlers
    .handle('listAll', ({ query }) =>
      listOrTable(
        answered((s) => s.inRequest(productsListed(null, askedOf(query)))),
        productTable,
      ),
    )
    .handle('list', ({ params: { namespace }, query }) =>
      listOrTable(
        answeredIn(namespace, (s) => s.inRequest(productsListed(namespace, askedOf(query)))),
        productTable,
      ),
    )
    .handle('getAll', ({ params: { name } }) => answered((s) => s.inRequest(productGet(null, name))))
    .handle('get', ({ params: { namespace, name } }) => answeredIn(namespace, (s) => s.inRequest(productGet(namespace, name))))
    .handle('content', ({ params: { namespace, name }, query }) => content(namespace, name, query))
    .handle('delete', ({ params: { namespace, name } }) => answeredWriteIn(namespace, (s) => s.inRequest(productRemoved(namespace, name)))),
);
