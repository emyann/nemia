/**
 * A step's `check:` runs its scripts from what the run froze when it began, and from nothing else: its own workflow's folder
 * (`$WF_WORKFLOW_FILES`, for a script only that workflow runs) or the template's carried folder (`$WF_CARRIED_FILES`, for the scripts
 * several workflows run, kept there once). So each `<variable>/<name>` a step of sdlc's checks names, bare or as `${<variable>:?…}`, is a
 * file of the folder that variable names. Held first on a scratch copy of sdlc with a step planted that names a script the carried folder
 * does not hold, then on sdlc as it ships: every script of either folder is run by a check or imported by one that is, so the lists are
 * the folders' own and a check moved or emptied cannot make the guard pass by reading nothing. A workflow's machine need
 * (`needs:` of its page) is read as a check too, its own check and each fix's command, and so is a program's `run:`
 * (`programs/<name>/program.yaml`), since the daemon runs them with the same two variables. sdlc's own checks name `pull-request.ts`
 * where github-landing is attached, so what is read is sdlc with that add-on's carried folder, programs and checks laid over it, as a run
 * freezes them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { scratch } from 'test-kit/scratch';
import { ADD_ONS, SDLC } from './template.ts';

/** A file named under a frozen folder: `$<variable>/<name>` or `${<variable>:?<why>}/<name>` (`:-` too), the variable one of the two. */
const FROZEN = /\$(?:(WF_WORKFLOW_FILES|WF_CARRIED_FILES)|\{(WF_WORKFLOW_FILES|WF_CARRIED_FILES):[?-][^}]*\})\/([\w.-]+)/g;

type Page = {
  steps: Array<{ name: string; check?: unknown; checks?: Array<{ name?: unknown; run?: unknown }>; run?: unknown }>;
  needs?: Array<{ name?: unknown; check?: unknown; fixes?: Array<{ command?: unknown }> }>;
};

/** The keys of the frontmatter of the markdown file `file`, read as YAML; none for a file with no frontmatter. */
function keysOf(file: string) {
  const head = /^---\n([^]*?)\n---(?:\n|$)/.exec(fs.readFileSync(file, 'utf8'));
  return head ? ((yaml.load(head[1] ?? '') as Record<string, any> | null) ?? {}) : ({} as Record<string, any>);
}

/** The workflow folder `dir`: the steps its files hold, and the needs its page declares. */
function pageOf(dir: string) {
  const steps = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.md') && !/^(readme|workflow)\.md$/i.test(file))
    .sort()
    .map((file) => ({ name: file.slice(0, -3), ...keysOf(path.join(dir, file)) }));
  return { steps, needs: keysOf(path.join(dir, 'WORKFLOW.md')).needs } satisfies Page;
}

/**
 * The commands of a workflow folder that run with the frozen folders: each step's check, each of its named checks (`<step>/<check>`),
 * a command node's line, and each need's check and its fixes' commands.
 */
const commandsOf = (manifest: Page) => [
  ...manifest.steps.flatMap((step) => [
    { step: String(step.name), check: step.check ?? step.run },
    ...(step.checks ?? []).map((c) => ({ step: `${String(step.name)}/${String(c.name)}`, check: c.run })),
  ]),
  ...(manifest.needs ?? []).flatMap((need) =>
    [need.check, ...(need.fixes ?? []).map((fix) => fix.command)].map((check) => ({ step: `needs/${String(need.name)}`, check })),
  ),
];

/**
 * Each step of the template `root` that has a check, and each command of a need (`needs/<need>`): its workflow, its name, and the
 * scripts its check names under a frozen folder.
 */
function checksOf(root: string, extended: ReadonlyArray<{ workflow: string; step: string; check: string }> = []) {
  const workflows = path.join(root, 'workflows');
  const defaults = defaultsOf(root);
  const programs = path.join(root, 'programs');
  const run = (name: string) =>
    (yaml.load(fs.readFileSync(path.join(programs, name, 'program.yaml'), 'utf8')) as { spec?: { run?: unknown } } | null)?.spec?.run;
  const programmed = (fs.existsSync(programs) ? fs.readdirSync(programs).sort() : []).flatMap((name) =>
    typeof run(name) === 'string'
      ? [
          {
            workflow: 'programs',
            step: name,
            scripts: [...withDefaults(String(run(name)), defaults).matchAll(FROZEN)].map(([, bare, braced, script]) => ({
              folder: (bare ?? braced) === 'WF_CARRIED_FILES' ? 'carried' : 'programs',
              name: script ?? '',
            })),
          },
        ]
      : [],
  );
  const checked = fs
    .readdirSync(workflows)
    .filter((name) => fs.existsSync(path.join(workflows, name, 'WORKFLOW.md')))
    .sort()
    .flatMap((workflow) => {
      return commandsOf(pageOf(path.join(workflows, workflow))).flatMap((step) =>
        typeof step.check === 'string'
          ? [
              {
                workflow,
                step: step.step,
                scripts: [...withDefaults(step.check, defaults).matchAll(FROZEN)].map(([, bare, braced, name]) => ({
                  folder: (bare ?? braced) === 'WF_CARRIED_FILES' ? 'carried' : `workflows/${workflow}`,
                  name: name ?? '',
                })),
              },
            ]
          : [],
      );
    });
  const added = extended.map(({ workflow, step, check }) => ({
    workflow,
    step,
    scripts: [...withDefaults(check, defaults).matchAll(FROZEN)].map(([, bare, braced, name]) => ({
      folder: (bare ?? braced) === 'WF_CARRIED_FILES' ? 'carried' : `workflows/${workflow}`,
      name: name ?? '',
    })),
  }));
  return [...checked, ...programmed, ...added];
}

/** The default of each setting the template `root` declares, by name, as its manifest or a workflow's page writes it. */
function defaultsOf(root: string) {
  type Declared = Record<string, { default?: unknown }>;
  const manifest = yaml.load(fs.readFileSync(path.join(root, 'nemia.yaml'), 'utf8')) as { spec?: { settings?: Declared } } | null;
  const workflows = path.join(root, 'workflows');
  const pages = fs.readdirSync(workflows).flatMap((name) => {
    const page = path.join(workflows, name, 'WORKFLOW.md');
    return fs.existsSync(page) ? [(keysOf(page).settings ?? {}) as Declared] : [];
  });
  const declared: Declared = Object.assign({}, ...pages, manifest?.spec?.settings ?? {});
  return Object.fromEntries(Object.entries(declared).map(([name, p]) => [name, String(p.default ?? '')]));
}

/** `check` with each `${{ settings.<name> }}` written as its default, so a script a default names is read as the check's. */
const withDefaults = (check: string, defaults: Record<string, string>) =>
  check.replace(/\$\{\{\s*settings\.(\w+)\s*\}\}/g, (_, name: string) => defaults[name] ?? '');

/** Each script a check of the template `root` names that its folder does not hold: `<workflow>/<step>: <folder>/<name>`. */
function strays(root: string, extended?: ReadonlyArray<{ workflow: string; step: string; check: string }>) {
  return checksOf(root, extended).flatMap(({ workflow, step, scripts }) =>
    scripts
      .filter(({ folder, name }) => !fs.existsSync(path.join(root, folder, name)))
      .map(({ folder, name }) => `${workflow}/${step}: ${folder}/${name}`),
  );
}

/** The sibling scripts `file` imports (`from './<name>.ts'`), as files of its own folder. */
const siblingsOf = (file: string) =>
  [...fs.readFileSync(file, 'utf8').matchAll(/from '\.\/([\w.-]+\.ts)'/g)].map(([, name]) => path.join(path.dirname(file), name ?? ''));

/** Every file a check of `root` reaches: each script it names, and each sibling those import, followed through. */
function reached(root: string, extended?: ReadonlyArray<{ workflow: string; step: string; check: string }>) {
  const seen = new Set<string>();
  const next = checksOf(root, extended).flatMap(({ scripts }) => scripts.map(({ folder, name }) => path.join(root, folder, name)));
  for (let file = next.pop(); file !== undefined; file = next.pop()) {
    if (seen.has(file) || !fs.existsSync(file)) continue;
    seen.add(file);
    next.push(...siblingsOf(file));
  }
  return seen;
}

/** The scripts of the folders of `root` a check may read from: the carried folder and each workflow's, every `.ts` directly in it. */
function scriptsOf(root: string) {
  const folders = ['carried', ...fs.readdirSync(path.join(root, 'workflows')).map((workflow) => path.join('workflows', workflow))];
  return folders
    .map((folder) => path.join(root, folder))
    .filter((folder) => fs.existsSync(folder))
    .flatMap((folder) =>
      fs
        .readdirSync(folder)
        .filter((name) => name.endsWith('.ts'))
        .map((name) => path.join(folder, name)),
    )
    .sort();
}

/** The checks the add-on `name` adds to the steps of build and quick, read from its manifest: where each runs, and its command. */
function extensionsOf(name: string) {
  const manifest = yaml.load(fs.readFileSync(path.join(ADD_ONS, name, 'nemia.yaml'), 'utf8')) as {
    spec: { extend?: Record<string, { checks?: Array<{ name: string; run?: string }> }> };
  };
  return Object.entries(manifest.spec.extend ?? {}).flatMap(([at, { checks = [] }]) =>
    checks.flatMap((c) =>
      c.run === undefined ? [] : [{ workflow: at.split('/')[0] ?? '', step: `${at.split('/')[1]}/${c.name}`, check: c.run }],
    ),
  );
}

/** A scratch copy of sdlc with github-landing's carried folder and programs laid over it, as a run with the add-on freezes them. */
function withGithubLanding() {
  const root = path.join(scratch('nemia-check-scripts-'), 'sdlc');
  fs.cpSync(SDLC, root, { recursive: true });
  for (const folder of ['carried', 'programs'])
    fs.cpSync(path.join(ADD_ONS, 'github-landing', folder), path.join(root, folder), { recursive: true });
  return root;
}

test('REFUSED: a step whose check names a script the folder its variable names does not hold', () => {
  const root = withGithubLanding();
  const dir = path.join(root, 'workflows', 'build');
  fs.writeFileSync(
    path.join(dir, 'planted.md'),
    `---\nkind: step\ncheck: node "\${WF_CARRIED_FILES:?run it in a run}/missing.ts" receipt\n---\n`,
  );
  fs.writeFileSync(path.join(dir, 'own.md'), '---\nkind: step\ncheck: node "$WF_WORKFLOW_FILES/landing.ts" receipt\n---\n');
  assert.deepEqual(strays(root, extensionsOf('github-landing')), [
    'build/own: workflows/build/landing.ts',
    'build/planted: carried/missing.ts',
  ]);
});

test('REFUSED: a script of the carried folder that no check runs and no script a check runs imports', () => {
  const root = withGithubLanding();
  fs.writeFileSync(path.join(root, 'carried', 'stray.ts'), 'export {};\n');
  const reach = reached(root, extensionsOf('github-landing'));
  assert.deepEqual(
    scriptsOf(root).filter((file) => !reach.has(file)),
    [path.join(root, 'carried', 'stray.ts')],
  );
});

test("sdlc's checks, with github-landing's, run only scripts their folders hold, and every script there is run, or imported by one that is", () => {
  const root = withGithubLanding();
  const extended = extensionsOf('github-landing');
  const checks = checksOf(root, extended);
  const named = (carried: boolean) => checks.some(({ scripts }) => scripts.some(({ folder }) => (folder === 'carried') === carried));
  assert.ok(named(true) && named(false), 'the checks name scripts of both frozen folders: a guard that reads none holds nothing');
  assert.ok(extended.length > 0, "github-landing's own checks are read");
  assert.deepEqual(strays(root, extended), []);
  const reach = reached(root, extended);
  assert.deepEqual(
    scriptsOf(root).filter((file) => !reach.has(file)),
    [],
  );
});

test('local-landing adds no script: its program runs the carried land.ts of sdlc', () => {
  const root = path.join(scratch('nemia-check-scripts-'), 'sdlc');
  fs.cpSync(SDLC, root, { recursive: true });
  fs.cpSync(path.join(ADD_ONS, 'local-landing', 'programs'), path.join(root, 'programs'), { recursive: true });
  assert.ok(!fs.existsSync(path.join(ADD_ONS, 'local-landing', 'carried')));
  assert.ok(
    checksOf(root).some(({ workflow, step }) => workflow === 'programs' && step === 'land'),
    'its program is read',
  );
  assert.deepEqual(
    strays(root).filter((stray) => stray.startsWith('programs/')),
    [],
  );
});
