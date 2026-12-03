/**
 * A switch onto another template, told as one person's story on the stage (`story.ts`) over a scratch store: a factory applied from the
 * tests' team exported as the template `team` at 0.1.0, nothing edited on its tree, then moved onto `other` at 1.0.0, a template of
 * another name that holds other rules, another hire and another step's words, and none of an agent `team` holds. `nemia factory upgrade
 * --dry-run`
 * says it is a switch with no common base and lists every file the two hold differently as a conflict, writing nothing; `nemia factory
 * upgrade` is held to its `--plan`; the controller waits with the status alone; each conflict is resolved, and the merge keeps each
 * choice. After it, `other` at 1.1.0 read from another folder of the same name merges three ways again.
 *
 * Beside the story: a base whose status names no template yet is refused a switch until a pass names it, or, where its template cannot be
 * read, until it is put back; an upgrade already under way keeps its three-way merge, and a factory whose template changed under its
 * version (`ContentChanged`) is named and switched. The merge with no base itself is `src/factory/upgrade/merge.test.ts`; the naming of a
 * base, `src/factory/applied/applied.verb.test.ts`. Its store is its own at `ROOT`, given as `ENV`.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { approveProgram } from '../src/approval/approve.verb.ts';
import { PERSON } from '../src/caller/caller.ts';
import { teamCopy } from './team.ts';
import { templated as programsAt } from './templated.ts';
import { factoryText, readFactoryAt } from '../testing.ts';
import { appliedDir, digestOf, entriesIn, resolutionsFile, treeDir } from '../src/factory/applied/applied.store.ts';
import { plantKey, readStatus, recordText } from '../testing.ts';
import { appliedKey } from '../src/factory/door/index.ts';
import { factoryTyped } from './factory-typed.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-upgrade-switch-');
const FACTORIES = path.join(ROOT, 'factories');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
const { exportTemplate, reconciled } = programsAt(ROOT);
const stage = staged({ runWith, main: factoryTyped, engineOf, env: ENV });

/** The document `file` of `dir`, changed by `change`. */
function edit(dir: string, file: string, change: (doc: Record<string, any>) => void) {
  const doc = parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  change(doc);
  fs.writeFileSync(path.join(dir, file), stringify(doc, { lineWidth: 0 }));
}

/** Every file under `dir`, by its path in it, with its bytes, so a command is seen to have written nothing there. */
const bytesUnder = (dir: string) =>
  Object.fromEntries(
    (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter((f) => fs.statSync(path.join(dir, f)).isFile())
      .sort()
      .map((f) => [f, fs.readFileSync(path.join(dir, f), 'base64')]),
  ) satisfies Record<string, string>;

/** The text of `file` in `folder`. */
const textIn = (folder: string, file: string) => fs.readFileSync(path.join(folder, file), 'utf8');

/** `file` in `folder` with `from` replaced by `to`. */
const rewrite = (folder: string, file: string, from: string, to: string) => {
  const text = textIn(folder, file);
  assert.ok(text.includes(from), `${file} holds ${from}`);
  fs.writeFileSync(path.join(folder, file), text.replace(from, to));
};

/** Refused by kind and exit 2, its message matching each of `patterns`. */
const refusedWith =
  (tag: 'Missing' | 'Conflict' | 'Invalid', ...patterns: RegExp[]) =>
  (err: Error & { exitCode?: number; _tag?: string }) =>
    err._tag === tag && err.exitCode === 2 && patterns.every((pattern) => pattern.test(err.message));

/** The factory `name`, read as the controller reads it. */
const factory = (name: string) =>
  readFactoryAt(ROOT, name) as ReturnType<typeof readFactoryAt> & { template: NonNullable<ReturnType<typeof readFactoryAt>['template']> };

/** What `nemia factory upgrade --dry-run` previews of an upgrade: the versions, the switch, the merge and what files it. */
type Preview = {
  from?: string;
  to: string;
  switched?: { from: string; to: string };
  merge: {
    base: 'common' | 'none';
    merged: ReadonlyArray<{ at: string; from: string }>;
    conflicts: ReadonlyArray<{ at: string; base: string | null; theirs: string | null }>;
  };
  next: { line: string; digest: string };
};

/** The upgrade `nemia factory upgrade --dry-run <argv>` previews, run onto its handler as the api calls it. */
const previewOf = async (...argv: string[]) => (await stage.main(['factory', 'upgrade', ...argv, '--dry-run'])) as Preview;

/** The versions and the switch of `preview`, as its head says them: `[switched from, from, switched to, to]`. */
const headOf = (preview: Preview) => [preview.switched?.from, preview.from, preview.switched?.to, preview.to];

const RULES = 'RULES.md';
const ALMA = 'workflows/agents/alma.md';
const HIRE = 'factory.json#hires.dev/implement';

/**
 * Two templates from the tests' team: `team` at 0.1.0, with rules and an agent `alma` the other holds none of; and `other` at 1.0.0, its
 * own name, other rules, `dev/implement` hired to the reviewer, and other words for the ship step. Each folder named as its template.
 */
function templates() {
  const repo = scratch('wf-upgrade-switch-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stage.place().world.repository(repo, {});
  stage.place().world.commit(repo, 'base');
  const team = path.join(scratch('wf-upgrade-switch-team-'), 'team');
  exportTemplate({ dir: team, from: repo });
  const other = path.join(scratch('wf-upgrade-switch-other-'), 'other');
  fs.cpSync(team, other, { recursive: true });
  fs.writeFileSync(path.join(team, RULES), 'Never touch the database.\n\nNever push.\n');
  fs.cpSync(path.join(team, 'agents/implementer'), path.join(team, 'agents/alma'), { recursive: true });
  fs.writeFileSync(path.join(team, 'agents/alma/instructions.md'), 'You are Alma; run npm run md3 before you sign off.\n');
  edit(team, 'agents/alma/agent.yaml', (doc) => {
    doc.metadata.name = 'alma';
  });
  edit(other, 'nemia.yaml', (doc) => {
    doc.metadata.name = 'other';
    doc.spec.version = '1.0.0';
    doc.spec.hires['dev/implement'] = 'reviewer';
  });
  fs.writeFileSync(path.join(other, RULES), 'Write the tests first.\n\nNever push.\n');
  rewrite(other, 'workflows/dev/ship.md', 'Say what this run changed', 'Say, in plain words, what this run changed');
  return { team, other, repo } satisfies { team: string; other: string; repo: string };
}

describe('a switch onto another template: previewed with no common base, held to its plan, waited on, resolved, merged', () => {
  const s = story(test);
  let dirs = { team: '', other: '', repo: '' };
  const tree = () => treeDir(ROOT, 'crew');
  let plan = '';
  let conflicts: string[] = [];
  let applied: Record<string, string> = {};
  s.test('a factory applied from team at 0.1.0, nothing edited on its tree, its base named team', async () => {
    dirs = templates();
    await stage.main(['factory', 'add', 'crew', '--template', dirs.team, '--volume', `${dirs.repo}:rw`]);
    const status = await reconciled(factory('crew'));
    assert.deepEqual([status.conditions[0]?.reason, status.template, status.version], ['Rendered', 'team', '0.1.0']);
    assert.ok(fs.existsSync(path.join(tree(), ALMA)), 'the tree holds the agent only team has');
    applied = bytesUnder(appliedDir(ROOT, 'crew'));
  });
  s.test(
    'nemia factory upgrade --dry-run says it is a switch with no common base, and lists each file the two hold differently as a conflict',
    async () => {
      const before = bytesUnder(FACTORIES);
      const preview = await previewOf('crew', '--to', '1.0.0', '--template', dirs.other);
      assert.deepEqual(bytesUnder(FACTORIES), before, 'the preview writes nothing');
      assert.deepEqual(headOf(preview), ['team', '0.1.0', 'other', '1.0.0']);
      assert.equal(preview.merge.base, 'none', 'a switch has no common base, so no base side is quoted');
      const listed = JSON.stringify(preview.merge);
      conflicts = preview.merge.conflicts.map((c) => c.at);
      for (const at of [HIRE, ALMA]) assert.ok(conflicts.includes(at), `${at} asks:\n${listed}`);
      assert.ok(
        conflicts.some((at) => at.startsWith(`${RULES}:`)),
        `the rules ask:\n${listed}`,
      );
      assert.ok(
        conflicts.some((at) => at.startsWith('workflows/dev/ship.md')),
        `the ship step's words ask:\n${listed}`,
      );
      const alma = preview.merge.conflicts.find((c) => c.at === ALMA);
      assert.equal(alma?.theirs, null, "the agent only the tree holds: the template's side is none");
      const tree = entriesIn(treeDir(ROOT, 'crew')).map((e) => e.path);
      for (const { at, from } of preview.merge.merged) {
        assert.equal(from, 'template', `nothing the tree holds is taken silently: ${at}`);
        assert.ok(!tree.includes(at), `${at} is a file only the new template holds`);
      }
      assert.match(preview.next.line, /--template .* --plan sha256:[0-9a-f]{64}$/, 'a switch is filed with its plan');
      plan = preview.next.digest;
    },
  );
  s.test('nemia factory upgrade refuses a switch without its plan, and files it with it', async () => {
    const filedAs = factoryText(ROOT, 'crew');
    await assert.rejects(
      stage.main(['factory', 'upgrade', 'crew', '--to', '1.0.0', '--template', dirs.other]),
      refusedWith('Invalid', /--plan/),
    );
    assert.equal(factoryText(ROOT, 'crew'), filedAs, 'refused, nothing written');
    const filed = (await stage.main(['factory', 'upgrade', 'crew', '--to', '1.0.0', '--template', dirs.other, '--plan', plan])) as {
      from: string;
      to: string;
    };
    assert.deepEqual([filed.from, filed.to], ['0.1.0', '1.0.0']);
    assert.deepEqual(JSON.parse(factoryText(ROOT, 'crew') ?? '').template.source, dirs.other);
  });
  s.test('the controller waits with the status alone: the base still named team, each conflict with no base side', async () => {
    const before = bytesUnder(tree());
    const waiting = await reconciled(factory('crew'));
    assert.deepEqual(bytesUnder(tree()), before, 'the tree is left as it is');
    assert.deepEqual(bytesUnder(appliedDir(ROOT, 'crew')), applied, 'and the base');
    assert.deepEqual([waiting.version, waiting.template, waiting.conditions[0]?.reason], ['0.1.0', 'team', 'UpgradePending']);
    assert.match(waiting.conditions[0]?.message ?? '', /team.*other.*no common base/);
    assert.deepEqual(
      waiting.upgrade?.conflicts.map((c) => c.at),
      conflicts,
    );
    assert.ok(
      waiting.upgrade?.conflicts.every((c) => c.base === null),
      'no conflict has a base side',
    );
  });
  s.test(
    'each conflict resolved: the agent kept, the hire taken, the rules written by hand, the rest the template, each workflow by its proposal, approved',
    async () => {
      const mine = path.join(scratch('wf-upgrade-switch-choice-'), 'rules.md');
      for (const at of conflicts) {
        const choice =
          at === ALMA
            ? ['--ours']
            : at.startsWith(`${RULES}:`)
              ? (fs.writeFileSync(mine, 'Never touch the database.\n'), ['--file', mine])
              : ['--theirs'];
        await stage.main(['factory', 'resolve', 'crew', at, ...choice]);
      }
      const resolutions = JSON.parse(fs.readFileSync(resolutionsFile(ROOT, 'crew'), 'utf8'));
      assert.deepEqual([resolutions.to, resolutions.template], ['1.0.0', 'other'], 'the choices are for other at 1.0.0');
      const proposals = Object.values(resolutions.proposals ?? {}) as string[];
      assert.ok(proposals.length > 0, "a workflow's conflicts are resolved by its proposal");
      for (const name of proposals) {
        const applied = await stage.runWith(stage.board().e, approveProgram(PERSON, 'crew', name, { home: ROOT }));
        assert.equal(applied.status.phase, 'applied');
      }
    },
  );
  s.test('the controller merges: each choice in the tree, the base the new render, the status naming other', async () => {
    const merged = await reconciled(factory('crew'));
    assert.deepEqual([merged.version, merged.template, merged.conditions[0]?.reason], ['1.0.0', 'other', 'Upgraded']);
    assert.ok(textIn(tree(), ALMA).includes('You are Alma; run npm run md3 before you sign off.'), 'the agent the tree alone held, kept');
    assert.equal(JSON.parse(textIn(tree(), 'factory.json')).hires['dev/implement'], 'reviewer', "the template's hire");
    assert.ok(textIn(tree(), RULES).includes('Never touch the database.\n'), 'the rule written by hand');
    assert.ok(!fs.existsSync(path.join(appliedDir(ROOT, 'crew'), ALMA)), 'the base is the new render, which holds no alma');
    assert.equal(digestOf(entriesIn(appliedDir(ROOT, 'crew'))), merged.digest);
  });
  s.test('after it, other at 1.1.0 from another folder of the same name merges three ways: a tree edit kept', async () => {
    const copy = path.join(scratch('wf-upgrade-switch-copy-'), 'other');
    fs.cpSync(dirs.other, copy, { recursive: true });
    edit(copy, 'nemia.yaml', (doc) => {
      doc.spec.version = '1.1.0';
    });
    rewrite(copy, 'workflows/dev/workflow.yaml', 'rounds: 3', 'rounds: 4');
    rewrite(tree(), RULES, 'Never touch the database.', 'Never touch the database, nor deploy.');
    const preview = await previewOf('crew', '--to', '1.1.0', '--template', copy);
    assert.deepEqual(headOf(preview), [undefined, '1.0.0', undefined, '1.1.0'], 'no switch: the same template, read from elsewhere');
    assert.deepEqual(preview.merge.conflicts, []);
    await stage.main(['factory', 'upgrade', 'crew', '--to', '1.1.0', '--template', copy]);
    const merged = await reconciled(factory('crew'));
    assert.deepEqual([merged.version, merged.template, merged.conditions[0]?.reason], ['1.1.0', 'other', 'Upgraded']);
    assert.ok(textIn(tree(), RULES).includes('nor deploy'), "the tree's edit kept");
    assert.match(textIn(tree(), 'workflows/dev/review.md'), /^rounds: 4$/m, "the template's change taken");
  });
});

test('a base whose status names no template is refused a switch until a pass names it; an upgrade under way stays three-way', async () => {
  vi.spyOn(console, 'log');
  const dirs = templates();
  await stage.main(['factory', 'add', 'later', '--template', dirs.team, '--volume', `${dirs.repo}:rw`]);
  await reconciled(factory('later'));
  const diff = ['factory', 'upgrade', 'later', '--to', '1.0.0', '--template', dirs.other, '--dry-run'];
  const unnamed = (change: (status: Record<string, unknown>) => void = () => {}) => {
    const { template: _named, ...status } = JSON.parse(recordText(ROOT, appliedKey('later')) ?? '{}');
    change(status);
    plantKey(ROOT, appliedKey('later'), JSON.stringify(status));
  };
  unnamed();
  const before = bytesUnder(FACTORIES);
  await assert.rejects(stage.main(diff), refusedWith('Conflict', /nemia up/));
  await assert.rejects(
    stage.main(['factory', 'upgrade', 'later', '--to', '1.0.0', '--template', dirs.other, '--plan', 'sha256:0']),
    refusedWith('Conflict', /nemia up/),
  );
  assert.deepEqual(bytesUnder(FACTORIES), before, 'refused, nothing written');
  assert.equal((await reconciled(factory('later'))).template, 'team', 'one pass names it');
  assert.deepEqual(headOf(await previewOf(...diff.slice(2))), ['team', '0.1.0', 'other', '1.0.0'], 'then the switch is previewed');
  unnamed((status) => {
    status.upgrade = { from: '0.1.0', to: '0.2.0', conflicts: [] };
  });
  assert.deepEqual(
    headOf(await previewOf(...diff.slice(2))),
    [undefined, '0.1.0', undefined, '1.0.0'],
    'an upgrade under way, its base unnamed, is previewed three ways',
  );
  assert.equal(readStatus(ROOT, 'later')?.template, undefined);
});

test('a base unnamed whose template cannot be read is named by no pass, and the refusal says to put the template back', async () => {
  vi.spyOn(console, 'log');
  const dirs = templates();
  await stage.main(['factory', 'add', 'moved', '--template', dirs.team, '--volume', `${dirs.repo}:rw`]);
  await reconciled(factory('moved'));
  const { template: _named, ...status } = JSON.parse(recordText(ROOT, appliedKey('moved')) ?? '{}');
  plantKey(ROOT, appliedKey('moved'), JSON.stringify(status));
  const aside = path.join(scratch('wf-upgrade-switch-aside-'), 'team');
  fs.renameSync(dirs.team, aside);
  const gone = await reconciled(factory('moved'));
  assert.deepEqual([gone.conditions[0]?.reason, gone.template], ['TemplateInvalid', undefined], 'a folder gone names nothing');
  const before = bytesUnder(FACTORIES);
  const diff = ['factory', 'upgrade', 'moved', '--to', '1.0.0', '--template', dirs.other, '--dry-run'];
  await assert.rejects(
    stage.main(diff),
    (err: Error & { exitCode?: number; _tag?: string }) =>
      refusedWith('Conflict', /put the template back/i)(err) && err.message.includes(dirs.team),
  );
  assert.deepEqual(bytesUnder(FACTORIES), before, 'refused, nothing written');
  fs.renameSync(aside, dirs.team);
  assert.equal((await reconciled(factory('moved'))).template, 'team', 'put back, one pass names it');
  assert.deepEqual(headOf(await previewOf(...diff.slice(2))), ['team', '0.1.0', 'other', '1.0.0']);
});

test('a factory whose template changed under its version is named after that template, and switched from it with no base', async () => {
  vi.spyOn(console, 'log');
  const dirs = templates();
  await stage.main(['factory', 'add', 'kit', '--template', dirs.team, '--volume', `${dirs.repo}:rw`]);
  await reconciled(factory('kit'));
  rewrite(dirs.team, RULES, 'Never push.', 'Never push to main.');
  const { template: _named, ...status } = JSON.parse(recordText(ROOT, appliedKey('kit')) ?? '{}');
  plantKey(ROOT, appliedKey('kit'), JSON.stringify(status));
  const changed = await reconciled(factory('kit'));
  assert.deepEqual([changed.conditions[0]?.reason, changed.template], ['ContentChanged', 'team']);
  const before = bytesUnder(FACTORIES);
  const preview = await previewOf('kit', '--to', '1.0.0', '--template', dirs.other);
  assert.deepEqual(bytesUnder(FACTORIES), before, 'the preview writes nothing');
  assert.deepEqual(headOf(preview), ['team', '0.1.0', 'other', '1.0.0']);
  const conflicts = preview.merge.conflicts.map((c) => c.at);
  assert.ok(conflicts.includes(ALMA) && conflicts.some((at) => at.startsWith(`${RULES}:`)), conflicts.join('\n'));
});
