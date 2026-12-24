/**
 * What a step is filed where its run froze a home (`filedConfig` with a `start`): what no law of `contracts/session-home.contract.ts`
 * states, since the laws hold `sessionStart`, `inWorkspace` and `memoryFilesOf` alone, and what the solver could not settle there: no
 * exclude is a folder switched on or a folder inside one. One table, each row a filing: where the session starts, the workspace added
 * first and how, the home denied, the step's rules read against the workspace, the skills offered and the memory files loaded by the
 * volumes' switches; and the filings that stay as they were without a home.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { parseWorkflow, type StepSpec } from '../../workflow.ts';
import { filedConfig, startOf, WORKSPACE, type StartFound } from '../filed.ts';
import type { Run } from '../../record/record.ts';

const WS = '/wt/run';
const HOME = '/runs/r/home/abc';

const stepOf = (lines = '') => parseWorkflow('design', `---\nkind: step\nplace: git\n${lines}---\nDesign.\n`);

/** A step that writes contracts alone, in `dontAsk`, as a design step of a factory does. */
const DESIGN = stepOf('permissionMode: dontAsk\nallowedTools: ["Edit(packages/*/contracts/*.contract.ts)", "Bash(cd ${{ workspace }})"]\n');
/** A step whose fence writes nothing: `dontAsk` with no `Edit` rule. */
const READER = stepOf('permissionMode: dontAsk\nallowedTools: ["Bash(cd ${{ workspace }})"]\n');

const found = (over: Partial<StartFound> = {}) => ({ home: HOME, mcp: false, skills: {}, ...over }) satisfies StartFound;

const filed = (step: StepSpec, t: { start?: StartFound; workspace?: string; run?: Partial<Run>; own?: Record<string, unknown> } = {}) =>
  filedConfig(
    step,
    [step],
    { gates: [], ...(t.run as object) },
    {
      model: undefined,
      budgetUsd: undefined,
      runArtifacts: '/runs/r/artifacts',
      inbox: '/inbox',
      own: t.own ?? {},
      ...(t.workspace === undefined ? {} : { workspace: t.workspace }),
      ...(t.start === undefined ? {} : { start: t.start }),
    },
  );

describe('filedConfig in a home: where the session starts, the workspace beside it, and what the switches give it', () => {
  test('a step that writes starts in the home, its workspace added first and ruled by its own rules, read against it, the home denied', () => {
    assert.equal(startOf(DESIGN, WS, found()).cwd, HOME);
    const config = filed(DESIGN, { workspace: WS, start: found() });
    assert.deepEqual(config.mounts?.[0], { path: WS, readOnly: false, ruled: true });
    assert.ok(config.allowedTools?.includes(`Edit(/${WS}/packages/*/contracts/*.contract.ts)`));
    assert.ok(config.allowedTools?.includes(`Bash(cd ${WS})`));
    assert.ok(config.disallowedTools?.includes(`Edit(/${HOME}/**)`));
    assert.equal(config.env[WORKSPACE], WS);
    assert.equal(config.projectMcpFrom, WS, "the workspace's .mcp.json, the home having none");
  });
  test('a step whose fence writes nothing has its workspace read-only beside the home', () => {
    assert.deepEqual(filed(READER, { workspace: WS, start: found() }).mounts?.[0], { path: WS, readOnly: true });
  });
  test('the home a session starts in is filed read-only for the system that runs it alone, and one that starts in its workspace is filed none', () => {
    const own = { path: '/runs/r/artifacts/design', readOnly: false, ruled: true };
    const home = { path: HOME, readOnly: true, backendOnly: true };
    const mounted = (t: Parameters<typeof filed>[1]) => (filed(DESIGN, t).mounts ?? []) as readonly { path: string }[];
    assert.deepEqual(mounted({ workspace: WS, start: found() }), [{ path: WS, readOnly: false, ruled: true }, own, home]);
    assert.equal(
      mounted({ workspace: WS }).some((m) => m.path === WS || m.path === HOME),
      false,
    );
  });
  test("the home's .mcp.json is the servers' file where it has one", () => {
    assert.equal(filed(DESIGN, { workspace: WS, start: found({ mcp: true }) }).projectMcpFrom, HOME);
  });
  test('a run that froze no home files the step as before, but for `${{ workspace }}`, which names the workspace wherever it starts', () => {
    const before = filed(DESIGN);
    const now = filed(DESIGN, { workspace: WS });
    assert.equal(startOf(DESIGN, WS, undefined).cwd, WS);
    assert.deepEqual(
      { ...now, allowedTools: now.allowedTools?.map((r) => r.replace(WS, '${{ workspace }}')) },
      before,
      'the same config, the expression aside',
    );
  });
  test('a step on Codex or a remote agent starts in its workspace, filed as without a home', () => {
    for (const harness of ['codex', 'a2a:far']) {
      const step: StepSpec = { ...stepOf(), harness };
      assert.equal(startOf(step, WS, found()).cwd, WS, harness);
      assert.deepEqual(filed(step, { workspace: WS, start: found() }), filed(step, { workspace: WS }), harness);
    }
  });
  test("the home's skills and each added folder's are offered beside the step's own, but a volume's switched off", () => {
    const skills = { [HOME]: ['home-skill'], [WS]: ['repo-skill'], '/vol': ['vol-skill'] };
    const run = { volumes: [{ path: '/vol', readOnly: true }] };
    const on = filed(DESIGN, { workspace: WS, start: found({ skills }), run, own: { enabledSkills: ['p:own'] } });
    assert.deepEqual(on.enabledSkills, ['p:own', 'home-skill', 'repo-skill', 'vol-skill']);
    const off = filed(DESIGN, {
      workspace: WS,
      start: found({ skills }),
      run: { volumes: [{ path: '/vol', readOnly: true, skills: false }], worked: { skills: false } },
      own: { enabledSkills: ['p:own'] },
    });
    assert.deepEqual(off.enabledSkills, ['p:own', 'home-skill']);
    const open = filed(DESIGN, { workspace: WS, start: found({ skills }), own: { enabledSkills: 'default' } });
    assert.equal(open.enabledSkills, 'default', 'a list left open stays open');
  });
  test("another repository's skills are never offered, a shared folder's by its switch, and the run's dependency plugin by the repository's", () => {
    const dependencies = { plugin: '/runs/r/dependencies', names: ['dep-x', 'own'] };
    const skills = { [HOME]: ['home-skill'], [WS]: ['repo-skill'], '/vol': ['vol-skill'], '/other': ['other-skill'] };
    const run = { volumes: [{ path: '/vol', readOnly: true }], mounts: [{ path: '/other', readOnly: true }] };
    const on = filed(DESIGN, { workspace: WS, start: found({ skills, dependencies }), run, own: { enabledSkills: ['nemia-design:own'] } });
    assert.deepEqual(on.enabledSkills, ['nemia-design:own', 'home-skill', 'repo-skill', 'vol-skill', 'nemia-dependencies:dep-x']);
    assert.deepEqual((on as unknown as { claude: { pluginDir: string[] } }).claude.pluginDir, ['/runs/r/dependencies']);
    const off = filed(DESIGN, {
      workspace: WS,
      start: found({ skills, dependencies }),
      run: { ...run, worked: { skills: false } },
      own: { enabledSkills: [] },
    });
    assert.deepEqual(off.enabledSkills, ['home-skill', 'vol-skill']);
    assert.equal(Object.hasOwn(off, 'claude'), false, 'no plugin folder where the repository switches its skills off');
  });
  test("the skills the factory gives the run are listed as the given plugin's and its folder is loaded, minus a name the step or a folder holds", () => {
    const given = { plugin: '/runs/r/dependencies/given', names: ['a-skill', 'home-skill', 'own'] };
    const skills = { [HOME]: ['home-skill'] };
    const on = filed(DESIGN, { workspace: WS, start: found({ skills, given }), own: { enabledSkills: ['nemia-design:own'] } });
    assert.deepEqual(on.enabledSkills, ['nemia-design:own', 'home-skill', 'nemia-given:a-skill']);
    assert.deepEqual((on as unknown as { claude: { pluginDir: string[] } }).claude.pluginDir, ['/runs/r/dependencies/given']);
    const none = filed(DESIGN, {
      workspace: WS,
      start: found({ skills, given: { plugin: '/runs/r/dependencies/given', names: ['home-skill'] } }),
      own: { enabledSkills: [] },
    });
    assert.deepEqual(none.enabledSkills, ['home-skill']);
    assert.equal(Object.hasOwn(none, 'claude'), false, 'no plugin folder where every given name is held by a folder already');
  });
  test('a skill the step names wins over a dependency skill of its name, which is then not listed', () => {
    const start = found({ dependencies: { plugin: '/runs/r/dependencies', names: ['dep-x'] } });
    const named = filed(DESIGN, { workspace: WS, start, own: { enabledSkills: ['nemia-design:dep-x'] } });
    assert.deepEqual(named.enabledSkills, ['nemia-design:dep-x']);
    assert.equal(Object.hasOwn(named, 'claude'), false, 'nothing of the dependency plugin is loaded for it');
  });
  test("a dependency skill whose name the repository's own folder lists is not listed again", () => {
    const dependencies = { plugin: '/runs/r/dependencies', names: ['shared-name', 'dep-x'] };
    const skills = { [WS]: ['shared-name'] };
    const listed = filed(DESIGN, { workspace: WS, start: found({ skills, dependencies }), own: { enabledSkills: [] } });
    assert.deepEqual(listed.enabledSkills, ['shared-name', 'nemia-dependencies:dep-x']);
  });
  test("a skill the factory turned off is offered to no session, and a skill the step's agent names stays", () => {
    const dependencies = { plugin: '/runs/r/dependencies', names: ['dep-x', 'dep-y'] };
    const skills = { [HOME]: ['home-skill', 'x'], [WS]: ['repo-skill'] };
    const config = filed(DESIGN, {
      workspace: WS,
      start: found({ skills, dependencies }),
      run: { skillsOff: ['x', 'repo-skill', 'dep-x'] },
      own: { enabledSkills: ['nemia-design:x'] },
    });
    assert.deepEqual(config.enabledSkills, ['nemia-design:x', 'home-skill', 'nemia-dependencies:dep-y']);
  });
  test('a run with no home is offered its repository skills by the same rule, a list left open staying open', () => {
    const start: StartFound = {
      mcp: false,
      skills: { [WS]: ['repo-skill'], '/vol': ['vol-skill'] },
      dependencies: { plugin: '/runs/r/dependencies', names: ['dep-x'] },
    };
    const run = { volumes: [{ path: '/vol', readOnly: true }] };
    assert.equal(startOf(DESIGN, WS, start).cwd, WS);
    assert.deepEqual(filed(DESIGN, { workspace: WS, start, run, own: { enabledSkills: [] } }).enabledSkills, [
      'repo-skill',
      'vol-skill',
      'nemia-dependencies:dep-x',
    ]);
    assert.equal(filed(DESIGN, { workspace: WS, start, run, own: { enabledSkills: 'default' } }).enabledSkills, 'default');
  });
  test("no added folder's CLAUDE.md loads unless a volume is switched on, and then every other added folder is skipped", () => {
    const off = filed(DESIGN, { workspace: WS, start: found(), run: { volumes: [{ path: '/vol', readOnly: true }] } });
    assert.equal(off.env.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD, undefined);
    assert.equal(Object.hasOwn(off, 'claude'), false);
    const on = filed(DESIGN, {
      workspace: WS,
      start: found(),
      run: { volumes: [{ path: '/vol', readOnly: true }], worked: { claudeMd: true } },
      own: { claude: { settings: '{"env":{"A":"1"}}' } },
    });
    assert.equal(on.env.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD, '1');
    const settings: unknown = JSON.parse((on as unknown as { claude: { settings: string } }).claude.settings);
    assert.deepEqual(settings, { env: { A: '1' }, claudeMdExcludes: ['/vol/**', '/runs/r/artifacts/design/**'] });
    const volume = filed(DESIGN, {
      workspace: WS,
      start: found(),
      run: { volumes: [{ path: '/vol', readOnly: true, claudeMd: true }] },
      own: { claude: { settings: '{}' } },
    });
    assert.equal(volume.env.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD, '1', "a volume's own switch loads them");
    assert.deepEqual(JSON.parse((volume as unknown as { claude: { settings: string } }).claude.settings), {
      claudeMdExcludes: [`${WS}/**`, '/runs/r/artifacts/design/**'],
    });
  });
  test('no exclude is a folder switched on or a folder inside one, while each folder left off beside them is skipped', () => {
    const config = filed(DESIGN, {
      workspace: WS,
      start: found(),
      run: {
        volumes: [
          { path: '/vol', readOnly: true, claudeMd: true },
          { path: '/vol/inner', readOnly: true, claudeMd: true },
          { path: '/beside', readOnly: true },
        ],
      },
      own: { claude: { settings: '{}' } },
    });
    const { claudeMdExcludes } = JSON.parse((config as unknown as { claude: { settings: string } }).claude.settings) as {
      claudeMdExcludes: string[];
    };
    for (const on of ['/vol', '/vol/inner'])
      assert.deepEqual(
        claudeMdExcludes.filter((x) => x === on || x.startsWith(on + '/')),
        [],
        on,
      );
    assert.ok(claudeMdExcludes.includes('/beside/**'), 'the volume left off is skipped');
  });
  test("a step's own excludes are kept beside the folders skipped, and settings no exclude can be written into load no added folder's CLAUDE.md", () => {
    const run = { volumes: [{ path: '/vol', readOnly: true, claudeMd: true as const }] };
    const kept = filed(DESIGN, {
      workspace: WS,
      start: found(),
      run,
      own: { claude: { settings: '{"claudeMdExcludes":["**/vendor/**"]}' } },
    });
    assert.deepEqual(JSON.parse((kept as unknown as { claude: { settings: string } }).claude.settings), {
      claudeMdExcludes: ['**/vendor/**', `${WS}/**`, '/runs/r/artifacts/design/**'],
    });
    assert.equal(kept.env.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD, '1');
    for (const settings of ['/etc/claude/settings.json', '["a list"]']) {
      const unwritten = filed(DESIGN, { workspace: WS, start: found(), run, own: { claude: { settings } } });
      assert.equal(unwritten.env.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD, undefined, settings);
      assert.equal((unwritten as unknown as { claude: { settings: string } }).claude.settings, settings, 'left as given');
    }
  });
  test('the switches of a mount never reach the runtime, which takes a path, a mode, `ruled` and `backendOnly` alone', () => {
    const config = filed(DESIGN, { workspace: WS, start: found(), run: { volumes: [{ path: '/vol', readOnly: true, claudeMd: true }] } });
    for (const m of config.mounts ?? [])
      assert.deepEqual(
        Object.keys(m).filter((k) => !['path', 'readOnly', 'ruled', 'backendOnly'].includes(k)),
        [],
      );
  });
});
