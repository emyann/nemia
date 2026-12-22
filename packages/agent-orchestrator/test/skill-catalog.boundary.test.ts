/**
 * A catalog read from a repository, on git for real: scratch repositories stand in for a plugin marketplace, a repository of packages and a
 * plain skill repository, and the git place fetches them. Each is added by its absolute path, its items listed (plugins with their sources,
 * packages and blocks and skills with their folders and descriptions), a trust label set and read back; the same repository twice, a name
 * held and a repository of no shape are refused; an update reads the new commit and keeps the label; and a skill installed from the skill
 * repository shows as installed on its item and carries the catalog's label, which follows the catalog, and is gone with it. Its store is
 * its own at `ROOT`.
 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { scratch } from 'test-kit/scratch';
import {
  runWith as runEngine,
  gitPlaceLayer,
  CATALOGS_ADD,
  CATALOGS_TRUST,
  CATALOGS_UPDATE,
  SKILLS_INSTALL,
  catalogGet,
  catalogRemove,
  catalogsHeld,
  catalogsList,
  installedOf,
} from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { runOver } from './placed.ts';
import { staged } from './story.ts';
import { refusedAbout, refusedFor } from './assessed.ts';
import type { Env } from '../src/config/config.store.ts';
import { CatalogDoor } from '../src/skills/catalog.store.ts';
import { Effect } from 'effect';

const ROOT = scratch('wf-skill-catalog-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });
const runWith = runOver(runEngine, gitPlaceLayer, ENV);

/** Git in `repo`, as a fixed person, its output trimmed. */
const git = (repo: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, encoding: 'utf8' }).trim();

/** A file written into `repo` under `file`. */
function put(repo: string, file: string, content: string) {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), content);
}

/** The commit `repo` holds all its files in now, by a message. */
function committed(repo: string, message: string) {
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', message);
  return git(repo, 'rev-parse', 'HEAD');
}

/** A new repository named `name` in the store's scratch folder, its files written by `fill`, and its first commit. */
function repository(name: string, fill: (repo: string) => void) {
  const repo = path.join(fs.mkdtempSync(path.join(ROOT, 'upstream-')), name);
  fs.mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  fill(repo);
  committed(repo, 'first');
  return repo;
}

describe('a catalog read from a repository: its items listed, its trust label set and read back, and the same at every level', () => {
  let e!: import('agent-runtime').EngineShape;
  let market = '';
  let skills = '';
  beforeAll(() => {
    const t = teardowns();
    e = stage.board().e;
    market = repository('market-repo', (repo) => {
      put(
        repo,
        '.claude-plugin/marketplace.json',
        JSON.stringify({
          name: 'fixture-market',
          owner: { name: 'someone' },
          plugins: [
            { name: 'alpha', description: 'The first.', source: './plugins/a' },
            { name: 'beta', source: { source: 'github', repo: 'owner/b' } },
          ],
        }),
      );
      put(repo, 'plugins/a/skills/inside/SKILL.md', '---\nname: inside\ndescription: In a plugin.\n---\nBody.\n');
    });
    skills = repository('skillbox', (repo) => {
      put(repo, 'tidy/SKILL.md', '---\nname: tidy\ndescription: Tidies a folder.\n---\nTidy.\n');
      put(repo, 'deep/er/pack/SKILL.md', '---\nname: packer\ndescription: Packs.\n---\nPack.\n');
    });
    return t.end;
  });

  const add = (input: Parameters<typeof CATALOGS_ADD.handler>[0]) => runWith(e, CATALOGS_ADD.handler(input));

  test('a marketplace and a skill repository are both added by path, each with its items, and start unreviewed unless told', async () => {
    const mkt = await add({ source: market, trust: 'trusted' });
    assert.equal(mkt.metadata.name, 'fixture-market');
    assert.equal(mkt.status.shape, 'marketplace');
    assert.equal(mkt.spec.trust, 'trusted');
    assert.deepEqual(
      mkt.status.items.map((item) => [item.name, item.kind, item.source, item.description]),
      [
        ['alpha', 'plugin', './plugins/a', 'The first.'],
        ['beta', 'plugin', 'owner/b', null],
      ],
    );
    const box = await add({ source: skills });
    assert.equal(box.metadata.name, 'skillbox');
    assert.equal(box.status.shape, 'skills');
    assert.equal(box.spec.trust, 'unreviewed');
    assert.deepEqual(
      box.status.items.map((item) => [item.name, item.kind, item.path, item.description, item.installed]),
      [
        ['packer', 'skill', 'deep/er/pack', 'Packs.', false],
        ['tidy', 'skill', 'tidy', 'Tidies a folder.', false],
      ],
    );
    const listed = await runWith(e, catalogsList);
    assert.deepEqual(listed.map((c) => c.metadata.name).sort(), ['fixture-market', 'skillbox']);
    assert.deepEqual(fs.readdirSync(path.join(ROOT, 'installing')), [], 'the work folder is removed');
  });

  test('a repository of packages lists its templates and add-ons, then the blocks beside its add-ons/ folder, and no stray SKILL.md', async () => {
    const shelf = repository('shelf', (repo) => {
      put(
        repo,
        'kit/team/nemia.yaml',
        'apiVersion: nemia.dev/v1alpha1\nkind: FactoryTemplate\nmetadata:\n  name: team\n  description: A team.\n',
      );
      put(repo, 'kit/team/skills/inner/SKILL.md', '---\nname: inner\ndescription: Inside the template.\n---\nIn.\n');
      put(repo, 'kit/add-ons/notes/nemia.yaml', 'apiVersion: nemia.dev/v1alpha1\nkind: AddOn\nmetadata:\n  name: notes\n');
      put(repo, 'kit/workflows/digest/WORKFLOW.md', '---\ndescription: A weekly digest.\n---\nDigest.\n');
      put(repo, 'kit/agents/writer/agent.yaml', 'name: writer\ndescription: Writes plainly.\n');
      put(repo, 'kit/skills/plain/SKILL.md', '---\nname: plain\ndescription: Plain words.\n---\nPlain.\n');
      put(repo, 'kit/workflows/empty/notes.md', 'No WORKFLOW.md, so no block.\n');
      put(repo, 'loose/SKILL.md', '---\nname: loose\n---\nLoose.\n');
    });
    const read = await add({ source: shelf });
    assert.equal(read.status.shape, 'packages');
    assert.deepEqual(
      read.status.items.map((item) => [item.name, item.kind, item.path, item.description, item.installed]),
      [
        ['notes', 'add-on', 'kit/add-ons/notes', null, false],
        ['team', 'template', 'kit/team', 'A team.', false],
        ['digest', 'workflow', 'kit/workflows/digest', 'A weekly digest.', false],
        ['writer', 'agent', 'kit/agents/writer', 'Writes plainly.', false],
        ['plain', 'skill', 'kit/skills/plain', 'Plain words.', false],
      ],
    );
    await runWith(e, catalogRemove('shelf'));
  });

  test('a trust label set is read back, and a write naming another source is refused', async () => {
    const set = await runWith(e, CATALOGS_TRUST.handler({ name: 'skillbox', trust: 'official' }));
    assert.equal(set.spec.trust, 'official');
    assert.equal((await runWith(e, catalogGet('skillbox'))).spec.trust, 'official');
    await assert.rejects(
      runWith(e, CATALOGS_TRUST.handler({ name: 'skillbox', trust: 'trusted', source: '/elsewhere' })),
      refusedAbout('Invalid', { kind: 'Catalog', name: 'skillbox' }),
    );
    await assert.rejects(
      runWith(e, CATALOGS_TRUST.handler({ name: 'skillbox', trust: 'trusted', resourceVersion: '0' })),
      refusedAbout('Conflict', { kind: 'Catalog', name: 'skillbox' }),
    );
    await assert.rejects(runWith(e, catalogGet('nope')), refusedAbout('NotFound', { kind: 'Catalog', name: 'nope' }));
  });

  test('REFUSED: the same repository twice, a name held, a folder URL and a repository of neither shape', async () => {
    await assert.rejects(add({ source: skills }), refusedAbout('AlreadyExists', { kind: 'Catalog', name: 'skillbox' }));
    await assert.rejects(add({ source: skills }), (err: { details?: unknown }) => {
      assert.deepEqual(err.details, { kind: 'Catalog', name: 'skillbox' });
      return true;
    });
    const other = repository('fixture-market', (repo) => put(repo, 'README.md', 'nothing\n'));
    await assert.rejects(add({ source: other }), refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Catalog', field: 'source' }));
    const same = repository('skillbox', (repo) => put(repo, 'x/SKILL.md', '---\nname: x\ndescription: X.\n---\n'));
    await assert.rejects(add({ source: same }), refusedAbout('AlreadyExists', { kind: 'Catalog', name: 'skillbox' }));
    for (const one of ['https://github.com/o/r/tree/main/folder', 'https://www.skills.sh/o/r/a-skill'])
      await assert.rejects(
        add({ source: one }),
        refusedFor('Invalid', 'FieldValueNotSupported', { kind: 'Catalog', field: 'source' }),
        `${one} names one skill, which the library takes`,
      );
    const broken = repository('broken', (repo) => put(repo, '.claude-plugin/marketplace.json', '{"name":"b","plugins":[{"name":"p"}]}'));
    await assert.rejects(add({ source: broken }), refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Catalog', field: 'source' }));
    await assert.rejects(
      add({ source: path.join(ROOT, 'no-such-repository') }),
      (err: { _tag?: string; details?: { kind?: string; causes?: { reason?: string; field?: string }[] } }) => {
        assert.equal(err._tag, 'Invalid');
        assert.equal(err.details?.kind, 'Catalog');
        assert.deepEqual(err.details?.causes?.[0], { reason: 'FieldValueInvalid', field: 'source' });
        return true;
      },
    );
  });

  test('an update reads the new commit, listing a skill added, and keeps the label and when it was added', async () => {
    const before = await runWith(e, catalogGet('skillbox'));
    put(skills, 'third/SKILL.md', '---\nname: third\ndescription: Third.\n---\nThird.\n');
    const second = committed(skills, 'second');
    const after = await runWith(e, CATALOGS_UPDATE.handler({ name: 'skillbox' }));
    assert.equal(after.status.items.length, 3);
    assert.equal(after.status.commit, second);
    assert.notEqual(after.status.commit, before.status.commit);
    assert.equal(after.spec.trust, 'official');
    assert.equal(after.metadata.creationTimestamp, before.metadata.creationTimestamp);
  });

  test("REFUSED: a write over another's, and an add where the name is held, are a Conflict and AlreadyExists, and the label set while a read was made is not lost", async () => {
    const doors = await runWith(
      e,
      Effect.map(CatalogDoor, (d) => d.catalogs),
    );
    const read = await runWith(e, doors.read('skillbox'));
    assert.ok(read?.revision !== undefined, 'a record read carries the revision it was read at');
    await runWith(e, CATALOGS_TRUST.handler({ name: 'skillbox', trust: 'trusted' }));
    await assert.rejects(
      runWith(e, doors.write({ ...read, spec: { ...read.spec, trust: 'unreviewed' } })),
      refusedAbout('Conflict', { kind: 'Catalog', name: 'skillbox' }),
    );
    assert.equal((await runWith(e, catalogGet('skillbox'))).spec.trust, 'trusted', 'the stale write changed nothing');
    const { revision: _held, ...fresh } = read;
    await assert.rejects(runWith(e, doors.write(fresh)), refusedAbout('AlreadyExists', { kind: 'Catalog', name: 'skillbox' }));
    const updated = await runWith(e, CATALOGS_UPDATE.handler({ name: 'skillbox' }));
    assert.equal(updated.spec.trust, 'trusted', 'an update keeps the label held when it writes');
    await runWith(e, CATALOGS_TRUST.handler({ name: 'skillbox', trust: 'official' }));
  });

  test('a skill installed from the skill repository shows installed on its item and carries the catalog, whatever its label; removed with the catalog it carries none', async () => {
    await runWith(e, SKILLS_INSTALL.handler({ source: skills, skill: 'tidy' }));
    const box = await runWith(e, catalogGet('skillbox'));
    assert.deepEqual(
      box.status.items.filter((item) => item.installed).map((item) => item.name),
      ['tidy'],
    );
    const held = await runWith(e, catalogsHeld);
    assert.deepEqual(installedOf(ROOT, 'tidy', held)?.catalog, { name: 'skillbox', trust: 'official' });
    await runWith(e, CATALOGS_TRUST.handler({ name: 'skillbox', trust: 'unreviewed' }));
    assert.deepEqual(installedOf(ROOT, 'tidy', await runWith(e, catalogsHeld))?.catalog, { name: 'skillbox', trust: 'unreviewed' });
    await runWith(e, catalogRemove('skillbox'));
    assert.equal(installedOf(ROOT, 'tidy', await runWith(e, catalogsHeld))?.catalog, undefined);
    assert.ok(installedOf(ROOT, 'tidy', []), 'the skill stays installed');
  });
});
