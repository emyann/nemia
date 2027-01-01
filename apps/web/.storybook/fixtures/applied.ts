/**
 * The template a factory applied, as the api answers the Template tab's reads, for its stories (`Factory/TemplateTab`): an invented
 * template, `mill`, with two groups of settings and one setting of none, three workflows, two agents, one hire the factory changed, a
 * skill, a program, a trigger, an access file, and files of its own, one of them not text. Each is what the api serves of its kind, with
 * the keys the tab reads; the story's query client holds each under its query's key (`appliedSeeded`).
 */
import { http, HttpResponse } from 'msw';
import type { Act, AgentList, FactoryUpgradePlan, FactoryUpgraded, FactoryUpgradeWrite, ProgramList, RefusalFix, SkillList, Template, TemplateFiles, TemplateList, WorkflowList } from 'objects';
import type { Factory } from '../../src/lib/api/factories';
import { ReadRefusal } from '../../src/lib/api/read';
import {
  appliedAgentsQuery,
  appliedFilesQuery,
  appliedProgramsQuery,
  appliedSkillsQuery,
  appliedTemplateQuery,
  appliedWorkflowsQuery,
  templatesQuery,
} from '../../src/lib/api/templates';
import { factorySettingsQuery } from '../../src/lib/api/settings';
import { settingsOf } from './factorySettings';
import { FACTORY, seeded } from './proposals';
import { waysOut } from './remedies';
import { scales } from '../scales';
import { settingsSeeded, settingsFactory } from './settings';

const AT = '2026-12-01T10:00:00.000Z';

/** Names an object as the api serves it. */
const named = (name: string) => ({ name, creationTimestamp: AT, resourceVersion: `${name}-1` });

/** The `mill` template as it was applied, at 2.0.0. */
export const MILL: Template = {
  apiVersion: 'nemia/v1',
  kind: 'Template',
  metadata: named('mill'),
  spec: {
    version: '2.0.0',
    description: 'A small mill: orders are cast, packed and sent, and the floor is swept.',
    settings: {
      heat: { type: 'number', description: 'How hot the furnace runs, in hundreds of degrees.', default: 3, group: 'Mill floor' },
      shift: { type: 'string', description: 'Which shift the floor works.', default: 'day', group: 'Mill floor' },
      courier: { type: 'string', description: 'How the orders leave the mill.', default: 'van', group: 'Dispatch' },
      label: { type: 'string', description: 'The text printed on each parcel.', default: '', group: 'Dispatch' },
      notes: { type: 'string', description: 'A line the foreman keeps.', default: 'none' },
    },
    hires: { 'cast/pour': 'smith', 'ship/load': 'courier' },
    rules: { path: 'rules.md' },
  },
  status: {
    source: 'builtin:mill',
    digest: 'sha256:2',
    workflows: ['cast', 'ship', 'tidy'],
    agents: ['courier', 'smith'],
    skills: ['weigh'],
    programs: ['watch'],
    triggers: [{ name: 'on-order', labelSelector: 'kind=order', workflow: 'cast' }],
    access: ['access/roles.yaml'],
    mcpServers: [],
  },
};

/** A template whose settings name no group: they read as a flat list. */
export const FLAT: Template = {
  ...MILL,
  spec: {
    ...MILL.spec,
    settings: Object.fromEntries(Object.entries(MILL.spec.settings).map(([k, p]) => [k, { type: p.type, description: p.description, default: p.default }])),
  },
};

/** One node of a workflow's graph, and the step it resolves to. */
type Node = { name: string; kind: 'step' | 'condition' | 'command'; gate?: boolean };

/** A workflow as the factory was given it, its steps in order. */
const workflow = (name: string, description: string, nodes: readonly Node[]) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Workflow',
    metadata: { ...named(name), namespace: FACTORY },
    spec: { description, nodes: nodes.map((n) => ({ name: n.name, keys: {} })) },
    status: {
      origin: 'factory',
      dir: `/tree/workflows/${name}`,
      graph: { roots: [nodes[0]?.name ?? ''], edges: [], nodes: nodes.map((n) => ({ name: n.name, kind: n.kind })) },
      steps: nodes.map((n) => ({
        name: n.name,
        spec: n.gate === true ? { gate: 'true' } : {},
        own: null,
        hired: null,
        mcp: [],
      })),
      schemas: [],
      sources: [],
      settings: {},
      folderTeam: false,
      error: null,
      unfilled: null,
    },
  }) as unknown as WorkflowList['items'][number];

/** The template's workflows. */
export const WORKFLOWS: WorkflowList['items'] = [
  workflow('cast', 'Pours an order into its mould and packs it.', [
    { name: 'pour', kind: 'step' },
    { name: 'check', kind: 'condition' },
    { name: 'pack', kind: 'step', gate: true },
  ]),
  workflow('ship', 'Loads a packed order and sends it.', [
    { name: 'load', kind: 'step' },
    { name: 'send', kind: 'command' },
  ]),
  workflow('tidy', 'Sweeps the floor.', [{ name: 'sweep', kind: 'step' }]),
];

/** An agent as the factory was given it. */
const agent = (name: string, role: string, description: string, skills: string | null) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Agent',
    metadata: { ...named(name), namespace: FACTORY },
    spec: { role, description, keys: { model: 'sonnet', effort: 'high' }, skills },
    status: { origin: 'factory', dir: '/tree/agents', file: `/tree/agents/${name}.md`, usedBy: [], fills: [], factories: [], given: [] },
  }) as unknown as AgentList['items'][number];

/** The template's agents. */
export const AGENTS: AgentList['items'] = [
  agent('courier', 'Carrier', 'Takes a packed order to its door.', null),
  agent('smith', 'Caster', 'Pours the metal and checks the mould.', 'weigh'),
];

/** The template's skills. */
export const SKILLS: SkillList['items'] = [
  {
    apiVersion: 'nemia/v1',
    kind: 'Skill',
    metadata: { ...named('weigh'), namespace: FACTORY },
    spec: { description: 'Weighs a pour against its order.' },
    status: { origin: 'factory' },
  } as unknown as SkillList['items'][number],
];

/** The template's programs. */
export const PROGRAMS: ProgramList['items'] = [
  {
    apiVersion: 'nemia/v1',
    kind: 'Program',
    metadata: named('watch'),
    spec: { run: 'node watch.js', writes: ['furnace-lit'], duties: [] },
  },
];

/** A file's bytes in base64, as the api serves them. */
const file = (path: string, text: string) => ({ path, mode: 420, content: btoa(text) });

/** The template's files, one of which is not text. */
export const FILES: TemplateFiles = {
  name: 'mill',
  version: '2.0.0',
  files: [
    file('nemia.yaml', 'version: 2.0.0\ndescription: A small mill.\n'),
    file('agents/smith.md', '---\nrole: Caster\nmodel: sonnet\n---\n\nPour the metal, then **check** the mould.\n'),
    file('access/roles.yaml', 'kind: Role\nmetadata:\n  name: pourer\n'),
    file('rules.md', '# Rules\n\n1. Never pour on a Friday.\n2. Weigh every order.\n'),
    { path: 'tools/die.bin', mode: 420, content: btoa(String.fromCharCode(255, 254, 0, 1)) },
  ],
  rules: '# Rules\n\n1. Never pour on a Friday.\n2. Weigh every order.\n',
};

/** What `/api/templates` lists: `mill` at the version a person would upgrade to. */
export const BUILTIN = (version: string) => [
  { ...MILL, spec: { ...MILL.spec, version, instruction: undefined, rules: undefined } } as unknown as TemplateList['items'][number],
];

/** The factory made from `mill`: two settings changed, and one hire of its own where the template hires another. */
export const millFactory = (over: Partial<Factory> = {}) =>
  settingsFactory({
    hires: { 'ship/load': 'smith' },
    template: {
      source: 'builtin:mill',
      version: '2.0.0',
      settings: { heat: 5, courier: 'bike' },
      applied: '2.0.0',
      conditions: [
        { type: 'Applied', status: 'True', reason: 'Rendered', message: 'its tree is the template at 2.0.0' },
        { type: 'ConflictsPending', status: 'False', reason: 'NoUpgrade', message: 'nothing to merge' },
      ],
    },
    ...over,
  });

/** What the tab reads, each under its query's key; `template` and `files` may be left out, or a read refused with `refused`. */
export const appliedSeeded = (
  factory: Factory,
  applied: { template?: Template; files?: TemplateFiles; builtin?: TemplateList['items'] } = {},
  refused: string | null = null,
) => {
  const client = settingsSeeded(factory);
  const data: [readonly unknown[], unknown][] = [
    [appliedWorkflowsQuery(FACTORY).queryKey, WORKFLOWS],
    [appliedAgentsQuery(FACTORY).queryKey, AGENTS],
    [appliedSkillsQuery(FACTORY).queryKey, SKILLS],
    [appliedProgramsQuery(FACTORY).queryKey, PROGRAMS],
    [appliedFilesQuery(FACTORY).queryKey, applied.files ?? FILES],
    [factorySettingsQuery(FACTORY).queryKey, settingsOf(applied.template ?? MILL, factory)],
    [templatesQuery.queryKey, applied.builtin ?? BUILTIN('2.0.0')],
    ...scales,
    ...(refused === null ? [[appliedTemplateQuery(FACTORY).queryKey, applied.template ?? MILL] as [readonly unknown[], unknown]] : []),
  ];
  for (const [key, value] of data) client.setQueryData(key, value);
  if (refused !== null)
    client.getQueryCache().build(client, { queryKey: appliedTemplateQuery(FACTORY).queryKey }).setState({
      status: 'error',
      error: new ReadRefusal(refused, 404),
      fetchStatus: 'idle',
      errorUpdateCount: 1,
      errorUpdatedAt: Date.now(),
    });
  return client;
};

export { seeded };

/** The plan the api's dry run answers for `mill` from 2.0.0 to 2.1.0: three files merged cleanly, nothing installed, nothing in the way. */
export const upgradePlan = (over: Partial<FactoryUpgradePlan> = {}) => ({
  kind: 'upgrade',
  name: 'mill',
  from: '2.0.0',
  to: '2.1.0',
  merge: {
    base: 'common',
    merged: [
      { at: 'agents/smith.md', from: 'template' },
      { at: 'workflows/ship/WORKFLOW.md', from: 'factory' },
      { at: 'rules.md', from: 'both' },
    ],
    conflicts: [],
  },
  next: { line: 'nemia factory upgrade mill --to 2.1.0 --plan sha256-fixture', digest: 'sha256-fixture', dropped: [] },
  ...over,
}) satisfies FactoryUpgradePlan;

/** The bodies a story's upgrade was last sent with, as the handler of `upgradeHandler` read them: the filing's, and the dry run's. */
export const filed: { body: unknown; previewed: unknown } = { body: null, previewed: null };

/** An upgrade refused: the api's words, which say only why, and its ways out. */
type Refused = { message: string; remedies: ReturnType<typeof waysOut> };

/** What refuses a dry run, by what it asks and the factory it asks of; null where nothing does. */
export type DryRefusal = (ask: FactoryUpgradeWrite, factory: string) => Refused | null;

/** The way out `name`: the upgrade of `factory` previewed again with `args`. */
const again = (name: string, factory: string, args: Act['args']) =>
  ({
    name,
    again: { command: 'factory upgrade', args: { factory: { value: factory }, ...args, dryRun: { value: 'All' } } },
  }) satisfies RefusalFix;

/**
 * The api's upgrade endpoint for a story: the plan under `?dryRun=All`, the filing otherwise, whose body it keeps in `filed`.
 * @param plan What the dry run answers.
 * @param refusal What refuses the filing, the api's words alone or with their ways out, by the factory it names; none files it.
 * @param dry What refuses a dry run; none answers the plan to every one.
 */
export const upgradeHandler = (plan: FactoryUpgradePlan, refusal?: string | ((factory: string) => Refused), dry: DryRefusal = () => null) =>
  http.post('/api/factories/:name/upgrade', async ({ request, params }) => {
    const factory = String(params.name);
    const body = (await request.json()) as FactoryUpgradeWrite;
    if (new URL(request.url).searchParams.get('dryRun') === 'All') {
      filed.previewed = body;
      const refused = dry(body, factory);
      if (refused === null) return HttpResponse.json(plan);
      const { message, remedies } = refused;
      const details = { kind: 'Factory', name: factory, remedies };
      return HttpResponse.json(
        { apiVersion: 'nemia/v1', kind: 'Status', status: 'Failure', reason: 'Invalid', message, code: 422, details },
        { status: 422 },
      );
    }
    filed.body = body;
    if (refusal !== undefined) {
      const { message, remedies } = typeof refusal === 'string' ? { message: refusal, remedies: [] } : refusal(factory);
      const details = { kind: 'Factory', name: factory, ...(remedies.length === 0 ? {} : { remedies }) };
      return HttpResponse.json(
        { apiVersion: 'nemia/v1', kind: 'Status', status: 'Failure', reason: 'Conflict', message, code: 409, details },
        { status: 409 },
      );
    }
    const done: FactoryUpgraded = {
      name: plan.name,
      to: plan.to,
      file: 'factories/mill.yaml',
      dropped: [],
      conflicts: plan.merge.conflicts.length,
    };
    return HttpResponse.json(done);
  });

/** The add-ons a factory of `mill` must also move, one by its name and one by its place, as an upgrade that moves them gives each. */
export const MOVES = [{ name: 'night-shift' }, { path: '/srv/add-ons/weigh-twice' }];

/** The refusal of an upgrade of `mill` whose add-ons only have to move, until it asks both. */
export const BEHIND: DryRefusal = ({ addOns = [] }, factory) => {
  const asked = addOns.map((one) => JSON.stringify(one));
  if (MOVES.every((one) => asked.includes(JSON.stringify(one)))) return null;
  return {
    message: `${factory} has add-ons at other versions: night-shift 1.0.0 → 2.2.0, weigh-twice 2.0.0 → 2.2.0. Nothing was written.`,
    remedies: waysOut([again('Move the add-ons too', factory, { addOns: { value: ['night-shift', '/srv/add-ons/weigh-twice'] } })]),
  };
};

/** Those moves, as a plan asked with them names each. */
export const PLANNED_MOVES = [
  { name: 'night-shift', from: '1.0.0', to: '2.2.0' },
  { name: 'weigh-twice', from: '2.0.0', to: '2.2.0' },
];

/** The plan of the same upgrade, asked with them. */
export const MOVED = upgradePlan({ addOns: PLANNED_MOVES });

/** The refusal of an upgrade of `mill` with an add-on no move settles, until it goes without it. */
export const STUCK: DryRefusal = ({ detach = [] }, factory) =>
  detach.includes('night-shift')
    ? null
    : {
        message: 'The add-on night-shift 1.0.0 cannot be read at /srv/add-ons/night-shift. Nothing was written.',
        remedies: waysOut([
          { name: 'Put night-shift back', hint: 'Put the add-on night-shift 1.0.0 back at /srv/add-ons/night-shift, then try again.' },
          again('Go without night-shift', factory, { detach: { value: ['night-shift'] } }),
        ]),
      };

/** The settings `mill` 2.1.0 requires with no default, one to fill and one to choose, and the way out that sets each. */
const REQUIRED = {
  region: (factory: string) => again('Set region', factory, { sets: { open: 'text', before: 'region=' } }),
  nightly: (factory: string) => again('Set nightly', factory, { sets: { choice: ['true', 'false'], before: 'nightly=' } }),
};

/** The refusal of an upgrade of `mill` that gives no value for a setting it requires, until each has one. */
export const UNSET: DryRefusal = ({ sets = [] }, factory) => {
  const unset = Object.entries(REQUIRED).filter(([key]) => !sets.some((one) => one.startsWith(`${key}=`)));
  if (unset.length === 0) return null;
  return {
    message: `mill 2.1.0 needs a value for ${unset.map(([key]) => key).join(' and ')}. Nothing was written.`,
    remedies: waysOut(unset.map(([, fix]) => fix(factory))),
  };
};

/** The refusal of a filing whose plan has moved since its preview. */
export const STALE = (factory: string) =>
  ({
    message: `What the upgrade of ${factory} would change has moved since its preview. Nothing was written.`,
    remedies: waysOut([again('Preview it', factory, {})]),
  }) satisfies Refused;

/** What the `Applied` condition of the factory made from `mill` says where only its add-ons have other versions. */
export const DRIFT =
  `${FACTORY}'s add-ons have other versions: night-shift 1.0.0 → 2.2.0. Its runs go on as they are. Preview the upgrade in the factory's settings, or with nemia factory upgrade ${FACTORY} --add-on night-shift --dry-run.`;

/** What the condition `HomeOwned` says of a home that holds two files nobody owns, the longer one cut in its middle. */
export const HOME_UNOWNED =
  'The home holds settings.json, rules/grinding/n…ling-the-finest-flour.md, which belong to nobody: a home holds its page and its skills alone. Propose their removal: nemia propose -n mill --title \'Remove home files\' --objects \'[{"kind":"Factory","metadata":{"name":"mill"},"spec":{"homeFiles":{"settings.json":null,"rules/grinding/notes-on-milling-the-finest-flour.md":null}}}]\'';
