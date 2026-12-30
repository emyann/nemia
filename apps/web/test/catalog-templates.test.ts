import assert from 'node:assert';
import { test } from 'vitest';
import type { Catalog, CatalogItemKind, CatalogShape, CatalogTrust } from 'objects';
import { sourceParts, templateSource } from '../src/lib/api/catalogSource.ts';
import { catalogTemplates } from '../src/lib/catalogTemplates.ts';

const AT = '2026-12-04T10:00:00.000Z';

/** The catalog `name` of a shape and a trust label, holding an item of each of `kinds`, named by its kind. */
const catalog = (name: string, shape: CatalogShape, trust: CatalogTrust, kinds: readonly CatalogItemKind[]) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Catalog',
    metadata: { name, creationTimestamp: AT, resourceVersion: '1' },
    spec: { source: name, trust },
    status: {
      url: name,
      sourceType: 'local',
      shape,
      ref: 'main',
      commit: '0123456',
      readAt: AT,
      items: kinds.map((kind) => ({ name: kind, kind, description: null, path: null, source: null, installed: false })),
    },
  }) satisfies Catalog;

/** The template of the catalog `name`, as the form offers it. */
const offer = (name: string, trust: CatalogTrust) => ({
  source: `template@${name}`,
  name: 'template',
  catalog: name,
  trust,
  description: null,
});

/** What the catalogs hold, and the templates offered of them. */
const ROWS: readonly (readonly [string, readonly Catalog[], readonly ReturnType<typeof offer>[]])[] = [
  ['no catalog', [], []],
  [
    'its template alone, not its add-ons and blocks',
    [catalog('one', 'packages', 'trusted', ['add-on', 'workflow', 'template', 'agent', 'skill'])],
    [offer('one', 'trusted')],
  ],
  [
    'a marketplace and a skill repository',
    [catalog('m', 'marketplace', 'official', ['plugin']), catalog('s', 'skills', 'trusted', ['skill'])],
    [],
  ],
  [
    'two templates of one name, an unreviewed one too',
    [catalog('one', 'packages', 'official', ['template']), catalog('two', 'packages', 'unreviewed', ['template'])],
    [offer('one', 'official'), offer('two', 'unreviewed')],
  ],
];

test('catalogTemplates offers each template of a repository of packages by the name the api makes it by, with its trust', () => {
  for (const [what, catalogs, offers] of ROWS) assert.deepEqual(catalogTemplates(catalogs), offers, what);
});

test("sourceParts takes a template's name apart as templateSource wrote it, and says no catalog for one Nemia builds in", () => {
  assert.deepEqual(sourceParts(templateSource('mill', 'alice-packages')), { name: 'mill', catalog: 'alice-packages' });
  assert.deepEqual(sourceParts('sdlc'), { name: 'sdlc', catalog: undefined });
});
