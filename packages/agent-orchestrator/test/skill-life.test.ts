/**
 * A library skill's life: a person's story on the stage (`story.ts`), through the board's skill entries (`SKILLS_WRITE`, `SKILLS_READ`,
 * `SKILLS_LIST`) and the store's writers beneath them (`writeSkill`, `copySkill`). A skill written from its form as Nemia ships one,
 * read back for its page and in the list, given to the store's agents; its preload switched by one line; a file beside it moving its
 * version; one that no longer reads mended; and each write moving the version of every agent that gives it. Then one copied whole from
 * another place, a copy over it refused, and the files' own refusals — a card that does not read, a link, a place the board does not
 * list — each with the library as it was. A skill made, changed at its version, made twice, a stale or gone version and a description
 * refused are the Skill door's walks (`test/skill-walks.ts`); what a SKILL.md is rendered and switched to, line by line, is the table
 * beside its code (`src/skills/skills.test.ts`). Its store is its own at `ROOT`, given as `ENV`.
 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { renderSkill, skillDraftOf, skillEntryOf, splitFrontmatter, type SkillDraft } from '../src/workflow.ts';
import { scratch } from 'test-kit/scratch';
import { TEAM } from './team.ts';
import { refusedAbout } from './assessed.ts';
import { staged, story } from './story.ts';
import { Effect } from 'effect';
import { settingsOf, StoreConfig, type Env } from '../src/config/config.store.ts';
import { isRefusal, runWith as runEngine } from '../src/runner.ts';
import { addFactoryAt, knownAt } from '../testing.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { SKILLS_LIST, SKILLS_READ, SKILLS_WRITE } from '../src/skills/skills.verb.ts';
import { copySkill, writeSkill } from '../src/skills/skills.store.ts';
import { preloads, skillsFor, skillVersion } from '../src/skills/read.store.ts';
import { agentVersion } from '../src/agents/read.store.ts';

const ROOT = scratch('wf-skill-life-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });
type Refusal = import('../src/refusal/refusal.ts').Refusal;

const LIBRARY = path.join(ROOT, 'workflows', 'skills');
const AGENTS = path.join(ROOT, 'workflows', 'agents');
const SHIPPED = path.join(TEAM, 'skills');

const DRAFT: SkillDraft = {
  name: 'tidy-notes',
  title: 'Tidy notes',
  description: 'Rewrites a folder of notes: "one fact a line".',
  tags: ['notes', 'writing'],
  examples: ['tidy my notes', 'make these notes one fact a line'],
  body: '# Tidy notes\n\nRead each note, then write it again, one fact a line.',
};

/** Every file under `dir`, by its path in it, with what it holds. */
function snapshot(dir: string) {
  if (!fs.existsSync(dir)) return {};
  return Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() || e.isSymbolicLink())
      .map((e) => {
        const at = path.join(e.parentPath, e.name);
        return [path.relative(dir, at), e.isSymbolicLink() ? `-> ${fs.readlinkSync(at)}` : fs.readFileSync(at, 'utf8')];
      }),
  );
}

/** Every hidden file or folder anywhere under `dir`: what a write that failed part-way would leave. */
const hidden = (dir: string) =>
  fs.existsSync(dir) ? (fs.readdirSync(dir, { recursive: true }) as string[]).filter((p) => path.basename(p).startsWith('.')) : [];

/** `fn` refused as the kind `tag`, carrying `about` (the object, the first cause), and the library as it was, no half-written file left. */
function refuses(fn: () => unknown, tag: Refusal['_tag'], about: { kind?: string; name?: string; reason?: string; field?: string } = {}) {
  const before = snapshot(LIBRARY);
  assert.throws(fn, (err: unknown) => {
    assert.ok(isRefusal(err), `a refusal, not ${String(err)}`);
    assert.equal(err._tag, tag, err.message);
    const details = err.details as { kind?: string; name?: string; causes?: { reason: string; field?: string }[] } | undefined;
    assert.deepEqual(
      { kind: details?.kind, name: details?.name, reason: details?.causes?.[0]?.reason, field: details?.causes?.[0]?.field },
      { kind: about.kind, name: about.name, reason: about.reason, field: about.field },
    );
    return true;
  });
  assert.deepEqual(snapshot(LIBRARY), before, 'nothing is written on a refusal');
  assert.deepEqual(hidden(LIBRARY), [], 'and no half-written file is left');
}

/** A folder of skills of the test's own, outside the library, holding `skills`: each a name and its SKILL.md. */
function source(skills: Record<string, string>) {
  const dir = path.join(scratch('wf-skill-life-source-'), 'skills');
  for (const [name, text] of Object.entries(skills)) {
    fs.mkdirSync(path.join(dir, name), { recursive: true });
    fs.writeFileSync(path.join(dir, name, 'SKILL.md'), text);
  }
  return dir;
}

const read = (name: string) => fs.readFileSync(path.join(LIBRARY, name, 'SKILL.md'), 'utf8');

/** The version of each of the store's agents that `names` lists. */
const versions = (...agents: string[]) => Object.fromEntries(agents.map((name) => [name, agentVersion(AGENTS, name)]));

describe("a library skill's life: written as Nemia ships one, given, switched, mended, moving its agents, and copied in", () => {
  let dir!: string;
  let e!: import('agent-runtime').EngineShape;
  let copied!: string;
  beforeAll(() => {
    const t = teardowns();
    dir = path.join(LIBRARY, 'tidy-notes');
    e = stage.board().e;
    return t.end;
  });
  const s = story(test);
  let version = '';
  let revision = '';
  s.test("a skill written from the board's form is written as Nemia ships its own, and read back by the card reader and YAML", async () => {
    const made = await stage.runWith(e, SKILLS_WRITE.handler({ from: 'user', change: DRAFT }));
    assert.ok('version' in made, JSON.stringify(made));
    assert.match(made.version, /^\d+$/, 'a write answers the revision the skill stands at');
    revision = made.version;
    version = skillVersion(dir)!;
    const text = read('tidy-notes');
    assert.equal(
      text,
      [
        '---',
        'name: tidy-notes',
        'title: Tidy notes',
        `description: 'Rewrites a folder of notes: "one fact a line".'`,
        'tags: [ notes, writing ]',
        'examples: [ tidy my notes, make these notes one fact a line ]',
        '---',
        '# Tidy notes',
        '',
        'Read each note, then write it again, one fact a line.',
        '',
      ].join('\n'),
    );
    const { block } = splitFrontmatter('SKILL.md', text);
    const keys = { title: 'Tidy notes', description: DRAFT.description, tags: ['notes', 'writing'], examples: DRAFT.examples };
    assert.deepEqual(yaml.load(block!), { name: 'tidy-notes', ...keys });
    const { title: _, ...entry } = keys;
    assert.deepEqual(skillEntryOf('SKILL.md', 'tidy-notes', text), { id: 'tidy-notes', name: 'Tidy notes', ...entry });
    assert.deepEqual(skillDraftOf('SKILL.md', 'tidy-notes', text), { ...DRAFT, preload: false });
  });
  s.test('it reads back for its page and in the list, at the version its write answered; a read given no root is refused', async () => {
    const page = await stage.runWith(e, SKILLS_READ.handler({ name: 'tidy-notes', dir }));
    assert.equal(page.version, revision);
    assert.match(page.text, /one fact a line\./);
    assert.equal(page.entry?.id, 'tidy-notes');
    const listed = await stage.runWith(e, SKILLS_LIST.handler({ skills: [dir] }));
    assert.deepEqual(Object.keys(listed), [dir]);
    assert.equal(listed[dir]?.entry?.id, 'tidy-notes');
    const unrooted = SKILLS_LIST.handler({ skills: [dir] }).pipe(
      Effect.provide(stage.place().layer),
      Effect.provide(StoreConfig.layer(settingsOf(ENV))),
    );
    // @ts-expect-error -- a read that asks the store root is given none
    await assert.rejects(runEngine(e, unrooted), (err: { _tag?: string }) => err._tag === 'Invalid');
  });
  s.test("an agent of the store is given it now, and a change of its words moves every agent that gives it, and no other's", () => {
    assert.equal(skillsFor(path.join(ROOT, 'workflows', '_'), { home: ROOT }).at.get('tidy-notes'), dir);
    fs.mkdirSync(AGENTS, { recursive: true });
    fs.writeFileSync(path.join(AGENTS, 'scribe.md'), '---\nskills: tidy-notes\n---\nYou write.\n');
    fs.writeFileSync(path.join(AGENTS, 'clerk.md'), '---\nskills: tidy-notes, other\n---\nYou file.\n');
    fs.writeFileSync(path.join(AGENTS, 'porter.md'), '---\nskills: other\n---\nYou carry.\n');
    writeSkill(ROOT, LIBRARY, { ...DRAFT, name: 'other' }, { version: null });
    const before = versions('scribe', 'clerk', 'porter');
    version = writeSkill(ROOT, LIBRARY, { ...DRAFT, description: 'Something else.' }, { version }).version;
    const after = versions('scribe', 'clerk', 'porter');
    assert.notEqual(after.scribe, before.scribe);
    assert.notEqual(after.clerk, before.clerk);
    assert.equal(after.porter, before.porter);
    version = writeSkill(ROOT, LIBRARY, DRAFT, { version }).version;
  });
  s.test('the preload switch writes that one line, the run reads it, and the agents that give it move with it', () => {
    assert.equal(preloads(dir), false);
    const before = versions('scribe');
    const on = writeSkill(ROOT, LIBRARY, { name: 'tidy-notes', preload: true }, { version });
    assert.equal(preloads(dir), true);
    assert.equal(read('tidy-notes'), renderSkill({ ...DRAFT, preload: true }));
    assert.notEqual(versions('scribe').scribe, before.scribe, 'and so does the switch');
    version = writeSkill(ROOT, LIBRARY, { name: 'tidy-notes', preload: false }, { version: on.version }).version;
    assert.equal(preloads(dir), false);
    assert.equal(read('tidy-notes'), renderSkill(DRAFT));
  });
  s.test('REFUSED: a file added beside SKILL.md moves its version, so a change at the version read before it is a Conflict', () => {
    fs.writeFileSync(path.join(dir, 'reference.md'), 'more');
    refuses(() => writeSkill(ROOT, LIBRARY, { name: 'tidy-notes', preload: true }, { version }), 'Conflict', {
      kind: 'Skill',
      name: 'tidy-notes',
    });
    version = skillVersion(dir)!;
  });
  s.test('a skill that no longer reads is mended by a write, its version read without reading it; none where no skill is', () => {
    fs.mkdirSync(path.join(LIBRARY, 'broken'), { recursive: true });
    fs.writeFileSync(path.join(LIBRARY, 'broken', 'SKILL.md'), '---\nname: broken\n---\nNo description.\n');
    assert.throws(() => skillEntryOf('SKILL.md', 'broken', read('broken')), 'it does not read as a card');
    const broken = skillVersion(path.join(LIBRARY, 'broken'))!;
    assert.match(broken, /^[0-9a-f]{16}$/);
    writeSkill(ROOT, LIBRARY, { ...DRAFT, name: 'broken' }, { version: broken });
    assert.equal(skillEntryOf('SKILL.md', 'broken', read('broken')).description, DRAFT.description);
    assert.equal(skillVersion(path.join(LIBRARY, 'nothing-here')), null);
  });
  s.test("a skill of another place is copied whole into the library, byte for byte, and the store's agents are given it", async () => {
    copied = fs.readdirSync(SHIPPED).sort()[0];
    const made = await stage.runWith(e, SKILLS_WRITE.handler({ from: 'user', copy: copied, builtin: SHIPPED }));
    assert.deepEqual(made, { dir: path.join(LIBRARY, copied), name: copied, written: ['SKILL.md'] });
    assert.deepEqual(snapshot(path.join(LIBRARY, copied)), snapshot(path.join(SHIPPED, copied)), 'byte for byte');
    assert.equal(skillsFor(path.join(ROOT, 'workflows', '_'), { home: ROOT }).at.get(copied), path.join(LIBRARY, copied));
    const from = source({ notes: '---\ndescription: Two files.\n---\nBody.\n' });
    fs.mkdirSync(path.join(from, 'notes', 'more'));
    fs.writeFileSync(path.join(from, 'notes', 'more', 'ref.md'), 'Ref.\n');
    const two = copySkill(ROOT, from, LIBRARY, 'notes');
    assert.deepEqual(two.written, ['SKILL.md', path.join('more', 'ref.md')], 'every file under it');
    assert.deepEqual(snapshot(two.dir), snapshot(path.join(from, 'notes')));
  });
  s.test('REFUSED: a copy over a skill the library has, naming the folder, and nothing written', async () => {
    const before = snapshot(LIBRARY);
    await assert.rejects(
      stage.runWith(e, SKILLS_WRITE.handler({ from: 'user', copy: copied, builtin: SHIPPED })),
      refusedAbout('AlreadyExists', { kind: 'Skill', name: copied }),
    );
    assert.deepEqual(snapshot(LIBRARY), before);
  });
  s.test('REFUSED: a copy of a skill whose SKILL.md is no card entry, one holding a link, one that is a link', () => {
    const from = source({
      bare: '# Bare\n\nNo frontmatter.\n',
      undescribed: '---\nname: undescribed\n---\nNothing said.\n',
      linking: '---\ndescription: Links out.\n---\nBody.\n',
    });
    refuses(() => copySkill(ROOT, from, LIBRARY, 'bare'), 'Invalid', { reason: 'FieldValueRequired' });
    refuses(() => copySkill(ROOT, from, LIBRARY, 'undescribed'), 'Invalid', { reason: 'FieldValueRequired', field: 'description' });
    const outside = scratch('wf-skill-life-outside-');
    fs.writeFileSync(path.join(outside, 'secret.txt'), "not the skill's");
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(from, 'linking', 'notes.txt'));
    refuses(() => copySkill(ROOT, from, LIBRARY, 'linking'), 'Invalid', { reason: 'FieldValueInvalid' });
    fs.mkdirSync(path.join(outside, 'real'));
    fs.writeFileSync(path.join(outside, 'real', 'SKILL.md'), '---\ndescription: Real.\n---\nBody.\n');
    fs.symlinkSync(path.join(outside, 'real'), path.join(from, 'linked'));
    refuses(() => copySkill(ROOT, from, LIBRARY, 'linked'), 'Invalid', { reason: 'FieldValueInvalid' });
  });
  s.test("REFUSED: a copy of a checkout's skill linked inside the checkout, which a start is given: a copy follows no link", () => {
    const repo = scratch('wf-skill-life-checkout-');
    fs.mkdirSync(path.join(repo, 'skills', 'x'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'skills', 'x', 'SKILL.md'), '---\ndescription: Linked inside.\n---\nBody.\n');
    fs.mkdirSync(path.join(repo, '.claude', 'skills'), { recursive: true });
    fs.symlinkSync('../../skills/x', path.join(repo, '.claude', 'skills', 'x'));
    assert.equal(skillsFor(path.join(repo, 'workflows', 'dev'), { repo }).at.get('x'), path.join(repo, '.claude', 'skills', 'x'));
    refuses(() => copySkill(ROOT, path.join(repo, '.claude', 'skills'), LIBRARY, 'x'), 'Invalid', { reason: 'FieldValueInvalid' });
  });
  s.test('REFUSED: a write or a copy into a place that is no skills/ the board lists, or through a link; anywhere writes it', () => {
    refuses(() => writeSkill(ROOT, path.join(ROOT, 'workflows', 'elsewhere'), DRAFT, { version: null }), 'Invalid', {
      reason: 'FieldValueInvalid',
    });
    const nowhere = path.join(scratch('wf-skill-life-nowhere-'), 'skills');
    refuses(() => writeSkill(ROOT, nowhere, DRAFT, { version: null }), 'Invalid', { reason: 'FieldValueInvalid' });
    refuses(() => copySkill(ROOT, SHIPPED, nowhere, copied), 'Invalid', { reason: 'FieldValueInvalid' });
    assert.equal(fs.existsSync(nowhere), false, 'nothing is made there');
    refuses(() => copySkill(ROOT, SHIPPED, AGENTS, copied), 'Invalid', { reason: 'FieldValueInvalid' });
    const outside = scratch('wf-skill-life-outside-');
    fs.symlinkSync(outside, path.join(LIBRARY, 'linked'));
    refuses(() => writeSkill(ROOT, LIBRARY, { ...DRAFT, name: 'linked' }, { version: null }), 'Invalid', { reason: 'FieldValueInvalid' });
    assert.deepEqual(fs.readdirSync(outside), []);
    assert.equal(copySkill(ROOT, SHIPPED, nowhere, copied, { anywhere: true }).dir, path.join(nowhere, copied), 'written with anywhere');
  });
  s.test("REFUSED: a skill written into the workflows/ of a checkout no factory names; written once a factory's repository", () => {
    const checkout = scratch('wf-skill-life-known-');
    fs.mkdirSync(path.join(checkout, '.git'));
    const library = path.join(checkout, 'workflows', 'skills');
    refuses(() => writeSkill(ROOT, library, DRAFT, { version: null }), 'Invalid', { reason: 'FieldValueInvalid' });
    assert.equal(fs.existsSync(path.join(library, DRAFT.name)), false, 'a .git beside it makes no repository known');
    addFactoryAt(ROOT, { name: 'skill-known', volumes: [checkout].map((r) => `${r}:rw`) });
    writeSkill(ROOT, library, DRAFT, { version: null, known: knownAt(ROOT) });
    assert.ok(fs.existsSync(path.join(library, DRAFT.name, 'SKILL.md')), "a factory's repository");
  });
});
