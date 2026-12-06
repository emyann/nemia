/**
 * The volume step's reads and writes as the api answers them, for its stories (`Pages/Welcome volume`), each typed by `objects`' own
 * types so a key the api renames fails the typecheck here: the person's folder listing (`FolderNames`), a folder made a repository and a
 * new one (`RepositoryMade`), the factory `acme` with its volumes and the places a harness does not trust (`Factory`), its lines
 * (`FactoryCommands`), a volume written (`Volume`), its trust given (`FactoryTrusted`), the milestones and the readiness read. Each
 * story makes its own store (`volumeStore`), so what one story writes no other reads; `sent` holds what the page wrote, in order.
 */
import { delay, http, HttpResponse } from 'msw';
import type {
  AllFactoryCommands,
  Factory,
  FactoryCommands,
  FactoryList,
  FactoryTrusted,
  FactoryUntrusted,
  FactoryVolume,
  FolderNames,
  Milestones,
  Readiness,
  RepositoryMade,
  Volume,
} from 'objects';

/** The factory the step gives its work. */
export const ACME = 'acme';

/** The person's home, under which the listing names folders. */
const HOME = '/home/you';

/** The folders under `~/code`, as the listing answers them: two repositories and a folder that is none. */
const CODE = ['acme', 'nemia', 'notes'];

/** The one folder of `CODE` that is no git repository. */
const PLAIN = `${HOME}/code/notes`;

/** Where a new repository is made, in the store. */
const REPOSITORIES = `${HOME}/.agent-workflows/repositories`;

/** What is withheld from a place no harness trusts yet. */
const WITHHELD = "the folder's own settings, hooks and MCP servers";

/** Each write a story's handlers were sent, its route and its body, in order: a play reads what the page sent. */
export const sent: { route: string; body: unknown }[] = [];

/** The lines a person types for `acme`, as the api answers them: a story that draws them takes these. */
export const ACME_COMMANDS: FactoryCommands = {
  attach: `nemia edit factories/${ACME}`,
  rm: `nemia delete factories/${ACME}`,
  add: `nemia factory add ${ACME}`,
  schedule: `nemia apply -f schedule.yaml -n ${ACME}`,
  trust: `nemia factory trust ${ACME}`,
  volume: `nemia apply -f volume.yaml -n ${ACME}`,
  trigger: `nemia apply -f trigger.yaml -n ${ACME}`,
  unschedule: {},
  volumeRm: {},
};

const ACME_ALL_COMMANDS: AllFactoryCommands = {
  items: [
    { name: 'default', commands: ACME_COMMANDS },
    { name: ACME, commands: ACME_COMMANDS },
  ],
};

/** The milestones with the volume in `state`: the harness and the factory done, the landing later. */
const milestones = (volume: 'done' | 'next', waiting = false) => ({
  milestones: [
    { name: 'harness', state: 'done', message: 'a harness is installed and signed in' },
    { name: 'factory', state: 'done', message: 'a factory is filed' },
    {
      name: 'volume',
      state: volume,
      message:
        volume === 'done'
          ? 'a writable volume is mounted and trusted'
          : waiting
            ? `the factory ${ACME} has a writable volume that waits on your trust: trust it from the factory's Settings, or type nemia factory trust ${ACME}`
            : 'give a factory a writable volume, trusted, that its runs work in',
    },
    { name: 'succeeded', state: volume === 'done' ? 'next' : 'later', message: 'see a first run succeed' },
  ],
}) satisfies Milestones;

/** The readiness read, holding one missing need of `acme`'s workflow: the host's sign-in its template declares, with its typed fix. */
const READINESS: Readiness = {
  ready: false,
  ran: true,
  pieces: [
    {
      name: 'gh-sign-in',
      area: 'workflow',
      state: 'missing',
      message: 'gh is signed in to github.com, so a run can push its branch and open its pull request',
      fixes: [{ message: 'sign in to github.com with gh', command: 'gh auth login', startable: false, kind: 'typed' }],
      factory: ACME,
      workflow: 'build',
      cost: 'run',
    },
  ],
};

/** What the store of a story holds: `acme`'s volumes and the places a harness does not trust. */
type Held = { volumes: FactoryVolume[]; untrusted: FactoryUntrusted[] };

/** `acme` as the api serves it from `held`. */
const factoryHeld = (held: Held) => ({
  apiVersion: 'nemia/v1',
  kind: 'Factory',
  metadata: { name: ACME, creationTimestamp: '2026-11-18T10:00:00.000Z', resourceVersion: '1' },
  spec: { hires: {}, volumes: held.volumes },
  status: { conditions: [], untrusted: held.untrusted },
}) satisfies Factory;

/** The body of a request, as a record. */
const bodyOf = async (request: Request) => {
  const body: unknown = await request.json();
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
};

/**
 * The handlers of a store that holds the factory `acme`, its own for one story: no volume to begin with, or, given `held`, a writable
 * one trusted already; a harness that keeps a trust where `keepsTrust`, so a writable volume added waits on it.
 * @param options What the store holds to begin with.
 */
export const volumeStore = ({ held = false, keepsTrust = true }: { held?: boolean; keepsTrust?: boolean } = {}) => {
  const store: Held = { volumes: held ? [{ name: 'acme', path: `${HOME}/code/acme`, readOnly: false }] : [], untrusted: [] };
  const done = () => store.volumes.some((v) => !v.readOnly && !store.untrusted.some((u) => u.place === v.path));
  return [
    http.get('/api/factories', () =>
      HttpResponse.json({
        apiVersion: 'nemia/v1',
        kind: 'FactoryList',
        metadata: {},
        items: [{ ...factoryHeld({ volumes: [], untrusted: [] }), metadata: { name: 'default', creationTimestamp: '2026-11-18T10:00:00.000Z', resourceVersion: '1' } }, factoryHeld(store)],
      } satisfies FactoryList),
    ),
    http.get('/api/factories/:name', () => HttpResponse.json(factoryHeld(store))),
    http.get('/api/factorycommands', () => HttpResponse.json(ACME_ALL_COMMANDS)),
    http.get('/api/server', ({ request }) => {
      const part = new URL(request.url).searchParams.get('include');
      return HttpResponse.json(
        part === null || part.split(',').includes('milestones') ? { milestones: milestones(done() ? 'done' : 'next', store.volumes.some((v) => !v.readOnly)) } : {},
      );
    }),
    http.get('/api/readiness', () => HttpResponse.json(READINESS)),
    http.get('/api/folders', ({ request }) => {
      const typed = new URL(request.url).searchParams.get('path') ?? '';
      const dir = typed.endsWith('/') ? typed.replace(/\/+$/, '') : typed.slice(0, typed.lastIndexOf('/'));
      const piece = typed.endsWith('/') ? '' : typed.slice(typed.lastIndexOf('/') + 1);
      const names = dir === `${HOME}/code` ? CODE.filter((n) => n.startsWith(piece)) : dir === HOME ? ['code'].filter((n) => n.startsWith(piece)) : [];
      const folder = CODE.some((n) => typed === `${HOME}/code/${n}`);
      return HttpResponse.json({ path: dir, names, more: false, folder, repository: folder && typed !== PLAIN } satisfies FolderNames);
    }),
    http.post('/api/folders/repository', async ({ request }) => {
      const body = await bodyOf(request);
      sent.push({ route: 'POST /api/folders/repository', body });
      await delay(100);
      return HttpResponse.json({ path: String(body.path), made: true } satisfies RepositoryMade);
    }),
    http.post('/api/repositories', async ({ request }) => {
      const body = await bodyOf(request);
      sent.push({ route: 'POST /api/repositories', body });
      await delay(100);
      return HttpResponse.json({ path: `${REPOSITORIES}/${String(body.name)}`, made: true } satisfies RepositoryMade);
    }),
    http.put('/api/namespaces/:namespace/volumes/:name', async ({ request, params }) => {
      const { spec } = (await bodyOf(request)) as { spec: { path: string; readOnly: boolean } };
      sent.push({
        route: `PUT /api/namespaces/${ACME}/volumes/${String(params.name)}`,
        body: { spec, noTrust: new URL(request.url).searchParams.get('noTrust') === 'true' },
      });
      await delay(100);
      const { readOnly } = spec;
      const target = spec.path;
      const path = target.startsWith('/') ? target : `${HOME}/.agent-workflows/clones/${target.replace(/^.*[/:]/, '').replace(/\.git$/, '')}`;
      const volume: FactoryVolume = { path, readOnly, ...(target.startsWith('/') ? {} : { origin: target }) };
      store.volumes.push(volume);
      if (!readOnly && keepsTrust) store.untrusted.push({ place: path, harness: 'Claude Code', withheld: WITHHELD });
      return HttpResponse.json({
        apiVersion: 'nemia/v1',
        kind: 'Volume',
        metadata: { name: String(params.name), namespace: ACME, creationTimestamp: '2026-11-19T00:00:00.000Z', resourceVersion: 'v1' },
        spec: volume,
        status: { present: true, runs: [] },
        written: { file: `${HOME}/.agent-workflows/factories/${ACME}.json` },
      } satisfies Volume);
    }),
    http.post('/api/factories/:name/trust', async () => {
      sent.push({ route: `POST /api/factories/${ACME}/trust`, body: {} });
      await delay(100);
      const trusts = store.untrusted.map((u) => ({
        place: u.place,
        harness: u.harness,
        folder: u.place,
        grants: WITHHELD,
        back: 'claude config remove trust',
        wrote: true,
        refused: null,
      }));
      store.untrusted = [];
      return HttpResponse.json({ name: ACME, trusts } satisfies FactoryTrusted);
    }),
  ];
};
