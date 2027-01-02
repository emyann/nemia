/**
 * The reads and writes of the form that creates a factory as the api answers them, for the stories of the New factory page and of the
 * welcome's factory step: the templates Nemia builds in typed by `objects`' own `Template` and `TemplateList`, a filing, from a template
 * or by hand, answered by its `FactoryCreated`, so a key the api renames fails the typecheck here; and the MSW handlers a story names in
 * `parameters.msw`, each write's body kept in `sent` for its play to read; the preview and the filing of a factory made from a catalog's
 * template (`planned`), by a plan typed by its `FactoryAddPlan`, beside that template as it is read (`MILL_LISTED`); and the factories
 * listed, the default one and those a person made (`factoriesHeld`).
 */
import { delay, http, HttpResponse } from 'msw';
import {
  type Act,
  type AllFactoryCommands,
  Conflict,
  type Factory,
  type FactoryAddPlan,
  type FactoryCreate,
  type FactoryList,
  type Template,
  type TemplateList,
} from 'objects';
import { refusal } from './refusal';
import { waysOut } from './remedies';

/** sdlc, as the api serves it: a team that builds software, its workflows and agents read. */
export const SDLC: Template = {
  apiVersion: 'nemia/v1',
  kind: 'Template',
  metadata: { name: 'sdlc', creationTimestamp: '2026-11-18T10:00:00.000Z', resourceVersion: '1' },
  spec: {
    version: '3.11.0',
    description: 'A software team: an idea to an intent, an intent to main through a design, an implement and a review.',
    settings: {
      github: {
        type: 'boolean',
        description: 'Whether the factory judges and lands its work on GitHub.',
        default: false,
        whenOrigin: 'github.com',
      },
      frontDoorLabel: {
        type: 'string',
        description: 'The label key that sends a card through the front door. Empty makes no trigger.',
        default: '',
        ask: true,
      },
      ciCheck: { type: 'string', description: 'The name of the CI status check a pull request waits on.', default: 'ci' },
      landingWaitsOnCi: { type: 'boolean', description: "Whether the landing waits on main's own CI.", default: true },
    },
    hires: { 'build/implement': 'grace', 'build/review': 'agora' },
  },
  status: {
    source: 'builtin:sdlc',
    digest: 'sha256:1',
    workflows: ['build', 'intake', 'janitor', 'quick'],
    agents: ['agora', 'argus', 'grace', 'iris', 'otto', 'seldon'],
    skills: ['implement-a-change'],
    programs: [],
    triggers: [],
    access: [],
    mcpServers: [],
  },
};

/** sdlc with a setting besides that it asks, which lists the values it takes, and is given the first. */
export const LISTED: Template = {
  ...SDLC,
  spec: {
    ...SDLC.spec,
    settings: {
      shift: {
        type: 'string',
        description: 'When the floor works.',
        default: 'Day',
        oneOf: [
          { const: 'Day', description: 'The furnace is lit at six and put out at dusk.' },
          { const: 'Night', description: 'The furnace burns from dusk until the foreman comes back.' },
          { const: 'Both', description: 'It is never put out.' },
        ],
        ask: true,
      },
      ...SDLC.spec.settings,
    },
  },
};

/** A template Nemia cannot read: it says why, and cannot be picked. */
export const BROKEN: Template = {
  ...SDLC,
  metadata: { ...SDLC.metadata, name: 'broken' },
  spec: { ...SDLC.spec, description: 'A template whose tree does not read.' },
  status: { ...SDLC.status, workflows: [], agents: [], skills: [], problems: ['its nemia.yaml does not read: line 3 is not YAML'] },
};

/** The templates listed: `items` in order, on one page. */
const listOf = (items: readonly Template[]) => ({
  apiVersion: 'nemia/v1',
  kind: 'TemplateList',
  metadata: {},
  items: [...items],
}) satisfies TemplateList;

/** A filing answered: the factory `name`, with no volume, made from sdlc where `made`. */
const created = (name: string, made: boolean) => ({
  name,
  volumes: [],
  file: `/home/me/.agent-workflows/factories/${name}.yaml`,
  ...(made
    ? { template: { source: 'builtin:sdlc', version: '3.11.0', params: {} }, place: 'builtin:sdlc', tree: `/home/me/.agent-workflows/factories/${name}/tree` }
    : {}),
  trusts: [],
});

/** Each write a story's handlers were sent, its route and its body, in order: a play reads what the page sent. */
export const sent: { route: string; body: unknown }[] = [];

/** The words the api refuses a name taken with. */
export const TAKEN = 'a factory named my-app is already filed: choose another name, or remove it with nemia delete factories/my-app';

/** A name the api does not take. */
export const MISNAMED = 'My App';

/** The words the api refuses `MISNAMED` with. */
export const BAD_NAME = 'My App is no name for a factory: use lowercase letters, digits and dashes, such as my-app';

/** The words the api refuses a template's setting with: it names no cause, as every refusal of a template. */
export const BAD_SETTING = 'the template sdlc has no value "x y" for frontDoorLabel: give a label key, such as route';

/** The words the api refuses a person whose role may not create a factory with. */
export const NOT_ALLOWED = 'the user you may not create factories: ask an owner of this server for the role';

/** A create refused: its status and its body. */
type RefusedWith = { status: number; body: object };

/** How `name` is refused: `MISNAMED` as no name, its cause naming the field, and any other as taken, a conflict that names no cause. */
const nameRefusal = (name: string) =>
  name === MISNAMED
    ? { status: 422, body: refusal(422, BAD_NAME, { causes: [{ reason: 'FieldValueInvalid', field: 'payload.name' }] }) }
    : { status: 409, body: new Conflict({ message: TAKEN, reason: 'AlreadyExists' }) };

/** The handlers of a store that serves `items` and answers each write, or, given `refusedFor`, refuses each as it says of the name. */
const answering = (items: readonly Template[], refusedFor?: (name: string) => RefusedWith) => [
  http.get('/api/templates', () => HttpResponse.json(listOf(items))),
  http.post('/api/factories', async ({ request }) => {
    const body: unknown = await request.json();
    sent.push({ route: 'POST /api/factories', body });
    await delay(150);
    const name = typeof body === 'object' && body !== null ? String(Reflect.get(body, 'name')) : '';
    const made = typeof body === 'object' && body !== null && Reflect.has(body, 'template');
    const refused = refusedFor?.(name);
    return refused ? HttpResponse.json(refused.body, { status: refused.status }) : HttpResponse.json(created(name, made));
  }),
];

/** sdlc served, and every write answered. */
export const templatesServed = answering([SDLC]);

/** sdlc served, and every write refused for its name: taken, or, for `MISNAMED`, one the api does not take. */
export const writesRefused = answering([SDLC], nameRefusal);

/** sdlc served, and every write refused: the template or its settings, with no cause. */
export const templateRefused = answering([SDLC], () => ({ status: 422, body: refusal(422, BAD_SETTING) }));

/** sdlc served, and every write refused: the person's role may not create a factory. */
export const createRefused = answering([SDLC], () => ({ status: 403, body: refusal(403, NOT_ALLOWED) }));

/** The template `mill` of the unreviewed catalog alice-packages, by the name the api makes it by. */
export const MILL_SOURCE = 'mill@alice-packages';

/** `mill` as the api reads it from its catalog: one setting with no default, which is asked, and one that has one. */
export const MILL_LISTED: Template = {
  ...SDLC,
  metadata: { ...SDLC.metadata, name: MILL_SOURCE },
  spec: {
    version: '1.4.0',
    description: 'Grinds a backlog into small changes, each weighed before it leaves.',
    settings: {
      region: { type: 'string', description: 'Where the mill stands.' },
      heat: { type: 'number', description: 'How hot the furnace runs, in hundreds of degrees.', default: 3 },
    },
    hires: { 'grind/pour': 'miller' },
  },
  status: {
    ...SDLC.status,
    source: '/home/me/.agent-workflows/sources/alice/templates/mill',
    from: {
      repository: 'https://github.com/alice/packages',
      path: 'templates/mill',
      commit: '1234567890abcdef1234567890abcdef12345678',
    },
    catalog: { name: 'alice-packages', trust: 'unreviewed' },
    workflows: ['grind'],
    agents: ['miller'],
    skills: [],
  },
};

/**
 * The read of a catalog's template answered: `mill` of alice-packages by its name, a 404 for any other.
 * @param template What it answers for `mill`.
 */
export const listedServed = (template: Template = MILL_LISTED) =>
  http.get('/api/templates/:name', ({ params }) =>
    params.name === MILL_SOURCE
      ? HttpResponse.json(template)
      : HttpResponse.json(refusal(404, 'there is no such template'), { status: 404 }),
  );

/** The words the api refuses the read of `mill` with while its repository is out of reach. */
export const UNFETCHED = 'https://github.com/alice/packages at 1234567 could not be fetched: check the source and the ref.';

/** The read of a catalog's template still out: its commit is being fetched. */
export const listedOut = http.get('/api/templates/:name', () => delay('infinite'));

/** The read of a catalog's template refused: its commit cannot be fetched. */
export const listedUnread = http.get('/api/templates/:name', () => HttpResponse.json(refusal(422, UNFETCHED), { status: 422 }));

/**
 * What the api's dry run answers for my-app made from `mill` of alice-packages: its commit, what it installs, one add-on it starts with.
 * @param over What the plan says other than this.
 */
export const factoryPlan = (over: Partial<FactoryAddPlan> = {}) =>
  ({
    kind: 'add',
    name: 'my-app',
    template: {
      source: MILL_SOURCE,
      version: '1.4.0',
      from: {
        repository: 'https://github.com/alice/packages',
        path: 'templates/mill',
        commit: '1234567890abcdef1234567890abcdef12345678',
      },
      addOns: [{ name: 'night-shift', source: 'night-shift', version: '2.2.0', digest: 'sha256:3' }],
    },
    installs: {
      runs: ['carried file furnace-temperature-and-floor-check.ts', 'a command of grind/pour'],
      roles: [],
      servers: ['github'],
      secrets: [],
      steps: ['adds grind/pack', 'adds grind/pour'],
      reads: ['miller'],
      settings: ['heat=3'],
    },
    trust: 'unreviewed',
    digest: 'sha256-plan',
    line: `nemia factory add my-app --template ${MILL_SOURCE} --plan sha256-plan`,
    ...over,
  }) satisfies FactoryAddPlan;

/** The refused call of `body` made again with `args`, as the api's way out `name` offers it. */
const madeAgain = (name: string, body: FactoryCreate, args: Act['args']) =>
  waysOut([{ name, again: { command: 'factory add', args: { name: { value: body.name }, template: { value: MILL_SOURCE }, ...args } } }]);

/** What the api refuses a preview that gives no `region` with: its way out sets it. */
export const UNSET = `${MILL_SOURCE} cannot make my-app, with 1 problem:\nregion is required and has no default\nNothing was filed.`;

/** What the api refuses a filing whose plan has moved with: its way out previews it again. */
export const PLAN_MOVED = 'The plan of my-app changed since it was previewed. Nothing was filed.';

/** A write of a planned make refused, by the body it sent; null where it is not. */
type RefusedMake = (body: FactoryCreate) => RefusedWith | null;

/** Refuses a preview until it gives `region`. */
export const regionUnset: RefusedMake = (body) =>
  (body.sets ?? []).some((set) => set.startsWith('region='))
    ? null
    : {
        status: 422,
        body: refusal(422, UNSET, { remedies: madeAgain('Set region', body, { sets: { open: 'text', before: 'region=' } }) }),
      };

/** `mill` with a switch besides, which a factory's first volume sets and which has no default: the form draws no field for it. */
export const MILL_GATED: Template = {
  ...MILL_LISTED,
  spec: {
    ...MILL_LISTED.spec,
    settings: { ...MILL_LISTED.spec.settings, gated: { type: 'boolean', description: 'Whether a gate stands.', whenOrigin: 'github.com' } },
  },
};

/**
 * What the api refuses a preview that gives no `gated` with: its way out sets it.
 * @param name The factory's name.
 */
export const gatedUnsetFor = (name: string) =>
  `${MILL_SOURCE} cannot make ${name}, with 1 problem:\ngated is required and has no default\nNothing was filed.`;

/** Refuses a preview until it gives `gated`. */
export const gatedUnset: RefusedMake = (body) =>
  (body.sets ?? []).some((set) => set.startsWith('gated='))
    ? null
    : {
        status: 422,
        body: refusal(422, gatedUnsetFor(body.name), {
          remedies: madeAgain('Set gated', body, { sets: { choice: ['true', 'false'], before: 'gated=' } }),
        }),
      };

/** Refuses a filing: the plan it names is the plan no more. */
export const planMoved: RefusedMake = (body) => ({
  status: 409,
  body: refusal(409, PLAN_MOVED, { remedies: madeAgain('Preview it', body, { dryRun: { value: 'All' } }) }),
});

/** Refuses a write for its name, as `writesRefused` does. */
export const nameHeld: RefusedMake = (body) => nameRefusal(body.name);

/** Refuses a create with no plan for the person's role, and the filing of a plan for its name. */
export const notAllowedThenHeld: RefusedMake = (body) =>
  body.plan === undefined ? { status: 403, body: refusal(403, NOT_ALLOWED) } : nameHeld(body);

/**
 * The api's create as a template a catalog lists asks it, beside the read of the template: the plan under `?dryRun=All`, the filing else,
 * each write kept in `sent`; and the factories as they are read again once it is made, my-app not among them yet.
 * @param plan What the dry run answers.
 * @param refuses What refuses the dry run, and the filing; none for one that is answered.
 * @param refuses.dry What refuses the dry run.
 * @param refuses.filing What refuses the filing.
 */
export const planned = (plan: FactoryAddPlan, { dry, filing }: { dry?: RefusedMake; filing?: RefusedMake } = {}) => [
  listedServed(),
  http.post('/api/factories', async ({ request }) => {
    const body = (await request.json()) as FactoryCreate;
    const { search } = new URL(request.url);
    const isDry = search === '?dryRun=All';
    sent.push({ route: `POST /api/factories${search}`, body });
    await delay(50);
    const refused = (isDry ? dry : filing)?.(body) ?? null;
    if (refused !== null) return HttpResponse.json(refused.body, { status: refused.status });
    return HttpResponse.json(isDry ? plan : created(body.name, true));
  }),
  ...factoriesHeld([]),
  http.get('/api/factorycommands', () => HttpResponse.json({ items: [] } satisfies AllFactoryCommands)),
];

/** The factory `name` as the api serves it, on no volume. */
const factoryNamed = (name: string) => ({
  apiVersion: 'nemia/v1',
  kind: 'Factory',
  metadata: { name, creationTimestamp: '2026-11-18T10:00:00.000Z', resourceVersion: '1' },
  spec: { hires: {}, volumes: [] },
  status: { conditions: [], untrusted: [] },
}) satisfies Factory;

/**
 * The factories listed: the default one first, then each of `names`.
 * @param names The factories a person made.
 */
export const factoriesHeld = (names: readonly string[]) => [
  http.get('/api/factories', () =>
    HttpResponse.json({
      apiVersion: 'nemia/v1',
      kind: 'FactoryList',
      metadata: {},
      items: ['default', ...names].map(factoryNamed),
    } satisfies FactoryList),
  ),
];
