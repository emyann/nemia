/**
 * The reads and writes of the form that creates a factory as the api answers them, for the stories of the New factory page and of the
 * welcome's factory step: the templates Nemia builds in typed by `objects`' own `Template` and `TemplateList`, a filing, from a template
 * or by hand, answered by its `FactoryCreated`, so a key the api renames fails the typecheck here; and the MSW handlers a story names in
 * `parameters.msw`, each write's body kept in `sent` for its play to read; and the factories listed, the default one and those a person
 * made (`factoriesHeld`).
 */
import { delay, http, HttpResponse } from 'msw';
import type { Factory, FactoryList, Template, TemplateList } from 'objects';
import { refusal } from './refusal';

/** sdlc, as the api serves it: a team that builds software, its workflows and agents read. */
export const SDLC: Template = {
  apiVersion: 'nemia/v1',
  kind: 'Template',
  metadata: { name: 'sdlc', creationTimestamp: '2026-11-18T10:00:00.000Z', resourceVersion: '1' },
  spec: {
    version: '3.11.0',
    description: 'A software team: an idea to an intent, an intent to main through a design, an implement and a review.',
    parameters: {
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

/** The words the api refuses a name it does not take with. */
export const BAD_NAME = 'My App is no name for a factory: use lowercase letters, digits and dashes, such as my-app';

/** The words the api refuses a template's setting with: it names no cause, as every refusal of a template. */
export const BAD_SETTING = 'the template sdlc has no value "x y" for frontDoorLabel: give a label key, such as route';

/** The words the api refuses a person whose role may not create a factory with. */
export const NOT_ALLOWED = 'the user you may not create factories: ask an owner of this server for the role';

/** The name taken, refused with a conflict that names no cause. */
const taken = { status: 409, body: refusal(409, TAKEN) } as const;

/** The handlers of a store that serves `items` and answers each write, or refuses each with `refused` where it is given. */
const answering = (items: readonly Template[], refused?: { status: number; body: object }) => [
  http.get('/api/templates', () => HttpResponse.json(listOf(items))),
  http.post('/api/factories', async ({ request }) => {
    const body: unknown = await request.json();
    sent.push({ route: 'POST /api/factories', body });
    await delay(150);
    const name = typeof body === 'object' && body !== null ? String(Reflect.get(body, 'name')) : '';
    const made = typeof body === 'object' && body !== null && Reflect.has(body, 'template');
    return refused ? HttpResponse.json(refused.body, { status: refused.status }) : HttpResponse.json(created(name, made));
  }),
];

/** sdlc served, and every write answered. */
export const templatesServed = answering([SDLC]);

/** sdlc served, and every write refused: the name is taken. */
export const writesRefused = answering([SDLC], taken);

/** sdlc served, and every write refused: the name is one the api does not take, its cause naming the field. */
export const nameRefused = answering([SDLC], {
  status: 422,
  body: refusal(422, BAD_NAME, { causes: [{ reason: 'FieldValueInvalid', field: 'payload.name' }] }),
});

/** sdlc served, and every write refused: the template or its settings, with no cause. */
export const templateRefused = answering([SDLC], { status: 422, body: refusal(422, BAD_SETTING) });

/** sdlc served, and every write refused: the person's role may not create a factory. */
export const createRefused = answering([SDLC], { status: 403, body: refusal(403, NOT_ALLOWED) });

/** sdlc and a template Nemia cannot read. */
export const oneBroken = answering([SDLC, BROKEN]);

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
