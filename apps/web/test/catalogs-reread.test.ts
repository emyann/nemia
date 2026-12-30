/**
 * The catalogs read again after an add is filed to a factory (`rereadCatalogs`, src/lib/catalogsReread.ts): at once, and once more when
 * the factory has applied it or held it, with no sheet open to see it.
 */
import { QueryClient } from '@tanstack/react-query';
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { CATALOGS_KEY } from '../src/lib/api/catalogSource.ts';
import { factoriesQuery, type Factory } from '../src/lib/api/factories.ts';
import { rereadCatalogs } from '../src/lib/catalogsReread.ts';
import { filed } from './markup.fixture.ts';

/** A client whose catalogs are read and whose factory mill stands as `apply` says, asking the api nothing. */
function client(apply: Factory['apply']) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
  const stands = (now: Factory['apply']) => queryClient.setQueryData([...factoriesQuery.queryKey], [filed('mill', { apply: now })]);
  const read = () => queryClient.setQueryData([...CATALOGS_KEY], []);
  const stale = () => queryClient.getQueryState([...CATALOGS_KEY])?.isInvalidated;
  stands(apply);
  read();
  return { queryClient, stands, read, stale };
}

for (const end of ['applied', 'held'] as const)
  test(`the catalogs are read again at the filing, and once more when the factory has ${end} it`, async () => {
    const { queryClient, stands, read, stale } = client('applying');
    rereadCatalogs(queryClient, 'mill');
    assert.equal(stale(), true, 'at the filing');
    read();
    stands('applying');
    await new Promise((told) => setImmediate(told));
    assert.equal(stale(), false, 'not while it is applying');
    stands(end);
    await new Promise((told) => setImmediate(told));
    assert.equal(stale(), true, 'and at the end');
    read();
    stands(end);
    await new Promise((told) => setImmediate(told));
    assert.equal(stale(), false, 'once');
  });
