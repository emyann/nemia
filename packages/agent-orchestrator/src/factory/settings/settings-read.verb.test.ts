/**
 * A factory's settings read whole (`factorySettings`), over a factory made from a template whose workflows, one agent, one program and
 * instruction each read a setting: every reader of each, a setting a program names alone, one nothing reads, a file that does not read
 * named beside the answer; a factory made from no template; the default factory. And, against the render itself, that a setting changes
 * what is rendered exactly where an agent, a program or the factory is said to read it.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { FactorySettings } from 'objects';
import { parse, stringify } from 'yaml';
import { scratch } from 'test-kit/scratch';
import { setKey } from '../../../test/step-key.ts';
import { staged } from '../../../test/story.ts';
import { teamCopy } from '../../../test/team.ts';
import { templated } from '../../../test/templated.ts';
import { told } from '../../../test/typed.ts';
import { plantFactory, readFactoryAt } from '../../../testing.ts';
import { refusedFor } from '../../../test/assessed.ts';
import { approveProgram } from '../../approval/approve.verb.ts';
import { OWNER, type ProposalCaller } from '../../caller/index.ts';
import { currentOf } from '../../propose/current.verb.ts';
import { proposeProgram } from '../../propose/propose.verb.ts';
import { RoleDoor } from '../../role/role.store.ts';
import { withRequestCaller } from '../../token/request-caller.verb.ts';
import { factoryObject } from '../object/factory.verb.ts';
import { FACTORY_PUT } from '../put.verb.ts';
import type { Env } from '../../config/config.store.ts';
import { factorySettings, runWith } from '../../runner.ts';
import { engineOf } from '../../runtime-client.ts';
import { declaredSettings } from '../../template/index.ts';
import { treeDir } from '../applied/applied.store.ts';
import { renderFactory, resolveSettings } from '../applied/index.ts';

const ROOT = scratch('wf-settings-read-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stage = staged({ runWith, main: told, engineOf, env: ENV });
const { exportTemplate, openTemplate, reconciled } = templated(ROOT);

const run = <A, E>(program: Effect.Effect<A, E, any>) => stage.runWith(stage.board().e, program) satisfies Promise<A>;
const read = (name: string) => run(factorySettings(OWNER, name, { home: ROOT }));

/** Who reads each setting `answer` lists, each reader a word. */
const readersIn = ({ settings }: FactorySettings) =>
  Object.fromEntries(
    settings.map(({ name, readers }) => [
      name,
      readers.map((r) => (r.workflow === null ? `${r.kind} ${r.name}` : `${r.kind} ${r.workflow}/${r.name}`)).sort(),
    ]),
  );

/** A setting's declaration, a string that says `fallback`. */
const text = (fallback: string) => ({ type: 'string', description: 'What a test reads.', default: fallback });

const PAGE =
  "{ memory: { type: string, description: Memory., default: 1Gi }, probe: { type: string, description: A probe., default: 'true' } }";

/** A template: the tests' team and a second workflow, with a setting read by each kind of reader and one, `spare`, by none. */
function template() {
  const repo = scratch('wf-settings-read-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  fs.mkdirSync(path.join(repo, 'workflows', 'tidy'));
  fs.writeFileSync(path.join(repo, 'workflows', 'tidy', 'WORKFLOW.md'), `---\ndescription: Tidies.\nsettings: ${PAGE}\n---\nTidies.\n`);
  fs.writeFileSync(
    path.join(repo, 'workflows', 'tidy', 'sweep.md'),
    '---\nkind: step\nplace: folder\n# ${{ settings.probe }}\nmemoryRequest: "${{ settings.memory }}"\n---\nSweep.\n',
  );
  stage.place().world.repository(repo, {});
  stage.place().world.commit(repo, 'base');
  const dir = path.join(scratch('wf-settings-read-template-'), 'team');
  exportTemplate({ dir, from: repo });
  const manifest = path.join(dir, 'nemia.yaml');
  const doc = parse(fs.readFileSync(manifest, 'utf8'));
  doc.spec.settings = { tone: text('plain'), guard: text('node guard.ts'), who: text('the team'), spare: text('unused') };
  fs.writeFileSync(manifest, stringify(doc, { lineWidth: 0 }));
  fs.writeFileSync(path.join(dir, 'NEMIA.md'), 'You serve ${{ settings.who }}.\n');
  const words = path.join(dir, 'agents', 'implementer', 'instructions.md');
  fs.appendFileSync(words, '\nWrite in a ${{ settings.tone }} tone.\n');
  fs.mkdirSync(path.join(dir, 'programs', 'guard'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'programs', 'guard', 'program.yaml'),
    "apiVersion: nemia.dev/v1alpha1\nkind: Program\nmetadata:\n  name: guard\n  description: Guards the runs.\nspec:\n  run: '${{ settings.guard }}'\n  writes: [guarded]\n",
  );
  setKey(dir, 'workflows/dev/WORKFLOW.md', 'settings', PAGE);
  setKey(dir, 'workflows/dev/WORKFLOW.md', 'needs', "[{ name: ready, message: The machine is ready., check: '${{ settings.probe }}' }]");
  setKey(dir, 'workflows/dev/implement.md', 'memoryRequest', '${{ settings.memory }}');
  return { repo, dir };
}

/** The factory `name` made from the template and rendered once. */
async function made(name: string) {
  const { repo, dir } = template();
  await stage.main(['factory', 'add', name, '--template', dir, '--volume', `${repo}:rw`, '--set', 'memory=2Gi']);
  await reconciled(readFactoryAt(ROOT, name) as Parameters<typeof reconciled>[0]);
  return dir;
}

const READERS = {
  guard: ['program guard'],
  memory: ['step dev/implement', 'step tidy/sweep'],
  probe: ['workflow dev'],
  spare: [],
  tone: ['agent implementer'],
};

/** The settings the builtin workflows declare, which every templated factory offers. */
const BUILTIN = {
  keptSkills: ['step stats-review/argus'],
  lightMemoryRequest: ['step instructions-review/review', 'step stats-review/argus'],
  skillSignRuns: ['step stats-review/argus'],
  skillWindowDays: ['step stats-review/argus'],
};

describe("a factory's settings, and who reads each", () => {
  test('each setting has its value, its default and exactly its readers, and one nothing reads has none', async () => {
    await made('read');
    const answer = await read('read');
    assert.deepEqual(readersIn(answer), { ...READERS, ...BUILTIN, who: ['factory read'] });
    assert.deepEqual(answer.unread, []);
    assert.equal(answer.savesApproved, true);
    const memory = answer.settings.find((one) => one.name === 'memory');
    assert.deepEqual([memory?.type, memory?.value, memory?.default, memory?.group], ['string', '2Gi', '1Gi', null]);
  });

  test('a step whose expressions do not parse is named, and the other readers still answer', async () => {
    await made('broken');
    const step = path.join(treeDir(ROOT, 'broken'), 'workflows', 'tidy', 'sweep.md');
    fs.appendFileSync(step, '${{ if settings.memory }}\n');
    const answer = await read('broken');
    assert.deepEqual(
      answer.unread.map((one) => one.file),
      ['workflows/tidy/sweep.md'],
    );
    assert.deepEqual(readersIn(answer).memory, ['step dev/implement']);
  });

  test("where the template's kept source is gone, it is named, and the workflows' settings still answer", async () => {
    await made('unkept');
    fs.rmSync(path.join(ROOT, 'factories', 'unkept', 'applied-source'), { recursive: true, force: true });
    const answer = await read('unkept');
    assert.deepEqual(
      answer.unread.map((one) => one.file),
      ['nemia.yaml'],
    );
    assert.deepEqual(readersIn(answer), { memory: READERS.memory, probe: READERS.probe, ...BUILTIN });
  });

  test("a problem of the template's kept source is named by its file, and every setting still answers with its readers", async () => {
    await made('flawed');
    const kept = path.join(ROOT, 'factories', 'flawed', 'applied-source');
    const loose = path.join(kept, fs.readdirSync(kept)[0] ?? '', 'workflows', 'loose');
    fs.mkdirSync(loose);
    fs.writeFileSync(path.join(loose, 'step.md'), '---\nkind: step\n---\nDo it.\n');
    const answer = await read('flawed');
    assert.ok(answer.unread.some((one) => one.file.startsWith('workflows/loose')));
    assert.deepEqual(readersIn(answer), { ...READERS, ...BUILTIN, who: ['factory flawed'] });
  });

  test('a setting a program names has it as a reader, and naming one changes nothing of what is rendered', async () => {
    const dir = await made('named');
    const wiring = () => renderFactory(openTemplate(dir), {}, []).wiring;
    const before = wiring();
    const program = (tree: string) => path.join(tree, 'programs', 'guard', 'program.yaml');
    const kept = path.join(ROOT, 'factories', 'named', 'applied-source');
    for (const tree of [dir, path.join(kept, fs.readdirSync(kept)[0] ?? '')]) {
      fs.chmodSync(program(tree), 0o644);
      fs.appendFileSync(program(tree), '  settings: [spare]\n');
    }
    assert.deepEqual(readersIn(await read('named')), { ...READERS, ...BUILTIN, spare: ['program guard'], who: ['factory named'] });
    assert.deepEqual(wiring(), before);
  });

  test("a factory made from no template reads its workflows' own, and the default factory holds none", async () => {
    const { repo } = template();
    plantFactory(ROOT, 'handmade', JSON.stringify({ volumes: [{ path: repo, readOnly: false }], workflows: ['tidy'] }));
    const answer = await read('handmade');
    assert.deepEqual(readersIn(answer), { memory: ['step tidy/sweep'], probe: [] });
    assert.deepEqual((await read('default')).settings, []);
  });

  test('a setting changes what is rendered outside the workflows exactly where an agent, a program or the factory reads it', async () => {
    const dir = await made('drift');
    const opened = openTemplate(dir);
    const declared = declaredSettings(opened.folder, opened.text);
    const rendered = (sets: readonly string[]) =>
      JSON.stringify(renderFactory(opened, resolveSettings(declared, sets, {}).settings, []).files.map((file) => file.text));
    const settings = (await read('drift')).settings.filter(({ name }) => Object.hasOwn(declared, name));
    assert.equal(settings.length, 6);
    for (const { name, readers } of settings)
      assert.equal(
        rendered([`${name}=moved`]) !== rendered([]),
        readers.some(({ kind }) => kind === 'agent' || kind === 'program' || kind === 'factory'),
        name,
      );
  });
});

describe("a setting the factory's instruction is written from is changed by who holds factory-instruction", () => {
  const kim: ProposalCaller = { kind: 'user', name: 'kim', token: null };
  const handed = (namespace: string, role: string) =>
    run(
      Effect.flatMap(RoleDoor, (door) =>
        door.bindings.write({
          namespace,
          name: role,
          since: new Date().toISOString(),
          spec: { roleRef: { kind: 'ClusterRole', name: role }, subjects: [{ kind: 'User', name: 'kim' }] },
        }),
      ),
    );
  const servedOf = (name: string) => run(factoryObject(ROOT, name));

  test('by a write of the whole factory: refused without the role, and answered for a setting only an agent reads', async () => {
    await made('resettled');
    const putByKim = async (settings: Record<string, string>) => {
      const { spec } = await servedOf('resettled');
      const input = { factory: 'resettled', spec: { ...spec, settings: { ...spec.settings, ...settings } } };
      return run(withRequestCaller(kim)(FACTORY_PUT.handler(input)));
    };
    await assert.rejects(
      putByKim({ who: 'nobody' }),
      refusedFor('Forbidden', 'Ungranted', { kind: 'Factory', name: 'resettled', field: 'spec.settings' }),
    );
    assert.notEqual(readFactoryAt(ROOT, 'resettled').settings?.who, 'nobody');
    await putByKim({ tone: 'dry' });
    await handed('resettled', 'factory-instruction');
    await putByKim({ who: 'nobody' });
    assert.equal(readFactoryAt(ROOT, 'resettled').settings?.who, 'nobody');
  });

  test('by the approval of a proposal: refused without the role, and answered for a setting only an agent reads', async () => {
    await made('proposed');
    await handed('proposed', 'admin');
    const place = { home: ROOT };
    const filed = async (settings: Record<string, string>) => {
      const { version } = await run(currentOf(place, 'proposed', 'Factory', 'proposed'));
      const objects = [
        { kind: 'Factory' as const, metadata: { name: 'proposed', resourceVersion: version ?? undefined }, spec: { settings } },
      ];
      return (await run(proposeProgram(OWNER, 'proposed', { title: 'A setting', objects }, place))).metadata.name;
    };
    const told = await filed({ who: 'nobody' });
    await assert.rejects(
      run(approveProgram(kim, 'proposed', told, place)),
      refusedFor('Forbidden', 'Ungranted', { kind: 'Proposal', name: told, field: 'spec.objects[0].spec.settings' }),
    );
    await handed('proposed', 'factory-instruction');
    assert.equal((await run(approveProgram(kim, 'proposed', told, place))).status.phase, 'applied');
    assert.equal(readFactoryAt(ROOT, 'proposed').settings?.who, 'nobody');
  });
});
