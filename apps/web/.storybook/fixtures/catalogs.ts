/**
 * Three catalogs for the stories of the Catalogs pages (`Pages/CatalogsPage`, `Pages/CatalogPage`): a plugin marketplace, a skill
 * repository and a repository of packages, each typed by `objects`' own Catalog, so a key the api adds or renames fails the typecheck
 * here first.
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
      { name: 'formatter', kind: 'plugin', description: 'Formats a change before it is reviewed.', path: null, source: './plugins/formatter', installed: true },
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

/** A repository of packages, trusted, holding every kind a card counts. */
export const PACKAGES = {
  apiVersion: 'nemia/v1',
  kind: 'Catalog',
  metadata: { name: 'nemia-packages', creationTimestamp: AT, resourceVersion: '43' },
  spec: { source: 'nemia/packages', trust: 'trusted' },
  status: {
    url: 'https://github.com/nemia/packages',
    sourceType: 'github',
    shape: 'packages',
    ref: 'main',
    commit: 'abcdef0123456789abcdef0123456789abcdef01',
    readAt: AT,
    items: [
      { name: 'security-review', kind: 'add-on', description: null, path: 'add-ons/security-review', source: null, installed: false },
      { name: 'approve-candidates', kind: 'add-on', description: null, path: 'add-ons/approve-candidates', source: null, installed: false },
      { name: 'build', kind: 'workflow', description: null, path: 'workflows/build', source: null, installed: false },
      { name: 'quick', kind: 'workflow', description: null, path: 'workflows/quick', source: null, installed: false },
      { name: 'intake', kind: 'workflow', description: null, path: 'workflows/intake', source: null, installed: false },
      { name: 'grace', kind: 'agent', description: null, path: 'agents/grace', source: null, installed: false },
      { name: 'look', kind: 'skill', description: null, path: 'skills/look', source: null, installed: false },
      { name: 'shadcn', kind: 'skill', description: null, path: 'skills/shadcn', source: null, installed: false },
      { name: 'tsverify', kind: 'skill', description: null, path: 'skills/tsverify', source: null, installed: false },
      { name: 'grilling', kind: 'skill', description: null, path: 'skills/grilling', source: null, installed: false },
      { name: 'sdlc', kind: 'template', description: null, path: 'templates/sdlc', source: null, installed: false },
    ],
  },
} satisfies Catalog;
