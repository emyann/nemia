/**
 * The catalogs of the stories of the Catalogs pages (`Pages/CatalogsPage`, `Pages/CatalogPage`) and of the New factory form: a plugin
 * marketplace, a skill repository and two repositories of packages, each typed by `objects`' own Catalog, so a key the api adds or renames
 * fails the typecheck here first; and the handler that lists them (`catalogsServed`).
 */
import { http, HttpResponse } from 'msw';
import type { Catalog, CatalogList, FactoryUpgradePlan } from 'objects';
import { upgradePlan } from './applied';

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
      { name: 'writer', kind: 'workflow', description: 'Drafts a piece, has it reviewed and files it.', path: 'workflows/writer', source: null, installed: false, factories: ['forge'] },
      { name: 'sdlc', kind: 'template', description: null, path: 'templates/sdlc', source: null, installed: false },
    ],
  },
} satisfies Catalog;

/**
 * A second repository of packages, unreviewed, holding another workflow named writer, two blocks of one name from two sources, and a
 * template that says what it is for.
 */
export const OTHER_PACKAGES = {
  apiVersion: 'nemia/v1',
  kind: 'Catalog',
  metadata: { name: 'alice-packages', creationTimestamp: AT, resourceVersion: '44' },
  spec: { source: 'alice/packages', trust: 'unreviewed' },
  status: {
    url: 'https://github.com/alice/packages',
    sourceType: 'github',
    shape: 'packages',
    ref: 'main',
    commit: '1234567890abcdef1234567890abcdef12345678',
    readAt: AT,
    items: [
      { name: 'writer', kind: 'workflow', description: 'Writes a long piece in four passes.', path: 'workflows/writer', source: null, installed: false, factories: [] },
      { name: 'editor', kind: 'agent', description: 'Reads a draft and marks what is weak.', path: 'agents/editor', source: null, installed: false, factories: ['forge', 'mill'] },
      { name: 'mill', kind: 'template', description: 'Grinds a backlog into small changes, each weighed before it leaves.', path: 'templates/mill', source: null, installed: false, factories: [] },
    ],
  },
} satisfies Catalog;

/**
 * The catalogs the api lists.
 * @param items The catalogs, in order.
 */
export const catalogsServed = (items: readonly Catalog[] = [PACKAGES, OTHER_PACKAGES]) => [
  http.get('/api/catalogs', () =>
    HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'CatalogList', metadata: {}, items: [...items] } satisfies CatalogList),
  ),
];

/**
 * The start the workflow writer suggests, under the name the workflow is given: a weekly time start, named by its workflow.
 * @param workflow The name the workflow takes in the factory.
 */
const weekly = (workflow: string) =>
  ({
    name: workflow,
    spec: { when: { kind: 'time', cron: '0 9 * * 1', brief: 'Write the weekly piece.' }, target: { kind: 'Workflow', name: workflow } },
  }) as const;

/**
 * What the api's dry run answers for adding the workflow writer of nemia-packages to a factory: the block it attaches, the steps and
 * agents it brings, a program it runs on the machine, and what it relies on, each overridable.
 * @param over What the plan says other than this.
 */
export const addPlan = (over: Partial<FactoryUpgradePlan> = {}) =>
  upgradePlan({
    name: 'forge',
    addOns: [{ name: 'workflow/writer@nemia-packages', to: '1.0.0' }],
    installs: {
      runs: ['carried/spell-check.ts'],
      roles: [],
      servers: [],
      secrets: [],
      steps: ['add writer/draft', 'add writer/review'],
      reads: ['editor'],
      settings: [],
    },
    relies: [
      { kind: 'repository', name: 'repository', workflows: ['writer'], has: true },
      { kind: 'server', name: 'github', workflows: ['writer'], has: true },
      { kind: 'need', name: 'a spelling dictionary', workflows: ['writer'] },
    ],
    ...over,
  });

/**
 * The plan of addPlan with the start the workflow suggests.
 * @param accepted Whether the ask accepted it.
 * @param workflow The name the workflow takes in the factory, writer unless renamed.
 */
export const addPlanWithStart = (accepted: boolean, workflow = 'writer') =>
  addPlan({ suggests: [accepted ? { ...weekly(workflow), accepted: true } : weekly(workflow)] });

/**
 * The plan of addPlan where the factory lacks a server the workflow relies on.
 * @param over What the plan says other than this.
 */
export const addPlanMissing = (over: Partial<FactoryUpgradePlan> = {}) =>
  addPlan({
    relies: [
      { kind: 'repository', name: 'repository', workflows: ['writer'], has: true },
      { kind: 'server', name: 'github', workflows: ['writer'], has: false },
      { kind: 'need', name: 'a spelling dictionary', workflows: ['writer'] },
    ],
    ...over,
  });
