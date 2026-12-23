/**
 * The one rule for a link in a skill's folder (`skillFiles`), as three tables: a skill of a checkout's `.claude/skills/` is read through
 * a link whose real target stays inside the checkout's folder, and a skill named with its folder inside that folder; every other link
 * is refused by name where it leaves, as is every link of the store's library and of a team's own folder. Held where every reader asks
 * it: what a start is given (`skillsFor`), the refusal (`skillLinkRefusal`), the version (`skillVersion`) and the copy as files
 * (`copySkillFiles`); and whether two places are one folder (`oneFolder`). Each refusal is asserted on its code.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { WorkflowError } from '../step/step.ts';
import { skillEntryOf } from './skills.ts';
import { LOOKUP } from '../definition/served.ts';
import { placesOf } from '../folder/lookup.store.ts';
import { addedOf } from '../library/library.store.ts';
import { writeSkillList } from './skill-list.store.ts';
import {
  BUILTIN_SKILLS,
  copySkillFiles,
  folderSkillsOf,
  lookupRoots,
  oneFolder,
  skillFiles,
  skillLinkRefusal,
  skillRootsOf,
  skillsFor,
  skillVersion,
} from './read.store.ts';

const SKILL = '---\nname: x\ndescription: Do the thing.\n---\nDo it.\n';

/** The files `files`, each by its path under `dir`, written with its text; `dir`. */
function written(dir: string, files: Record<string, string>) {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  return dir;
}

/** A link at `at` to `to`, its folder made first; `at`. */
function linked(to: string, at: string) {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.symlinkSync(to, at);
  return at;
}

/** A checkout holding the real skill `skills/x`, with `notes.md` beside its SKILL.md, a workflow folder and an empty `.claude/skills/`. */
function checkout() {
  const repo = scratch('wf-skill-links-');
  written(repo, { 'skills/x/SKILL.md': SKILL, 'skills/x/notes.md': 'Notes.\n' });
  fs.mkdirSync(path.join(repo, '.claude', 'skills'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'workflows', 'dev'), { recursive: true });
  return repo;
}

/** A checkout (`checkout`) holding the nested skills `app:y` and `other:z` too. */
function nestedCheckout() {
  const repo = checkout();
  written(repo, {
    'app/.claude/skills/y/SKILL.md': SKILL,
    'app/shared/notes.md': 'Of the folder.\n',
    'shared/notes.md': 'Of the repository.\n',
    'other/.claude/skills/z/SKILL.md': SKILL,
  });
  return repo;
}

/** The skill `name` of the repository `repo`'s `.claude/skills/`. */
const given = (repo: string, name = 'x') => path.join(repo, '.claude', 'skills', name);

/** What a start of `repo`'s workflow `dev` finds under `name`. */
const found = (repo: string, name = 'x', home?: string) =>
  skillsFor(path.join(repo, 'workflows', 'dev'), { repo, ...(home ? { home } : {}) }).at.get(name);

/** The first cause of a refusal, by its code and key. */
const codeOf = (refusal: WorkflowError) => {
  const [cause] = refusal.causes;
  return cause.field === undefined ? { reason: cause.reason } : { reason: cause.reason, field: cause.field };
};

/** The refusal `at` is, by its first cause; a failed assertion for a skill that is found. */
function refusalOf(at: string | WorkflowError | undefined) {
  assert.ok(at instanceof WorkflowError, `refused, not ${String(at)}`);
  return codeOf(at);
}

/** Assert `at` is refused for a link that leaves, by its cause: `LinkLeaves`, on `field` where a file of the skill is the link. */
function leaves(at: string | WorkflowError | undefined, field: string | undefined) {
  assert.deepEqual(refusalOf(at), field === undefined ? { reason: 'LinkLeaves' } : { reason: 'LinkLeaves', field });
}

/** Every entry under `dir` that is a link, by its path in it. */
const linksUnder = (dir: string) =>
  (fs.readdirSync(dir, { recursive: true }) as string[]).filter((entry) => fs.lstatSync(path.join(dir, entry)).isSymbolicLink());

describe('given: a skill read through links that stay inside the checkout, or inside the folder its line names', () => {
  test('a skill of .claude/skills/ linked to a folder inside the checkout, each file read from its real file', () => {
    const repo = checkout();
    linked('../../skills/x', given(repo));
    assert.equal(found(repo), given(repo));
    assert.equal(skillLinkRefusal(given(repo)), undefined);
    const real = fs.realpathSync(path.join(repo, 'skills', 'x'));
    assert.deepEqual(skillFiles(given(repo)), [
      { path: 'SKILL.md', real: path.join(real, 'SKILL.md') },
      { path: 'notes.md', real: path.join(real, 'notes.md') },
    ]);
  });
  test('a real folder whose SKILL.md alone is a link inside, and one holding a linked folder inside, walked as the folder it is', () => {
    const repo = checkout();
    linked(path.join(repo, 'skills', 'x', 'SKILL.md'), path.join(given(repo, 'own'), 'SKILL.md'));
    linked('../../../skills/x', path.join(given(repo, 'own'), 'more'));
    assert.equal(found(repo, 'own'), given(repo, 'own'));
    assert.deepEqual(
      skillFiles(given(repo, 'own')).map((file) => file.path),
      ['SKILL.md', 'more/SKILL.md', 'more/notes.md'],
    );
    const [entry] = skillFiles(given(repo, 'own'));
    const real = fs.realpathSync(path.join(repo, 'skills', 'x', 'SKILL.md'));
    assert.deepEqual(entry, { path: 'SKILL.md', real }, 'the linked SKILL.md read off its real file');
  });
  test("a skill that is a folder of its own where the repository's folder of skills is a link inside the checkout", () => {
    const repo = checkout();
    written(repo, { 'kept/skills/own/SKILL.md': SKILL });
    fs.rmSync(path.join(repo, '.claude', 'skills'), { recursive: true });
    fs.symlinkSync('../kept/skills', path.join(repo, '.claude', 'skills'));
    assert.equal(found(repo, 'own'), given(repo, 'own'));
  });
  test("one folder under both of a repository's places, the root's a link to the team's own, is one skill, given from the team's", () => {
    const repo = checkout();
    written(path.join(repo, 'workflows', 'skills', 'x'), { 'SKILL.md': SKILL });
    linked('../../workflows/skills/x', given(repo));
    assert.equal(found(repo), path.join(repo, 'workflows', 'skills', 'x'));
  });
  test('a skill named with its folder is found in that folder alone, when asked: no walk lists it, and a bare name is never it', () => {
    const repo = nestedCheckout();
    const skills = skillsFor(path.join(repo, 'workflows', 'dev'), { repo });
    assert.equal(skills.at.get('app:y'), path.join(repo, 'app', '.claude', 'skills', 'y'));
    assert.equal(skills.at.get('other:z'), path.join(repo, 'other', '.claude', 'skills', 'z'));
    assert.deepEqual(
      [...skills.all.keys()].filter((name) => ['y', 'z', 'app:y', 'other:z'].includes(name)),
      [],
    );
    assert.equal(skills.at.get('y'), undefined);
    assert.equal(skills.at.get('x'), undefined, 'the checkout’s skills/x is no root’s');
    written(given(repo, 'y'), { 'SKILL.md': SKILL });
    const rooted = skillsFor(path.join(repo, 'workflows', 'dev'), { repo });
    assert.equal(rooted.at.get('y'), given(repo, 'y'), "a bare name is the root's, never the folder's");
    assert.equal(rooted.at.get('../app:y'), undefined, 'neither form: no folder is looked in, nor its bare name');
  });
  test('a nested skill’s link is followed inside the folder its line names, and a named folder linked inside the repository', () => {
    const repo = nestedCheckout();
    const y = path.join(repo, 'app', '.claude', 'skills', 'y');
    linked('../../../shared/notes.md', path.join(y, 'notes.md'));
    assert.equal(found(repo, 'app:y'), y);
    assert.deepEqual(
      skillFiles(y).map((file) => ('real' in file ? [file.path, fs.readFileSync(file.real, 'utf8')] : file)),
      [
        ['SKILL.md', SKILL],
        ['notes.md', 'Of the folder.\n'],
      ],
    );
    written(repo, { 'real/.claude/skills/y/SKILL.md': SKILL });
    linked(path.join(repo, 'real'), path.join(repo, 'inside'));
    assert.equal(found(repo, 'inside:y'), path.join(repo, 'inside', '.claude', 'skills', 'y'));
  });
  test('one folder: a link and the folder it points at; not two folders, nor one that is not there', () => {
    const repo = checkout();
    const real = path.join(repo, 'skills', 'x');
    const link = linked('../../skills/x', path.join(repo, '.claude', 'skills', 'x'));
    assert.equal(oneFolder(link, real), true);
    assert.equal(oneFolder(real, real), true);
    written(repo, { 'skills/y/SKILL.md': SKILL });
    assert.equal(oneFolder(real, path.join(repo, 'skills', 'y')), false);
    assert.equal(oneFolder(link, path.join(repo, 'skills', 'gone')), false);
    assert.equal(oneFolder(path.join(repo, 'skills', 'gone'), path.join(repo, 'skills', 'gone')), false);
  });
});

describe('REFUSED by name: a link that leaves the checkout, a library or the folder its line names, or that cannot be followed', () => {
  test('the folder linked outside the checkout, its SKILL.md linked outside, and a file under it linked outside', () => {
    const repo = checkout();
    const outside = written(scratch('wf-skill-links-outside-'), { 'x/SKILL.md': SKILL, 'secret.md': 'Not the skill.\n' });
    linked(path.join(outside, 'x'), given(repo));
    leaves(found(repo), undefined);
    const walked = skillFiles(given(repo));
    assert.deepEqual(
      walked.map((file) => file.path),
      [''],
      'the walk stops at the link',
    );
    assert.ok('refused' in walked[0]);
    assert.equal(walked[0].refused.reason, 'LinkLeaves');
    assert.equal(walked[0].refused.field, undefined);
    linked(path.join(outside, 'x', 'SKILL.md'), path.join(given(repo, 'entry'), 'SKILL.md'));
    leaves(found(repo, 'entry'), 'files[SKILL.md]');
    written(given(repo, 'holds'), { 'SKILL.md': SKILL });
    linked(path.join(outside, 'secret.md'), path.join(given(repo, 'holds'), 'notes.md'));
    leaves(found(repo, 'holds'), 'files[notes.md]');
  });
  test('a folder linked inside the checkout that holds a link out', () => {
    const repo = checkout();
    const outside = written(scratch('wf-skill-links-outside-'), { 'secret.md': 'Not the skill.\n' });
    linked(path.join(outside, 'secret.md'), path.join(repo, 'skills', 'x', 'deep', 'far.md'));
    linked('../../skills/x', given(repo));
    leaves(found(repo), 'files[deep/far.md]');
  });
  test("a link to a sibling folder whose path starts with the checkout's", () => {
    const repo = checkout();
    const sibling = `${repo}-other`;
    try {
      written(sibling, { 'x/SKILL.md': SKILL });
      linked(path.join(sibling, 'x'), given(repo));
      leaves(found(repo), undefined);
    } finally {
      fs.rmSync(sibling, { recursive: true, force: true });
    }
  });
  test("every link of the store's library and of a team's own folder, one that points inside the checkout included", () => {
    const repo = checkout();
    const home = scratch('wf-skill-links-home-');
    const library = path.join(home, 'workflows', 'skills');
    linked(written(path.join(home, 'kept', 'y'), { 'SKILL.md': SKILL }), path.join(library, 'y'));
    written(path.join(library, 'tidy'), { 'SKILL.md': SKILL });
    linked(path.join(home, 'kept', 'y', 'SKILL.md'), path.join(library, 'tidy', 'notes.txt'));
    leaves(found(repo, 'y', home), undefined);
    leaves(found(repo, 'tidy', home), 'files[notes.txt]');
    written(path.join(repo, 'workflows', 'skills', 'z'), { 'SKILL.md': SKILL });
    written(repo, { 'skills/ref.md': 'Inside the checkout.\n' });
    linked('../../../skills/ref.md', path.join(repo, 'workflows', 'skills', 'z', 'ref.md'));
    leaves(found(repo, 'z'), 'files[ref.md]');
  });
  test('a link whose target is not there, and a linked folder that points back into the skill; the walk ends', () => {
    const repo = checkout();
    written(given(repo), { 'SKILL.md': SKILL });
    linked('nowhere.md', path.join(given(repo), 'gone.md'));
    const gone = found(repo);
    assert.ok(gone instanceof WorkflowError);
    assert.equal(gone.causes[0].reason, 'FieldValueInvalid');
    assert.equal(gone.causes[0].field, 'files[gone.md]');
    assert.deepEqual(refusalOf(gone), { reason: 'FieldValueInvalid', field: 'files[gone.md]' });
    fs.rmSync(path.join(given(repo), 'gone.md'));
    linked('.', path.join(given(repo), 'again'));
    assert.deepEqual(refusalOf(found(repo)), { reason: 'FieldValueInvalid', field: 'files[again]' });
  });
  for (const [what, linkedAt] of [
    ["the repository's holder of its own skills", (repo: string) => path.join(repo, '.claude')],
    ["the repository's folder of skills", (repo: string) => path.join(repo, '.claude', 'skills')],
  ] as const)
    test(`a skill that is a folder of its own where ${what} is a link out of the checkout, and nothing of it is copied`, () => {
      const repo = checkout();
      const outside = written(scratch('wf-skill-links-outside-'), { 'skills/x/SKILL.md': SKILL });
      fs.rmSync(path.join(repo, '.claude'), { recursive: true });
      if (linkedAt(repo).endsWith('skills')) fs.mkdirSync(path.join(repo, '.claude'));
      fs.symlinkSync(linkedAt(repo).endsWith('skills') ? path.join(outside, 'skills') : outside, linkedAt(repo));
      assert.equal(fs.lstatSync(given(repo)).isDirectory(), true, 'the skill folder itself is no link');
      const said = refusalOf(found(repo));
      assert.deepEqual(said, { reason: 'FieldValueInvalid' });
      const to = path.join(scratch('wf-skill-links-copy-'), 'x');
      assert.throws(
        () => copySkillFiles(given(repo), to),
        (err: unknown) => {
          assert.ok(err instanceof WorkflowError, String(err));
          assert.deepEqual(codeOf(err), said);
          return true;
        },
      );
      assert.equal(fs.existsSync(to), false);
    });
  test('a copy of a skill linked outside the checkout, and nothing is written', () => {
    const repo = checkout();
    const outside = written(scratch('wf-skill-links-outside-'), { 'secret.md': 'Not the skill.\n' });
    written(given(repo), { 'SKILL.md': SKILL });
    linked(path.join(outside, 'secret.md'), path.join(given(repo), 'notes.md'));
    const to = path.join(scratch('wf-skill-links-copy-'), 'x');
    assert.throws(
      () => copySkillFiles(given(repo), to),
      (err: unknown) => {
        assert.ok(err instanceof WorkflowError, String(err));
        assert.deepEqual(codeOf(err), { reason: 'LinkLeaves', field: 'files[notes.md]' });
        return true;
      },
    );
    assert.equal(fs.existsSync(to), false);
  });
  test("a name both of a repository's places have as two folders, the root's a link to another", () => {
    const repo = checkout();
    written(path.join(repo, 'workflows', 'skills', 'x'), { 'SKILL.md': SKILL });
    linked('../../skills/x', given(repo));
    assert.deepEqual(refusalOf(found(repo)), { reason: 'FieldValueDuplicate' });
  });
  test('a folder that holds no such skill, naming the skill and where it was looked for', () => {
    const repo = nestedCheckout();
    assert.deepEqual(refusalOf(found(repo, 'app:nope')), { reason: 'FieldValueRequired', field: 'skills' });
    assert.deepEqual(refusalOf(found(repo, 'gone:y')), { reason: 'FieldValueRequired', field: 'skills' });
  });
  test('a skill named with its folder read with no repository, the store alone or nothing', () => {
    const repo = nestedCheckout();
    for (const places of [{}, { home: repo }])
      assert.deepEqual(refusalOf(skillsFor(path.join(repo, 'workflows', 'dev'), places).at.get('app:y')), {
        reason: 'FieldValueInvalid',
        field: 'skills',
      });
  });
  test('a named folder that is a link out of the repository, by name, and the skill it holds outside is never given', () => {
    const repo = checkout();
    const outside = written(scratch('wf-skill-folders-outside-'), { '.claude/skills/y/SKILL.md': '---\nname: y\n---\nSENTINEL\n' });
    linked(outside, path.join(repo, 'app'));
    const out = refusalOf(found(repo, 'app:y'));
    assert.deepEqual(out, { reason: 'FieldValueInvalid', field: 'skills' });
    assert.deepEqual(out, { reason: 'FieldValueInvalid', field: 'skills' });
  });
  test('a named folder that is a link out of the repository holds no skill of a factory’s list, and one of its own does', () => {
    const [repo, out] = [nestedCheckout(), scratch('wf-skill-out-')];
    written(out, { '.claude/skills/y/SKILL.md': SKILL });
    linked(out, path.join(repo, 'away'));
    const volume = { name: 'web', path: repo, readOnly: false, switchedOn: true };
    const held = (volumes: Parameters<typeof folderSkillsOf>[1]) =>
      folderSkillsOf(['away:y', 'app:y', 'app:none', 'y', 'app:y'], volumes).map(({ name, dir, volume: at }) => [name, dir, at]);
    assert.deepEqual(held([volume]), [['app:y', path.join(repo, 'app', '.claude', 'skills', 'y'), 'web']]);
    assert.deepEqual(held([{ ...volume, readOnly: true }]), [], 'a shared folder is no repository a run works on');
  });
  test('a nested skill’s link into a sibling folder, naming the folder that bounds it', () => {
    const repo = nestedCheckout();
    const y = path.join(repo, 'app', '.claude', 'skills', 'y');
    linked('../../../../shared/notes.md', path.join(y, 'far.md'));
    const refused = found(repo, 'app:y');
    leaves(refused, 'files[far.md]');
  });
  test('a nested skill’s link that cannot be reached is no link that leaves: the folder that bounds it is not named', () => {
    const repo = nestedCheckout();
    const y = path.join(repo, 'app', '.claude', 'skills', 'y');
    linked('nowhere.md', path.join(y, 'gone.md'));
    const refused = found(repo, 'app:y');
    assert.ok(refused instanceof WorkflowError);
    assert.equal(refused.causes[0].reason, 'FieldValueInvalid');
    assert.equal(refused.causes[0].field, 'files[gone.md]');
  });
});

describe("a skill's version and its copy as files: digested off its real files, moved by what a link points at", () => {
  test("a linked skill's version moves when a file of the folder it points at does, and when a linked SKILL.md's content does", () => {
    const repo = checkout();
    linked('../../skills/x', given(repo));
    const before = skillVersion(given(repo));
    fs.writeFileSync(path.join(repo, 'skills', 'x', 'notes.md'), 'Other notes.\n');
    assert.notEqual(skillVersion(given(repo)), before, 'a file of the linked folder');
    linked(path.join(repo, 'skills', 'x', 'SKILL.md'), path.join(given(repo, 'own'), 'SKILL.md'));
    const entry = skillVersion(given(repo, 'own'));
    fs.writeFileSync(path.join(repo, 'skills', 'x', 'SKILL.md'), SKILL.replace('Do it.', 'Do it well.'));
    assert.notEqual(skillVersion(given(repo, 'own')), entry, 'the content behind a linked SKILL.md');
  });
  test('the version of a skill that holds no link is the digest of its sorted files, as it was', () => {
    const dir = written(path.join(scratch('wf-skill-links-plain-'), 'plain'), {
      'SKILL.md': SKILL,
      'a/b.md': 'B.\n',
      'a.md': 'A.\n',
      'Z.md': 'Z.\n',
    });
    const pairs = [
      ['SKILL.md', SKILL],
      ['Z.md', 'Z.\n'],
      ['a.md', 'A.\n'],
      ['a/b.md', 'B.\n'],
    ];
    assert.equal(skillVersion(dir), createHash('sha256').update(JSON.stringify(pairs)).digest('hex').slice(0, 16));
  });
  test('a skill is copied as regular files, each with its content and mode, and its copy has its version', () => {
    const repo = checkout();
    written(repo, { 'skills/x/bin/run.sh': '#!/bin/sh\n' });
    fs.chmodSync(path.join(repo, 'skills', 'x', 'bin', 'run.sh'), 0o755);
    linked('../../skills/x', given(repo));
    const to = path.join(scratch('wf-skill-links-copy-'), 'x');
    copySkillFiles(given(repo), to);
    assert.deepEqual(linksUnder(to), []);
    assert.equal(fs.lstatSync(to).isDirectory(), true);
    assert.equal(fs.readFileSync(path.join(to, 'SKILL.md'), 'utf8'), SKILL);
    assert.equal(fs.readFileSync(path.join(to, 'notes.md'), 'utf8'), 'Notes.\n');
    assert.equal(fs.statSync(path.join(to, 'bin', 'run.sh')).mode & 0o777, 0o755);
    assert.equal(skillVersion(to), skillVersion(given(repo)));
  });
});

test("each of Nemia's builtin skills reads as a skill", () => {
  const builtin = fs.readdirSync(BUILTIN_SKILLS).filter((name) => fs.existsSync(path.join(BUILTIN_SKILLS, name, 'SKILL.md')));
  assert.ok(builtin.length > 0, `${BUILTIN_SKILLS} holds Nemia's builtin skills`);
  for (const name of builtin) {
    const at = path.join(BUILTIN_SKILLS, name);
    assert.equal(skillLinkRefusal(at), undefined, at);
    const file = path.join(at, 'SKILL.md');
    assert.equal(skillEntryOf(file, name, fs.readFileSync(file, 'utf8')).id, name, at);
  }
});

test("the folders a workflow's definitions are looked for in follow the one lookup order the served definitions read", () => {
  const at = scratch('wf-lookup-');
  const workflow = path.join(at, 'tree', 'workflows', 'make');
  const roots = lookupRoots(workflow, { repo: path.join(at, 'repo'), home: path.join(at, 'home') });
  const origins = {
    factory: path.join(at, 'tree', 'workflows'),
    repo: path.join(at, 'repo', '.claude'),
    user: path.join(at, 'home', 'workflows'),
  };
  assert.deepEqual(
    roots,
    LOOKUP.flatMap((origin) => (origin === 'builtin' ? [] : [origins[origin]])),
  );
  assert.deepEqual(lookupRoots(workflow), [origins.factory], 'with no repository and no store, only its own');
});

describe('a factory finds a library skill and a builtin one once its skill list holds a row for it, and every one in no factory', () => {
  let home!: string;
  let repo!: string;
  beforeAll(() => {
    home = scratch('wf-library-gate-');
    written(home, { 'workflows/skills/tidy/SKILL.md': SKILL });
    repo = checkout();
  });
  const lookup = (factory?: string) =>
    skillsFor(path.join(repo, 'workflows', 'dev'), placesOf(home, repo, factory === undefined ? undefined : addedOf(home, factory))).at;
  const record = (names: readonly string[]) =>
    writeSkillList(home, 'acme', Object.fromEntries(names.map((name) => [name, { gets: 'named' as const }])));
  test('a list with no row for them: neither the library skill nor the builtin is found', () => {
    record([]);
    assert.equal(lookup('acme').get('tidy'), undefined);
    assert.equal(lookup('acme').get('create-an-agent'), undefined);
  });
  test('a list with their rows: both are found', () => {
    record(['tidy', 'create-an-agent']);
    assert.equal(lookup('acme').get('tidy'), path.join(home, 'workflows', 'skills', 'tidy'));
    assert.equal(lookup('acme').get('create-an-agent'), path.join(BUILTIN_SKILLS, 'create-an-agent'));
  });
  test("a read in no factory reads the library whole, and the repository's own skill is never gated", () => {
    assert.equal(lookup(undefined).get('tidy'), path.join(home, 'workflows', 'skills', 'tidy'));
    record([]);
    assert.equal(lookup('acme').get('x'), undefined, 'checkout() keeps x in skills/, not .claude/skills/');
  });
});

describe("a skill of a volume: its own folder, its dependencies' under the paths it declares, and the volumes of a factory", () => {
  let a!: string;
  let b!: string;
  let flow!: string;
  let places!: ReturnType<typeof volumesPlaces>;
  const volumesPlaces = (repo?: string) => ({
    ...(repo === undefined ? {} : { repo }),
    volumes: [
      { name: 'a', path: a, dependencySkills: ['deps/*/skills/*', 'deps/@*/*/skills/*'] },
      { name: 'b', path: b },
    ],
  });
  beforeAll(() => {
    a = scratch('wf-volume-a-');
    b = scratch('wf-volume-b-');
    flow = scratch('wf-volume-flow-');
    written(a, {
      '.claude/skills/own/SKILL.md': SKILL,
      '.claude/skills/x/SKILL.md': SKILL,
      '.claude/skills/same/SKILL.md': SKILL,
      'deps/pkg/skills/x/SKILL.md': SKILL,
      'deps/pkg/skills/dep-x/SKILL.md': SKILL,
      'deps/pkg/skills/dep-x/notes.md': 'Notes.\n',
      'deps/@scope/lib/skills/scoped/SKILL.md': SKILL,
      'deps/one/skills/y/SKILL.md': SKILL,
      'deps/two/skills/y/SKILL.md': SKILL,
      'deps/.hidden/skills/ghost/SKILL.md': SKILL,
      'shared/ref.md': 'Shared.\n',
    });
    linked(path.join(a, 'shared', 'ref.md'), path.join(a, 'deps', 'pkg', 'skills', 'dep-x', 'ref.md'));
    written(b, { '.claude/skills/same/SKILL.md': SKILL, '.claude/skills/b-only/SKILL.md': SKILL });
    places = volumesPlaces(a);
  });
  const found = (given: ReturnType<typeof volumesPlaces> = places) => skillsFor(path.join(flow, 'dev'), given);
  test("a volume's dependencies' skills are found by the folder's name under each declared path, a hidden folder never matched by `*`", () => {
    const { all } = found();
    assert.equal(all.get('dep-x'), path.join(a, 'deps', 'pkg', 'skills', 'dep-x'));
    assert.equal(all.get('scoped'), path.join(a, 'deps', '@scope', 'lib', 'skills', 'scoped'));
    assert.equal(all.get('ghost'), undefined);
    assert.equal(all.get('b-only'), path.join(b, '.claude', 'skills', 'b-only'), "another repository's, nameable from any run");
  });
  test("a volume's own skill is read before the one its dependencies ship, with no refusal", () => {
    assert.equal(found().all.get('x'), path.join(a, '.claude', 'skills', 'x'));
  });
  test('two dependencies of one volume holding a name are refused, naming both folders', () => {
    const refused = found().all.get('y');
    assert.ok(refused instanceof WorkflowError);
    assert.deepEqual(refusalOf(refused), { reason: 'FieldValueDuplicate' });
  });
  test("a name two volumes hold is refused; `name@volume` reads that volume's", () => {
    const { all, at } = found();
    assert.ok(all.get('same') instanceof WorkflowError);
    assert.equal(at.get('same@a'), path.join(a, '.claude', 'skills', 'same'));
    assert.equal(at.get('same@b'), path.join(b, '.claude', 'skills', 'same'));
    assert.equal(at.get('dep-x@a'), path.join(a, 'deps', 'pkg', 'skills', 'dep-x'), "a volume's dependencies are its skills too");
  });
  test('a volume the factory lacks, or a skill the volume lacks, is refused naming the volumes it has', () => {
    const { at } = found();
    const nope = at.get('x@nope');
    assert.deepEqual(refusalOf(nope), { reason: 'FieldValueInvalid', field: 'skills' });
    assert.ok(at.get('b-only@a') instanceof WorkflowError);
  });
  test('with no path declared, nothing under the volume is listed beside its own folder', () => {
    const bare = { volumes: [{ name: 'a', path: a }] };
    assert.equal(found(bare).all.get('dep-x'), undefined);
  });
  test("a link from a dependency's skill to a file inside the volume is read, one that leaves the volume is refused", () => {
    const dir = path.join(a, 'deps', 'pkg', 'skills', 'dep-x');
    found();
    assert.equal(skillLinkRefusal(dir), undefined);
    assert.ok(skillFiles(dir).some((f) => f.path === 'ref.md' && 'real' in f));
    const outside = scratch('wf-volume-outside-');
    written(outside, { 'out.md': 'Out.\n' });
    linked(path.join(outside, 'out.md'), path.join(dir, 'out.md'));
    assert.ok(skillLinkRefusal(dir) instanceof WorkflowError);
    fs.rmSync(path.join(dir, 'out.md'));
  });
  test("the run's repository comes first, and the others by name", () => {
    const roots = skillRootsOf(path.join(flow, 'dev'), volumesPlaces(b)).filter((r) => r.volume);
    assert.deepEqual(
      roots.map((r) => r.name),
      ['b', 'a', 'a'],
      "b's own folder, then a's own and a's dependencies",
    );
  });
});
