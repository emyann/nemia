/**
 * The factory made from a template, told as a person types it: `nemia factory add --template`, `adopt`, `upgrade` and `resolve`, the
 * first two and `upgrade` with `--dry-run`, run by
 * the client's runner (`src/commands/factories/templated.ts`) through the api serving a scratch store (`served.ts`). Under this machine's
 * context a template's folder typed relative is sent by its whole path, which the factory reads again on every pass; under a remote one
 * it is packed on this machine and sent as an archive the daemon keeps, and a repository is sent as typed, the daemon's machine's path,
 * so one typed relative is the api's refusal. A file a choice is read from is read here, refused naming it where it is not there.
 * Each refusal asserts its exit code and the command or file it names, never its sentence.
 */
import { afterAll, beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { ambient } from './ambient.ts';
import { configWritten } from '../src/context.ts';
import { factoryText, plantFactory } from 'agent-orchestrator/testing';
import { startedLines } from '../src/commands/factories/lines.ts';
import { addPlanLines } from '../src/commands/factories/plan.ts';
import { type Said, servedStore, write } from './served.ts';

const CLI = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');

/** The store the factories are filed in, served before any test begins. */
const store = await servedStore('nemia-factories-templated-', () => {});
afterAll(store.stop);

/** The template `name` in `folder`: one workflow, `press`, whose step `draft` the agent `drafter` fills. */
function template(folder: string, name: string) {
  const at = path.join(folder, name);
  write(
    path.join(at, 'nemia.yaml'),
    `apiVersion: nemia.dev/v1alpha1\nkind: FactoryTemplate\nmetadata:\n  name: ${name}\n  description: A mill that presses drafts.\nspec:\n  version: 0.1.0\n  hires:\n    press/draft: drafter\n`,
  );
  write(path.join(at, 'workflows', 'press', 'WORKFLOW.md'), '---\ndescription: Press a draft.\n---\nPress a draft.\n');
  write(path.join(at, 'workflows', 'press', 'draft.md'), '---\nkind: step\nplace: git\n---\nDraft the page.\n');
  write(
    path.join(at, 'agents', 'drafter', 'agent.yaml'),
    'apiVersion: nemia.dev/v1alpha1\nkind: Agent\nmetadata:\n  name: drafter\nspec:\n  role: Drafter\n  description: Drafts a page.\n  harness: claude\n',
  );
  write(path.join(at, 'agents', 'drafter', 'instructions.md'), 'You draft.\n');
  return at;
}

/** The folder a person types in: a repository `mill`, and the template `press` beside it. */
const here = scratch('nemia-factories-templated-here-');
const repo = path.join(here, 'mill');
fs.mkdirSync(repo);
execFileSync('git', ['init', '-q'], { cwd: repo });
const press = template(here, 'press');

/** `nemia <argv>` typed in `here` on `env`, waited on for its end. */
function nemia(argv: readonly string[], env: NodeJS.ProcessEnv = store.env) {
  const child = spawn(process.execPath, [CLI, ...argv], { cwd: here, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (err += chunk));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;
}

/** What `argv` printed on `env`, its exit 0 asserted. */
async function out(argv: readonly string[], env?: NodeJS.ProcessEnv) {
  const said = await nemia(argv, env);
  assert.equal(said.code, 0, `nemia ${argv.join(' ')}: ${said.err}`);
  return said.out;
}

/** The factory `name`'s file in the store at `root`. */
const fileOf = (root: string, name: string) =>
  JSON.parse(factoryText(root, name) ?? '{}') as { template?: { source: string; accepts?: string[] } };

describe("under this machine's context a person makes a factory from a template's folder, and takes a hand-made one over by it", () => {
  const s = story(test);
  s.test('`factory add --template` with a folder typed relative makes the factory read from that folder, by its whole path', async () => {
    const said = await out(['factory', 'add', 'pressed', '--template', './press', '--volume', 'mill:rw', '--no-trust']);
    assert.match(said, new RegExp(`made from ${press} at 0\\.1\\.0`));
    assert.equal(fileOf(store.root, 'pressed').template?.source, press);
    assert.match(await out(['get', 'factories', '-o', 'wide']), new RegExp(`${press} 0\\.1\\.0, not rendered yet`));
  });
  s.test('`factory add --template --dry-run` prints the template, its plan and the line that makes it, and files nothing', async () => {
    const plan = await out(['factory', 'add', 'previewed', '--template', './press', '--volume', 'mill:rw', '--dry-run']);
    assert.match(plan, new RegExp(`^previewed: made from ${press} at 0\\.1\\.0`, 'm'));
    assert.match(plan, /^plan: sha256:\S+$/m);
    assert.equal(factoryText(store.root, 'previewed'), undefined);
  });
  s.test('`factory adopt --dry-run` previews a hand-made factory taken over; `adopt` by the digest it printed takes it over', async () => {
    await out(['factory', 'add', 'plain', '--volume', 'mill:rw', '--no-trust']);
    plantFactory(store.root, 'plain', JSON.stringify({ ...fileOf(store.root, 'plain'), settings: { budgte: 9 } }));
    const plan = await out(['factory', 'adopt', 'plain', '--template', './press', '--dry-run']);
    assert.match(plan, /^plain: taken over by the template, in place/m);
    assert.match(plan, /^settings dropped: budgte$/m);
    assert.match(plan, /^changes: .*press\/draft/m);
    const digest = /^plan: (sha256:\S+)$/m.exec(plan)?.[1] ?? assert.fail(plan);
    const adopted = await out(['factory', 'adopt', 'plain', '--template', './press', '--plan', digest]);
    assert.match(adopted, /^plain: taken over by .* at 0\.1\.0$/m);
    assert.equal(fileOf(store.root, 'plain').template?.source, press);
  });
  s.test('REFUSED: a choice read from a file that is not there, exit 2, naming it; a resolve with no upgrade, by the api', async () => {
    const missing = await nemia(['factory', 'resolve', 'pressed', 'workflows/press/draft.md', '--file', 'nowhere.md']);
    assert.equal(missing.code, 2, missing.err);
    assert.ok(missing.err.includes(path.join(here, 'nowhere.md')), missing.err);
    assert.notEqual((await nemia(['factory', 'resolve', 'pressed', 'workflows/press/draft.md', '--ours'])).code, 0);
    assert.notEqual((await nemia(['factory', 'upgrade', 'pressed', '--to', '0.2.0'])).code, 0);
  });
});

test('a setting the template asks that lists its values is shown with each of them, previewed and made', async () => {
  const at = template(here, 'shifts');
  fs.appendFileSync(
    path.join(at, 'nemia.yaml'),
    '  settings:\n    shift:\n      type: string\n      description: When the floor works.\n      default: Day\n      ask: true\n      oneOf:\n        - { const: Day, description: Lit at six. }\n        - { const: Night, description: Burns until dawn. }\n',
  );
  const making = (name: string, ...sets: string[]) => ['factory', 'add', name, '--template', './shifts', '--volume', 'mill:rw', ...sets];
  const shown = (said: string, value: string) => {
    assert.match(said, new RegExp(`^shift: ${value}$`, 'm'));
    assert.match(said, /^ +Day +Lit at six\.$/m);
    assert.match(said, /^ +Night +Burns until dawn\.$/m);
    assert.match(said, /--set shift=/);
  };
  shown(await out([...making('dawn'), '--dry-run']), 'Day');
  shown(await out([...making('dusk', '--set', 'shift=Night'), '--no-trust']), 'Night');
  const refused = await nemia(making('noon', '--set', 'shift=Noon'));
  assert.equal(refused.code, 2, refused.err);
  for (const value of ['Day', 'Night']) assert.ok(refused.err.includes(value), refused.err);
  assert.equal(factoryText(store.root, 'noon'), undefined);
});

test("what an add-on's workflow suggests is printed with the line that accepts it, and --accept, --rename and --decline are sent with the upgrade", async () => {
  const at = path.join(here, 'weekly');
  write(
    path.join(at, 'nemia.yaml'),
    'apiVersion: nemia.dev/v1alpha1\nkind: AddOn\nmetadata:\n  name: weekly\n  description: Notes each week.\nspec:\n  version: 0.1.0\n',
  );
  write(
    path.join(at, 'workflows', 'notes', 'WORKFLOW.md'),
    "---\ndescription: Write the notes.\nsuggests:\n  - kind: time\n    cron: 0 16 * * 5\n    brief: Write this week's notes.\n---\n",
  );
  write(path.join(at, 'workflows', 'notes', 'write.md'), '---\nkind: step\nplace: git\n---\nWrite the notes.\n');
  await out(['factory', 'add', 'noted', '--volume', 'mill:rw', '--no-trust']);
  const asked = ['factory', 'upgrade', 'noted', '--add-on', './weekly'];
  const plan = await out([...asked, '--dry-run']);
  assert.match(
    plan,
    /^suggests: start notes at 0 16 \* \* 5, asked: Write this week's notes\.; to take it up, nemia factory upgrade noted --accept notes --dry-run$/m,
  );
  assert.match(plan, /^relies on: a repository \(notes\): noted has it$/m);
  assert.match(plan, /^changes: adds notes\/write$/m, 'what it installs, said for the person to approve');
  const accepting = [...asked, '--accept', 'notes'];
  const accepted = await out([...accepting, '--dry-run']);
  assert.match(accepted, /^suggests, accepted: start notes at 0 16/m);
  const digest = /^plan: (sha256:\S+)$/m.exec(accepted)?.[1] ?? assert.fail(accepted);
  assert.match(await out([...accepting, '--plan', digest]), /^suggests, accepted: start notes/m);
  assert.deepEqual(fileOf(store.root, 'noted').template?.accepts, ['notes']);
  const refused = await nemia([...asked, '--rename', 'nothing', '--dry-run']);
  assert.equal(refused.code, 2, refused.err);
});

describe("under a remote context, a template folder is packed here and kept by the daemon; a repository is the daemon's path", () => {
  let exposed!: Awaited<ReturnType<typeof servedStore>>;
  let minted!: Said;
  let token!: string;
  let folder!: string;
  let laptop!: NodeJS.ProcessEnv;
  beforeAll(async () => {
    const t = teardowns();
    exposed = await servedStore('nemia-factories-remote-', () => {}, { WF_EXPOSED: '1' });
    afterAll(exposed.stop);
    minted = await nemia(['token', 'add', 'laptop', '--user', 'owner'], exposed.env);
    assert.equal(minted.code, 0, minted.err);
    token = /Authorization: Bearer (\S+)/.exec(minted.out)?.[1] ?? assert.fail(minted.out);
    folder = scratch('nemia-factories-laptop-');
    laptop = {
      ...ambient('NEMIA_ON_INSTALLED'),
      WF_ROOT: path.join(folder, 'store'),
      AE_ROOT: path.join(folder, 'engine'),
      HOME: path.join(folder, 'home'),
      XDG_CONFIG_HOME: path.join(folder, 'config'),
      NEMIA_DAEMON_START: 'off',
    };
    configWritten({ contexts: [{ name: 'vps', server: exposed.url, token }], current: 'vps' }, laptop);
    return t.end;
  });
  const s = story(test);
  s.test('`factory add --template` packs the folder and sends it: the daemon keeps the archive, and the factory names it', async () => {
    await out(['factory', 'add', 'away', '--template', './press', '--volume', `${repo}:rw`, '--no-trust'], laptop);
    const source = fileOf(exposed.root, 'away').template?.source ?? '';
    assert.ok(source.startsWith(path.join(exposed.root, 'templates-sent')), source);
    assert.match(await out(['get', 'factories'], laptop), /^away +/m);
  });
  s.test("`factory add` by a repository's whole path files it there; `words --rules` sends the file's words", async () => {
    assert.match(await out(['factory', 'add', 'far', '--volume', `${repo}:rw`, '--no-trust'], laptop), new RegExp(`^far  ${repo}$`, 'm'));
    write(path.join(here, 'RULES.md'), 'Short.\n');
    await out(['factory', 'words', 'far', '--rules', 'RULES.md'], laptop);
    assert.match(await out(['factory', 'words', 'far'], laptop), /^Short\.$/m);
    assert.equal(fs.readFileSync(path.join(exposed.root, 'factories', 'far', 'RULES.md'), 'utf8'), 'Short.\n');
  });
  s.test("REFUSED: a repository typed relative names the daemon's machine, and its api refuses it; nothing is read here", async () => {
    assert.notEqual((await nemia(['factory', 'add', 'near', '--volume', 'mill:rw', '--no-trust'], laptop)).code, 0);
    assert.equal(factoryText(exposed.root, 'near') !== undefined, false);
    assert.equal(fs.existsSync(laptop.WF_ROOT ?? ''), false, "nothing read or made on this machine's store");
  });
});

test('an upgrade whose merge would leave a workflow that does not load says so in its preview, each refusal under the heading', async () => {
  const { planLines } = await import('../src/commands/factories/plan.ts');
  const lines = planLines({
    kind: 'upgrade',
    name: 'team',
    from: '0.1.0',
    to: '0.2.0',
    merge: { base: 'common', merged: [], conflicts: [] },
    next: { line: 'nemia factory upgrade team --to 0.2.0', digest: 'd', dropped: [] },
    breaks: ['workflows/dev: notes waits on review, which no step is'],
  });
  const at = lines.findIndex((line) => line.startsWith('breaks: '));
  assert.ok(at >= 0, 'the heading says the upgrade would be held');
  assert.equal(lines[at + 1], '  workflows/dev: notes waits on review, which no step is', 'the refusal under it');
});

test('a conflict that may take both sides says so in the preview with the rewording, and its resolve prints the text they compose', async () => {
  const { planLines, resolvedLines } = await import('../src/commands/factories/plan.ts');
  const conflict = { base: 'b\n', ours: 'b\nmine\n', theirs: 'B\n' };
  const lines = planLines({
    kind: 'upgrade',
    name: 'team',
    from: '0.1.0',
    to: '0.2.0',
    merge: {
      base: 'common',
      merged: [],
      conflicts: [
        { at: 'a.md:1-1', ...conflict, both: { reworded: 'theirs' } },
        { at: 'c.md:1-1', ...conflict },
        { at: 'd.md:1-1', base: 'b\n', ours: 'mine\n', theirs: 'more\nb\n', both: { reworded: 'ours' } },
      ],
    },
    next: { line: 'nemia factory upgrade team --to 0.2.0', digest: 'd', dropped: [] },
  });
  const said = lines.flatMap((line, at) => (line.includes('both is available') ? [[line, lines[at + 1]] as const] : []));
  assert.deepEqual(
    said.map(([line, next]) => [/(your tree|the template) reworded/.exec(line)?.[1], next]),
    [
      ['the template', '      | B'],
      ['your tree', '      | mine'],
    ],
  );
  assert.deepEqual(
    lines.filter((line) => line.includes('factory resolve')).map((line) => line.includes('--both')),
    [true, false, true],
  );
  const kept = {
    name: 'team',
    at: 'a.md:1-1',
    to: '0.2.0',
    file: 'resolutions.json',
    left: ['d.md:1-1'],
    leftBoth: ['d.md:1-1'],
    waits: [],
  };
  const printed = resolvedLines({ ...kept, text: 'B\nmine\n' });
  const at = printed.indexOf('      | B');
  assert.ok(at > 0 && printed[at + 1] === '      | mine', printed.join('\n'));
  assert.ok(printed.at(-1)?.includes('--both'), printed.at(-1));
  assert.ok(!resolvedLines({ ...kept, leftBoth: [] }).some((line) => line.includes('| ') || line.includes('--both')));
});

test('a plan that warns of a machine with no wall says what it lacks and each command that installs one, and another says nothing', async () => {
  const { planLines } = await import('../src/commands/factories/plan.ts');
  const plan = {
    kind: 'upgrade',
    name: 'team',
    from: '1.0.0',
    to: '2.0.0',
    merge: { base: 'common', merged: [], conflicts: [] },
    next: { line: 'nemia factory upgrade team --to 2.0.0', digest: 'd', dropped: [] },
  } as const;
  const unwalled = { message: 'no wall here', fixes: [{ message: 'install the wall', command: 'install-the-wall' }] };
  const lines = planLines({ ...plan, unwalled });
  const at = lines.findIndex((line) => line.startsWith('no wall: ') && line.includes('no wall here'));
  assert.ok(at >= 0 && lines[at + 1]?.includes('install-the-wall'), lines.join('\n'));
  assert.ok(!planLines(plan).some((line) => line.startsWith('no wall: ')));
});

test('a plan only a person files says so, in the add and the upgrade preview, and a plan with no such rule does not', async () => {
  const { planLines, addPlanLines } = await import('../src/commands/factories/plan.ts');
  const upgrade = {
    kind: 'upgrade',
    name: 'team',
    from: '0.1.0',
    to: '0.2.0',
    merge: { base: 'common', merged: [], conflicts: [] },
    next: { line: 'nemia factory upgrade team --to 0.2.0', digest: 'd', dropped: [] },
  } as const;
  const said = (lines: readonly string[]) => lines.some((line) => line.startsWith('person only: '));
  assert.equal(said(planLines({ ...upgrade, personOnly: true })), true);
  assert.equal(said(planLines(upgrade)), false);
  const add = {
    kind: 'add',
    name: 'team',
    template: { source: 'x@y', version: '1.0.0' },
    installs: { runs: ['a'], roles: [], servers: [], secrets: [], steps: [], reads: [], settings: [] },
    digest: 'd',
    line: 'nemia factory add team --template x@y --plan d',
  } as const;
  assert.equal(said(addPlanLines({ ...add, personOnly: true })), true);
  assert.equal(said(addPlanLines(add)), false);
});

test('the add-ons a new factory started with are said in one line naming each with its version, and none where it started with none', () => {
  const pinned = (name: string, version: string) => ({ name, source: name, version, digest: 'sha256:0' });
  const [line] = startedLines([pinned('proof', '1.0.0'), pinned('audit', '2.1.0')]);
  assert.ok(line?.includes('proof 1.0.0') && line.includes('audit 2.1.0'), line);
  assert.deepEqual(startedLines(undefined), []);
  assert.deepEqual(startedLines([]), []);
});

test('the preview of an add names the add-ons the factory would start with, so the plan a person approves shows them', () => {
  const pinned = { name: 'proof', source: 'proof', version: '1.0.0', digest: 'sha256:0' };
  const plan = (addOns: (typeof pinned)[]) =>
    ({
      kind: 'add',
      name: 'made',
      template: { source: 'press', version: '0.1.0', addOns },
      installs: { runs: [], roles: [], servers: [], secrets: [], steps: [], reads: [], settings: [] },
      digest: 'sha256:1',
      line: 'nemia factory add made',
    }) as unknown as Parameters<typeof addPlanLines>[0];
  assert.ok(addPlanLines(plan([pinned])).some((line) => line.includes('proof 1.0.0')));
  assert.ok(!addPlanLines(plan([])).some((line) => line.includes('with the add-ons')));
});

test('an upgrade that attaches a declared add-on says the settings that picked it, and each setting the version removes apart from those dropped', async () => {
  const { planLines } = await import('../src/commands/factories/plan.ts');
  const lines = planLines({
    kind: 'upgrade',
    name: 'team',
    from: '0.9.0',
    to: '1.0.0',
    merge: { base: 'common', merged: [], conflicts: [] },
    next: { line: 'nemia factory upgrade team --to 1.0.0', digest: 'd', dropped: ['old'], removed: ['remote'] },
    addOns: [
      { name: 'proof', to: '1.0.0', when: 'remote=true' },
      { name: 'rival', to: '1.0.0', when: '' },
      { name: 'beacon', was: 'lantern', from: '1.0.0', to: '2.0.0', programs: [{ from: 'watch', to: 'beacon' }] },
    ],
    rewrites: ['rolebindings/lights/rolebinding.yaml'],
  });
  for (const line of [
    'renames: lantern 1.0.0 → beacon 2.0.0',
    'renames: program watch → beacon',
    'rewrites: rolebindings/lights/rolebinding.yaml',
  ])
    assert.ok(lines.includes(line), lines.join('\n'));
  assert.ok(lines.includes('attaches: rival 1.0.0 (declared)'), lines.join('\n'));
  assert.ok(lines.includes('attaches: proof 1.0.0 (declared: remote=true)'), lines.join('\n'));
  assert.ok(lines.includes('removed: remote'), lines.join('\n'));
  assert.ok(lines.includes('dropped: old'), lines.join('\n'));
});

test("`factory search` prints each line of the factory's definitions that matches by its object, with the command that reads the next page", async () => {
  plantFactory(
    store.root,
    'searched',
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: press, version: '0.1.0', params: {} } }),
  );
  const tree = path.join(store.root, 'factories', 'searched', 'tree');
  write(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['press'], hires: {} }));
  write(path.join(tree, 'workflows', 'press', 'WORKFLOW.md'), '---\ndescription: Press a draft.\n---\n');
  write(path.join(tree, 'workflows', 'press', 'draft.md'), '---\nkind: step\nplace: git\n---\nDraft the page.\n');
  const page = await nemia(['factory', 'search', 'searched', 'DRAFT', '--ignore-case', '--limit', '1']);
  assert.equal(page.code, 0, page.err);
  assert.equal(page.out, 'workflows/press:2:description: Press a draft.\n');
  const more = /^more: nemia (.+)$/m.exec(page.err)?.[1] ?? assert.fail(page.err);
  assert.equal(await out(more.split(' ')), 'workflows/press draft:5:Draft the page.\n');
  assert.equal((await nemia(['factory', 'search', 'searched', '('])).code, 2);
  assert.equal((await nemia(['factory', 'search', 'searched', 'draft', '--kind', 'Hire'])).code, 2);
});
