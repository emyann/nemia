/**
 * Two catalogs for the stories of the Catalogs pages (`Pages/CatalogsPage`, `Pages/CatalogPage`): a plugin marketplace and a skill
 * repository, each typed by `objects`' own Catalog, so a key the api adds or renames fails the typecheck here first.
 */
import type { Catalog } from 'objects';

/** The instant every fixture is read at, so a story draws the same words whatever day it is drawn on. */
const AT = '2026-12-04T10:00:00.000Z';

/** A plugin marketplace of two plugins, trusted. */
export const MARKETPLACE = {
  apiVersion: 'nemia/v1',
  kind: 'Catalog',
  metadata: { name: 'acme-market', creationTimestamp: AT, resourceVersion: '41' },
  spec: { source: 'acme/claude-plugins', trust: 'trusted' },
  status: {
    url: 'https://github.com/acme/claude-plugins',
    sourceType: 'github',
    shape: 'marketplace',
    ref: 'main',
    commit: '3f42807e90eff3946e623afa0688ee54c3b6843f',
    readAt: AT,
    items: [
      { name: 'formatter', kind: 'plugin', description: 'Formats a change before it is reviewed.', path: null, source: './plugins/formatter', installed: false },
      { name: 'deploy-tools', kind: 'plugin', description: null, path: null, source: 'acme/deploy-tools', installed: false },
    ],
  },
} satisfies Catalog;

/** A skill repository of two skills, unreviewed, one of them installed. */
export const SKILL_REPOSITORY = {
  apiVersion: 'nemia/v1',
  kind: 'Catalog',
  metadata: { name: 'my-skills', creationTimestamp: AT, resourceVersion: '42' },
  spec: { source: '/home/me/skills', trust: 'unreviewed' },
  status: {
    url: '/home/me/skills',
    sourceType: 'local',
    shape: 'skills',
    ref: 'main',
    commit: '0123456789abcdef0123456789abcdef01234567',
    readAt: AT,
    items: [
      { name: 'tidy', kind: 'skill', description: 'Tidies a folder.', path: 'tidy', source: null, installed: true },
      { name: 'packer', kind: 'skill', description: 'Packs a release.', path: 'deep/packer', source: null, installed: false },
    ],
  },
} satisfies Catalog;
