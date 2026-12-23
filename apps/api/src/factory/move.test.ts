/**
 * A factory moved between two stores through two apps, each over a scratch store of its own (`storeConfigLayer`) and its own builtin
 * templates, on the stand-ins and one test place, whose world holds the repository both clone. The move goes through the two MCP ports:
 * `factory_export` on the source, its link read with no token, `upload_link` on the target, the file sent to it, and `factory_import`
 * naming that file.
 *
 * The person's case, a factory moved by hand, in its shape: a factory made from a builtin template at an older version than the one
 * the target ships, edits made in its tree since, rules of its own, a schedule, a cost line and a recorded MCP server, a
 * volume mounted read-only on the folder another factory works on (`other`, the folder of the factory `quarry`), given a path of the
 * target's with `volumes` (`otherThere`), a card that follows and one a run was started from, which stays. On the target its template,
 * its rules, its instruction, its tree and its rendered base, its schedule, cost line and server read as the source's, its volume
 * at the path given, its card filed with no `repo:` or `queued:` and naming its old name; the source is unchanged to the byte; and an
 * upgrade to the target's version merges against the base that moved, the tree's edit kept. The hand move mounted the volume on another
 * factory's clone, which lives inside the store: given the target's clone of `quarry`, the import is refused naming `--volume`, as
 * `nemia apply -f volume.yaml -n <factory>` refuses any folder inside the store. Refused too: a session's token whose session
 * has ended, as create
 * refuses it, and a name the target holds, each leaving the target with no factory file, folder or card of it. The file sent outlives a
 * refused import, so the same call with a right volume succeeds.
 *
 * And the export's link: read twice, past its time or for another factory it is refused and nothing is exported; what the export itself
 * refuses, and an export longer than the api answers, is refused as the link is asked for, and no ticket is kept of it.
 */
import { NO_TOKEN, PERSON_TOKEN, root, seatPerson } from '../../test/harness.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Effect, Layer } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import {
  BuiltinTemplates,
  cardNames,
  cardText,
  factoryText,
  keepSteps,
  plantCard,
  plantRun,
  runText,
  testPlace,
} from 'agent-orchestrator/testing';
import { CLI_VERBS, reconcileOnce, StoreRoot, storeConfigLayer, TABLE, TokenDoor, tokenDoorAt, volumeBase } from 'agent-orchestrator';
import { Api } from 'objects';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { appOver, eachTest } from '../../test/placed.ts';
import { called } from '../mcp/port.ts';
import { portTools } from '../mcp/tools.ts';
import { AnswerBound } from '../layer.ts';

type FactoryMade = Required<import('objects').FactoryCreated>;
type FactoryExport = import('objects').FactoryExport;
type FactoryExportLink = import('objects').FactoryExportLink;
type FileObject = import('objects').FileObject;
type UploadLink = import('objects').UploadLink;
type FactoryImported = import('objects').FactoryImported;
type FactoryObject = import('objects').Factory;
type FactoryInstruction = import('objects').FactoryInstruction;
type FactoryPreview = import('objects').FactoryUpgradePlan | import('objects').FactoryAdoptPlan;
type FactoryRules = import('objects').FactoryRules;
type FactoryUpgraded = import('objects').FactoryUpgraded;

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/**
 * The builtin template `mill` in `folder` at `version`: one workflow, `press`, whose step `draft` the agent `drafter` fills; the agent's
 * instructions are `instructions`, the one file a later version changes.
 */
function mill(folder: string, version: string, instructions: string) {
  const at = path.join(folder, 'mill');
  write(
    path.join(at, 'nemia.yaml'),
    `apiVersion: nemia.dev/v1alpha1\nkind: FactoryTemplate\nmetadata:\n  name: mill\n  description: A mill that presses drafts.\nspec:\n  version: ${version}\n  hires:\n    press/draft: drafter\n`,
  );
  write(path.join(at, 'workflows', 'press', 'WORKFLOW.md'), '---\ndescription: Press a draft.\n---\nPress a draft.\n');
  write(path.join(at, 'workflows', 'press', 'draft.md'), '---\nkind: step\nplace: git\n---\nDraft the page.\n');
  write(
    path.join(at, 'agents', 'drafter', 'agent.yaml'),
    'apiVersion: nemia.dev/v1alpha1\nkind: Agent\nmetadata:\n  name: drafter\nspec:\n  role: Drafter\n  description: Drafts a page.\n  harness: claude\n',
  );
  write(path.join(at, 'agents', 'drafter', 'instructions.md'), instructions);
  return folder;
}

/** The source ships `mill` at 0.1.0; the target, a later install, at 0.2.0, whose agent's instructions changed. */
const OLDER = mill(scratch('nemia-api-move-builtins-old-'), '0.1.0', 'You draft.\n');
const NEWER = mill(scratch('nemia-api-move-builtins-new-'), '0.2.0', 'You draft, and you cite.\n');

const SINCE = '2026-11-01T00:00:00.000Z';
/** The schedule of `press` the source's factory keeps, and an MCP server it records, signed in to by OAuth. */
const SCHEDULE = { cron: '0 9 * * 1', brief: 'Press the week.' };
const SERVER = { type: 'http', url: 'https://mcp.example.com/mcp', oauth: { clientId: 'nemia-move', callbackPort: 8791 } };
const DRAFT = path.join('workflows', 'press', 'draft.md');
/** Where the tree renders the agent `drafter`, its instructions the body. */
const DRAFTER = path.join('workflows', 'agents', 'drafter.md');

/** One store: its root and the app over it, the builtins it ships. */
type Store = { readonly home: string; readonly app: () => ReturnType<typeof appOver> };

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);

/**
 * A store of its own under a scratch root, shipping the builtins in `builtins`, its app new for each test, the person seated in it
 * (`seatPerson`): every request to the api presents a token, and the harness's is the person's in this store too.
 */
function store(prefix: string, builtins: string) {
  const home = scratch(prefix);
  seatPerson(home);
  const app = eachTest(() =>
    appOver(standIn(), stand(), storeConfigLayer({ ...process.env, WF_ROOT: home }), Layer.succeed(BuiltinTemplates)(builtins)),
  );
  return { home, app } satisfies Store;
}

/** The source's store, which ships `mill` at 0.1.0, and the target's, which ships it at 0.2.0. */
const source = store('nemia-api-move-source-', OLDER);
const target = store('nemia-api-move-target-', NEWER);

const json = { 'content-type': 'application/json' };

/** `method` on `url` of `s`'s app, `body` sent as JSON, `headers` beside it. */
const send = (s: Store, method: string, url: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  s.app().request(url, { method, headers: { ...json, ...headers }, ...(method === 'GET' ? {} : { body: JSON.stringify(body) }) });

/** What the tool `name` of `s`'s MCP port answers the person given `args`, a refusal answered as the tool's error. */
async function ported(s: Pick<Store, 'app'>, name: string, args: Record<string, unknown>) {
  const tool = portTools(TABLE, CLI_VERBS, Api).find((t) => t.name === name);
  assert.ok(tool?.kind === 'link', name);
  const from = new Request('http://localhost/mcp', { method: 'POST', headers: { authorization: `Bearer ${PERSON_TOKEN}` } });
  return called(tool, args, from, { fetch: (r) => s.app().fetch(r) });
}

/** The object the tool `name` answered, no refusal. */
async function portAnswered<T>(s: Pick<Store, 'app'>, name: string, args: Record<string, unknown>) {
  const result = await ported(s, name, args);
  assert.notEqual(result.isError, true, JSON.stringify(result.content));
  return result.structuredContent as T;
}

/** The api's code in the refusal the tool `name` answered, which it is asserted to be. */
async function portRefused(s: Pick<Store, 'app'>, name: string, args: Record<string, unknown>) {
  const result = await ported(s, name, args);
  assert.equal(result.isError, true, `${name} is refused`);
  return (result.structuredContent as { code?: number }).code;
}

/** The link `url` read on `s` by a client that presents no token. */
const linkRead = (s: Store, url: string) => s.app().request(url, { headers: NO_TOKEN });

/** The export links `s` keeps, by their files. */
const exportLinks = (s: Pick<Store, 'home'>) => {
  const dir = path.join(s.home, 'export-links');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
};

/** What the request answered, its status asserted. */
async function answered<T>(res: Response | Promise<Response>, status = 200) {
  const answer = await res;
  const body = (await answer.json()) as T;
  assert.equal(answer.status, status, JSON.stringify(body));
  return body;
}

/** One pass of the factory controller over `s`'s store: each factory made from a template rendered from its builtins. */
const reconciled = (s: Store, builtins: string) =>
  Effect.runPromise(reconcileOnce().pipe(Effect.provideService(StoreRoot, s.home), Effect.provideService(BuiltinTemplates, builtins)));

/** Every file under `dir`, by its path from it, with its text: a folder as it reads. */
function filesOf(dir: string) {
  if (!fs.existsSync(dir)) {
    const made: Record<string, string> = {};
    return made;
  }
  {
    const made: Record<string, string> = Object.fromEntries(
      fs
        .readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => {
          const at = path.join(e.parentPath, e.name);
          return [path.relative(dir, at), fs.readFileSync(at, 'utf8')];
        })
        .sort(([a], [b]) => a.localeCompare(b)),
    );
    return made;
  }
}

/** The digest of every file under `dir`, by its path from it: a store as it is on disk, to the byte. */
function digestsOf(dir: string) {
  {
    const made: Record<string, string> = Object.fromEntries(
      Object.keys(filesOf(dir)).map((at) => [
        at,
        crypto
          .createHash('sha256')
          .update(fs.readFileSync(path.join(dir, at)))
          .digest('hex'),
      ]),
    );
    return made;
  }
}

/** What `s` holds of the factory `name`: its file, its folder, and the inbox's cards of it. */
const heldOf = (s: Store, name: string) => ({
  file: factoryText(s.home, name) !== undefined,
  folder: fs.existsSync(path.join(s.home, 'factories', name)),
  cards: Object.entries(cardsOf(s.home))
    .filter(([, text]) => text.includes(`factory: ${name}`))
    .map(([card]) => card),
});

/** The cards the store `home` holds, by name, with their text. */
const cardsOf = (home: string) => Object.fromEntries(cardNames(home).map((name) => [name, cardText(home, name) ?? '']));

const NOTHING = { file: false, folder: false, cards: [] };

/** The factory file of `name` in `s`'s store, as the door wrote it. */
const fileOf = (s: Store, name: string) => {
  const made: { volumes?: Array<{ path: string; readOnly: boolean; name?: string }> } = JSON.parse(factoryText(s.home, name) ?? '');
  return made;
};

/**
 * The run `id` a record of `s`'s keyspace, started from the inbox's card `card`, and read back once: a read after it, with no write
 * between, leaves the store's files as they are, SQLite's own index (`db/state.db-shm`) among them.
 */
function runFrom(s: Store, id: string, card: string, repo: string) {
  plantRun(
    s.home,
    id,
    JSON.stringify({
      id,
      repo,
      workspace: repo,
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Press it',
      workflowDir: path.join(s.home, 'factories', 'mill', 'tree', 'workflows', 'press'),
      createdAt: SINCE,
      stepsFiles: keepSteps(s.home, [{ name: 'draft', after: [], body: 'Draft the page.' }]),
      steps: { draft: { taskId: null } },
      factory: 'mill',
      from: { inbox: card },
    }),
  );
  assert.ok(runText(s.home, id) !== undefined, `${id} is a record of the store`);
}

/** A session's token minted on `s`'s store for a task no engine runs: a token whose session has ended. */
const endedToken = (s: Store) =>
  Effect.runSync(
    Effect.gen(function* () {
      return yield* (yield* TokenDoor).tokens.mint({
        agent: 'drafter',
        holds: 'agent',
        factory: null,
        run: null,
        workflow: null,
        step: null,
        attempt: 1,
        task: 't-move-ended',
      });
    }).pipe(Effect.provide(tokenDoorAt(s.home))),
  );

/** The repository `mill` works on: one of the test place's world, by its `file://` URL, which each store clones under itself. */
function originOfMill() {
  const originDir = path.join(scratch('nemia-api-move-origin-'), 'acme', 'mill');
  fs.mkdirSync(originDir, { recursive: true });
  stand().world.repository(originDir, { 'README.md': 'mill\n' });
  return { origin: pathToFileURL(originDir).href, originDir } satisfies { origin: string; originDir: string };
}

describe("a templated factory moved to a store of a later install: its lineage, tree, rules, volume and card read there as here, and the source's store is unchanged", () => {
  let origin!: string;
  let originDir!: string;
  let other!: string;
  let otherThere!: string;
  let applied!: FactoryMade;
  let sourceTree!: string;
  let clone!: string;
  let before!: Record<string, string>;
  let exp!: FactoryExport;
  let link!: FactoryExportLink;
  let file!: string;
  let key!: string;
  let filed!: FactoryImported;
  beforeAll(async () => {
    const t = teardowns();
    ({ origin, originDir } = originOfMill());
    other = scratch('nemia-api-move-other-');
    otherThere = scratch('nemia-api-move-other-there-');
    await answered(send(source, 'POST', '/api/factories', { name: 'quarry', volumes: [`${other}:ro`], noTrust: true }));
    applied = await answered<FactoryMade>(
      send(source, 'POST', '/api/factories', { name: 'mill', template: { name: 'mill' }, volumes: [`${origin}:rw`], noTrust: true }),
    );
    await answered(send(source, 'PUT', `/api/namespaces/mill/volumes/${volumeBase(other)}`, { spec: { path: other, readOnly: true } }));
    await reconciled(source, OLDER);
    await answered(send(source, 'PUT', '/api/namespaces/mill/schedules/press', SCHEDULE));
    const milled = await answered<{ metadata: { resourceVersion?: string }; spec: Record<string, unknown> }>(
      send(source, 'GET', '/api/factories/mill'),
    );
    await answered(
      send(source, 'PUT', '/api/factories/mill', {
        metadata: { resourceVersion: milled.metadata.resourceVersion },
        spec: { ...milled.spec, costLines: { press: 4 } },
      }),
    );
    await answered(send(source, 'PUT', '/api/namespaces/mill/mcpservers/tracker', SERVER));
    await answered(send(source, 'PUT', '/api/factories/mill/words', { rules: 'Keep drafts short.\n' }));
    sourceTree = path.join(source.home, 'factories', 'mill', 'tree');
    fs.writeFileSync(path.join(sourceTree, DRAFT), 'Draft it our way.\n');
    [clone = ''] = applied.volumes.map((v) => v.path);
    plantCard(
      source.home,
      'polish-it',
      `---\nworkflow: press\nfactory: mill\nrepo: ${clone}\nqueued: ${SINCE}\n---\n\nPolish it.\n`,
      SINCE,
    );
    plantCard(source.home, 'pressed', '---\nworkflow: press\nfactory: mill\n---\n\nPress it.\n', SINCE);
    runFrom(source, 'run-pressed', 'pressed', clone);
    key = fileOf(source, 'mill').volumes?.find((v) => v.readOnly)?.name ?? other;
    const unread = digestsOf(source.home);
    const plain = await answered<FactoryExport>(send(source, 'GET', '/api/factories/mill/export'));
    assert.deepEqual(digestsOf(source.home), unread, 'an export read writes nothing');
    link = await portAnswered<FactoryExportLink>(source, 'factory_export', { name: 'mill' });
    const saved = await linkRead(source, link.url);
    assert.equal(saved.status, 200);
    assert.equal(saved.headers.get('cache-control'), 'no-store');
    const bytes = await saved.text();
    exp = JSON.parse(bytes) as FactoryExport;
    assert.deepEqual(exp, plain, 'the link answers the export the person reads');
    before = digestsOf(source.home);
    const to = await portAnswered<UploadLink>(target, 'upload_link', { namespace: 'default' });
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: 'application/json' }), 'mill.json');
    ({ id: file } = await answered<FileObject>(target.app().request(to.url, { method: 'POST', headers: NO_TOKEN, body: form }), 201));
    return t.end;
  });
  const s = story(test);
  s.test('the export carries the builtin by its name, the card that follows, and names the one a run keeps', () => {
    assert.deepEqual(exp.template, { name: 'mill' });
    assert.deepEqual(
      exp.cards.map((c) => c.name),
      ['polish-it'],
    );
    assert.deepEqual(
      exp.left.map((c) => c.name),
      ['pressed'],
    );
    assert.ok(exp.left[0]?.why.includes('run-pressed'), 'why names the run');
    assert.deepEqual([link.left, link.stays], [exp.left, exp.stays], 'the link says what stays, before the export is read');
    assert.deepEqual(Object.keys(link).sort(), ['command', 'expiresAt', 'left', 'stays', 'url'], 'and carries nothing else of the export');
  });
  s.test(
    "REFUSED: the volume given the target's clone of another factory, inside its store, is a 422 naming --volume, nothing filed",
    async () => {
      const quarryOrigin = path.join(scratch('nemia-api-move-quarry-'), 'acme', 'quarry');
      fs.mkdirSync(quarryOrigin, { recursive: true });
      stand().world.repository(quarryOrigin, { 'README.md': 'quarry\n' });
      const quarry = await answered<{ volumes: Array<{ path: string }> }>(
        send(target, 'POST', '/api/factories', { name: 'quarry', volumes: [`${pathToFileURL(quarryOrigin).href}:rw`], noTrust: true }),
      );
      const [quarryClone = ''] = quarry.volumes.map((v) => v.path);
      assert.ok(quarryClone.startsWith(path.join(target.home, 'clones')), quarryClone);
      const clones = filesOf(path.join(target.home, 'clones'));
      const res = await send(target, 'POST', '/api/factories/mill/import', {
        file,
        from: 'laptop',
        volumes: { [key]: quarryClone },
      });
      const body = await res.text();
      assert.equal(res.status, 422, body);
      assert.ok(body.includes(`--volume ${key}=`), body);
      assert.deepEqual(heldOf(target, 'mill'), NOTHING);
      assert.deepEqual(filesOf(path.join(target.home, 'clones')), clones, "nothing of mill's is cloned");
    },
  );
  s.test("REFUSED: a session's token whose session has ended is a 401 on the import as on a create, nothing filed", async () => {
    const bearer = { authorization: `Bearer ${endedToken(target)}` };
    const create = await send(target, 'POST', '/api/factories', { name: 'mill', volumes: [`${otherThere}:ro`], noTrust: true }, bearer);
    const imp = await send(target, 'POST', '/api/factories/mill/import', { file, from: 'laptop' }, bearer);
    assert.deepEqual([imp.status, imp.status], [create.status, 401]);
    const reasons = [
      ((await create.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } })
        .details?.causes?.[0]?.reason,
      ((await imp.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
        ?.causes?.[0]?.reason,
    ];
    assert.deepEqual(reasons, ['SessionEnded', 'SessionEnded']);
    assert.deepEqual(heldOf(target, 'mill'), NOTHING);
  });
  s.test(
    'the file still there after the refusals, the import clones the repository under the target and trusts none of its places',
    async () => {
      filed = await portAnswered<FactoryImported>(target, 'factory_import', {
        name: 'mill',
        file,
        from: 'laptop',
        volumes: { [key]: otherThere },
      });
      assert.deepEqual(filed.cloned, [origin]);
      const [there = ''] = filed.repos;
      assert.ok(there.startsWith(path.join(target.home, 'clones')), there);
      assert.equal(stand().world.head(there), stand().world.head(originDir));
      assert.deepEqual(filed.untrusted, filed.repos);
    },
  );
  s.test("the factory reads there as here: its template's source, version and parameters, its rules and its instruction", async () => {
    const here = await answered<FactoryObject>(send(source, 'GET', '/api/factories/mill'));
    const there = await answered<FactoryObject>(send(target, 'GET', '/api/factories/mill'));
    assert.deepEqual(there.spec.template, here.spec.template);
    assert.equal(there.spec.template?.version, '0.1.0', 'at the version it was applied at, not the one the target ships');
    const rules = async (s: Store) => (await answered<{ rules: FactoryRules }>(send(s, 'GET', '/api/factories/mill/words'))).rules;
    assert.equal((await rules(target)).words, (await rules(source)).words);
    const instruction = async (s: Store) => {
      const {
        words,
        path: at,
        store: kept,
        stored,
        error,
      } = (await answered<{ instruction: FactoryInstruction }>(send(s, 'GET', '/api/factories/mill/words'))).instruction;
      return { words, at, kept, stored, error };
    };
    assert.deepEqual(await instruction(target), await instruction(source));
  });
  s.test('its tree with its edit and its rendered base are the ones the source holds', () => {
    const folder = (s: Store) => path.join(s.home, 'factories', 'mill');
    assert.deepEqual(filesOf(path.join(folder(target), 'tree')), filesOf(path.join(folder(source), 'tree')));
    assert.equal(fs.readFileSync(path.join(folder(target), 'tree', DRAFT), 'utf8'), 'Draft it our way.\n');
    assert.deepEqual(filesOf(path.join(folder(target), 'applied')), filesOf(path.join(folder(source), 'applied')));
  });
  s.test('its schedule, its cost line and its recorded server read there as here', async () => {
    const spec = async (st: Store, url: string) => (await answered<{ spec: unknown }>(send(st, 'GET', url))).spec;
    for (const url of ['/api/namespaces/mill/schedules/press', '/api/namespaces/mill/mcpservers/tracker'])
      assert.deepEqual(await spec(target, url), await spec(source, url), url);
    const here = await answered<FactoryObject>(send(source, 'GET', '/api/factories/mill'));
    const there = await answered<FactoryObject>(send(target, 'GET', '/api/factories/mill'));
    assert.deepEqual(there.spec.costLines, { press: 4 });
    assert.deepEqual(there.spec.costLines, here.spec.costLines);
  });
  s.test('its volume is mounted at the path given, read-only as it was', () => {
    assert.deepEqual(filed.volumes, [{ name: key, path: otherThere }]);
    assert.deepEqual(
      fileOf(target, 'mill')
        .volumes?.filter((v) => v.readOnly)
        .map((v) => [v.path, v.readOnly]),
      [[otherThere, true]],
    );
  });
  s.test('its card is filed there unqueued, with no repository, naming its old name; the card a run keeps stays', () => {
    assert.deepEqual(filed.cards, [{ name: 'polish-it', was: 'polish-it' }]);
    const text = cardText(target.home, 'polish-it') ?? '';
    assert.equal(/^(repo|queued):/m.test(text), false, text);
    assert.ok(text.includes('polish-it') && text.includes('laptop'), text);
    assert.equal(cardText(target.home, 'pressed'), null);
  });
  s.test("the source's store is unchanged to the byte", () => {
    assert.deepEqual(digestsOf(source.home), before);
  });
  s.test('REFUSED: a second import of it is a 409, and the target holds what it held', async () => {
    const held = filesOf(path.join(target.home, 'factories'));
    const cards = cardsOf(target.home);
    const res = await send(target, 'POST', '/api/factories/mill/import', { file, from: 'laptop', volumes: { [key]: otherThere } });
    assert.equal(res.status, 409, await res.text());
    assert.deepEqual(filesOf(path.join(target.home, 'factories')), held);
    assert.deepEqual(cardsOf(target.home), cards);
  });
  s.test(
    "an upgrade to the target's version merges against the base that moved: the tree's edit kept, the new version's change taken",
    async () => {
      await reconciled(target, OLDER);
      const plan = await answered<FactoryPreview>(send(target, 'POST', '/api/factories/mill/upgrade?dryRun=All', { to: '0.2.0' }));
      assert.equal(plan.kind, 'upgrade');
      if (plan.kind !== 'upgrade') return;
      assert.deepEqual([plan.from, plan.to, plan.merge.conflicts], ['0.1.0', '0.2.0', []]);
      const upgraded = await answered<FactoryUpgraded>(
        send(target, 'POST', '/api/factories/mill/upgrade', { to: '0.2.0', plan: plan.next.digest }),
      );
      assert.deepEqual([upgraded.from, upgraded.to, upgraded.conflicts], ['0.1.0', '0.2.0', 0]);
      await reconciled(target, NEWER);
      const tree = path.join(target.home, 'factories', 'mill', 'tree');
      assert.equal(fs.readFileSync(path.join(tree, DRAFT), 'utf8'), 'Draft it our way.\n', 'the edit made on the source is kept');
      assert.ok(fs.readFileSync(path.join(tree, DRAFTER), 'utf8').endsWith('You draft, and you cite.\n'), "0.2.0's change is taken");
    },
  );
});

test('REFUSED: the export of a factory the store does not hold is a 404, and of the default factory a 409', async () => {
  assert.equal((await send(source, 'GET', '/api/factories/ghost/export')).status, 404);
  assert.equal((await send(source, 'GET', '/api/factories/default/export')).status, 409);
  assert.equal(root === source.home, false, "the harness's own store is not the one asked");
});

describe("an export's link reads one factory's export once, before it lapses", () => {
  const asked = async () => {
    await send(source, 'POST', '/api/factories', { name: 'linked', volumes: [`${scratch('nemia-api-move-linked-')}:ro`], noTrust: true });
    return portAnswered<FactoryExportLink>(source, 'factory_export', { name: 'linked' });
  };
  const refusedAt = async (url: string) => {
    const res = await linkRead(source, url);
    assert.equal('folder' in ((await res.json()) as object), false, 'nothing is exported');
    return res.status;
  };

  test('REFUSED: read for another factory a 403 which leaves it unspent, and read twice a 409', async () => {
    const { url } = await asked();
    assert.equal(await refusedAt(url.replace('/factories/linked/', '/factories/other/')), 403);
    assert.equal((await linkRead(source, url)).status, 200);
    assert.equal(await refusedAt(url), 409);
  });

  const askedThen = async (change: (filed: { createdAtMs: number; ttlMs: number }) => object) => {
    const kept = exportLinks(source);
    const { url } = await asked();
    const [made = ''] = exportLinks(source).filter((f) => !kept.includes(f));
    const at = path.join(source.home, 'export-links', made);
    const filed = JSON.parse(fs.readFileSync(at, 'utf8')) as { createdAtMs: number; ttlMs: number };
    fs.writeFileSync(at, JSON.stringify({ ...filed, ...change(filed) }));
    return url;
  };

  test('REFUSED: past its time, a 409', async () => {
    assert.equal(await refusedAt(await askedThen(({ createdAtMs, ttlMs }) => ({ createdAtMs: createdAtMs - ttlMs }))), 409);
  });

  test('read as whoever asked for it: REFUSED, a 403, where that user is granted no factory', async () => {
    assert.equal(await refusedAt(await askedThen(() => ({ by: { kind: 'user', name: 'unbound' } }))), 403);
  });

  test('beside a bearer it is left unspent: the request is judged by its token', async () => {
    const { url } = await asked();
    const bearing = (token: string) => source.app().request(url, { headers: { authorization: `Bearer ${token}` } });
    assert.equal((await bearing('no-such-token')).status, 401);
    assert.equal((await bearing(PERSON_TOKEN)).status, 200);
    assert.equal((await linkRead(source, url)).status, 200);
  });

  test('REFUSED at the call, no link kept: a factory the store does not hold, the default one, and an export past what the api answers', async () => {
    await asked();
    const kept = exportLinks(source);
    assert.equal(await portRefused(source, 'factory_export', { name: 'ghost' }), 404);
    assert.equal(await portRefused(source, 'factory_export', { name: 'default' }), 409);
    const small = appOver(
      standIn(),
      stand(),
      storeConfigLayer({ ...process.env, WF_ROOT: source.home }),
      Layer.succeed(BuiltinTemplates)(OLDER),
      Layer.succeed(AnswerBound)(64),
    );
    assert.equal(await portRefused({ app: () => small }, 'factory_export', { name: 'linked' }), 422);
    assert.deepEqual(exportLinks(source), kept);
  });
});
