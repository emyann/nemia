/**
 * What a step's session is filed (`filedConfig`), and the runtime's refusal of it said as the step's (`filedRefusal`). Two tables.
 *
 * The first: every local step is filed `STEP_FILES` naming the run's artifacts folder of that step, mounted read-only where its mode
 * writes outside its directory only by rule (`ownMounts`), and the MCP servers it is filed:
 * those its agent names that its factory holds, and no other, whatever `.mcp.json` its workspace or its home has.
 *
 * The second: a refusal after the line a person wrote, the flag a retry typed, or none, where two fields refuse together or the field
 * came from no line of the step's.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { parseWorkflow, type StepSpec } from '../workflow.ts';
import {
  CARRIED_FILES,
  filedConfig,
  RUN_LABELS,
  SESSION_SECRET,
  SESSION_TOKEN,
  STEP_FILES,
  WORKFLOW_FILES,
  workflowMounts,
} from './filed.ts';
import type { Run } from '../record/record.ts';
import type { HandedServer } from '../factory/servers/servers.ts';
import { configRefusal } from '../runtime-client.ts';
import { filedRefusal, lineOf, type FiledFlags, type FiledStep } from '../keys/index.ts';
import { names } from '../../test/assessed.ts';
import { harnessFolderFor } from '../factory/harness-folder/harness-folder.ts';

const stepOf = (lines = '') => parseWorkflow('look', `---\nkind: step\nplace: git\n${lines}---\nLook.\n`);
const filed = (step: StepSpec, servers?: Readonly<Record<string, HandedServer['server']>>, labels?: Run['labels']) =>
  filedConfig(
    step,
    [step],
    { gates: [], ...(labels === undefined ? {} : { labels }) },
    {
      model: undefined,
      budgetUsd: undefined,
      runArtifacts: '/runs/r/artifacts',
      inbox: '/inbox',
      own: {},
      ...(servers === undefined
        ? {}
        : { servers: Object.fromEntries(Object.entries(servers).map(([name, server]) => [name, { server }])) }),
    },
  );

/** The step `name`'s own files directory, as only the system that runs its session is given it. */
const walledOwn = (name: string, artifacts = '/runs/r/artifacts') => ({ path: `${artifacts}/${name}`, readOnly: false, backendOnly: true });
/** The step `name`'s own files directory, as a mode that writes outside its directory only by rule is filed it. */
const ruledOwn = (name: string) => ({ path: `/runs/r/artifacts/${name}`, readOnly: false, ruled: true });

/** An agent on the step, with the `mcp:` names it was frozen with. */
const withAgent = (mcp: string | undefined) =>
  ({
    ...stepOf(),
    agent: { name: 'ada', ...(mcp === undefined ? {} : { mcp: mcp.split(', ') }) },
  }) as StepSpec;

/** The hosted GitHub server as a factory records it. */
const GITHUB = {
  type: 'http',
  url: 'https://api.githubcopilot.com/mcp/',
  headers: { 'X-MCP-Toolsets': 'actions,repos' },
  oauth: { clientId: 'Iv23liQBfm9prqhvXkuY', callbackPort: 8791 },
} as const;

describe('filedConfig: what a local step is filed beside its fence, its files directory and its servers', () => {
  test("a step's session is filed its files directory, the run's artifacts folder of that step, as WF_STEP_FILES", () => {
    assert.equal(STEP_FILES, 'WF_STEP_FILES');
    assert.deepEqual(filed(stepOf()).env, { WF_STEP_FILES: '/runs/r/artifacts/look', WF_LABELS: '{}' });
  });
  test('a session filed with a token names it as the secret for WF_SESSION_TOKEN; a config only checked names none', () => {
    assert.equal(SESSION_TOKEN, 'WF_SESSION_TOKEN');
    const step = stepOf();
    const config = filedConfig(
      step,
      [step],
      { gates: [] },
      {
        model: undefined,
        budgetUsd: undefined,
        runArtifacts: '/runs/r/artifacts',
        inbox: '/inbox',
        own: {},
        sessionToken: true,
      },
    );
    assert.deepEqual(config.secretEnv, { [SESSION_TOKEN]: SESSION_SECRET });
    assert.equal(SESSION_TOKEN in config.env, false, 'the token is named, never put in the environment the task journals');
    assert.equal('secretEnv' in filed(step), false);
  });
  test("a step's session is told its run's labels as WF_LABELS, as its check is: a JSON object of strings, `{}` with none", () => {
    assert.equal(RUN_LABELS, 'WF_LABELS');
    assert.equal(filed(stepOf(), undefined, { work: 'fix' }).env.WF_LABELS, '{"work":"fix"}');
    assert.equal(filed(stepOf()).env.WF_LABELS, '{}', 'an unlabelled run');
  });
  test('a step whose mode writes outside its directory only by rule is filed its own files directory by its rules, and no other', () => {
    const review = parseWorkflow('review', '---\nkind: step\nplace: git\nafter: look\npermissionMode: dontAsk\n---\nReview.\n');
    const steps = [stepOf('permissionMode: auto\n'), review];
    const config = filedConfig(
      review,
      steps,
      { gates: [] },
      { model: undefined, budgetUsd: undefined, runArtifacts: '/runs/r/artifacts', inbox: '/inbox', own: {} },
    );
    assert.deepEqual(
      config.mounts,
      [ruledOwn('review'), { path: '/runs/r/artifacts/look', readOnly: true }],
      "its own folder, as WF_STEP_FILES names it, then the one it comes after; no other step's, no other run's",
    );
    assert.equal(config.env.WF_STEP_FILES, '/runs/r/artifacts/review');
    assert.deepEqual(filed(stepOf('permissionMode: dontAsk\n')).mounts, [ruledOwn('look')], 'a step alone: its own folder alone');
    assert.deepEqual(filed(stepOf('permissionMode: plan\n')).mounts, [ruledOwn('look')]);
    const unruled = filedConfig(
      stepOf('permissionMode: dontAsk\n'),
      [],
      { gates: [] },
      {
        model: undefined,
        budgetUsd: undefined,
        runArtifacts: '/runs (old)/r/artifacts',
        inbox: '/inbox',
        own: {},
      },
    );
    assert.deepEqual(unruled.mounts, [walledOwn('look', '/runs (old)/r/artifacts')], 'a path no permission rule carries is not told to it');
    assert.deepEqual(
      filed(stepOf('permissionMode: yolo\n')).mounts,
      [walledOwn('look')],
      'a word the harness does not take, the runtime refuses',
    );
  });
  test('a writer, whose mode writes outside its directory unasked, is filed its own folder for the system that runs it alone: its harness is told nothing', () => {
    assert.deepEqual(filed(stepOf('permissionMode: auto\n')).mounts, [walledOwn('look')]);
    assert.deepEqual(filed(stepOf('permissionMode: bypassPermissions\n')).mounts, [walledOwn('look')]);
    assert.deepEqual(filed(stepOf()).mounts, [walledOwn('look')], "a step naming no mode runs in the runtime's default, auto");
  });
  test("a local step is filed the run's copy of its workflow folder as WF_WORKFLOW_FILES, mounted read-only; given none, nothing changes", () => {
    const frozen = '/runs/r/workflow/ab12';
    const withCopy = (step: StepSpec) =>
      filedConfig(
        step,
        [step],
        { gates: [] },
        {
          model: undefined,
          budgetUsd: undefined,
          runArtifacts: '/runs/r/artifacts',
          inbox: '/inbox',
          workflowFiles: frozen,
          own: {},
        },
      );
    assert.equal(WORKFLOW_FILES, 'WF_WORKFLOW_FILES');
    const writer = withCopy(stepOf());
    assert.deepEqual(writer.env, { WF_STEP_FILES: '/runs/r/artifacts/look', WF_WORKFLOW_FILES: frozen, WF_LABELS: '{}' });
    assert.deepEqual(
      writer.mounts,
      [{ path: frozen, readOnly: true }, walledOwn('look')],
      "a writer's session reads it, and writes none of it",
    );
    const folderStep = parseWorkflow('draft', '---\nkind: step\nplace: folder\npermissionMode: dontAsk\n---\nDraft.\n');
    assert.deepEqual(
      withCopy(folderStep).mounts,
      [ruledOwn('draft'), { path: frozen, readOnly: true }],
      "a folder team's dontAsk step, fenced to its own folder, reads the copy through the mount",
    );
    assert.deepEqual(workflowMounts({ harness: 'a2a:far' }, frozen), [], 'a remote agent is filed no local field');
    assert.deepEqual(workflowMounts({ harness: 'codex' }, frozen), [], 'a sandbox reads the disk already');
    assert.deepEqual(workflowMounts({ harness: 'claude' }, '/runs (old)/r/workflow/ab12'), [], 'a path no rule carries is not mounted');
    assert.deepEqual(filed(stepOf()).env, { WF_STEP_FILES: '/runs/r/artifacts/look', WF_LABELS: '{}' }, 'no copy: the key is absent');
    assert.deepEqual(filed(stepOf()).mounts, [walledOwn('look')], 'and no mount of it');
  });
  test("a local step is filed the run's copy of its carried files as WF_CARRIED_FILES, mounted read-only; a run that froze none, nothing", () => {
    const [workflow, carried] = ['/runs/r/workflow/ab12', '/runs/r/carried/cd34'];
    const config = (carriedFiles: string | undefined) =>
      filedConfig(
        stepOf(),
        [stepOf()],
        { gates: [] },
        {
          model: undefined,
          budgetUsd: undefined,
          runArtifacts: '/runs/r/artifacts',
          inbox: '/inbox',
          workflowFiles: workflow,
          ...(carriedFiles === undefined ? {} : { carriedFiles }),
          own: {},
        },
      );
    assert.equal(CARRIED_FILES, 'WF_CARRIED_FILES');
    const given = config(carried);
    assert.equal(given.env.WF_CARRIED_FILES, carried);
    assert.deepEqual(given.mounts, [{ path: workflow, readOnly: true }, { path: carried, readOnly: true }, walledOwn('look')]);
    const none = config(undefined);
    assert.equal('WF_CARRIED_FILES' in none.env, false, 'no copy: the key is absent');
    assert.deepEqual(none.mounts, [{ path: workflow, readOnly: true }, walledOwn('look')], 'and no mount of it');
  });
  test('what its workspace needs besides itself is filed for the system that runs it alone, and read-only for a step that writes nothing', () => {
    const beside = [
      { path: '/srv/repo/common', access: 'write' as const },
      { path: '/srv/person/names', access: 'read' as const },
    ];
    const withBeside = (step: StepSpec, given: readonly (typeof beside)[number][]) =>
      filedConfig(
        step,
        [step],
        { gates: [] },
        {
          model: undefined,
          budgetUsd: undefined,
          runArtifacts: '/runs/r/artifacts',
          inbox: '/inbox',
          workspace: '/runs/r/tree',
          beside: given,
          own: {},
        },
      );
    const writer = withBeside(stepOf(), beside);
    assert.deepEqual(writer.mounts, [
      walledOwn('look'),
      { path: '/srv/repo/common', readOnly: false, backendOnly: true },
      { path: '/srv/person/names', readOnly: true, backendOnly: true },
    ]);
    const { mounts: _, ...told } = writer;
    const { mounts: __, ...untold } = withBeside(stepOf(), []);
    assert.deepEqual(told, untold, 'nothing else of the filing names them: no rule, no memory exclude, no variable');
    const reader = withBeside(stepOf('permissionMode: plan\n'), beside);
    assert.deepEqual(
      reader.mounts?.filter((m) => 'backendOnly' in m).map((m) => m.readOnly),
      [true, true],
    );
    assert.equal(Object.hasOwn(withBeside(stepOf('harness: a2a:far\n'), beside), 'mounts'), false, 'a remote agent is given neither');
  });
  test('a name the factory holds is filed as the server, and one it does not is filed nothing', () => {
    const config = filed(withAgent('github, repo'), { github: GITHUB });
    assert.deepEqual(config.mcp, { github: GITHUB }, "the factory's server, spelled by the one producer");
    for (const none of [filed(withAgent('repo'), { github: GITHUB }), filed(withAgent('repo'), {}), filed(withAgent('repo'))])
      assert.equal(Object.hasOwn(none, 'mcp'), false);
  });
  test('REFUSED: a .mcp.json of the workspace and of the home gives no server to an agent frozen with no mcp key, one that names it, nor a step with no agent', () => {
    const [workspace, home] = [scratch('wf-filed-ws-'), scratch('wf-filed-home-')];
    for (const dir of [workspace, home])
      fs.writeFileSync(path.join(dir, '.mcp.json'), JSON.stringify({ mcpServers: { repo: { command: 'repo-server' } } }));
    for (const step of [withAgent(undefined), withAgent('repo'), stepOf()])
      for (const start of [undefined, { home, skills: {} }]) {
        const config = filedConfig(
          step,
          [step],
          { gates: [] },
          {
            model: undefined,
            budgetUsd: undefined,
            runArtifacts: '/runs/r/artifacts',
            inbox: '/inbox',
            workspace,
            servers: { github: { server: GITHUB } },
            own: {},
            ...(start === undefined ? {} : { start }),
          },
        );
        assert.doesNotMatch(JSON.stringify(config), /repo-server|"mcp"|projectMcp/);
      }
  });
});

/** The refusal of `config` on `harness`, said as the step `implement`'s, its lines read off `step` and `flags`. */
const said = (harness: string, step: FiledStep, config: Parameters<typeof configRefusal>[1], flags?: FiledFlags) =>
  filedRefusal((c) => configRefusal(harness, c), 'implement', config, lineOf(step, flags));

describe("filedConfig: a Claude Code step is given its factory's harness settings beneath its own", () => {
  const OFF = { attribution: { commit: '', pr: '' } };
  const given = (step: StepSpec, own: object, harnessSettings?: Run['harnessSettings']) =>
    filedConfig(
      step,
      [step],
      { gates: [], ...(harnessSettings === undefined ? {} : { harnessSettings }) },
      {
        model: undefined,
        budgetUsd: undefined,
        runArtifacts: '/runs/r/artifacts',
        inbox: '/inbox',
        own,
      },
    );
  const settingsOf = (config: object) => {
    const claude: unknown = Reflect.get(config, 'claude');
    const settings: unknown = typeof claude === 'object' && claude !== null ? Reflect.get(claude, 'settings') : undefined;
    return typeof settings === 'string' ? JSON.parse(settings) : undefined;
  };
  test("an agent's rendered settings keep their keys and gain the factory's", () =>
    assert.deepEqual(settingsOf(given(stepOf(), { claude: { settings: '{"outputStyle":"p:s"}', pluginDir: ['/p'] } }, { claude: OFF })), {
      ...OFF,
      outputStyle: 'p:s',
    }));
  test("one factory's auto mode lines reach its step, and another factory's step has none", () => {
    const autoMode = { allow: ['Running the tests is routine'] };
    assert.deepEqual(settingsOf(given(stepOf(), {}, { claude: { autoMode } })), {
      autoMode: { allow: ['$defaults', 'Running the tests is routine'] },
    });
    assert.deepEqual(settingsOf(given(stepOf(), {}, { claude: OFF })), OFF);
    assert.equal(settingsOf(given(stepOf(), {})), undefined);
  });
  test("the agent's other flags are kept", () =>
    assert.deepEqual(Reflect.get(Reflect.get(given(stepOf(), { claude: { pluginDir: ['/p'] } }, { claude: OFF }), 'claude'), 'pluginDir'), [
      '/p',
    ]));
  test('a step with no agent is given a claude key for them', () =>
    assert.deepEqual(settingsOf(given(stepOf(), { enabledSkills: 'default' }, { claude: OFF })), OFF));
  test('a step on another harness is given none', () =>
    assert.equal('claude' in given(stepOf('harness: codex\n'), {}, { claude: OFF }), false));
  test('a run that froze none, or none of this harness, files its own settings as they were', () => {
    for (const frozen of [undefined, {}, { codex: { language: 'french' } }] as Run['harnessSettings'][])
      assert.deepEqual(Reflect.get(given(stepOf(), { claude: { settings: '{"a":1}' } }, frozen), 'claude'), { settings: '{"a":1}' });
  });
  test("a hand-edited record's widening key, of no type a record is written with, is not filed", () => {
    const handEdited: unknown = { claude: { ...OFF, permissions: { allow: ['Bash(*)'] } } };
    assert.deepEqual(settingsOf(given(stepOf(), {}, handEdited as Run['harnessSettings'])), OFF);
  });
});

describe("filedRefusal: the runtime's refusal of a filed config, after the step's line it comes from, the flag a retry typed, or none", () => {
  test("a field the runtime refuses alone is named by the step's line it comes from, and the field it is filed as", () => {
    const ultra = said('claude', { model: 'opus', effort: 'ultra' }, { model: 'opus', effort: 'ultra' })!;
    assert.ok(ultra.startsWith('implement: `effort: ultra` (filed as `effort`): '), ultra);
    names(ultra, configRefusal('claude', { effort: 'ultra' })!);
    assert.match(
      said('codex', { sandbox: 'nope' }, { permissionMode: 'nope' })!,
      /^implement: `sandbox: nope` \(filed as `permissionMode`\): /,
    );
    assert.match(
      said('codex', { context: 200_000 }, { contextTokens: 200_000 })!,
      /^implement: `context: 200k` \(filed as `contextTokens`\): /,
    );
  });
  test('REFUSED: a mount refused of a step with both `writable:` and `reads: inbox` quotes both lines, as `mounts` is filed from both', () => {
    const mounts = [
      { path: '/srv/web(1)', readOnly: false },
      { path: '/srv/wf/inbox', readOnly: true },
    ];
    assert.match(
      said('claude', { writable: ['web(1)'], reads: ['inbox'] }, { mounts })!,
      /^implement: `writable: web\(1\)` and `reads: inbox` \(filed as `mounts`\): `mounts` gives the session /,
    );
  });
  test('a field a retry chose is named by the flag as typed, before the line of the step it replaces', () => {
    assert.match(said('codex', { budget: 3 }, { budgetUsd: 5 }, { budget: 5 })!, /^implement: `--budget 5` \(filed as `budgetUsd`\): /);
    assert.match(
      said('claude', { model: 'opus' }, { model: '' }, { model: '' })!,
      /^implement: `--model ''` \(filed as `model`\): `model` is empty/,
    );
  });
  test('REFUSED with no line: two fields that refuse only together, and a field no line of the step gave', () => {
    const together = (c: { model?: string; budgetUsd?: number }) =>
      c.model !== undefined && c.budgetUsd !== undefined ? 'a cap and a model together' : undefined;
    const both = filedRefusal(together, 'implement', { model: 'opus', budgetUsd: 5 }, lineOf({ model: 'opus', budget: 5 }));
    assert.equal(both, 'implement: a cap and a model together', 'the step, then the refusal, with no line between');
    const denied = { disallowedTools: ['Bash(git commit:*)'] };
    assert.equal(said('codex', {}, denied), `implement: ${configRefusal('codex', denied)}`);
  });
  test('a config the runtime takes is no refusal', () => {
    assert.equal(said('claude', { model: 'opus', effort: 'high' }, { model: 'opus', effort: 'high', budgetUsd: undefined }), undefined);
  });
});

describe("filedConfig: a step is filed its factory's harness folder where its harness has one", () => {
  const filedFor = (step: StepSpec, folderFor?: (harness: string) => string | undefined) =>
    filedConfig(
      step,
      [step],
      { gates: [] },
      {
        model: undefined,
        budgetUsd: undefined,
        runArtifacts: '/runs/r/artifacts',
        inbox: '/inbox',
        own: {},
        ...(folderFor === undefined ? {} : { harnessFolderFor: folderFor }),
      },
    );
  test("a named factory's step on Claude Code is filed the folder, two factories two folders, and a step filed with none gets no key", () => {
    const step = stepOf();
    const of = (factory: string | undefined) => filedFor(step, (harness) => harnessFolderFor('/store', factory, harness));
    assert.equal(of('design').harnessFolder, '/store/factories/design/harness/claude');
    assert.equal(of('delivery').harnessFolder, '/store/factories/delivery/harness/claude');
    assert.equal('harnessFolder' in of(undefined), false, "the default factory runs on the harness's own folder");
    assert.equal('harnessFolder' in filedFor(step), false);
  });
  test('a harness that declares no folder is given none', () => {
    assert.equal(harnessFolderFor('/store', 'design', 'codex'), undefined);
    assert.equal(harnessFolderFor('/store', 'design', 'claude'), '/store/factories/design/harness/claude');
  });
});
