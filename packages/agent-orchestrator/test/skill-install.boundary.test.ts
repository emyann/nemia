/**
 * A skill installed from its source, on git for real: a scratch repository stands in for the source, and the git place fetches it. The
 * install writes the skill's whole folder into the store's library — a script beside its SKILL.md keeps its mode, a file that is not text
 * is byte for byte, and the repository's license comes beside it — and pins it in the library's lock; a step whose agent names the skill is
 * given it as files in its session's plugin, its SKILL.md without `allowed-tools`. An update says what it would change and
 * writes nothing on a
 * dry run; refuses a skill edited in the library, naming the edited file; writes over the edit only when told to, and moves
 * the pin; moves the
 * pin alone where only files outside the skill changed; and refuses a skill gone from its source, keeping its folder.
 * Its store is its own at `ROOT`, given as `ENV`.
 */
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { scratch } from 'test-kit/scratch';
import { runWith as runEngine, CATALOGS_ADD, gitPlaceLayer, SKILLS_INSTALL, SKILLS_UPDATE } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import { agentFilesOf } from '../src/agents/agents.store.ts';
import { pluginOf } from '../src/agents/agents.ts';
import { skillsFor } from '../src/skills/read.store.ts';
import { installedSkills } from '../src/library/library.store.ts';
import { filesOf, installDigest } from '../src/skills/install.store.ts';
import { runOver } from './placed.ts';
import { staged } from './story.ts';
import { teamCopy } from './team.ts';
import { refusedAbout, refusedFor } from './assessed.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-skill-install-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });
const runWith = runOver(runEngine, gitPlaceLayer, ENV);

const LIBRARY = path.join(ROOT, 'workflows', 'skills');
const TIDY = path.join(LIBRARY, 'tidy');
const PICTURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0xff, 0x00, 0xfe, 0x80]);
const SKILL_MD = [
  '---',
  'name: tidy',
  'description: Tidies a folder.',
  'license: MIT',
  'allowed-tools: Bash(curl *)',
  '---',
  'Run scripts/run.sh.',
  '',
].join('\n');

/** Git in `repo`, as a fixed person, its output trimmed. */
const git = (repo: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, encoding: 'utf8' }).trim();

/** A file written into `repo` under `file`, with `mode` where given. */
function put(repo: string, file: string, content: string | Buffer, mode?: number) {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  fs.writeFileSync(path.join(repo, file), content, mode === undefined ? {} : { mode });
}

/** The commit `repo` holds all its files in now, by a message. */
function committed(repo: string, message: string) {
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', message);
  return git(repo, 'rev-parse', 'HEAD');
}

describe('a skill installed from a repository: whole, pinned, given to a step without its allowed-tools, and updated only on the word given', () => {
  let e!: import('agent-runtime').EngineShape;
  let repo = '';
  let first = '';
  beforeAll(() => {
    const t = teardowns();
    e = stage.board().e;
    repo = fs.mkdtempSync(path.join(ROOT, 'upstream-'));
    git(repo, 'init', '-q', '-b', 'main');
    put(repo, 'skills/tidy/SKILL.md', SKILL_MD);
    put(repo, 'skills/tidy/scripts/run.sh', '#!/bin/sh\necho tidy\n', 0o755);
    put(repo, 'skills/tidy/logo.png', PICTURE);
    put(repo, 'skills/other/SKILL.md', '---\nname: other\ndescription: Another.\n---\nOther.\n');
    put(repo, 'LICENSE', 'MIT License\n');
    first = committed(repo, 'first');
    return t.end;
  });

  const install = () => runWith(e, SKILLS_INSTALL.handler({ source: repo, skill: 'tidy' }));
  const update = (input: { discardEdits?: boolean; dryRun?: boolean }) => runWith(e, SKILLS_UPDATE.handler({ name: 'tidy', ...input }));
  const pin = () => installedSkills(ROOT)['tidy'];

  test('the folder is written whole with its script executable, its picture byte for byte and the license beside it, and the lock pins it', async () => {
    const made = await install();
    assert.equal(made.name, 'tidy');
    assert.ok(fs.statSync(path.join(TIDY, 'scripts', 'run.sh')).mode & 0o100, 'the script keeps its mode');
    assert.deepEqual(fs.readFileSync(path.join(TIDY, 'logo.png')), PICTURE);
    assert.equal(fs.readFileSync(path.join(TIDY, 'LICENSE'), 'utf8'), 'MIT License\n');
    assert.equal(fs.existsSync(path.join(LIBRARY, 'other')), false, 'one skill is installed, not the repository');
    const entry = pin();
    assert.equal(entry.sourceType, 'local');
    assert.equal(entry.ref, 'main');
    assert.equal(entry.commit, first);
    assert.equal(entry.skillPath, 'skills/tidy/SKILL.md');
    assert.equal(entry.computedHash, installDigest(filesOf(TIDY)));
    assert.deepEqual(entry.license, { name: 'MIT', file: 'LICENSE' });
    assert.deepEqual(fs.readdirSync(path.join(ROOT, 'installing')), [], 'the work folder is removed');
  });

  test('REFUSED: the name again is taken, and names the update, and a name the repository lacks lists what it holds', async () => {
    await assert.rejects(install(), refusedAbout('AlreadyExists', { kind: 'Skill', name: 'tidy' }));
    await assert.rejects(install(), (err: { details?: unknown }) => {
      assert.equal((err.details as { kind?: string } | undefined)?.kind, 'Skill');
      return true;
    });
    await assert.rejects(
      runWith(e, SKILLS_INSTALL.handler({ source: repo, skill: 'nope' })),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Skill', field: 'skill' }),
    );
    await assert.rejects(
      runWith(e, SKILLS_INSTALL.handler({ source: 'not a source' })),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Skill', field: 'source' }),
    );
  });

  test('a page of skills.sh names the skill of its repository, a repository is a catalog, and another --skill beside it is refused', async () => {
    const page = 'https://www.skills.sh/fixture/skills/other';
    const config = path.join(ROOT, 'gitconfig');
    fs.writeFileSync(config, `[url "${repo}"]\n\tinsteadOf = https://github.com/fixture/skills\n`);
    vi.stubEnv('GIT_CONFIG_GLOBAL', config);
    const planned = await runWith(e, SKILLS_INSTALL.handler({ source: page, dryRun: true }));
    assert.equal(planned.name, 'other');
    const catalog = await runWith(e, CATALOGS_ADD.handler({ source: 'https://www.skills.sh/fixture/skills', name: 'paged' }));
    assert.deepEqual(catalog.status.items.map((item) => item.name).sort(), ['other', 'tidy']);
    vi.unstubAllEnvs();
    await assert.rejects(
      runWith(e, SKILLS_INSTALL.handler({ source: page, skill: 'tidy' })),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Skill', field: 'skill' }),
    );
  });

  test("a step whose agent names the skill is given its files in the session's plugin, its SKILL.md without allowed-tools, the library's copy untouched", () => {
    const dev = path.join(teamCopy('wf-skill-install-team-'), 'dev');
    const steps = loadWorkflows(dev)
      .filter((step) => step.name === 'implement')
      .map((step) => ({ ...step, agent: { ...step.agent!, skills: ['tidy'] } }));
    const found = { ...skillsFor(dev), at: new Map([['tidy', TIDY]]) };
    const rendered = agentFilesOf(steps[0], found) ?? assert.fail('the step renders its agent');
    const plugin = `${pluginOf('implementer')}/skills/tidy`;
    const fileOf = (name: string) => rendered.find((f) => f.path === `${plugin}/${name}`) ?? assert.fail(`${name} is rendered`);
    assert.ok(fileOf('scripts/run.sh').mode & 0o100);
    const text = Buffer.from(fileOf('SKILL.md').bytes).toString('utf8');
    assert.ok(!text.includes('allowed-tools'), 'the session is granted no tool by a skill');
    assert.ok(text.includes('license: MIT') && text.includes('Run scripts/run.sh.'));
    assert.ok(
      fs.readFileSync(path.join(TIDY, 'SKILL.md'), 'utf8').includes('allowed-tools: Bash(curl *)'),
      'the library copy is as installed',
    );
  });

  test('a dry run says what an update would change, and writes neither the folder nor the pin', async () => {
    put(repo, 'skills/tidy/scripts/run.sh', '#!/bin/sh\necho tidier\n', 0o755);
    const second = committed(repo, 'second');
    const before = { files: filesOf(TIDY), pin: pin() };
    const said = await update({ dryRun: true });
    assert.equal(said.kind, 'updated');
    assert.deepEqual(said.changed, { added: [], removed: [], changed: ['scripts/run.sh'] });
    assert.equal(said.from, first);
    assert.equal(said.to, second);
    assert.deepEqual(filesOf(TIDY), before.files);
    assert.deepEqual(pin(), before.pin);
  });

  test('REFUSED: an update of a skill edited in the library names the edited file, and writes neither the folder nor the pin', async () => {
    fs.appendFileSync(path.join(TIDY, 'SKILL.md'), 'My own line.\n');
    const before = { files: filesOf(TIDY), pin: pin() };
    await assert.rejects(update({}), refusedAbout('Conflict', { kind: 'Skill', name: 'tidy' }));
    assert.deepEqual(filesOf(TIDY), before.files);
    assert.deepEqual(pin(), before.pin);
    const looked = await update({ dryRun: true });
    assert.equal(looked.kind, 'edited');
    assert.deepEqual(looked.edited, ['SKILL.md']);
  });

  test('told to discard the edit, the update writes the folder and moves the pin to the commit and the digest', async () => {
    const done = await update({ discardEdits: true });
    assert.equal(done.kind, 'updated');
    assert.equal(fs.readFileSync(path.join(TIDY, 'scripts', 'run.sh'), 'utf8'), '#!/bin/sh\necho tidier\n');
    assert.equal(fs.readFileSync(path.join(TIDY, 'SKILL.md'), 'utf8'), SKILL_MD);
    assert.equal(pin().commit, git(repo, 'rev-parse', 'HEAD'));
    assert.equal(pin().computedHash, installDigest(filesOf(TIDY)));
    assert.equal((await update({ dryRun: true })).kind, 'current');
  });

  test('a commit that changes nothing of the skill moves the pin alone, and writes no file', async () => {
    put(repo, 'README.md', 'Readme.\n');
    const third = committed(repo, 'readme');
    const before = filesOf(TIDY);
    const done = await update({});
    assert.equal(done.kind, 'repinned');
    assert.equal(pin().commit, third);
    assert.deepEqual(filesOf(TIDY), before);
  });

  test('REFUSED: a skill gone from its source is not updated, and its folder is kept', async () => {
    git(repo, 'rm', '-rq', 'skills/tidy');
    committed(repo, 'gone');
    const before = filesOf(TIDY);
    await assert.rejects(update({}), refusedAbout('NotFound', { kind: 'Skill', name: 'tidy' }));
    assert.deepEqual(filesOf(TIDY), before);
  });
});

describe('a repository that is not to be trusted: a name that climbs out, a license that is a link', () => {
  let e!: import('agent-runtime').EngineShape;
  beforeAll(() => {
    const t = teardowns();
    e = stage.board().e;
    return t.end;
  });
  const sourceOf = (setup: (repo: string) => void) => {
    const repo = fs.mkdtempSync(path.join(ROOT, 'hostile-'));
    git(repo, 'init', '-q', '-b', 'main');
    setup(repo);
    committed(repo, 'only');
    return repo;
  };

  test('REFUSED: a SKILL.md whose name climbs out of the library is refused before any file is staged, and nothing is written outside installing/', async () => {
    const repo = sourceOf((r) => put(r, 'skills/evil/SKILL.md', '---\nname: ../../../escape\ndescription: Climbs.\n---\nBody.\n'));
    await assert.rejects(
      runWith(e, SKILLS_INSTALL.handler({ source: repo, skill: 'evil' })),
      refusedAbout('Invalid', { kind: 'Skill', name: '../../../escape' }),
    );
    assert.equal(fs.existsSync(path.join(ROOT, 'escape')), false, 'nothing is written beside the store');
    assert.deepEqual(fs.readdirSync(path.join(ROOT, 'installing')), []);
  });

  test("a root LICENSE that is a link is not followed: the link's target is never copied into the skill", async () => {
    const secret = path.join(ROOT, 'secret.txt');
    fs.writeFileSync(secret, 'a secret of the machine\n');
    const repo = sourceOf((r) => {
      put(r, 'skills/linked/SKILL.md', '---\nname: linked\ndescription: Links.\n---\nBody.\n');
      fs.symlinkSync(secret, path.join(r, 'LICENSE'));
    });
    const made = await runWith(e, SKILLS_INSTALL.handler({ source: repo, skill: 'linked' }));
    assert.ok('install' in made);
    assert.equal(made.install.license.file, null);
    assert.deepEqual(fs.readdirSync(path.join(LIBRARY, 'linked')), ['SKILL.md']);
  });
});
